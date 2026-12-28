import {starterPlot} from "./starter-plot.ts";
// Plays the whole game from one fresh save by asking the guide what comes next
// and doing it with the game's own buttons. Where the guide's step is missing,
// misleading or stuck, the player falls back on its own knowledge and writes
// the place down as a deviation.
import { civilianContact } from "../civilian-state.ts";
import { dayTicks, daylightTicks } from "../clock.ts";
import { homeCapacity, needed, unlock } from "../construction.ts";
import { awaitingPickup } from "../craft-site.ts";
import { stackKey } from "../exchanges.ts";
import { dens, patches, patchKeys, provinces, type Good } from "../field-data.ts";
import { compatibleGem, gems, repairCost } from "../gear.ts";
import { regions, route, type Region } from "../geography.ts";
import { serviceCap, serviceFor } from "../stations.ts";
import { available, firstFree, isMaterial, space, type Material } from "../inventory.ts";
import { fromFlake, recovered, toolHeads } from "../axe-model.ts";
import type { Tool } from "../equipment.ts";
import { questTargets, type QuestHint } from "../journal.ts";
import { containerRoom, containers } from "../storage.ts";
import { lampOn, placementReason } from "../lighting.ts";
import { lots, type Staple } from "../market.ts";
import { resinAvailable } from "../pine-resin.ts";
import { preset } from "../playtest.ts";
import { freshWorld } from "../progression-quantities.ts";
import { questIds, type QuestId } from "../quest-rewards.ts";
import { gate, visitor } from "../recruitment.ts";
import { postCosts, postSite } from "../regional.ts";
import { hostSpot } from "../rooms.ts";
import { nodeYield, requiredTool, toolError } from "../tools.ts";
import { mossCamp } from "../tutorial.ts";
import { pathGuide, resolvePath, targetName, type Step } from "../unlock-path.ts";
import { kitUnlocked } from "../unlocks.ts";
import { weaponType } from "../armory.ts";
import { addSoloNeighbor, covered, dist, hostActive, interactionReach, isBuildable, plans, type Kind, type World } from "../world.ts";
import { bill, Hero, Snag, Stop, type Bill, type Fight, type Reason } from "./hero.ts";

export type Deviation = { tick: number; goal: string; step: string; tip: string; why: string; did: string };
export type Outcome = {
  seed: number;
  quests: { id: QuestId; ticks: number }[];
  missing: string[];
  plans: string[];
  regions: Region[];
  outposts: string[];
  deaths: Fight[];
  days: number;
  ticks: number;
  deviations: Deviation[];
  stop?: { reason: Reason; detail: string; goal: string };
  ops: string[];
  longestStep: number;
};
export const allPlans = Object.keys(plans) as Kind[];
export const outpostGoal = "Outskirts";

export class Autoplayer extends Hero {
  built = new Set<string>();
  deviations: Deviation[] = [];
  goal = "";
  onGoal?: (goal: string) => void;
  private routines = 0;
  private mending = new Set<Tool>();

  constructor(w: World, budget = 60 * dayTicks) {
    super(w, budget);
    for (const b of this.p.buildings) this.built.add(b.kind);
  }
  stray(why: string, did: string, step = "", tip = "") {
    const old = this.deviations.find((d) => d.goal === this.goal && d.step === step && d.why === why);
    if (!old) this.deviations.push({ tick: this.w.t - this.start, goal: this.goal, step, tip, why, did });
    this.say(`!! ${why} -> ${did} [${step}] ${tip}`);
  }
  done(id: string) {
    const { p } = this, at = id.indexOf("-"), kind = id.slice(0, at), key = id.slice(at + 1);
    if (kind === "quest") return Object.hasOwn(p.questHistory, key);
    if (kind === "plan") return this.built.has(key);
    if (kind === "region") return p.field.claimed.includes(key as Region);
    if (kind === "outpost") return this.w.habitats.posts[key]?.owner === p.id && this.w.habitats.posts[key].stage === 3;
    return false;
  }
  left() {
    return [...questIds.map((k) => "quest-" + k), ...allPlans.map((k) => "plan-" + k),
      ...regions.map((z) => "region-" + z), "outpost-" + outpostGoal].filter((id) => !this.done(id));
  }

  // --- The run ---------------------------------------------------------------
  // Quests first, always the one with the fewest steps left. A tower or a wall
  // starts the raids, so those plans wait until the player is ready for them.
  choose() {
    const { p } = this, left = this.left();
    const quests = left.filter((id) => id.startsWith("quest-") && (id !== "quest-defense" || left.filter((x) => x.startsWith("quest-")).length === 1));
    let best = "", least = Infinity;
    for (const id of quests) {
      const n = resolvePath(p, id).steps.length;
      if (n && n < least) [best, least] = [id, n];
    }
    if (best) return best;
    if (quests.length) return quests[0];
    const calm = left.find((id) => id.startsWith("plan-") && id !== "plan-hall" && id !== "plan-tower");
    const lairs = left.filter((id) => id.startsWith("region-"));
    return calm ?? lairs.find((id) => !this.absent(id.slice(7))) ?? left.find((id) => id.startsWith("plan-")) ??
      left.find((id) => id.startsWith("outpost-")) ?? lairs[0];
  }
  // When a guardian will be back, or 0 if it is home or the region has none.
  absent(zone: string) {
    const { w, p } = this, i = this.den(zone, "guardian");
    return i < 0 || p.field.offered.includes(zone as Region) || w.mobs.some((m) => m.den === i) ? 0 : w.habitats.due[i] ?? 0;
  }
  play(until?: (goal: string) => boolean) {
    let failures = 0, last = "";
    while (this.left().length) {
      const goal = this.choose();
      if (until?.(goal)) return;
      this.goal = goal;
      this.onGoal?.(goal);
      this.say("== " + goal + " (" + this.left().length + " left)");
      this.pursue(goal);
      failures = goal === last && !this.done(goal) ? failures + 1 : 0;
      last = goal;
      if (failures > 3) throw new Stop("guide gave no usable step", goal + " is never finished · " + this.p.notice);
    }
  }
  // Asks for the next step until the goal is reached.
  pursue(goal: string, done = () => this.done(goal), limit = 400) {
    const { w, p } = this;
    if (/^(region|outpost)-/.test(goal)) {
      if (!targetName(goal)) this.stray("Has no goal for regional rewards or outposts", "used regional actions");
      return goal.startsWith("region-") ? this.reward(goal.slice(7) as Region) : this.settlePost(goal.slice(8) as Region);
    }
    let same = 0, before = "";
    const snags: string[] = [];
    for (let i = 0; i < limit && !done(); i++) {
      this.upkeep();
      if (done()) return;
      const path = pathGuide(w, p, goal), { next } = path;
      if (!next) {
        if (goal.startsWith("quest-")) throw new Stop("rules make it impossible", `${goal} was not earned and the guide says nothing is left to do for it`);
        return;
      }
      const state = path.steps.map((s) => s.id + s.amount).join() + "|" + p.zone + "|" + this.stocktake();
      same = state === before ? same + 1 : 0;
      before = state;
      if (same > 5)
        throw new Stop("guide gave no usable step", `${goal} stands still at ${next.id} · “${path.goal.tip}” · ${snags.slice(-2).join(" / ")}`);
      try {
        this.say(`-- ${next.id} · ${path.goal.tip.slice(0, 90)}`);
        this.follow(next, path.goal);
      } catch (e) {
        if (!(e instanceof Snag)) throw e;
        snags.push(e.message);
        this.stray("The step could not be done · " + e.message.replace(/\d+/g, "#"), "asked the guide again", next.id, path.goal.tip);
        this.wait(40);
      }
      this.note();
    }
    if (!done()) throw new Stop("guide gave no usable step", goal + " goes round in circles · " + snags.slice(-2).join(" / "));
  }
  private stocktake() {
    const { p } = this;
    let s = Math.floor(p.townXP) + ":" + p.gold + ":" + Object.keys(p.questHistory).length + ":" + p.buildings.length;
    for (const k in p.storage) s += "," + this.have(k as Material);
    for (const j of p.projects) s += ";" + j.uid + j.stage + Math.floor(j.progress);
    return s;
  }
  private note() { for (const b of this.p.buildings) if (!b.hauled) this.built.add(b.kind); }

