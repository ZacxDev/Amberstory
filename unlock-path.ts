// Works back from anything the player wants to everything still in the way:
// ingredients, tools, workshops, quests and people. The first step on the list
// can always be done now. Reads the world and never changes it.
import { catalog, type Tool } from "./equipment.ts";
import { assemblyCost, toolNames, type Cord } from "./axe-model.ts";
import { kitRecipes, type KitId } from "./armory.ts";
import { carriedWheels } from "./cart.ts";
import { chapterFor } from "./chapters.ts";
import { furnitureCost, needed, stages, type Cost } from "./construction.ts";
import { awaitingPickup } from "./craft-site.ts";
import { activities, destination, type Goal } from "./field-book.ts";
import { goods, provinces, type Good } from "./field-data.ts";
import { explored } from "./fog.ts";
import { nextExit, region, regions, valley, type Region } from "./geography.ts";
import { fuelTicks, industryRecipes, manualOnly, needsCraftHammer } from "./industry.ts";
import { isMaterial, materialName, owned, type Material } from "./inventory.ts";
import { bronzeSawGoal, looseDirection, metalGoal, objective, practiceGoal, questTargets, woodworkingGoal, type QuestHint } from "./journal.ts";
import { resinAvailable } from "./pine-resin.ts";
import { buildQuests, prize, questIds, quests, type QuestId } from "./quest-rewards.ts";
import { acquisition, inputsFor, inspectRecipe, labels, makeBook, stationFor, type Entry } from "./recipe-book.ts";
import { invitation, metContact } from "./recruitment.ts";
import { hasBuilder, homeOptions, supportsHome, workerJobs } from "./residents.ts";
import { contacts, furnishings } from "./rooms.ts";
import { handYield, nodeYield, toolError } from "./tools.ts";
import { catalogGates, cobbleGate, contactRules, jobGates, kitGates, met, planGates, questRules, roomGates, sawGate, serviceGates, tierGates, workplaces, type Gate, type Need } from "./unlock-rules.ts";
import { equippedMelee } from "./weapons.ts";
import { isWorks, works } from "./works.ts";
import { plankYield } from "./woodworking.ts";
import { covered, plans, type Kind, type Player, type World } from "./world.ts";

let shared: ReturnType<typeof makeBook> | undefined;
export const recipeBook = () => (shared ??= makeBook());

export type Step = {
  id: string;
  label: string;
  entry?: Entry; // Opens in the catalog's own place.
  quest?: QuestId;
  person?: string;
  zone?: Region;
  amount: number;
  gather: Material[]; // Loose supplies to pick up on the way.
  open?: string; // The menu that holds the action.
  guide: (w: World) => Goal;
};

// Everything a player can pick as a goal. Catalog entries keep their own IDs.
const people: Record<string, QuestId> = { fern: "fern", reed: "reed", moss: "moss" };
const nameOf = (key: string) => contacts.find((c) => c.kind === key)?.name ?? key[0].toUpperCase() + key.slice(1);
export function targetName(id: string): string | undefined {
  const entry = recipeBook().byId.get(id);
  if (entry) return entry.name;
  const at = id.indexOf("-"), kind = id.slice(0, at), key = id.slice(at + 1);
  if (kind === "job" && key !== "idle" && Object.hasOwn(workerJobs, key)) return workerJobs[key as keyof typeof workerJobs];
  if (kind === "kit" && Object.hasOwn(kitRecipes, key)) return kitRecipes[key as KitId].name;
  if (kind === "quest" && Object.hasOwn(quests, key)) return prize(key as QuestId).title;
  if (kind === "person" && (Object.hasOwn(people, key) || Object.hasOwn(contactRules, key))) return nameOf(key);
}
export const targets = () => [
  ...recipeBook().rows.map((r) => r.id),
  ...Object.keys(workerJobs).filter((k) => k !== "idle").map((k) => "job-" + k),
  ...Object.keys(kitRecipes).map((k) => "kit-" + k),
  ...[...new Set([...Object.keys(people), ...Object.keys(contactRules)])].map((k) => "person-" + k),
  ...questIds.map((k) => "quest-" + k),
];
// Learned, hired or finished. Something that can be made again is never done.
export function reached(p: Player, id: string) {
  const [kind, key] = [id.slice(0, id.indexOf("-")), id.slice(id.indexOf("-") + 1)];
  if (kind === "quest") return Object.hasOwn(p.questHistory, key);
  if (kind === "person" && Object.hasOwn(people, key) && Object.hasOwn(p.questHistory, people[key])) return true;
  if (kind === "person") return met(p, { person: key, ...(contactRules[key] && key !== "reed" && { working: true }) });
  if (kind === "job") return p.residents.some((r) => r.job === key || !!r.priorities?.some((j) => j === key));
  return false;
}

