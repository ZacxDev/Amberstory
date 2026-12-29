import {starterPlot} from "./atlas-tools/starter-plot.ts";
// Walk the main progression on a real world and count what each step takes.
//
// Gates, costs, yields, tool wear, rewards and purchases come from the game's
// own functions and commands. Only these things are assumed:
// - The step order follows the quest journal. No single table exposes it.
// - The player teleports. Walking, combat losses, fatigue, pack trips and
//   treasure are ignored. Residents only make their quest deliveries.
// - Foundations avoid hand patches, and resin pines are felled last.
import { production, type Plan } from "./atlas-tools/production.ts";
import type { AtlasNode, Finding } from "./atlas-tools/graph.ts";
import { assemblyCost, componentRecipes, isComponent } from "./axe-model.ts";
import { dayTicks } from "./clock.ts";
import {
  fits, furnitureCost, needed, stages, supplied, unlock, upgradeReason,
} from "./construction.ts";
import { isSettled } from "./ecology.ts";
import { toolSlots, type Tool } from "./equipment.ts";
import { stackKey } from "./exchanges.ts";
import { coversNode } from "./footprints.ts";
import { regions, route } from "./geography.ts";
import { fuelTicks, industryRecipes, orderCost, recipeReason, tickIndustry } from "./industry.ts";
import { isMaterial, type Material } from "./inventory.ts";
import { lots, priceFor, recoveryNeeds, type Staple } from "./market.ts";
import { resinAvailable, resinPine } from "./pine-resin.ts";
import type { QuestId } from "./quest-rewards.ts";
import { canMeet, gate as eastGate, invitation, visitor } from "./recruitment.ts";
import { ensureResidents } from "./residents.ts";
import { contacts, hostSpot } from "./rooms.ts";
import { openContainer } from "./storage.ts";
import { tanTicks } from "./tanning.ts";
import { withTools } from "./tool-fixture.ts";
import { handYield, nodeYield, requiredTool, tickCraft, tickService, toolError } from "./tools.ts";
import { mossCamp, mossReason, rescueVictory } from "./tutorial.ts";
import { rescueUnlocked } from "./unlocks.ts";
import { isWorks } from "./works.ts";
import {
  addSoloNeighbor, command, covered, dist, hostActive, isBuildable, tick, world,
  type Kind, type Point, type World,
} from "./world.ts";

export type Amounts = Partial<Record<Material, number>>;
type Node = World["nodes"][number];
export type Delay = {
  step: string;
  item: string;
  short: number;
  relief?: number; // free emergency supplies, once a day at home
  // Missing gold is earned by selling wood, so it has none of these.
  wait?: number; // game days until the first deposit is back
  gold?: number; // price of the lots that cover the shortage
};
export type Row = {
  step: string;
  quests: QuestId[]; // earned here
  need: Amounts; // raw bill, before fuel and tool repairs
  home: Amounts; // supply in the home region and pack before the step
  reach: Amounts; // the same over every region
  left: Amounts; // what remains in reach afterwards
  gold: number;
};
export class DeadEnd extends Error {}
export type Choice = { first: string; copper: string; bronze: string };
export const thrifty: Choice = {
  first: "stoneSpear", copper: "copperSpear", bronze: "bronzeSpear",
};
const entries = (cost: object) => Object.entries(cost) as [Material, number][];

// The Atlas planner does the batch rounding. Feed it the live recipes.
export function rawBill(cost: Amounts): Amounts {
  const node = (id: string, details: AtlasNode["details"]): AtlasNode =>
    ({ id, kind: "recipe", label: id, description: "", group: "", source: "", details });
  const root = node("step", { cost, ticks: 0 });
  const findings: Finding[] = [];
  production([
    root,
    node("tan", { cost: { hide: 1 }, output: "leather", amount: 1, ticks: tanTicks }),
    ...Object.entries(componentRecipes).map(([k, r]) =>
      node("recipe:hand:" + k, { cost: r.cost, output: k, amount: 1, ticks: r.ticks })),
    ...Object.entries(industryRecipes)
      .filter(([, r]) => isMaterial(r.id) && !isComponent(r.id))
      .map(([k, r]) =>
        node("recipe:" + k, { cost: r.cost, output: r.id, amount: r.amount, ticks: r.ticks })),
  ], findings);
  if (findings.length) throw new DeadEnd(findings.map((f) => f.message).join("; "));
  return (root.details.production as Plan).materials;
}