  // --- Between steps -----------------------------------------------------------
  // What any sensible player does without being told: eat, sleep, look after
  // people, mend things and keep the pack light.
  upkeep() {
    const { p } = this;
    if (this.routines) return;
    this.routines++;
    try {
      if (p.cart.hitched) return;
      this.dress();
      if (this.home && (p.underAttack || p.raidAt)) this.patrol();
      if (this.night && p.buildings.some((b) => homeCapacity(b) > 0) && p.rescue.phase !== "fighting") {
        this.goHome();
        this.aid();
        this.unpack();
        this.sleep();
        this.aid();
      }
      if (p.residents.some((r) => (r.fallen || r.hp <= 0) && !r.escort)) { this.goHome(); this.aid(); }
      if (this.home) {
        this.mend();
        this.jobs();
      }
      if (space(p) < 6) {
        if (p.buildings.some((b) => b.kind === "tent" || b.kind === "crate")) { this.goHome(); this.unpack(); }
        this.discard();
      }
      if (this.home && p.workers) this.stockFood();
      if (this.home && p.buildings.length > 6 && !containers(p).some((c) => c.uid && c.slots.some((s) => !s))) this.extend();
      if (p.rest < 25 && !this.night && this.clock < daylightTicks - 3000) this.nap();
    } catch (e) {
      if (!(e instanceof Snag)) throw e;
      this.say("   upkeep: " + e.message);
    } finally {
      this.routines--;
    }
  }
  nap() {
    const { p } = this;
    const bed = p.buildings.find((b) => (b.kind === "tent" || b.kind === "house") && b.placed?.some((f) => f.index === 0));
    if (!bed) return;
    this.enter(bed);
    this.walk(bed.placed!.find((f) => f.index === 0)!, 60);
    this.settle();
    this.act({ op: "sleep", key: "nap" });
    this.tick();
    for (let n = 0; n < 4000 && p.sleepUntil; n++) this.tick();
  }
  // New neighbors with nothing to do look for food, and one keeps the lights.
  jobs() {
    const { p } = this;
    for (const r of p.residents) {
      if (r.specialty || r.escort || r.fallen || r.controlled || r.companion || r.job !== "idle" || r.priorities) continue;
      if (r.id === p.tutorial.guardId || r.id === p.tutorial.fletcherId || !("forage" in p.questHistory)) continue;
      this.act({ op: "job", key: "food", i: r.id });
    }
  }
  // Keeps two days of meals at home and some in the pack.
  stockFood() {
    const { p } = this;
    if (p.food < 12 && p.storage.food > 8 + 2 * p.residents.length) this.withdraw({ food: Math.min(20, p.food + p.storage.food - 8) });
  }