const builds = (id: QuestId) => (Object.keys(buildQuests) as Kind[]).filter((k) => buildQuests[k] === id);
// Lessons the player has moved beyond without being credited, as in some older
// saves. The opening ones close once the next tool is made.
export function passed(p: Player, id: QuestId) {
  const tool = /^(gather|craft|equip)_(axe|pickaxe|hammer|spear)$/.exec(id)?.[2] as Tool | undefined;
  return tool ? !toolError(p, tool)
    : id === "tree" ? !!p.crafted.pickaxe
    : id === "rock" ? !!p.crafted.hammer
    : id === "clear" ? met(p, { built: "rack" })
    : id === "hunt" || id === "hides" || id === "leather" ? met(p, { built: "tent" })
    : id==="farm"?p.fields.established : builds(id).some((k) => met(p, { built: k }));
}

const animals: Record<string, ("boar" | "deer" | "bird" | "rabbit")[]> = {
  hide: ["boar", "deer"], rawSinew: ["boar", "deer"], rawMeat: ["boar", "deer", "rabbit"],
  bone: ["boar", "deer"], antler: ["deer"], flightFeather: ["bird"],
};
const ores = ["ore", "copperOre", "tinOre"];
const directed = (goal: Partial<Goal> & Pick<Goal, "title" | "tip">): Goal => ({
  detail: goal.tip, picture: "fieldbook", action: "", steps: [], hint: undefined,
  gather: [], plan: undefined, tool: undefined, reward: undefined, ...goal,
});

// Regions that hold something, nearest first. The player's own town comes as "town".
function regionsWith(w: World, p: Player, k: string): Region[] {
  const here = (zone: string) => zone === p.name || regions.some((r) => r !== "town" && r === zone);
  const zones = new Set<string>();
  if (Object.hasOwn(goods, k)) {
    for (const z of regions) if (provinces[z].goods.includes(k as Good)) zones.add(z === "town" ? p.name : z);
  } else if (animals[k]) {
    if (animals[k].includes("boar")) for (const b of w.boars) if (b.hp > 0) zones.add(b.zone);
    for (const a of w.prey) if (a.hp > 0 && (animals[k] as string[]).includes(a.kind) && (k !== "antler" || a.buck)) zones.add(a.zone);
    if (k === "flightFeather") for (const z of ["Outskirts", "Deepwood", "Crossroads"]) zones.add(z);
  } else
    w.nodes.forEach((n, i) => {
      // Nobody with a working tool is shown the branches and pebbles.
      if (handYield(n.kind) && (k === "wood" || k === "stone") && !toolError(p, k === "wood" ? "axe" : "pickaxe")) return;
      if (k === "treeResin" ? resinAvailable(w, i) : !n.ready && nodeYield(n.kind) === k && !covered(w, n)) zones.add(n.zone);
    });
  for (const d of w.drops) if (d.kind === k && (d.owner === undefined || d.owner === p.id)) zones.add(d.zone);
  const away = (zone: string) => {
    let from = p.zone, n = 0;
    for (const to = zone === p.name ? "town" : zone; region(from) !== to && n < 9; n++) from = nextExit(from, to, w) === "Home" ? "town" : nextExit(region(from), to, w);
    return n;
  };
  return [...zones].filter(here).sort((a, b) => away(a) - away(b)).map((z) => (z === p.name ? "town" : (z as Region)));
}

// Point along the trail when the work is somewhere else.
export function travel(w: World, p: Player, goal: Goal, to: Region): Goal {
  const there = to === "town" ? p.zone.split("/")[0] === p.name : p.zone === to;
  if (there) return goal;
  const hint = nextExit(p.zone, to, w) as QuestHint;
  const first = hint === "Outside" ? "the exit" : valley[region(hint)].name;
  const tip = to === "town" ? "Follow the marked trail home."
    : first === valley[to].name ? "Follow the path to " + first + "."
    : "Follow " + first + " toward " + valley[to].name + ".";
  return { ...goal, hint, tip: tip + (goal.tip ? " " + goal.tip : ""), gather: [], plan: undefined, action: goal.action === "guideRecipe" ? goal.action : "map" };
}

function supplies(w: World, p: Player, title: string, gather: Material[]): Goal {
  const [k] = gather;
  const names = gather.map((g) => materialName(g).toLowerCase()).join(" and ");
  const base = directed({ title, tip: "Gather " + names + ". " + (acquisition[k] ?? ""), action: "guideRecipe", gather });
  if (questTargets(w, p, gather).size) return base;
  if (k === "flintStone" || k === "fiber") {
    const find = looseDirection(w, p, k);
    return { ...base, ...find, hint: find.hint, action: find.hint || find.gather.length ? base.action : "map" };
  }
  const to = regionsWith(w, p, k)[0], here = to && region(p.zone) === to && !p.zone.includes("/");
  // Check the tool before routing to another region. Otherwise a worn
  // pickaxe can send the player back and forth between stone and grass.
  const tool = k === "wood" ? "axe" : k === "stone" ? "pickaxe" : undefined;
  if (to && tool && toolError(p, tool)) {
    const mend = objective(p, w.t, w.drops, w, { tool }), rest = mend.gather.filter((g) => g !== k);
    if (!mend.gather.length || questTargets(w, p, mend.gather, true).size) return mend;
    if (rest.length) return { ...supplies(w, p, mend.title, rest), tool };
    // The pick cannot mine its own replacement head. Stay with the
    // repair action instead of pointing to a deposit that requires it.
    return {...mend, tool, gather:[], action:"inventory", hint:"inventory", tip:"Repair the "+tool+" first. Use loose material, a spare or supplies from the market."};
  }
  return here ? base : to ? travel(w, p, base, to)
    : { ...base, tip: materialName(k) + " is growing back. Check the world map for another source.", action: "map" };
}