export function freshWorld(seed = 5174) {
  const w = world(seed, true);
  addSoloNeighbor(w, true);
  w.players[0].customized = true;
  return w;
}

export const materialOf = (n: Node): Material => nodeYield(n.kind);

type After = (row: Row, p: World["players"][number]) => void;
export function walker(w: World, after?: After) {
  const p = w.players[0];
  const zones = [p.name, ...regions.filter((z) => z !== "town")]
    .sort((a, b) => route(p.name, a).length - route(p.name, b).length);
  const rows: Row[] = [], delays: Delay[] = [];
  // Only the outermost request belongs on a step's bill, not its parts.
  let step = "start", bill: Amounts = {}, depth = 0;
  p.invulnerable = Infinity;

  function fail(why: string): never {
    throw new DeadEnd(step + ": " + why);
  }
  const open = (reason: string) => { if (reason) fail(reason); };
  function at(zone: string, { x, y }: Point, roomId = 0) {
    Object.assign(p, { zone, x, y, roomId, target: null, focus: "", harvest: -1 });
  }
  function act(c: Parameters<typeof command>[2]) {
    // This probe isolates material requirements from duration and exertion.
    p.stamina=100;
    p.cool = p.anim = 0;
    command(w, p, c);
  }
  // The full simulation, for anything that involves residents or the map.
  function live(limit: number, done: () => boolean, what: string) {
    for (let i = 0; i < limit && !done(); i++) tick(w);
    if (!done()) fail(what + " · " + p.notice);
  }
  // Personal crafting alone. The rest of the town stands still.
  function work(limit: number, done: () => boolean, what: string) {
    for (let i = 0; i < limit && !done(); i++) {
      w.t++;
      p.cool = p.anim = 0;
      tickService(w, p);
      tickCraft(w, p);
      tickIndustry(w, p);
    }
    if (!done()) fail(what + " · " + (p.craft?.paused || p.notice));
  }

  const inZone = (zone: string, only?: string) => only ? zone === only : zones.includes(zone);
  const nodes = (k: Material, zone?: string) =>
    w.nodes.filter((n) =>
      materialOf(n) === k && !n.ready && inZone(n.zone, zone) && !covered(w, n));
  const boars = (zone?: string) => w.boars.filter((b) => b.hp > 0 && inZone(b.zone, zone));
  const deer = (zone?: string) =>
    w.prey.filter((a) => a.hp > 0 && a.kind === "deer" && inZone(a.zone, zone));
  function supply(k: Material, zone?: string) {
    const n = p[k] + p.storage[k];
    if (k === "hide")
      return n + p.leather + p.storage.leather + 2 * (boars(zone).length + deer(zone).length);
    if (k === "treeResin")
      return n + w.nodes.filter((a, i) => inZone(a.zone, zone) && resinAvailable(w, i)).length;
    return nodes(k, zone).reduce((sum, a) => sum + yieldOf(a), n);
  }

  function harvest(n: Node) {
    const k = materialOf(n), tool = requiredTool(n.kind);
    while (!n.ready) {
      if (tool) keep(tool);
      at(n.zone, n);
      const hits = n.hits;
      w.mobs.length = 0; // An enemy nearby would interrupt the swing.
      act({ op: "go", key: n.kind, x: n.x, y: n.y });
      tick(w);
      if (n.hits === hits) fail("cannot harvest " + n.kind + " · " + p.notice);
    }
    for (const d of w.drops.filter((d) => d.zone === n.zone && d.kind === k && dist(d, n) < 200)) {
      at(n.zone, d);
      act({ op: "pickup", i: d.id });
    }
  }
  function hunt(short: number) {
    const boar = boars(p.name)[0] ?? boars()[0], prey = boar ?? deer()[0];
    if (!prey) return runOut("hide", short);
    const key = boar ? "boar-" + w.boars.indexOf(boar) : "animal" + w.prey.indexOf(deer()[0]);
    while (prey.hp > 0) {
      keep("spear");
      at(prey.zone, prey);
      p.hp = 100;
      const { hp } = prey;
      act({ op: "go", key, x: prey.x, y: prey.y });
      tick(w);
      if (prey.hp === hp) fail("cannot hunt a " + prey.kind + " · " + p.notice);
    }
    const body = w.drops.findLast((d) =>
      "carcass" in d && d.owner === p.id && d.zone === prey.zone);
    if (!body) fail("no carcass");
    const before = p.hide;
    at(prey.zone, body);
    act({ op: "pickup", i: body.id });
    act({ op: "processCarcass", key: "hide", i: body.id });
    live(200, () => p.hide > before, "collect hides");
  }
  function resin(short: number) {
    const i = w.nodes.findIndex((n, i) => zones.includes(n.zone) && resinAvailable(w, i));
    if (i < 0) return runOut("treeResin", short);
    keep("axe");
    at(w.nodes[i].zone, w.nodes[i]);
    act({ op: "go", key: "resin-" + i, x: p.x, y: p.y });
    for (const key of ["loosen", "collect"]) {
      act({ op: "gatherResin", key, i });
      if (!p.resinStep) fail("resin · " + p.notice);
      live(100, () => !p.resinStep, "resin");
    }
  }

  // Nothing left in reach. Take the daily relief, buy if the purse allows it,
  // otherwise wait.
  function runOut(k: Material, short: number) {
    at(p.name, { x: 0, y: 65 });
    const relief = recoveryNeeds(w, p)[k as "wood"];
    if (relief) {
      delays.push({ step, item: k, short, relief });
      return act({ op: "fieldRelief" });
    }
    const due = k === "hide"
      ? [...w.boars.map((b) => ({ ...b, due: b.respawn })),
          ...w.prey.filter((a) => a.kind === "deer").map((a) => ({ ...a, due: a.until }))]
          .filter((a) => !a.hp && zones.includes(a.zone) && !isSettled(w, a.zone))
          .map((a) => a.due)
      : k === "treeResin"
        ? w.nodes.flatMap((n, i) => resinPine(w, i) && zones.includes(n.zone)
            ? [Math.max(n.ready, w.resin[i]?.ready ?? 0)] : [])
        : w.nodes.filter((n) => materialOf(n) === k && zones.includes(n.zone) && n.ready)
            .map((n) => n.ready);
    const back = Math.min(...due), returns = Number.isFinite(back);
    const lot = Object.hasOwn(lots, k) ? lots[k as Staple] : undefined;
    const count = lot ? Math.ceil(short / lot.amount) : 0;
    const gold = lot && count * priceFor(p, k as Staple);
    if (gold === undefined && !returns)
      fail(short + " " + k + " short, with no source in reach and none for sale");
    delays.push({
      step, item: k, short,
      ...(returns && { wait: Math.ceil((back - w.t) / dayTicks) }),
      ...(gold !== undefined && { gold }),
    });
    if (gold !== undefined && (p.gold >= gold || !returns)) {
      while (p.gold < gold) sell("wood");
      at("Crossroads", { x: 0, y: 60 });
      for (let i = 0; i < count; i++) act({ op: "fieldImport", key: k });
    } else {
      w.t = Math.max(w.t, back);
      tick(w);
    }
  }
  function sell(k: Staple) {
    want({ [k]: lots[k].amount });
    at("Crossroads", { x: 0, y: 60 });
    const before = p.gold;
    act({ op: "fieldSell", key: k });
    if (p.gold <= before) fail("cannot sell " + k + " · " + p.notice);
  }

  // Bring n of a material into the pack, making it from raw parts if needed.
  function get(k: Material, n: number) {
    for (let tries = 0; p[k] < n; tries++) {
      if (tries > 400) fail("cannot gather " + n + " " + k);
      const short = n - p[k];
      if (p.storage[k]) {
        const take = Math.min(p.storage[k], short);
        p.storage[k] -= take;
        p[k] += take;
      } else if (k === "hide") hunt(short);
      else if (k === "treeResin") resin(short);
      else if (k === "leather") tan();
      else if (isComponent(k)) {
        want(componentRecipes[k].cost);
        at(p.name, { x: 0, y: 65 });
        act({ op: "makeComponent", key: k });
        if (!p.craft) fail(k + " · " + p.notice);
        work(400, () => !p.craft, k);
      } else if (!raws.includes(k)) make(k);
      else {
        // Use bare hands before a tool exists and while it is being mended.
        const usable = nodes(k).filter((a) => {
          const tool = requiredTool(a.kind);
          return !tool || !toolError(p, tool) || (p.equipped[tool] && !mending.has(tool));
        });
        const rank = (a: Node) =>
          4 * zones.indexOf(a.zone) + 2 * Number(!requiredTool(a.kind)) +
          Number(resinPine(w, w.nodes.indexOf(a)));
        if (usable.length) harvest(usable.reduce((a, b) => (rank(b) < rank(a) ? b : a)));
        else runOut(k, short);
      }
    }
  }
  const charge = (cost: Amounts) => {
    for (const [k, n] of entries(cost)) bill[k] = (bill[k] ?? 0) + n;
  };
  // Gather a whole bill, crafted parts first because they use up raw stock.
  function want(cost: Amounts) {
    if (!depth) charge(cost);
    depth++;
    const list = entries(cost).sort(([a], [b]) =>
      Number(raws.includes(a)) - Number(raws.includes(b)));
    for (let i = 0; list.some(([k, n]) => p[k] < n); i++) {
      if (i > 9) fail("supplies keep running out");
      for (const [k, n] of list) get(k, n);
    }
    depth--;
  }

  const mending = new Set<Tool>();
  function keep(tool: Tool) {
    if (!toolError(p, tool)) return;
    const parts = p.toolCondition[tool]?.parts;
    if (!parts) fail(toolError(p, tool));
    if (mending.has(tool)) fail(tool + " is needed to mend itself");
    mending.add(tool);
    depth++;
    for (const { id, hp } of Object.values(parts))
      if (!hp) {
        want({ [id]: 1 });
        act({ op: "serviceTool", key: tool + ":" + id });
        work(80, () => !p.toolCondition[tool]?.service, "fit " + id);
      }
    depth--;
    mending.delete(tool);
    open(toolError(p, tool));
  }
  function assemble(tool: Tool) {
    want(assemblyCost("plantCord", p, tool));
    at(p.name, { x: 0, y: 65 });
    act({ op: "assembleTool", key: tool + ":plantCord" });
    if (!p.craft) fail(p.notice);
    work(400, () => !p.craft, tool);
    act({ op: "equip", key: tool, i: p.bag.findIndex((s) => s?.id === tool) });
    open(toolError(p, tool));
  }
  function tan() {
    want({ hide: 1 });
    const rack = p.buildings.find((b) => b.kind === "rack") ?? fail("no tanning rack");
    at(p.name, rack);
    act({ op: "go", key: "rack", x: rack.x, y: rack.y });
    act({ op: "tan", key: "load", i: rack.uid, x: p.bag.findIndex((s) => s?.id === "hide") });
    w.t += tanTicks;
    act({ op: "tan", key: "collect", i: rack.uid });
    if (rack.batch) fail(p.notice);
  }
  // One batch at a workshop, with wood as the fuel.
  function make(key: string) {
    const r = industryRecipes[key];
    const b = p.buildings.filter((s) => s.kind === r?.kind).sort((x, y) => y.level - x.level)[0];
    if (!b) fail("no workshop for " + key);
    const forge = b.kind === "forge";
    const enter = () => at(p.name + (forge ? "/forge" : ""), b, forge ? b.uid : 0);
    enter();
    open(recipeReason(p, b, key));
    const cost: Amounts = orderCost(p, key);
    if (!depth) charge(cost);
    depth++;
    const fuel = r.heat ? Math.ceil(r.ticks / fuelTicks.wood) + 1 : 0;
    want({ ...cost, ...(fuel && { wood: (cost.wood ?? 0) + fuel }) });
    if (key === "plank" && !b.bronzeSaw) keep("axe");
    depth--;
    enter();
    if (r.heat) act({ op: "industryAuto", key: "wood", x: 1, y: b.uid });
    act({ op: key === "basket" ? "industryWeave" : "industryQueue", key, i: 1, y: b.uid });
    if (!b.industry?.queue.length) fail(key + " · " + p.notice);
    work(r.ticks * 4 + 200, () => !b.industry!.queue.length, key);
    b.finished?.forEach((s, i) => {
      if (s) act({ op: "collectCraft", key: stackKey(s), i, x: -1, y: b.uid });
    });
    if (b.finished?.some(Boolean)) fail("collect " + key + " · " + p.notice);
  }

  function build(kind: Kind, upgrade = false) {
    const i = p.buildings.findIndex((b) => b.kind === kind), old = p.buildings[i];
    open(upgrade ? upgradeReason(p, old) : unlock(p, kind));
    for (const s of stages(kind, upgrade && isWorks(kind) ? old.level : 0)) charge(s.cost);
    at(p.name, { x: 0, y: 65 });
    if (upgrade) act({ op: "upgrade", i });
    else {
      const spots = [];
      for (let y = -240; y <= 240; y += 24)
        for (let x = -480; x <= 480; x += 24) spots.push({ x, y, kind });
      const spot = spots.find((s) => isBuildable(w, p, s, kind) &&
        !w.nodes.some((n) => n.zone === p.name && coversNode(s, n)));
      if (!spot) fail("no room for a " + kind);
      act({ op: "build", key: kind, x: spot.x, y: spot.y });
    }
    const j = p.projects.at(-1);
    if (!j) fail(p.notice);
    depth++;
    while (p.projects.includes(j)) {
      if (supplied(j)) keep("hammer");
      else {
        const due: Amounts = {};
        for (const [k] of entries(stages(kind, j.fromLevel)[j.stage].cost)) due[k] = needed(j, k);
        want(due);
      }
      at(p.name, j);
      act({ op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
    }
    depth--;
  }
  function furnish(kind: Kind, index: number) {
    const b = p.buildings.findLast((s) => s.kind === kind) ?? fail("no " + kind);
    want(furnitureCost(kind, index));
    const count = b.placed?.length ?? 0;
    at(p.name + "/" + kind, { x: 0, y: 100 }, b.uid);
    for (let y = 30; y <= 280; y += 10)
      for (let x = -440; x <= 440; x += 20)
        if (b.placed?.length === count && fits(b, { x, y }, -1))
          act({ op: "furnish", key: index + "-0", x, y });
    if (b.placed?.length === count) fail("furnish " + kind + " · " + p.notice);
  }
  // Every item of the real invitation must be met before the visit counts.
  function invite(key: string) {
    const contact = contacts.find((c) => c.kind === key);
    const spot = contact ?? { ...eastGate, zone: p.name };
    const meal = invitation(p, w.t, key).checks.find((c) => c.label.startsWith("Food"));
    if (meal) want({ food: meal.needed });
    const fee = invitation(p, w.t, key).checks.find((c) => c.picture === "gold")?.needed ?? 0;
    if (p.gold < fee) {
      delays.push({ step, item: "gold", short: fee - p.gold });
      while (p.gold < fee) sell("wood");
    }
    if (!contact) {
      at(p.name, { x: 0, y: 65 });
      live(4000, () => !!visitor(p, w.t), "no visitor at the gate");
    } else if (!canMeet(p, key)) fail("cannot meet " + key);
    open(invitation(p, w.t, key).checks.filter((c) => !c.met)
      .map((c) => c.label + " " + c.current + "/" + c.needed).join(", "));
    open(invitation(p, w.t, key).reason);
    const before = p.residents.length;
    at(spot.zone, spot);
    act(contact ? { op: "recruit", key } : { op: "welcome" });
    ensureResidents(p);
    if (p.residents.length === before) fail(p.notice);
    return p.residents.at(-1)!;
  }
  function assign(job: string, id: number) {
    at(p.name, { x: 0, y: 65 });
    act({ op: "job", key: job, i: id });
    if (p.residents.find((r) => r.id === id)?.job !== job) fail("cannot assign " + job);
  }

  function plant(){
    want({wood:2,flake:2,plantCord:1});
    at(p.name,{x:0,y:65});
    act({op:"field",key:"hoe"});
    const cells=starterPlot(w,p);
    act({op:"field",key:"plan:barley",cells});
    act({op:"field",key:"work",cells});
    live(3000,()=>p.fields.established,"plant four cells");
  }
  function confirmPlot(){
    at(p.name,{x:0,y:65});
    act({op:"field",key:"plan:barley,peas,barley",cells:Object.keys(p.fields.tiles).map(Number)});
  }
  // Run one step, then check that the game itself recorded its quests.
  function run(name: string, quests: QuestId[], play: () => void) {
    step = name;
    bill = {};
    const count = (zone?: string) =>
      Object.fromEntries(raws.map((k) => [k, supply(k, zone)])) as Amounts;
    const home = count(p.name), reach = count();
    play();
    for (const q of quests) if (!(q in p.questHistory)) fail("did not earn " + q);
    const need = rawBill(bill), left = count();
    const only = (a: Amounts) =>
      Object.fromEntries(entries(need).map(([k]) => [k, a[k]])) as Amounts;
    rows.push({ step, quests, need, home: only(home), reach: only(reach), left: only(left), gold: p.gold });
    after?.(rows.at(-1)!, p);
  }
  return { plant,confirmPlot,w, p, zones, rows, delays, fail, open, at, act, live, work, sell, nodes, supply, harvest,
    want, assemble, make, build, furnish, invite, assign, run };
}
// Gathered rather than made. Kept apart from the map, so that a deposit
// which disappears counts as a shortage.
const raws: Material[] = ["wood", "stone", "fiber", "flintStone", "reed", "fern", "food",
  "treeResin", "hide", "copperOre", "tinOre", "ore"];

// What one deposit gives a beginner with starter tools, found by harvesting it.
const measured = new Map<string, number>();
export function yieldOf(n: Node): number {
  const key = [n.kind, handYield(n.kind) ? "" : n.zone, n.level].join();
  let got = measured.get(key);
  if (got === undefined) {
    const { w, p, harvest } = walker(freshWorld());
    withTools(p, toolSlots);
    const twin = w.nodes.find((a) => a.zone === n.zone)!;
    harvest(Object.assign(twin, { kind: n.kind, level: n.level }));
    measured.set(key, (got = p[materialOf(n)]));
  }
  return got;
}

// `after` sees the player at the end of each step.
export function mainProgression(choice = thrifty, w = freshWorld(), after?: After) {
  const g = walker(w, after), { p, run } = g;
  const shop = industryRecipes[choice.first].kind as "haft" | "leatherworks";
  const first = (kind: string) => w.nodes.find((n) => n.zone === p.name && n.kind === kind)!;

  run("axe", ["gather_axe", "craft_axe", "equip_axe"], () => g.assemble("axe"));
  run("pickaxe", ["tree", "craft_pickaxe", "equip_pickaxe"], () => {
    g.harvest(first("tree"));
    g.assemble("pickaxe");
  });
  run("hammer", ["rock", "craft_hammer", "equip_hammer"], () => {
    g.harvest(first("rock"));
    g.assemble("hammer");
  });
  run("rack", ["rack"], () => g.build("rack"));
  run("spear", ["craft_spear", "equip_spear"], () => g.assemble("spear"));
  run("first tent", ["hunt", "hides", "leather", "tent"], () => g.build("tent"));
  run("Fern", ["bedroll", "fern", "job", "forage"], () => {
    g.furnish("tent", 0);
    g.assign("food", g.invite("settler").id);
    g.live(6000, () => "forage" in p.questHistory, "first food delivery");
  });
  run("weaver and basket", ["weaver", "basketCraft", "basketGift"], () => {
    g.build("weaver");
    g.make("basket");
    const fern = p.residents[0];
    g.at(p.name, fern);
    g.act({ op: "giveBasket", i: fern.id });
  });
  run("second tent", ["secondHome"], () => g.build("tent"));
  run("Reed", ["explore", "reed", "patrol"], () => {
    const reed = contacts.find((c) => c.kind === "reed")!;
    g.at(reed.zone, reed);
    g.act({ op: "go", key: "meetreed", x: reed.x, y: reed.y });
    g.live(5, () => "explore" in p.questHistory, "meet Reed");
    g.assign("guard", g.invite("reed").id);
    g.live(6000, () => "patrol" in p.questHistory, "first patrol");
  });
  run("bench", ["bench"], () => g.build("bench"));
  run("gear workshop", ["firstShop"], () => g.build(shop));
  run("first gear", ["firstGear"], () => g.make(choice.first));
  run("furnace", ["furnace"], () => g.build("furnace"));
  run("copper", ["copperFind", "firstCopper"], () => g.want({ copper: 1 }));
  run("copper workshop", [], () => g.build(shop, true));
  run("copper gear", ["copperGear"], () => g.make(choice.copper));
  run("alloy furnace", [], () => g.build("furnace", true));
  run("tin", ["firstTin"], () => g.want({ tin: 1 }));
  run("bronze", ["firstBronze"], () => g.want({ bronze: 1 }));
  run("bronze workshop", [], () => g.build(shop, true));
  run("bronze gear", ["bronzeGear"], () => g.make(choice.bronze));

  run("Moss", ["rescue", "moss"], () => {
    // The fight itself is assumed won.
    if (!rescueUnlocked(p)) g.fail("rescue locked");
    p.rescue.phase = "saved";
    rescueVictory(w, p);
    g.furnish("tent", 0);
    g.open(mossReason(p));
    g.at(p.name, mossCamp);
    g.act({ op: "go", key: "moss", ...mossCamp });
    g.live(5, () => p.interaction === "moss", "meet Moss");
    g.act({ op: "inviteMoss" });
  });
  run("arrows", ["arrowCraft", "arrowDelivery"], () => {
    g.make("arrow");
    const tent = p.buildings.find((b) => b.kind === "tent")!;
    const pouch = tent.placed!.findIndex((f) => f.index === 1);
    g.at(p.name + "/tent", tent.placed![pouch], tent.uid);
    openContainer(w, p, tent.uid!, pouch);
    g.act({ op: "store", key: "arrow", i: p.bag.findIndex((s) => s?.id === "arrow"), x: -1, y: 10 });
  });
  run("third tent", [], () => g.build("tent"));
  run("fletcher", ["fletcher"], () => {
    g.assign("fletcher", g.invite("settler").id);
    g.live(5, () => "fletcher" in p.questHistory, "train a fletcher");
  });
  run("storehouse", ["storehouse"], () => g.build("storehouse"));
  run("farm", ["farm"], () => g.plant());
  run("cottage", ["house", "bed"], () => {
    g.build("house");
    g.furnish("house", 0);
  });
  run("Pip", ["pip", "produce", "farmer"], () => {
    g.invite("farm");
    g.confirmPlot();
    g.at(p.name, { x: 0, y: 65 });
    g.act({ op: "assign", key: "farm" });
  });
  run("Ember", ["hearth", "ember"], () => {
    g.furnish("house", 0);
    g.furnish("house", 1);
    g.invite("forge");
  });
  run("forge", ["forge", "smith"], () => {
    g.build("forge");
    g.at(p.name, { x: 0, y: 65 });
    g.act({ op: "assign", key: "forge" });
  });
  run("Ember blade", ["visit", "ore", "blade"], () => {
    const b = p.buildings.find((s) => s.kind === "forge")!;
    const talk = () => {
      g.at(p.name + "/forge", hostSpot, b.uid);
      g.live(6000, () => hostActive(p, "forge"), "Ember at the forge");
      g.act({ op: "quest" });
    };
    talk();
    g.want({ ore: 4 });
    g.build("kiln");
    g.build("furnace", true);
    g.want({ ironBar: 2 });
    talk();
  });
  return { rows: g.rows, delays: g.delays, days: w.t / dayTicks, w, p };
}