  // --- Doing what the guide says -------------------------------------------------
  follow(step: Step, goal: ReturnType<typeof pathGuide>["goal"]) {
    const { p } = this;
    const hint = goal.hint as string | undefined;
    // Work in hand never waits for the next errand.
    if (goal.gather.length && !(hint && ["bench", "furnace", "haft"].includes(hint))) return this.gather(goal.gather, step, goal.tip);
    if (hint && (hint === "Home" || hint === "Outside" || (regions as string[]).includes(hint))) return this.trail(hint as QuestHint, step);
    if (goal.action === "home" && p.zone !== p.name) return this.goHome();
    if (goal.tool && hint === "inventory" && toolError(p, goal.tool)) return this.repairTool(goal.tool);
    // Told in words to buy it or wait for it, with nothing marked.
    if (!hint && !goal.plan && goal.action === "map" && step.gather.length) {
      this.stray("Says it in words and marks nothing", "found or bought " + step.gather[0], step.id, goal.tip);
      return this.seek(step.gather[0]);
    }
    const [kind, ...rest] = step.id.split("-"), key = rest.join("-");
    switch (kind) {
      case "tool": return this.repairTool(key as Tool);
      case "build": return this.build(key as Kind, step, goal.tip);
      case "tier": return this.upgrade(rest[0] as Kind);
      case "furnish": return this.furnish(rest[0] as Kind, Number(rest[1]));
      case "make": return this.make(step);
      case "collect": case "wait": return this.fetchTray(key as Material);
      case "find": return this.find(key, step.amount, goal.tip, step);
      case "assign": return this.assign(key);
      case "quest": return this.quest((step.quest ?? key) as QuestId, step, goal.tip);
      case "person": return key === "fletcher" ? this.welcome() : this.recruit(key);
      case "town": case "residents": return this.grow(step, goal.tip);
    }
    throw new Snag("No idea how to do " + step.id);
  }
  trail(hint: QuestHint, step: Step) {
    if (hint === "Outside") return this.leave();
    if (hint === "Home") return this.goHome();
    this.supper(step.person ? 20 : 12);
    this.travel(hint);
  }
  // Something to eat for the road.
  supper(n: number) {
    const { p } = this;
    if (this.home && p.storage.food && p.food < n) this.withdraw({ food: Math.min(n, p.food + p.storage.food) });
  }
  // Harvests the nearest marked target. The guide says what, the map says where.
  gather(kinds: Material[], step?: Step, tip = "") {
    const { w, p } = this;
    if (p.zone.includes("/")) this.leave();
    const targets = questTargets(w, p, kinds);
    const [target] = [...targets.keys()].sort((a, b) => dist(a, p) - dist(b, p));
    if (!target) {
      this.stray("Marks nothing to gather here for " + kinds.join(", "), "looked for it elsewhere", step?.id, tip);
      return this.seek(kinds[0]);
    }
    if ("id" in target) {
      const wanted = kinds.filter((k) => k !== "food");
      const before = w.drops.length;
      this.pickUp(target, wanted);
      if (w.drops.length === before && w.drops.includes(target)) throw new Snag("Could not pick up " + target.kind + " · " + p.notice);
      return;
    }
    this.take(target);
  }
  take(n: World["nodes"][number]) {
    const { w } = this, i = w.nodes.indexOf(n);
    if (n.kind === "tree" && resinAvailable(w, i) && this.have("treeResin") < 3 && !toolError(this.p, "axe")) this.resin(i);
    this.harvest(n);
  }
  // The player's own search, for when the guide points nowhere.
  seek(k: Material) {
    const { w, p } = this;
    const tool = k === "wood" ? "axe" : ["stone", "ore", "copperOre", "tinOre"].includes(k) ? "pickaxe" : undefined;
    if (tool && toolError(p, tool) && !this.mending.has(tool)) this.repairTool(tool);
    const able = (kind: string) => { const t = requiredTool(kind); return !t || !toolError(p, t); };
    const usable = w.nodes.map((n, i) => ({ n, i })).filter(({ n, i }) => (n.zone === p.name || (regions as string[]).includes(n.zone)) && n.zone !== "town" &&
      (k === "treeResin" ? resinAvailable(w, i) : !n.ready && able(n.kind) && nodeYield(n.kind) === k && !covered(w, n)));
    const far = (zone: string) => route(p.zone, zone, undefined, w).length;
    usable.sort((a, b) => far(a.n.zone) - far(b.n.zone) || dist(a.n, p) - dist(b.n, p));
    if (usable[0]) return k === "treeResin" ? this.resin(usable[0].i) : this.take(usable[0].n);
    if (Object.hasOwn(lots, k)) return this.buy(k as Staple, 1);
    throw new Snag("No " + k + " anywhere");
  }
  earn(gold: number) {
    const { p } = this;
    for (let n = 0; n < 30 && p.gold < gold; n++) {
      const batch = 40;
      while (this.have("wood") < batch) this.seek("wood");
      this.goHome();
      this.withdraw({ wood: batch });
      this.travel("Crossroads");
      while (p.gold < gold && p.wood >= lots.wood.amount) {
        const before = p.gold;
        this.act({ op: "fieldSell", key: "wood" });
        if (p.gold === before) break;
      }
    }
    if (p.gold < gold) throw new Snag("Too poor");
  }
  buy(k: Staple, count: number) {
    this.earn(lots[k].buy * count + 2);
    this.travel("Crossroads");
    for (let i = 0; i < count; i++) this.act({ op: "fieldImport", key: k });
  }
  find(key: string, amount: number, tip: string, step: Step) {
    const { w, p } = this;
    if (["hide", "rawSinew", "bone", "rawMeat"].includes(key)) {
      const boar = w.boars.filter((b) => b.hp > 0 && (b.zone === p.name || b.zone === "Outskirts"))
        .sort((a, b) => route(p.zone, a.zone).length - route(p.zone, b.zone).length || dist(a, p) - dist(b, p))[0];
      if (!boar) {
        this.stray("Asks for a boar when none is left", "waited for them to return", step.id, tip);
        this.wait(2000);
        return;
      }
      return this.hunt(boar, [...new Set([key, "hide", "rawSinew"])]);
    }
    if (key === "flightFeather") return this.fowl();
    if (isMaterial(key)) return this.seek(key);
    for (let i = 0; i < amount; i++) this.good(key as Good);
  }
  // Birds are quick. Shoot them from as far off as the bow allows.
  fowl() {
    const { w, p } = this;
    if (p.tutorial.featherPending) return this.act({ op: "claimGift" });
    if (!p.equipped.ranged || !p.arrow) throw new Snag("No bow for birds");
    throw new Snag("No feathers at tick " + w.t);
  }