// Directions for a quest come from the journal, whichever part of it has them.
export function questLine(w: World, p: Player, id: QuestId): Goal | undefined {
  const { line } = questRules[id];
  const own = { settlement: () => objective(p, w.t, w.drops, w, "settlement"), metals: () => metalGoal(p),
    practice: () => practiceGoal(p), woodworking: () => woodworkingGoal(p), "bronze-saw": () => bronzeSawGoal(p) };
  if (Object.hasOwn(own, line)) return own[line as keyof typeof own]();
  const list = activities(p, w.t, objective(p, w.t, w.drops, w), w);
  const goal = list.find((a) => a.key === line || (id === "flint" && a.key === "invite-flint"))?.goal;
  return goal && travel(w, p, goal, line === "wagon" ? list.find((a) => a.key === line)!.zone : destination(goal));
}
function invite(w: World, p: Player, key: string): Goal {
  const { food, zone } = contactRules[key], name = nameOf(key), short = food - p.food;
  const missing = invitation(p, w.t, key).checks.filter((c) => !c.met).map((c) => `${c.label} ${c.current}/${c.needed}`);
  const goal = directed({ title: "Invite " + name, hint: ("meet" + key) as QuestHint, action: "map",
    tip: missing.length ? "Bring what " + name + " needs. " + missing.join(", ") + "." : "Talk to " + name + "." });
  if (short > 0 && p.storage.food < short) return { ...supplies(w, p, goal.title, ["food"]), tip: `Gather ${short} food for ${name}.` };
  if (short > 0) return travel(w, p, { ...goal, tip: `Take ${short} food from storage for ${name}.`, hint: "storage", action: "townPage:storage" }, "town");
  return travel(w, p, goal, zone as Region);
}
const assign = (w: World, p: Player, key: string) =>
  travel(w, p, directed({ title: "Assign " + nameOf(key), tip: "Open Town and assign " + nameOf(key) + " to work.", action: "town" }), "town");
// Specialists can come earlier than the journal suggests them. Until it does,
// these say what to do.
const early: Partial<Record<QuestId, (w: World, p: Player) => Goal>> = {
  pip: (w, p) => invite(w, p, "farm"),
  ember: (w, p) => invite(w, p, "forge"),
  farm: (w,p)=>travel(w,p,directed({title:prize("farm").title,tip:"Build → Fields · Make a hand hoe, plan and plant four cells.",action:"fields"}),"town"),
  produce: (w,p)=>travel(w,p,directed({title:prize("produce").title,tip:"Select the planted cells and confirm a crop plan for Pip.",action:"fields"}),"town"),
  farmer: (w, p) => assign(w, p, "farm"),
  smith: (w, p) => assign(w, p, "forge"),
  harvest: (w, p) => travel(w, p, directed({ title: prize("harvest").title, tip: "Watch Pip carry the first harvest to storage.", action: "town" }), "town"),
};
function questGuide(id: QuestId) {
  return (w: World, p: Player): Goal => {
    const goal = questLine(w, p, id);
    if (early[id] && goal?.reward !== id) return early[id](w, p);
    if (!goal) return directed({ title: prize(id).title, tip: chapterFor(id).steps[id]!, action: "questlog" });
    if (goal.gather.length && !goal.hint && !goal.plan && !p.zone.includes("/")) {
      if (questTargets(w, p, goal.gather).size) return goal; // Right here, wherever the journal expected it.
      const { hint, tip, action, gather } = supplies(w, p, goal.title, goal.gather);
      return { ...goal, hint, tip, action, gather };
    }
    return questRules[id].line === "settlement" || questRules[id].line === "metals"
      ? travel(w, p, goal, destination(goal)) : goal;
  };
}

type Ledger = Map<string, number>;
class Planner {
  steps: Step[] = [];
  stock: Ledger = new Map();
  done = new Set<string>();
  active = new Set<string>();
  readonly p: Player;
  readonly cord?: Cord;
  constructor(p: Player, cord?: Cord) { this.p = p; this.cord = cord; }

  // Town storage counts from anywhere, so a trip never asks for what is at home.
  left(k: string) {
    const { p, stock } = this;
    if (!stock.has(k)) {
      stock.set(k, k === "wheel" ? carriedWheels(p)
        : isMaterial(k) ? owned(p, k)
        : (p.field.pouch[k as Good] ?? 0) + (p.field.store[k as Good] ?? 0));
    }
    return stock.get(k)!;
  }
  reserve(k: string, n: number) {
    const use = Math.min(this.left(k), n);
    this.stock.set(k, this.left(k) - use);
    return n - use;
  }
  credit(k: string, n: number) { this.stock.set(k, this.left(k) + n); }
  add(step: Omit<Step, "amount" | "gather"> & Partial<Step>) {
    const old = this.steps.find((s) => s.id === step.id);
    if (!old) return void this.steps.push({ amount: 1, gather: [], ...step });
    old.amount += step.amount ?? 1;
    old.gather = [...new Set([...old.gather, ...(step.gather ?? [])])];
  }
  once(id: string) { return !this.done.has(id) && !!this.done.add(id); }

  // Several ways to the same thing. Take the one with the least left to do.
  shortest(options: (() => void)[]) {
    if (options.length < 2) return options[0]?.();
    const save = () => ({ steps: this.steps.map((s) => ({ ...s })), stock: new Map(this.stock), done: new Set(this.done) });
    const before = save();
    let best: ReturnType<typeof save> | undefined;
    for (const option of options) {
      Object.assign(this, { steps: before.steps.map((s) => ({ ...s })), stock: new Map(before.stock), done: new Set(before.done) });
      option();
      if (!best || this.steps.length < best.steps.length) best = save();
    }
    Object.assign(this, best);
  }

  gates(list: readonly Gate[] = []) { for (const g of list) this.need(g.need); }
  need(need: Need): void {
    const { p } = this;
    if (met(p, need)) return;
    if ("quest" in need) return this.quest(need.quest);
    if ("built" in need) return this.built(need.built, need.tier);
    if ("person" in need) return this.person(need.person, need.working);
    if ("made" in need) return this.tool(need.made);
    if ("delivery" in need) return this.quest("harvest");
    if ("beds" in need) return this.quest("bedroll");
    if ("openBed" in need) return this.bed();
    if ("furniture" in need) return this.furnish(need.furniture);
    if ("all" in need) return need.all.forEach((n) => this.need(n));
    if ("any" in need)
      return this.shortest(need.any.filter((n) => !("flag" in n) && !("wall" in n)).map((n) => () => this.need(n)));
    if ("home" in need)
      return this.add({ id: "home-" + need.home, label: "Bring " + nameOf(need.home) + " home", person: need.home,
        guide: () => directed({ title: "Bring " + nameOf(need.home) + " home", tip: "End the expedition from Town.", action: "town" }) });
    if ("pattern" in need) {
      const label = "Find the " + (catalog[need.pattern as keyof typeof catalog]?.name ?? need.pattern) + " pattern";
      return this.add({ id: "pattern-" + need.pattern, label, guide: (w) => {
        const goal = directed({ title: label, tip: "Open chests and defeat enemies beyond your clearing. Patterns turn up in their treasure.", action: "map" });
        return region(p.zone) === "town" ? travel(w, p, goal, "Outskirts") : goal;
      } });
    }
    if ("townLevel" in need) {
      const label = "Reach town level " + need.townLevel;
      return this.add({ id: "town-" + need.townLevel, label,
        guide: () => directed({ title: label, tip: "Deliveries, workshops and new neighbors all raise the town level. See Town for progress.", action: "town" }) });
    }
    if ("residents" in need) {
      this.quest("fletcher");
      this.need({ openBed: true });
      const label = "House " + need.residents + " residents";
      return this.add({ id: "residents-" + need.residents, label,
        guide: () => directed({ title: label, tip: "Welcome the next settler at the east gate.", hint: "settler", action: "town" }) });
    }
    if ("lamp" in need)
      return this.make(recipeBook().byId.get("lighting-campfire")!, 1);
  }

  quest(id: QuestId): void {
    const { p } = this;
    if (Object.hasOwn(p.questHistory, id) || !this.once("quest-" + id)) return;
    if (passed(p, id)) return;
    const kinds = builds(id);
    if (kinds.length && id!=="farm") return this.shortest(kinds.map((k) => () => this.built(k)));
    const rule = questRules[id];
    for (const need of rule.needs) this.need(need);
    // Someone may have taken the bed. Ember wants a free one beside a hearth.
    const homes = id === "ember" ? homeOptions(p).filter((h) => h.free > 0) : [];
    if (id === "ember" && !homes.some((h) => supportsHome("forge", h)))
      this.furnish(homes.some((h) => h.cottage) ? "house-1" : "house-0", true);
    const tool = /^(gather|craft|equip)_(axe|pickaxe|hammer|spear)$/.exec(id)?.[2];
    if (tool) return this.tool(tool as Tool, false, true);
    if (id === "secondHome") return this.bed();
    if (id === "bed" || id === "hearth") return this.furnish(id === "bed" ? "house-0" : "house-1", true);
    const gather = this.inputs(id==="farm"&&!p.fields.hoe?{wood:2,flake:2,plantCord:1}:rule.cost ?? {});
    this.add({ id: "quest-" + id, label: prize(id).title, quest: id, gather, guide: (w) =>
      // The field lesson only talks about planting, so ask for the hoe's wood first.
      id === "farm" && gather.length ? supplies(w, p, "Gather wood for a hand hoe", gather) : questGuide(id)(w, p) });
  }