  // --- Buildings and workshops ------------------------------------------------------
  build(kind: Kind, step: Step, tip: string) {
    const { p } = this;
    if (!this.home || p.zone.includes("/")) this.goHome();
    const j = p.projects.find((s) => s.kind === kind && !s.upgrade) ?? this.place(kind);
    if (this.construct(j)) return this.note();
    if (toolError(p, "hammer")) return this.repairTool("hammer");
    // A lamplighter can burn stored wood after building has begun. The guide
    // asks for more next, so fetch it. A first stage without supplies is a gap.
    if (p.projects.includes(j) && j.stage > 0 && needed(j, "wood") > this.have("wood")) {
      while (needed(j, "wood") > this.have("wood")) this.seek("wood");
      return;
    }
    this.stray("Has the plan but not what it still needs", "asked the guide again", step.id, tip);
    throw new Snag("Supplies missing for the " + j.kind);
  }
  upgrade(kind: Kind) {
    const { p } = this;
    const j = p.projects.find((s) => s.kind === kind && s.upgrade) ?? this.raise(kind);
    if (this.construct(j)) return;
    if (toolError(p, "hammer")) return this.repairTool("hammer");
    throw new Snag("Supplies missing to raise the " + kind);
  }
  // Finds the raw supplies for a tool when the guide has nothing left to mark.
  private toolUp(id: Tool) {
    const { p } = this, head = toolHeads[id], parts = p.equipped[id] === id && !p.wornGear[id] ? p.toolCondition[id]?.parts : undefined;
    const usable = p.bag.some((s) => s?.id === id && (s.tool?.hp ?? 0) > 0);
    // A broken high-tier hammer cannot raise the very bench needed for its
    // repair. Put it away and gather for a basic replacement through the usual
    // crafting path. A later visit can still service the original item.
    const worn = p.wornGear[id];
    if (!usable && worn && !p.toolCondition[id]?.hp) {
      const kind = serviceFor(worn), station = this.building(kind);
      if (!station || serviceCap(kind, station.level) < worn.level) {
        if (!space(p)) this.unpack();
        this.act({ op: "unequip", key: id, x: firstFree(p) });
        if (p.wornGear[id]) throw new Snag("Free a slot for the worn " + id);
      }
    }
    if (!usable && (parts || !p.wornGear[id])) {
      const stock = (k: Material) => available(p, k);
      const { goal, next } = pathGuide(this.w, p, "hand-" + id);
      if (!goal.hint && !goal.gather.length) this.stray("Says it in words and marks nothing", "found or bought the parts for the " + id, next?.id, goal.tip);
      if ((!parts || !parts.cord.hp) && !stock("plantCord")) while (stock("fiber") < 2) this.seek("fiber");
      if (parts ? !parts.handle.hp : !recovered(p, id)?.handle) while (stock("wood") < 1) this.seek("wood");
      if ((parts ? !parts.head.hp : !recovered(p, id)?.head) && !stock(head)) {
        if (fromFlake(id)) while (!stock("flake") && !stock("flintStone")) this.seek("flintStone");
        else while (stock("stone") < 2) this.seek("stone");
      }
      if (id === "spear" && !parts) while (!stock("treeResin")) this.seek("treeResin");
      if (["plantCord", "flake", "wood", "stone", "fiber", head].some((k) => p.storage[k as Material])) this.goHome();
    }
    // A found or forged tool is mended with bindings at its own workshop.
    const found = p.wornGear[id];
    if (found && !usable) {
      const ties = repairCost(found, p.toolCondition[id]).binding ?? 0;
      if (this.have("binding") < ties) this.pursueCraft("station-binding", () => this.have("binding") >= ties);
    }
    this.tool(id);
  }
  repairTool(id: "axe" | "hammer" | "pickaxe" | "spear") {
    const { p } = this;
    if (this.mending.has(id)) throw new Snag("The " + id + " is needed to mend itself");
    this.mending.add(id);
    try {
      this.toolUp(id);
    } finally {
      this.mending.delete(id);
    }
    if (toolError(p, id)) throw new Snag("Could not mend the " + id);
  }
  make(step: Step) {
    const { p } = this, e = step.entry!;
    this.goHome();
    switch (e.family) {
      case "component": return this.component(e.key as "flake");
      case "rack": return this.tan(e.key === "leather" ? "hide" : "rawSinew");
      case "saw": {
        this.visit(this.building("bench")!);
        return this.act({ op: "installSaw" });
      }
      case "station": {
        if (e.site === "forge") this.forge();
        if (e.key === "plank" && toolError(p, "axe") && !this.building("bench")?.bronzeSaw) return this.repairTool("axe");
        if (["haft", "wagonshop"].includes(e.site!) && toolError(p, "hammer")) return this.repairTool("hammer");
        return this.produce(e.key, Math.min(20, step.amount));
      }
      case "lighting": return this.light(e.key);
    }
    throw new Snag("Cannot make " + e.id);
  }
  fetchTray(k: Material) {
    const { w, p } = this;
    const b = awaitingPickup(p, k);
    if (b) return this.collect(b);
    const busy = p.buildings.find((s) => s.industry?.queue.length);
    if (busy) {
      this.visit(busy);
      this.act({ op: "industryWork", x: 1, y: busy.uid });
      this.until(() => !!busy.finished?.some(Boolean), 2500);
      return this.collect(busy);
    }
    const rack = p.buildings.find((s) => s.batch);
    if (rack) { this.until(() => w.t >= (rack.batch?.ready ?? 0), 1300); return this.tan(); }
  }
  light(key: string) {
    const { w, p } = this;
    for (let r = 60; r < 400; r += 40)
      for (let a = 0; a < 12; a++) {
        const at = { x: Math.round(r * Math.cos(a / 2)), y: Math.round((r * Math.sin(a / 2)) / 1.45) };
        if (!placementReason(w, p, key, at)) return this.act({ op: "placeLight", key, ...at });
      }
    throw new Snag("Nowhere for a " + key);
  }
  forge() {
    const { p } = this, b = this.building("forge");
    if (!b) throw new Snag("No forge");
    if (!hostActive(p, "forge")) {
      this.goHome();
      if (!this.until(() => hostActive(p, "forge"), 6000)) throw new Snag("Ember is not at the forge");
    }
    this.enter(b);
  }

  // --- People ---------------------------------------------------------------------------
  recruit(key: string) {
    const { p } = this;
    if (p.food < 10) this.supper(20);
    this.meet(key);
    this.act({ op: "recruit", key });
    if (!p.recruits.includes(key) && !p.specialists.includes(key) && !(key === "reed" && "reed" in p.questHistory))
      throw new Snag("Invite " + key + " · " + p.notice);
  }
  welcome() {
    const { w, p } = this;
    if (p.workers && p.gold < 15) {
      this.stray("Never mentions the 15 gold a settler wants", "sold timber", "person-fletcher");
      this.earn(15);
    }
    this.goHome();
    if (!this.until(() => !!visitor(p, w.t), 5000)) throw new Snag("Nobody came to the gate");
    // Their gift may have run out while waiting. The guide knows where to find more.
    if (this.have("food") < (p.workers ? 10 : 3)) return;
    const at = civilianContact(p, "settler", { ...gate, name: "" });
    this.use("settler", at, () => p.interaction === "settler" && dist(p, at) < interactionReach - 5);
    const before = p.residents.length;
    this.act({ op: "welcome" });
    if (p.residents.length === before) throw new Snag("Settler · " + p.notice);
  }
  assign(key: string) {
    this.goHome();
    this.act({ op: "assign", key });
    if (!this.p.specialists.includes(key)) throw new Snag("Assign " + key + " · " + this.p.notice);
  }
  grow(step: Step, tip: string) {
    const { p } = this;
    this.stray("Names a town level but no way to reach it", "made planks and furniture", step.id, tip);
    if (this.building("bench")) { while (this.have("wood") < 8) this.seek("wood"); return this.produce("plank", 2); }
    if (p.residents.length) this.wait(2000);
  }