  person(key: string, working?: boolean): void {
    const { p } = this;
    if (Object.hasOwn(people, key)) return this.quest(people[key]);
    if (key === "fletcher") {
      this.quest("moss");
      this.quest("arrowDelivery");
      this.need({ openBed: true });
      return this.add({ id: "person-fletcher", label: "Welcome the next settler", person: "fletcher",
        guide: (w) => owned(p,"food") < 10
          ? supplies(w, p, "Gather food for the next settler", ["food"])
          : questGuide("fletcher")(w, p) });
    }
    if (!this.once("person-" + key)) return;
    const rule = contactRules[key], name = nameOf(key);
    if (!met(p, { person: key })) {
      if (rule.quest) this.quest(rule.quest);
      else {
        this.need(rule.meet);
        rule.needs.forEach((n) => this.need(n));
        if (!homeOptions(p).some((h) => h.free > 0 && supportsHome(key, h))) {
          this.built("house");
          this.furnish("house-0", true);
        }
        this.add({ id: "person-" + key, label: "Invite " + name, person: key, zone: rule.zone as Region, guide: (w) => invite(w, p, key) });
      }
    }
    if (!working || met(p, { person: key, working: true })) return;
    if (key === "forge") { this.built("forge"); return this.quest("smith"); }
    if (key === "farm") return this.quest("farmer");
    if (key === "flint") this.need({ any: (Object.keys(works) as Kind[]).map((k) => ({ built: k })) });
    else this.built(key as Kind);
    this.add({ id: "assign-" + key, label: "Assign " + name, person: key, guide: (w) => assign(w, p, key) });
  }

  // Any weapon will do for a hunt, but only a spear teaches the spear lessons.
  tool(id: Tool, alone = false, lesson = false): void {
    const { p } = this;
    if (id === "spear" && !lesson ? equippedMelee(p) : !toolError(p, id)) return;
    if (!this.once("tool-" + id)) return;
    // The first tools follow the opening lessons, which can only be earned in order.
    if (!p.crafted[id] && !alone) questRules[`craft_${id}`].needs.forEach((n) => this.need(n));
    if (id === "spear") this.tool("axe"); // Its glue comes from a standing pine.
    this.add({ id: "tool-" + id, label: (p.equipped[id] ? "Repair your " : p.crafted[id] ? "Equip your " : "Craft your ") + id,
      entry: recipeBook().byId.get("hand-" + id), guide: (w) => {
        const goal = objective(p, w.t, w.drops, w, { tool: id });
        return goal.gather.length && !questTargets(w, p, goal.gather, true).size
          ? { ...supplies(w, p, goal.title, goal.gather), steps: goal.steps } : travel(w, p, goal, goal.action === "home" ? "town" : region(p.zone));
      } });
  }

  // Splits a bill into what is made or fetched first and what lies around.
  inputs(cost: Cost | Record<string, number>, n = 1): Material[] {
    const loose = new Set<Material>();
    // Crafted parts come first, because they use up raw stock.
    const list = Object.entries(cost).filter(([, a]) => a)
      .sort(([a], [b]) => Number(!!acquisition[a]) - Number(!!acquisition[b]));
    for (const [k, amount] of list) for (const m of this.item(k, amount! * n)) loose.add(m);
    return [...loose];
  }
  item(k: string, wanted: number): Material[] {
    const { p } = this, book = recipeBook();
    let n = this.reserve(k, wanted);
    if (!n) return [];
    const makers = (book.makes.get(k) ?? []).filter((r) => !this.active.has(r.id));
    // Finished trays, racks and batches under way.
    const tray = awaitingPickup(p, k as Material);
    if (tray && this.once("collect-" + k)) {
      const entry = makers.find((r) => r.site === tray.kind);
      this.credit(k, tray.finished!.reduce((sum, s) => sum + (s?.id === k ? s.amount : 0), 0));
      this.add({ id: "collect-" + k, label: "Collect " + labels[k].toLowerCase(), entry, guide: (w) =>
        this.home(w, { title: "Collect " + labels[k].toLowerCase(), tip: `Collect ${labels[k].toLowerCase()} from the ${plans[tray.kind as Kind][0]}.`, hint: tray.kind as QuestHint }) });
      n = this.reserve(k, n);
    }
    const busy = p.buildings.find((b) => (b.industry?.queue[0]?.elapsed && industryRecipes[b.industry.queue[0].key].id === k) ||
      [b.batch,b.secondBatch].some(batch=>batch && (batch.sinew ? "driedSinew" : "leather") === k));
    if (n && busy && this.once("wait-" + k)) {
      const order = busy.industry?.queue[0];
      this.credit(k, order ? industryRecipes[order.key].amount : 1);
      this.add({ id: "wait-" + k, label: "Finish the " + labels[k].toLowerCase(), entry: makers.find((r) => r.site === busy.kind), guide: (w) =>
        this.home(w, { title: "Finish the " + labels[k].toLowerCase(), hint: busy.kind as QuestHint,
          tip: busy.industry?.paused ? `Resume work at the ${plans[busy.kind as Kind][0]}.` : `Collect it from the ${plans[busy.kind as Kind][0]} when it is ready.` }) });
      n = this.reserve(k, n);
    }
    if (!n) return [];
    if (acquisition[k]) {
      if (k === "treeResin") this.tool("axe");
      if (ores.includes(k)) this.tool("pickaxe");
      if (animals[k]) this.tool("spear");
      if (!ores.includes(k) && !animals[k] && isMaterial(k)) return [k];
      const label = "Bring " + n + " " + labels[k].toLowerCase(), short = n;
      const zone = ores.includes(k) ? (k === "ore" ? "Deepwood" : "Willowfen")
        : Object.hasOwn(goods, k) ? regions.find((z) => provinces[z].goods.includes(k as Good)) : undefined;
      const old = this.steps.find((s) => s.id === "find-" + k);
      this.add({ id: "find-" + k, label, zone, amount: n, guide: (w) => this.findSupply(w, k, old?.amount ?? short) });
      const step = this.steps.find((s) => s.id === "find-" + k)!;
      step.label = "Bring " + step.amount + " " + labels[k].toLowerCase();
      step.guide = (w) => this.findSupply(w, k, step.amount);
      return [];
    }
    this.shortest(makers.map((r) => () => {
      const made = r.key === "plank" ? plankYield(stationFor(p, r) ?? p.buildings[0] ?? { bronzeSaw: false }) : r.amount;
      const batches = Math.ceil(n / made);
      this.make(r, batches);
      this.credit(k, batches * made);
      this.reserve(k, n);
    }));
    return [];
  }
  home(w: World, goal: Partial<Goal> & Pick<Goal, "title" | "tip">) {
    return travel(w, this.p, directed({ action: "guideRecipe", ...goal }), "town");
  }
  findSupply(w: World, k: string, n: number): Goal {
    const { p } = this, title = "Bring " + n + " " + labels[k].toLowerCase();
    const zones = regionsWith(w, p, k), here = zones.includes(region(p.zone)) && !p.zone.includes("/");
    const goal = directed({ title, tip: acquisition[k], action: "guideRecipe" });
    if (isMaterial(k) && questTargets(w, p, [k]).size) return { ...goal, gather: [k] };
    if (here) return animals[k] ? { ...goal, hint: "hunt" } : { ...goal, action: "nature" };
    return zones.length ? travel(w, p, goal, zones[0]) : { ...goal, tip: goal.tip + " None is left nearby, so return later.", action: "map" };
  }

  built(kind: Kind, tier = 1, another = false): void {
    const { p } = this;
    const entry = recipeBook().byId.get("plan-" + kind)!;
    const top = Math.max(0, ...p.buildings.filter((b) => b.kind === kind).map((b) => b.level));
    const project = p.projects.find((j) => j.kind === kind);
    // A builder in town can finish a site without the player's hammer.
    const hammer = () => { if (!hasBuilder(p)) this.tool("hammer"); };
    const remaining = () => {
      const cost: Record<string, number> = {};
      const list = stages(kind, project!.fromLevel);
      for (let i = project!.stage; i < list.length; i++)
        for (const [k, n] of Object.entries(list[i].cost))
          cost[k] = (cost[k] ?? 0) + (i === project!.stage ? Math.max(0, needed(project!, k as Material)) : n);
      return cost;
    };
    const total = (level: number) => {
      const cost: Record<string, number> = {};
      for (const s of stages(kind, isWorks(kind) ? level : 0))
        for (const [k, n] of Object.entries(s.cost)) cost[k] = (cost[k] ?? 0) + n;
      return cost;
    };
    if ((!top || another) && this.once("build-" + kind)) {
      const started = project && !project.upgrade;
      if (!started) this.gates(planGates[kind]);
      hammer();
      const gather = this.inputs(started ? remaining() : total(0));
      const name = plans[kind][0], label = "Build " + article(name);
      this.add({ id: "build-" + kind, label, entry, quest: undefined, gather, guide: (w) => {
        const goal = objective(p, w.t, w.drops, w, { build: kind });
        if (gather.length && (goal.action === "home" || goal.hint?.startsWith("work-"))) return supplies(w, p, label, gather);
        if (goal.gather.length && !goal.hint && !questTargets(w, p, goal.gather).size)
          return { ...supplies(w, p, goal.title, goal.gather), steps: goal.steps };
        return travel(w, p, goal, goal.action === "home" ? "town" : destination(goal));
      } });
    }
    for (let level = Math.max(1, top) + 1; level <= tier; level++) {
      if (!this.once(`tier-${kind}-${level}`)) continue;
      const started = project?.upgrade && level === top + 1;
      this.gates(tierGates[kind]?.[level]);
      hammer();
      const gather = this.inputs(started ? remaining() : total(level - 1));
      const name = isWorks(kind) ? works[kind][level - 1]! : plans[kind][0] + " Tier " + level;
      const label = "Upgrade to " + article(name);
      this.add({ id: `tier-${kind}-${level}`, label, gather, open: "visit:" + kind, guide: (w) =>
        this.stage(w, label, gather, started
          ? { hint: `work-${project!.uid}`, tip: "Deliver supplies to the marked site, then hammer it or assign a builder." }
          : { hint: kind as QuestHint, tip: `Use the upgrade arrow at the ${plans[kind][0]} to raise it to Tier ${level}.` }) });
    }
  }
  // Loose supplies first, then the action itself.
  stage(w: World, title: string, gather: Material[], goal: Partial<Goal> & { tip: string }) {
    const { p } = this;
    const steps = gather.map((k) => ({ label: materialName(k), current: 0, total: 1 }));
    return gather.length ? supplies(w, p, title, gather) : this.home(w, { title, steps, ...goal });
  }