  // --- Quests with an action of their own ---------------------------------------------------
  quest(id: QuestId, step: Step, tip: string): void {
    const { p } = this;
    const got = (k: QuestId) => k in p.questHistory;
    switch (id) {
      case "tree": return this.seekHome("tree");
      case "rock": return this.seekHome("rock");
      case "clear": return this.seekHome(p.cleared.tree < 2 ? "tree" : "rock");
      case "hunt": case "hides": return this.find("hide", 1, tip, step);
      case "leather": case "tent": return this.leather(step, tip);
      case "bedroll": return this.furnish("tent", 0);
      case "fern": return this.welcome();
      case "job": this.act({ op: "job", key: "food", i: p.residents[0].id }); return;
      case "basketCraft": return this.produce("basket");
      case "basketGift": return this.basket();
      case "forage": this.goHome(); this.until(() => got("forage"), 4000); return;
      case "explore": return this.meet("reed");
      case "reed": {
        if (p.gold < 15) { this.stray("Sends the player for treasure when gold is short", "sold timber", step.id, tip); this.earn(15); }
        if (p.food < 10) { this.goHome(); this.withdraw({ food: 14 }); }
        while (p.food < 10) this.seek("food");
        return this.recruit("reed");
      }
      case "patrol": {
        this.act({ op: "job", key: "guard", i: p.tutorial.guardId });
        this.goHome();
        this.until(() => got("patrol"), 6000);
        return;
      }
      case "rescue": this.supper(20); return this.rescue();
      case "equip_bow": {
        if (p.tutorial.bowPending || p.tutorial.arrowsPending) { this.discard(); this.act({ op: "claimGift" }); }
        const i = p.bag.findIndex((s) => s?.id === "bow");
        if (i < 0) throw new Snag("No bow in the pack");
        this.act({ op: "equip", key: "bow", i });
        return;
      }
      case "volley": return this.volley();
      case "moss": {
        this.goHome();
        this.use("moss", civilianContact(p, "moss", { ...mossCamp, name: "Moss" }), () => p.interaction === "moss" && dist(p, mossCamp) < interactionReach - 5);
        this.act({ op: "inviteMoss" });
        if (p.tutorial.mossId < 0) throw new Snag("Moss · " + p.notice);
        return;
      }
      case "arrowCraft": return this.pursueCraft("station-arrow", () => got("arrowCraft"));
      case "arrowDelivery": {
        const spare = this.p.bag.findIndex((s) => s?.id === "arrow" && s.amount >= 10);
        if (spare < 0) return this.pursueCraft("station-arrow", () => p.arrow >= 10);
        return this.storeArrows();
      }
      case "fletcher": this.act({ op: "job", key: "fletcher", i: p.tutorial.fletcherId }); this.wait(3); return;
      case "pip": return this.recruit("farm");
      case "ember": return this.recruit("forge");
      case "flint": return this.recruit("flint");
      case "farm":{
        this.goHome();
        if(!p.fields.hoe)this.act({op:"field",key:"hoe"});
        if(!p.fields.hoe)throw new Snag("Hand hoe · "+p.notice);
        const cells=starterPlot(this.w,p);
        this.act({op:"field",key:"plan:barley",cells});
        this.act({op:"field",key:"work",cells});
        if(!this.until(()=>p.fields.established,3200))throw new Snag("Planting · "+p.notice);
        return;
      }
      case "produce":{
        this.goHome();
        this.act({op:"field",key:"plan:barley,peas,barley",cells:Object.keys(p.fields.tiles).map(Number)});
        // Use the four remaining pea orders to diversify before Pip takes over.
        const cells=starterPlot(this.w,p);
        this.act({op:"field",key:"plan:peas,barley,peas",cells});
        this.act({op:"field",key:"work",cells});
        this.until(()=>!p.fields.queue.length,3000);
        return;
      }
      case "farmer": return this.assign("farm");
      case "smith": return this.assign("forge");
      case "harvest": this.goHome(); this.until(() => got("harvest"), 12000); return;
      case "visit": case "blade": {
        this.forge();
        this.walk(hostSpot, 70);
        this.act({ op: "quest" });
        if (!got(id)) throw new Snag("Ember · " + p.notice);
        return;
      }
      case "firstGear": return this.pursueCraft("station-stoneSpear", () => got("firstGear"));
      case "copperGear": return this.pursueCraft("station-copperSpear", () => got("copperGear"));
      case "bronzeGear": return this.pursueCraft("station-bronzeSpear", () => got("bronzeGear"));
      case "copperFind": return this.seek("copperOre");
      case "firstCopper": return this.pursueCraft("station-copper", () => got("firstCopper"));
      case "firstTin": return this.pursueCraft("station-tin", () => got("firstTin"));
      case "firstBronze": return this.pursueCraft("station-bronze", () => got("firstBronze"));
      case "firstPlanks": return this.pursueCraft("station-plank", () => got("firstPlanks"));
      case "bronzeSaw": return this.pursueCraft("saw-saw", () => got("bronzeSaw"));
      case "firstCoal": return this.pursueCraft("station-charcoal", () => got("firstCoal"));
      case "ore": return this.seek("ore");
      case "practice": {
        this.visit(this.building("bench")!);
        if (!space(p)) this.discard();
        this.act({ op: "practice" });
        if (!got("practice")) throw new Snag("Practice · " + p.notice);
        return;
      }
      case "repair": case "salvage": return this.lesson(id);
      case "enhance": return this.enhance();
      case "inlay": return this.inlay();
      case "wheel": return this.wheels();
      case "handcart": return this.pursueCraft("station-handcart", () => got("handcart"));
      case "haul": return this.haul();
      case "defense": return this.defend();
    }
    throw new Snag("No idea how to earn " + id);
  }
  // Another guide goal along the way, such as a recipe the quest needs.
  pursueCraft(target: string, done: () => boolean) {
    const { w, p } = this;
    let before = "", same = 0;
    for (let i = 0; i < 250 && !done(); i++) {
      if (i) this.upkeep();
      const { next, goal } = pathGuide(w, p, target);
      if (!next) throw new Snag("Nothing to do for " + target);
      const now = next.id + p.zone + this.stocktake();
      same = now === before ? same + 1 : 0;
      before = now;
      if (same > 5) throw new Snag(`${target} stands still at ${next.id} · ${p.notice}`);
      this.say(`   ${target}: ${next.id} · ${goal.tip.slice(0, 80)}`);
      try { this.follow(next, goal); } catch (e) {
        if (!(e instanceof Snag)) throw e;
        this.stray("The step could not be done · " + e.message.replace(/\d+/g, "#"), "asked the guide again", next.id, goal.tip);
        this.wait(30);
      }
    }
    if (!done()) throw new Snag(target + " unfinished");
  }
  seekHome(kind: string) {
    const { w, p } = this;
    const n = w.nodes.filter((s) => s.kind === kind && s.zone === p.name && !s.ready && !covered(w, s)).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!n) throw new Snag("No " + kind + " at home");
    this.goHome();
    this.harvest(n);
    this.tidy(300);
  }
  leather(step: Step, tip: string) {
    if (this.have("hide") || this.p.buildings.some((b) => b.batch)) return this.tan();
    return this.find("hide", 1, tip, step);
  }
  basket() {
    const { p } = this, fern = p.residents.find((r) => !r.specialty)!;
    this.goHome();
    if (!p.basket) this.withdraw({ basket: 1 });
    for (let i = 0; i < 40 && !("basketGift" in p.questHistory); i++) {
      if (fern.escort) { this.wait(100); continue; }
      this.walk(fern, 70);
      const at = p.bag.findIndex((s) => s?.id === "basket");
      if (at < 0) throw new Snag("No basket");
      this.act({ op: "givePersonal", key: stackKey(p.bag[at]!), i: at, x: -1, y: fern.id });
    }
  }
  storeArrows() {
    const { p } = this;
    this.makeRoom("arrow");
    const i = p.bag.findIndex((s) => s?.id === "arrow" && s.amount >= 10);
    this.act({ op: "store", key: "arrow", i, x: -1, y: 10 });
    this.wait(2);
    if (!("arrowDelivery" in p.questHistory)) throw new Snag("Arrows · " + p.notice);
  }
  // Stands at a container with space for ten more, building one if need be.
  makeRoom(k: Material) {
    const { p } = this;
    const free = () => containers(p).find((c) => c.uid && containerRoom(c, k) >= 10);
    if (!free()) this.extend();
    const c = free();
    if (!c) throw new Snag("No shelf has room");
    this.open(c.id);
  }
  // Another crate, once the town may have one.
  extend() {
    const { p } = this;
    if (p.buildings.length >= 22 || unlock(p, "crate")) return;
    this.pursueCraft("plan-crate", () => containers(p).some((c) => c.uid && c.slots.some((s) => !s)));
  }
  // A clean finishing shot from range.
  volley() {
    const { w, p } = this;
    if (!p.arrow && p.tutorial.arrowsPending) this.act({ op: "claimGift" });
    if (!p.arrow) this.withdraw({ arrow: 10 });
    if (!p.arrow) throw new Snag("No arrows");
    const boar = w.boars.filter((b) => b.hp > 0 && (b.zone === p.name || b.zone === "Outskirts")).sort((a, b) => route(p.zone, a.zone).length - route(p.zone, b.zone).length)[0];
    if (!boar) return this.wait(1500);
    this.travel(boar.zone);
    this.act({ op: "readyWeapon", key: "bow" });
    for (let i = 0; i < 3000 && boar.hp > 0 && p.arrow && !("volley" in p.questHistory); i++) {
      const gap = dist(boar, p);
      if (gap > 280) { if (!p.target) this.act({ op: "go", key: "", x: boar.x, y: boar.y }); }
      else if (p.cool <= w.t) this.act({ op: "go", key: "boar-" + w.boars.indexOf(boar), x: boar.x, y: boar.y });
      this.tick();
      if (p.dead) return this.recover();
      this.snack();
    }
    this.act({ op: "readyWeapon", key: "melee" });
  }
  lesson(id: "repair" | "salvage") {
    const { p } = this, bench = this.building("bench")!;
    const i = p.bag.findIndex((s) => s?.gear?.source === "Reed’s practice spear");
    if (id === "repair") {
      const g = i >= 0 ? p.bag[i]!.gear! : bench.workItem?.gear;
      if (!g) throw new Snag("The practice spear is gone");
      const short = Math.max(1, repairCost(g, i >= 0 ? p.bag[i]!.tool : bench.workItem!.tool).binding ?? 1);
      if (this.have("binding") < short) return this.pursueCraft("station-binding", () => this.have("binding") >= short);
    }
    this.visit(bench);
    const x = bench.uid ?? 0;
    if (!bench.workItem) {
      if (i < 0) throw new Snag("The practice spear is gone");
      this.act({ op: "putWork", key: p.bag[i]!.gear!.uid, i, x });
    }
    const key = bench.workItem?.gear?.uid ?? "";
    this.act(id === "repair" ? { op: "repairGear", key, i: -2, x } : { op: "salvageGear", key, i: -2, x: 1 });
    if (!(id in p.questHistory)) throw new Snag(id + " · " + p.notice);
  }
  // Ember improves a beret, which also takes the amber later on.
  private beret() {
    return this.p.bag.findIndex((s) => s?.gear && s.id === "beret" && s.gear.sockets.includes(null) && s.gear.level <= 10);
  }
  enhance() {
    const { p } = this, got = () => "enhance" in p.questHistory;
    for (const k of ["fitting", "binding"] as const)
      if (!this.have(k)) return this.pursueCraft("station-" + k, () => this.have(k) > 0);
    if (this.beret() < 0) {
      if (p.wornGear.hat?.id === "beret" && p.wornGear.hat.sockets.includes(null)) this.act({ op: "unequip", key: "beret", x: p.bag.findIndex((s) => !s) >= 0 ? p.bag.findIndex((s) => !s) : p.bag.length });
      else return this.pursueCraft("station-beret", () => this.beret() >= 0);
    }
    this.forge();
    const b = this.building("forge")!, x = b.uid ?? 0, i = this.beret(), key = p.bag[i]!.gear!.uid;
    this.act({ op: "putWork", key, i, x });
    this.act({ op: "upgradeGear", key, i: -2, x });
    this.act({ op: "takeWork", key, x });
    if (!got()) throw new Snag("Enhance · " + p.notice);
  }
  inlay() {
    const { p } = this, b = this.building("jeweler")!, x = b.uid ?? 0;
    const pick = () => {
      for (const [i, s] of p.bag.entries()) if (s?.gear?.sockets.includes(null) && s.gear.level <= 10)
        for (const [n, gem] of gems.entries()) if (p.gems[gem] && compatibleGem(s.gear, gem)) return { i, n, key: s.gear.uid };
    };
    if (!pick()) {
      const hat = p.wornGear.hat;
      if (!hat?.sockets.includes(null)) return this.pursueCraft("station-beret", () => !!pick());
      this.act({ op: "unequip", key: hat.id, x: p.bag.findIndex((s) => !s) >= 0 ? p.bag.findIndex((s) => !s) : p.bag.length });
    }
    const best = pick();
    if (!best) throw new Snag("No gem fits anything");
    this.visit(b);
    this.act({ op: "putWork", key: best.key, i: best.i, x });
    this.act({ op: "socketGear", key: best.key, i: -2, x: best.n });
    this.act({ op: "takeWork", key: best.key, x });
    if (!("inlay" in p.questHistory)) throw new Snag("Inlay · " + p.notice);
  }
  wheels() {
    const { p } = this;
    const shop = this.building("wagonshop")!;
    if (shop.finished?.some(Boolean)) this.collect(shop);
    if ("wheel" in p.questHistory) return;
    return this.pursueCraft("station-wheel", () => "wheel" in p.questHistory);
  }
  // Pulls the cart to a trail chest and walks it home.
  haul() {
    const { w, p } = this, shop = this.building("wagonshop")!;
    if (!p.cart.built) {
      if (!p.handcart) this.collect(shop);
      this.visit(shop);
      this.act({ op: "hitch" });
    }
    if (!p.cart.built) throw new Snag("Cart · " + p.notice);
    if (!p.cart.cargo) {
      const chest = w.chests.filter((c) => c.kind === "discovery" || c.kind === "guard")
        .sort((a, b) => route(p.name, a.zone).length - route(p.name, b.zone).length || Number(a.kind === "guard") - Number(b.kind === "guard"))[0];
      if (!chest) throw new Stop("rules make it impossible", "No chest is left to bring home");
      this.hitched(() => this.travel(chest.zone));
      const foe = () => w.mobs.find((m) => m.guard === chest.key && m.hp > 0);
      if (foe()) { this.act({ op: "unhitch" }); this.walk(foe()!, 200); this.fight(foe()); }
      this.hitched(() => this.walk(chest, 80));
      this.act({ op: "go", key: chest.key, x: chest.x, y: chest.y });
      this.until(() => p.openChest === chest.key, 200);
      if (!p.cart.hitched) this.hitch();
      this.act({ op: "loadCart", key: chest.key });
      if (!p.cart.cargo) throw new Snag("Load · " + p.notice);
    }
    this.hitched(() => this.goHome());
    for (let r = 0; r < 500; r += 60)
      for (let a = 0; a < 12; a++) {
        const at = { x: Math.round(r * Math.cos(a / 2)), y: Math.round((r * Math.sin(a / 2)) / 1.45) };
        if (!isBuildable(w, p, at, "crate")) continue;
        this.hitched(() => this.walk(at, 90));
        this.act({ op: "placeChest", ...at });
        if ("haul" in p.questHistory) return;
      }
    throw new Snag("Chest · " + p.notice);
  }
  private hitch() {
    const { p } = this;
    if (p.cart.hitched) return;
    this.travel(p.cart.zone);
    this.walk(p.cart, 70);
    this.settle();
    this.act({ op: "hitch" });
  }
  // A fight on the road drops the cart. Pick it up again and carry on.
  private hitched(go: () => void) {
    for (let i = 0; i < 12; i++) {
      this.hitch();
      try { go(); } catch (e) { if (!(e instanceof Snag)) throw e; }
      if (this.p.cart.hitched) return go();
    }
    throw new Snag("The cart never gets through");
  }
  defend() {
    const { w, p } = this;
    this.prepare();
    this.until(() => w.t >= p.shield, 3000);
    const before = p.defenses;
    if (!p.raidAt && !p.underAttack) this.act({ op: "raid" });
    if (!p.raidAt && !p.underAttack) throw new Snag("Raid · " + p.notice);
    for (let i = 0; i < 40 && p.defenses === before && (p.raidAt || p.underAttack); i++) this.patrol();
    if (p.defenses === before) throw new Stop("lost a fight", "The raid broke through · " + p.assault.report);
  }

  // --- A town that can stand on its own --------------------------------------------------
  // Wall, watch, spears, fires and someone to feed them, all really paid for.
  prepare() {
    const { p } = this;
    for (let n = 0; n < 60 && this.have("wood") < 60; n++) this.seek("wood");
    for (let n = 0; n < 60 && this.have("stone") < 24; n++) this.seek("stone");
    this.goHome();
    if (!p.wall) this.act({ op: "wall" });
    const town = p.residents.filter((r) => !r.specialty && !r.fallen);
    for (const r of town) {
      if (!r.rescue) this.act({ op: "rescuePriority", key: "on", i: r.id });
      if (!r.militia && r.job !== "guard" && r.job !== "archer") this.act({ op: "militia", i: r.id });
    }
    this.spears();
    this.fires(6);
    const keeper = town.find((r) => r.job === "food" && r.id !== town[0].id) ?? town.find((r) => r.job === "fletcher");
    if (keeper && !town.some((r) => r.job === "lamp")) this.act({ op: "priorities", key: keeper.job === "food" ? "lamp,food" : "lamp,fletcher", i: keeper.id });
  }
  // One wooden spear for everyone called up who has none.
  spears() {
    const { p } = this;
    if (!kitUnlocked(p, "woodenSpear")) return;
    const bare = p.residents.filter((r) => r.militia && !weaponType(r)).length - p.orders.length;
    if (bare < 1) return;
    if (this.have("spearShaft") < bare) this.pursueCraft("station-spearShaft", () => this.have("spearShaft") >= bare);
    this.goHome();
    while (this.have("plantCord") < bare) {
      while (available(p, "fiber") < 2) { this.seek("fiber"); this.goHome(); }
      this.component("plantCord");
    }
    this.unpack();
    for (let n = 0; n < bare; n++) this.act({ op: "kitCraft", key: "woodenSpear" });
    this.until(() => !p.orders.length, 1500);
  }
  fires(n: number) {
    const { w, p } = this;
    // Spears can leave the player beside a shelf. Lights only go outdoors.
    if (!this.home || p.zone.includes("/")) this.goHome();
    const lit = () => p.lighting.fixtures.filter((f) => !f.zone && lampOn(p, f)).length;
    const ring = [[-60, 60], [180, 110], [-430, 110], [-200, 220], [330, -10], [0, -200], [-300, -120], [200, 230]];
    for (const [x, y] of ring) for (const [dx, dy] of [[0, 0], [45, 0], [-45, 0], [0, 40], [0, -40]]) {
      if (lit() >= n) return;
      const at = { x: x + dx, y: y + dy };
      if (!placementReason(w, p, "campfire", at)) { this.act({ op: "placeLight", key: "campfire", ...at }); break; }
    }
  }

  // --- Regional recognition and outposts ----------------------------------------------------
  good(k: Good) {
    const { w, p } = this, patch = patches[k];
    if (!patch) throw new Snag("No patch for " + k);
    const [zone, x, y] = patch;
    this.travel(zone);
    this.walk({ x, y }, 90);
    this.settle();
    if (k === "honey") {
      const near = () => p.field.pouch.honey ?? 0, before = near();
      this.act({ op: "go", key: "patch-" + patchKeys.indexOf(k), x, y });
      this.until(() => p.interaction === "hive", 60);
      this.act({ op: "use", key: "comb-1" });
      if (near() === before) throw new Snag("Honey · " + p.notice);
      // Run from the bees.
      this.walk({ x: x - 120, y: y + 330 }, 60);
      return this.wait(200);
    }
    const mark = "g:" + p.zone + ":" + k;
    if (w.habitats.due[mark]) throw new Snag(k + " is growing back");
    this.act({ op: "go", key: "patch-" + patchKeys.indexOf(k), x, y });
    this.until(() => !!w.habitats.due[mark], 200);
  }
  reward(zone: Region) {
    const { p } = this;
    for (let tries = 0; tries < 6 && !p.field.offered.includes(zone); tries++) {
      this.upkeep();
      try {
        if (zone === "town") {
          for (const k of provinces.town.goods) if (!p.field.seen.includes("gather-" + k)) this.good(k);
          this.goHome();
          this.wait(30);
        } else if (zone === "Crossroads") {
          this.bring({ food: 6, wood: 3 });
          this.travel(zone);
          this.act({ op: "fieldContract" });
          if (!p.field.offered.includes(zone)) throw new Snag("Contract · " + p.notice);
        } else this.guardian(zone);
      } catch (e) {
        if (!(e instanceof Snag)) throw e;
        this.say("   snag: " + e.message);
        this.wait(600);
      }
    }
    if (!p.field.offered.includes(zone))
      throw new Stop(this.deaths.some((d) => d.zone === zone) ? "lost a fight" : "guide gave no usable step", `No recognition from ${zone} · ${p.notice}`);
    if (space(p) < 1) this.discard();
    this.act({ op: "fieldClaim", key: zone, i: 0 });
    if (!p.field.claimed.includes(zone)) throw new Snag("Claim · " + p.notice);
  }
  // Lives at home until something far off is due.
  bide(until: number) {
    const { w } = this;
    this.prepare();
    while (w.t < until - 600) {
      this.upkeep();
      this.goHome();
      this.wait(Math.min(400, until - w.t));
    }
  }
  bring(cost: Bill) {
    for (const [k, n] of bill(cost)) for (let i = 0; i < 40 && this.have(k) < n; i++) this.seek(k);
    if (bill(cost).some(([k, n]) => this.p[k] < n)) { this.goHome(); this.withdraw(cost); }
    if (bill(cost).some(([k, n]) => this.p[k] < n)) throw new Snag("Could not pack " + JSON.stringify(cost));
  }
  guardian(zone: Region) {
    const { w, p } = this, i = this.den(zone, "guardian"), d = dens[i];
    this.bring({ food: Math.min(20, Math.max(8, this.have("food") - 6)) });
    this.travel(zone);
    const m = () => w.mobs.find((x) => x.den === i && x.hp > 0);
    if (!m()) {
      this.bide(w.habitats.due[i] ?? 0);
      this.bring({ food: Math.min(20, Math.max(8, this.have("food") - 6)) });
      this.travel(zone);
      // It will not come out while anyone stands near its lair.
      const x = d.x + (d.x < 0 ? 470 : -470);
      this.walk({ x, y: d.y + 60 }, 60);
      if (!this.until(() => !!m(), 6000)) throw new Snag("The guardian is away");
    }
    this.walk(d, 260);
    for (let n = 0; n < 8 && m() && p.zone === zone; n++) this.fight(m(), 5000);
    if (m()) throw new Snag("The guardian still stands");
    this.tidy();
  }
  settlePost(zone: Region) {
    const { w, p } = this;
    for (let tries = 0; tries < 12 && !this.done("outpost-" + zone); tries++) {
      this.upkeep();
      const stage = w.habitats.posts[zone]?.stage ?? 0;
      if (p.gold < stage * 10) this.earn(stage * 10);
      this.bring({ food: 6, ...postCosts[stage] });
      this.travel(zone);
      this.walk(postSite, 90);
      this.act({ op: "fieldPost", i: stage });
      if ((w.habitats.posts[zone]?.stage ?? 0) === stage) this.say("post · " + p.notice);
    }
    if (!this.done("outpost-" + zone)) throw new Stop("guide gave no usable step", `The ${zone} post is unfinished · ${p.notice}`);
  }
  result(stop?: Outcome["stop"]): Outcome {
    const { w, p, start } = this;
    return {
      seed: w.terrain.seed,
      quests: questIds.filter((id) => id in p.questHistory).map((id) => ({ id, ticks: p.questHistory[id]! - start })).sort((a, b) => a.ticks - b.ticks),
      missing: this.left(),
      plans: allPlans.filter((k) => this.built.has(k)),
      regions: [...p.field.claimed],
      outposts: Object.keys(w.habitats.posts).filter((z) => this.done("outpost-" + z)),
      deaths: this.deaths,
      days: Math.round(((w.t - start) / dayTicks) * 10) / 10,
      ticks: w.t - start,
      deviations: this.deviations,
      ...(stop && { stop }),
      ops: [...this.ops].sort(),
      longestStep: Math.round(this.longestStep),
    };
  }
  finish(): Outcome {
    try {
      this.play();
    } catch (e) {
      if (e instanceof Stop) return this.result({ reason: e.reason, detail: e.message, goal: this.goal });
      throw e;
    }
    return this.result();
  }
}
export function freshSolo(seed = 5174) {
  // The preset is a fresh world on its own seed.
  if (seed !== 5174) return freshWorld(seed);
  const w = preset("fresh").world;
  addSoloNeighbor(w, true);
  return w;
}
export const autoplay = (seed?: number, budget?: number) => new Autoplayer(freshSolo(seed), budget).finish();