  bed(): void {
    const { p } = this;
    if (!this.once("bed")) return;
    // The player keeps the first bedroll in the first tent.
    if (!met(p, { built: "tent" }) && !met(p, { built: "house" })) return this.quest("bedroll");
    const tent = p.buildings.find((b) => b.kind === "tent" && b.placed && b.placed.filter((f) => f.index === 0).length < 2);
    if (tent) return this.furnish("tent-0", true);
    this.built("tent", 1, true);
  }
  furnish(id: string, another = false): void {
    const { p } = this;
    const [kind, at] = id.split("-") as [Kind, string], index = Number(at);
    if ((!another && met(p, { furniture: id })) || !this.once("furnish-" + id)) return;
    if (id === "farm-2" && !Object.hasOwn(p.questHistory, "produce")) return this.quest("produce");
    this.built(kind);
    this.gates(roomGates[id]);
    const entry = recipeBook().byId.get("room-" + id), name = furnishings[kind][index];
    const gather = this.inputs(furnitureCost(kind, index)), label = "Place a " + name.toLowerCase();
    const quest = id === "tent-0" && !p.workers ? "bedroll" as const : undefined;
    this.add({ id: "furnish-" + id, label, entry, quest, gather, guide: (w) => {
      if (quest) return questGuide(quest)(w, p);
      const inside = p.zone === p.name + "/" + kind;
      return this.stage(w, label, gather, { tip: `Enter the ${plans[kind][0].toLowerCase()}, open Furnish and place it.`,
        hint: inside ? undefined : (kind === "tent" ? "tent" : undefined), action: inside ? "build" : "guideRecipe" });
    } });
  }

  make(r: Entry, batches: number): void {
    const { p } = this;
    if (this.active.has(r.id)) return;
    if (r.family === "hand") return this.tool(r.key as Tool);
    this.active.add(r.id);
    const recipe = r.family === "station" ? industryRecipes[r.key] : undefined;
    if (recipe) {
      this.gates(catalogGates(r.key, r.site!, manualOnly(r.key)));
      this.gates(serviceGates[r.site!]?.filter((g) => "home" in g.need));
    }
    if (r.family === "saw") this.gates([sawGate]);
    if (r.family === "road" && r.key === "cobble") this.gates([cobbleGate]);
    if (r.family === "room") this.gates(roomGates[r.key]);
    if (r.site) this.built(r.site, r.family === "station" ? r.tier : 1);
    if (r.family === "camp" && r.key === "food" && !p.lighting.fixtures.some((f) => f.kind === "campfire"))
      this.make(recipeBook().byId.get("lighting-campfire")!, 1);
    if (r.key === "wall-torch" && !p.wallHP) this.built("tower");
    if (r.key === "beacon") this.built("tower");
    if (r.family === "saw" || r.family === "road" || (recipe && needsCraftHammer(recipe))) this.tool("hammer");
    if (r.key === "plank" && !stationFor(p, r)?.bronzeSaw) this.tool("axe");
    const cost: Record<string, number> = { ...inputsFor(p, r, this.cord) };
    const gather = this.inputs(cost, batches);
    if (recipe?.heat) {
      const heat = p.buildings.find((b) => b.kind === r.site && b.level >= r.tier)?.industry?.heat ?? 0;
      const fuel = Math.ceil(Math.max(0, recipe.ticks * batches - heat) / fuelTicks.wood);
      gather.push(...this.item("wood", fuel).filter((k) => !gather.includes(k)));
    }
    this.active.delete(r.id);
    const place = r.family === "component" || r.family === "camp" ? "" : r.station;
    this.add({ id: "make-" + r.id, label: "Make " + r.name.toLowerCase(), entry: r, gather, amount: batches, guide: (w) => {
      const s = inspectRecipe(p, r, this.cord);
      const reason = s.status === "ready" || s.status === "materials" || /^Visit/.test(s.reason)
        ? "Make " + r.name.toLowerCase() + (place ? " · " + place + "." : " in Character → Craft.") : s.reason;
      const hint = r.site ?? (place ? undefined : "inventory");
      const picture = r.key === "arrow" || r.key === "plank" ? (r.key === "arrow" ? "kit-arrows" : "plank") : "fieldbook";
      const anywhere = !place && gather.length === 0 && !s.missing.length;
      if (gather.length) return supplies(w, p, r.name, gather);
      const goal = directed({ title: r.name, tip: reason, hint: hint as QuestHint, picture, action: "guideRecipe" });
      return anywhere || r.family === "public" || r.family === "lighting" ? goal : travel(w, p, goal, "town");
    } });
  }

  target(id: string): void {
    const { p } = this;
    const entry = recipeBook().byId.get(id);
    if (entry?.family === "plan") return this.built(entry.key as Kind, 1, true);
    if (entry?.family === "room") return this.furnish(entry.key, true);
    if (entry?.family === "hand") {
      this.tool(entry.key as Tool, true);
      if (this.steps.length) return;
      // The player has one already and wants a spare.
      const gather = this.inputs(assemblyCost(this.cord ?? "plantCord", p, entry.key as Tool));
      return this.add({ id: "make-" + id, label: "Craft a " + toolNames[entry.key as Tool].toLowerCase(), entry, gather, guide: (w) =>
        gather.length ? supplies(w, p, entry.name, gather)
          : directed({ title: entry.name, tip: "Assemble it in Character → Craft.", hint: "inventory", action: "guideRecipe", tool: entry.key as Tool }) });
    }
    if (entry) {
      // Finished pieces wait in the tray.
      if (inspectRecipe(p, entry).status === "pickup") {
        const site = stationFor(p, entry)!;
        return this.add({ id: "collect-" + entry.output, label: "Collect " + entry.name.toLowerCase(), entry, guide: (w) =>
          this.home(w, { title: entry.name, tip: "Collect it from the " + plans[site.kind as Kind][0] + ".", hint: site.kind as QuestHint }) });
      }
      return this.make(entry, 1);
    }
    const at = id.indexOf("-"), kind = id.slice(0, at), key = id.slice(at + 1);
    if (!targetName(id) || reached(p, id)) return;
    if (kind === "quest") return this.quest(key as QuestId);
    if (kind === "person") return this.person(key, true);
    if (kind === "job") {
      this.need({ person: "fern" }); // Someone has to live here first.
      this.gates([jobGates[key]]);
      if (workplaces[key]) this.built(workplaces[key]);
      const label = "Assign " + workerJobs[key as keyof typeof workerJobs];
      return this.add({ id, label, guide: (w) => travel(w, p, directed({ title: label, tip: "Open Town, choose a resident and give them this job.", action: "town" }), "town") });
    }
    const recipe = kitRecipes[key as KitId];
    this.gates([kitGates[key]]);
    if (recipe.station) this.built(recipe.station as Kind);
    const gather = this.inputs(recipe.cost), label = "Order " + recipe.name.toLowerCase();
    this.add({ id, label, gather, guide: (w) => {
      const short = Object.entries(recipe.cost).filter(([k, n]) => p.storage[k as Material] < n).map(([k]) => labels[k].toLowerCase());
      return this.stage(w, label, gather, { action: "townPage:armory",
        tip: short.length ? "Put " + short.join(" and ") + " in town storage, then order it from the armory in Town." : "Order it from the armory in Town." });
    } });
  }
}
const article = (name: string) => (/^[AEIOU]/.test(name) ? "an " : "a ") + name;

export type Path = { id: string; name: string; steps: Step[]; next?: Step };
export function resolvePath(p: Player, id: string, cord?: Cord): Path {
  const planner = new Planner(p, cord);
  planner.target(id);
  return { id, name: targetName(id) ?? id, steps: planner.steps, next: planner.steps[0] };
}

// Directions for the first step. The journal may already be further along its
// own line than the shortest way there. Follow it, so both say the same.
export function pathGuide(w: World, p: Player, id: string, cord?: Cord): Path & { goal: Goal } {
  const path = resolvePath(p, id, cord), { next } = path;
  if (!next)
    return { ...path, goal: directed({ title: path.name, tip: reached(p, id) ? "Done." : "Nothing is in the way.", picture: "fieldbook", action: "guideRecipe" }) };
  const goal = next.guide(w);
  if (next.quest && goal.reward && goal.reward !== next.quest && !Object.hasOwn(p.questHistory, goal.reward)) {
    const at = path.steps.findIndex((s) => s.quest === goal.reward);
    const line = questRules[goal.reward].line;
    if (at > 0) {
      path.steps = path.steps.filter((s, i) => i >= at || !s.quest || questRules[s.quest].line !== line);
      if (path.steps[0].quest !== goal.reward) return { ...path, next: path.steps[0], goal: path.steps[0].guide(w) };
      return { ...path, next: path.steps[0], goal };
    }
    if (at < 0) {
      const now = { ...next, id: "quest-" + goal.reward, label: prize(goal.reward).title, quest: goal.reward };
      return { ...path, steps: [now, ...path.steps], next: now, goal };
    }
  }
  return { ...path, goal };
}

// People, quests and places the player has not come across stay a surprise,
// except for the step in hand.
export function veiled(p: Player, step: Step, seen: (id: QuestId) => boolean) {
  if (step.quest && !seen(step.quest)) return true;
  if (step.person && !met(p, { person: step.person }) && !(Object.hasOwn(contactRules, step.person) && metContact(p, step.person))) return true;
  return !!step.zone && !explored(p, step.zone);
}
export function outline(p: Player, path: Path, seen: (id: QuestId) => boolean) {
  const rows: { label: string; hidden: number }[] = [];
  path.steps.forEach((step, i) => {
    if (!i || !veiled(p, step, seen)) return rows.push({ label: step.label, hidden: 0 });
    const last = rows.at(-1)!;
    if (last.hidden) last.hidden++;
    else rows.push({ label: "Not discovered yet", hidden: 1 });
  });
  return rows;
}
