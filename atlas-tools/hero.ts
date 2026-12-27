// Hands and feet for the automatic player. Everything goes through act() and
// tick(), which are the buttons and the clock. Both check that nothing else has
// touched the world in between, so a shortcut cannot slip in unnoticed.
import { atStation } from "../craft-site.ts";
import { civilianContact } from "../civilian-state.ts";
import { dayTicks, daylightTicks } from "../clock.ts";
import { warning } from "../combat.ts";
import { fits, furnitureCost, needed, stages, supplied, type Project } from "../construction.ts";
import { catalog, isTool, type Tool } from "../equipment.ts";
import { stackKey, stationAddress } from "../exchanges.ts";
import { coversNode } from "../footprints.ts";
import { dens } from "../field-data.ts";
import { equipReason, repairCost, type Gear } from "../gear.ts";
import { region, route } from "../geography.ts";
import { industryRecipes, recipeReason } from "../industry.ts";
import { available, isMaterial, owned, roomFor, space, type Material } from "../inventory.ts";
import { rescueUnlocked } from "../unlocks.ts";
import { mossSpot } from "../rescue.ts";
import { acrossGate, nightThreat } from "../night.ts";
import { repairCost as damageCost, rebuildCost } from "../night-damage.ts";
import { resinAvailable } from "../pine-resin.ts";
import { contacts } from "../rooms.ts";
import { containerRoom, containers, currentContainer } from "../storage.ts";
import { serviceFor } from "../stations.ts";
import { inTent } from "../tent.ts";
import { toolHeads, fromFlake, recovered, type ComponentKey } from "../axe-model.ts";
import { requiredTool, toolError } from "../tools.ts";
import type { Boar } from "../wildlife.ts";
import {
  command, dist, doors, interactionReach, isBuildable, tick,
  type Command, type Drop, type Kind, type Mob, type Player, type Point, type Site, type World,
} from "../world.ts";
import { enemiesFor } from "../rescue.ts";

export type Reason = "lost a fight" | "guide gave no usable step" | "rules make it impossible" | "ran out of time";
export class Stop extends Error {
  readonly reason: Reason;
  constructor(reason: Reason, detail: string) { super(detail); this.reason = reason; }
}
// A task that could not be finished this time. The caller may try again.
export class Snag extends Error {}
export type Bill = Partial<Record<Material, number>>;
export type Fight = { tick: number; zone: string; foe: string; won: boolean };

type Foe = Mob | Boar;
export const bill = (cost: object) => Object.entries(cost) as [Material, number][];

export class Hero {
  readonly w: World;
  readonly p: Player;
  readonly start: number;
  deadline: number;
  deaths: Fight[] = [];
  ops = new Set<string>();
  longestStep = 0;
  reaction = 5; // Ticks before a wind-up is noticed. A quarter of a second.
  trace?: (line: string) => void;
  private digest = "";
  private fighting = false;
  private rushing = false;

  constructor(w: World, budget: number) {
    this.w = w;
    this.p = w.players[0];
    this.start = w.t;
    this.deadline = w.t + budget;
    this.digest = this.look();
  }

  // --- The only two ways to change anything ---------------------------------
  private look() {
    const { w, p } = this;
    let pack = "", foes = 0, kept = 0;
    for (const s of p.bag) pack += s ? s.id + s.amount + "," : ",";
    for (const m of w.mobs) foes += m.hp + m.x;
    for (const m of p.rescue.enemies) foes += m.hp + m.x;
    for (const k in p.storage) kept += p.storage[k as Material];
    return [w.t, p.x, p.y, p.zone, p.hp, p.gold, p.xp, p.quest, p.invulnerable, p.hunger, p.rest, p.cool, p.townXP, p.wallHP,
      p.rescue.phase, Object.keys(p.questHistory).length, p.buildings.length, p.projects.length, p.residents.length, p.field.claimed.length,
      w.drops.length, foes, kept, pack].join("|");
  }
  private watch(change: () => void) {
    const { p } = this;
    const now = this.look();
    if (now !== this.digest) throw Error("Something changed the world without a command\n" + this.digest + "\n" + now);
    const { x, y, zone, dead } = p, exits = doors(p, this.w), from = p.controlledCharacterId;
    change();
    if (p.zone === zone && p.controlledCharacterId === from && !dead) this.longestStep = Math.max(this.longestStep, dist(p, { x, y }));
    else if (p.zone !== zone && !dead && p.controlledCharacterId === from) {
      const door = exits.some((d) => dist(d, { x, y }) < interactionReach + 30) ||
        (p.zone.startsWith(zone + "/") && dist(p.entrance, { x, y }) < 60);
      if (!door) throw Error(`Left ${zone} for ${p.zone} without using a door`);
    }
    this.digest = this.look();
  }
  act(c: Command) {
    this.ops.add(c.op);
    this.watch(() => command(this.w, this.p, c));
  }
  tick() {
    if (this.w.t >= this.deadline) throw new Stop("ran out of time", "Used every tick of the budget");
    this.watch(() => tick(this.w));
  }

  // --- Looking around -------------------------------------------------------
  get home() { return this.p.zone.split("/")[0] === this.p.name; }
  get clock() { return this.w.t % dayTicks; }
  get night() { return this.clock >= daylightTicks; }
  have(k: Material) { return owned(this.p, k); }
  building(kind: string) {
    return this.p.buildings.filter((b) => b.kind === kind).sort((a, b) => b.level - a.level)[0] as Site | undefined;
  }
  say(line: string) {
    const { w, p } = this;
    this.trace?.(`d${1 + Math.floor(w.t / dayTicks)} ${String(this.clock).padStart(5)} ${p.zone.padEnd(12)} hp${Math.round(p.hp)} f${p.food}+${p.storage.food} ${line}`);
  }

  // --- Time and danger ------------------------------------------------------
  // Waits, or walks on, one tick at a time and deals with whatever turns up.
  step() {
    this.tick();
    const { p } = this;
    if (p.dead) this.recover();
    if (p.controlledCharacterId !== undefined && !this.fighting) this.recover();
    if (!this.fighting && this.foes().length) this.fight();
    if (!this.fighting) this.snack();
  }
  until(done: () => boolean, limit: number) {
    for (let i = 0; i < limit && !done(); i++) this.step();
    return done();
  }
  wait(ticks: number) { this.until(() => false, ticks); }
  settle() { this.until(() => !this.p.target && this.p.cool <= this.w.t && this.p.anim <= this.w.t && this.p.harvest < 0, 60); }

  snack(at = 55) {
    const { p } = this;
    if (p.hp <= at && !p.dead && available(p, "food") >= 4) this.act({ op: "eat" });
  }

  // Enemies that have noticed the player, or soon will.
  foes(): Foe[] {
    const { w, p } = this;
    if (p.dead) return [];
    const range = p.zone === p.name ? 300 : this.rushing ? 95 : 165;
    const near: Foe[] = enemiesFor(w, p).filter((m) => m.hp > 0 && (m.threat?.target === p.id || p.rescue.enemies.includes(m) ||
      (dist(m, p) < range && (p.zone !== p.name || !acrossGate(p, m, p) || !!p.underAttack))));
    for (const b of w.boars) if (b.hp > 0 && b.zone === p.zone && b.target === p.id && dist(b, p) < 260) near.push(b);
    return near.sort((a, b) => dist(a, p) - dist(b, p));
  }
  private key(m: Foe) {
    const { w, p } = this;
    return "anchor" in m ? "boar-" + w.boars.indexOf(m) : "enemy-" + enemiesFor(w, p).indexOf(m);
  }
  // Where standing still would hurt, as far as the player can have seen.
  private dangers(foes: Foe[]) {
    const { w } = this, list: { x: number; y: number; r: number }[] = [];
    for (const m of foes) {
      const wolf = !("anchor" in m) && m.kind === "wolf" && (!m.species || m.species === "timberwolf");
      if (m.threat) {
        const { radius, progress } = warning(m.threat, w.t), left = m.threat.at - w.t;
        if (progress < 1 && (left * progress) / (1 - progress) < this.reaction) continue;
        const at = m.threat.move === "Sweep" ? m : m.threat;
        list.push({ x: at.x, y: at.y, r: radius + 14 });
      } else if (wolf) list.push({ x: m.x, y: m.y, r: 72 });
      else if (m.hp > 0) list.push({ x: m.x, y: m.y, r: 34 });
    }
    return list;
  }
  // Steps out of marked ground, staying close enough to strike back.
  private footwork(foes: Foe[], target: Foe) {
    const { w, p } = this, marks = this.dangers(foes);
    const cost = (at: Point, walk: number) => {
      let sum = walk * 0.12;
      for (const m of marks) sum += 9 * Math.max(0, m.r - dist(at, m));
      const gap = dist(at, target);
      return sum + Math.abs(gap - 88) * (gap > 105 ? 1.6 : 0.5);
    };
    let best = { x: p.x, y: p.y }, least = cost(p, 0);
    for (let i = 0; i < 16; i++)
      for (const r of [35, 75, 125]) {
        const angle = (i * Math.PI) / 8;
        const at = this.reachable(p.x + r * Math.cos(angle), p.y + (r * Math.sin(angle)) / 1.45);
        const n = cost(at, dist(at, p)) + (dist(at, p) < r * 0.6 ? 20 : 0);
        if (n < least - 4) [best, least] = [at, n];
      }
    if (dist(best, p) > 8) {
      if (!p.target || dist(p.target, best) > 14) this.act({ op: "go", key: "", x: best.x, y: best.y });
    } else if (p.target && w.t % 4 === 0) this.act({ op: "stop" });
  }
  private reachable(x: number, y: number) {
    const { p } = this;
    if (inTent(p)) return { x: Math.max(-160, Math.min(160, x)), y: Math.max(20, Math.min(165, y)) };
    return { x: Math.max(-915, Math.min(915, x)), y: Math.max(-565, y) };
  }
  // Fights until nothing nearby is hostile. A chosen target is hunted down.
  fight(chosen?: Foe, limit = 6000) {
    const { w, p } = this;
    if (this.fighting) return;
    this.fighting = true;
    const zone = p.zone, first = chosen ?? this.foes()[0];
    const label = first ? ("species" in first && first.species) || first.kind : "";
    try {
      if (p.cart.hitched) this.act({ op: "unhitch" });
      this.arm();
      for (let i = 0; i < limit; i++) {
        if (p.dead || p.zone !== zone) return;
        const foes = this.foes();
        if (chosen && chosen.hp > 0 && !foes.includes(chosen)) foes.push(chosen);
        // Guardians are shielded by whatever they have summoned.
        const helpers = foes.filter((m) => "parentDen" in m && m.parentDen !== undefined && dist(m, p) < 420);
        const target = helpers[0] ?? (chosen && chosen.hp > 0 ? chosen : foes[0]);
        if (!target || ("zone" in target && target.zone !== zone)) return;
        this.snack(p.food > 16 ? 60 : 45);
        const gap = dist(p, target);
        if (p.cool <= w.t && gap < interactionReach - 3 && p.motion.rollUntil <= w.t) {
          this.act("anchor" in target && target.target === p.id ? { op: "use" } : { op: "go", key: this.key(target), x: target.x, y: target.y });
          if (p.cool <= w.t && !p.equipped.spear) this.arm();
        }
        this.footwork(foes, target);
        this.tick();
      }
    } finally {
      this.fighting = false;
      if (p.dead) {
        this.deaths.push({ tick: w.t, zone, foe: label, won: false });
        this.say("Fell to " + label);
      }
    }
    if (p.dead) this.recover();
  }
  // Keeps a working weapon in hand.
  arm() {
    const { p } = this;
    const worn = p.wornGear.spear;
    const power = (g?: Gear, id?: string) => (g ? 10 + g.level * 5 + g.base.value : id ? 5 : 0);
    const usable = (g: Gear | undefined, hp: number | undefined) => (g?.durability ?? 1) > 0 && (hp ?? 1) > 0;
    let best = p.equipped.spear && usable(worn, isTool(p.equipped.spear) ? p.toolCondition.spear?.hp : 1) ? power(worn, "spear") : 0, at = -1;
    p.bag.forEach((s, i) => {
      if (!s || isMaterial(s.id) || catalog[s.id].slot !== "spear" || s.gear?.source === "Reed’s practice spear") return;
      if ((s.gear && equipReason(p, s.gear)) || !usable(s.gear, s.tool?.hp)) return;
      if (power(s.gear, s.id) > best) [best, at] = [power(s.gear, s.id), i];
    });
    if (at >= 0) this.act({ op: "equip", key: p.bag[at]!.id, i: at });
    if (!best && !toolError(p, "axe") && p.meleeSlot !== "axe") this.act({ op: "selectMelee", key: "axe" });
    if (best && p.meleeSlot !== "spear") this.act({ op: "selectMelee", key: "spear" });
  }
  // Wears anything better than what is on.
  dress() {
    const { p } = this;
    for (let n = 0; n < 12; n++) {
      const worth = (g?: Gear) => (g ? g.level * 2 + ["common", "uncommon", "rare", "epic", "legendary", "mythic"].indexOf(g.rarity) * 3 : 0);
      const i = p.bag.findIndex((s) => s?.gear && !isMaterial(s.id) && !isTool(s.id) && catalog[s.id].slot !== "spear" && catalog[s.id].slot !== "ranged" &&
        !equipReason(p, s.gear) && s.gear.durability !== 0 && worth(s.gear) > worth(p.wornGear[catalog[s.id].slot]));
      if (i < 0) break;
      this.act({ op: "equip", key: p.bag[i]!.id, i });
    }
    this.arm();
  }

  // After a fall someone else takes over, or the player wakes at home.
  recover() {
    const { w, p } = this;
    if (p.dead) this.act({ op: "respawn" });
    if (p.controlledCharacterId === undefined) return;
    if (this.fighting) return;
    const founder = p.founder!;
    this.fighting = true; // Only the walk back matters now.
    try {
      const zone = founder.escort?.zone ?? p.name;
      if (founder.fallen) {
        if (!p.food) {
          if (!this.home) this.travel("town");
          this.withdraw({ food: 3 });
        }
        if (p.food) {
          this.travel(zone);
          this.walk(founder, 80);
          this.act({ op: "aidRevive", i: 1000000 });
        }
      }
      if (!founder.fallen) this.act({ op: "switchCharacter", i: 1000000 });
    } catch (e) {
      if (!(e instanceof Snag)) throw e;
    } finally {
      this.fighting = false;
    }
    if (p.controlledCharacterId !== undefined && this.deaths.length > 12)
      throw new Stop("lost a fight", "The founder could not be brought back · " + p.notice);
    if (w.t > this.deadline) throw new Stop("ran out of time", "While recovering");
  }

  // --- Walking --------------------------------------------------------------
  walk(to: Point, reach = 50, limit = 1500) {
    const { p } = this, zone = p.zone;
    const at = () => dist(p, to) <= reach;
    for (let i = 0; i < limit && !at(); i++) {
      if (p.zone !== zone) throw new Snag("Left " + zone + " on the way");
      if (!p.target) this.act({ op: "go", key: "", x: to.x, y: to.y });
      this.step();
    }
    if (!at()) throw new Snag(`Could not reach ${Math.round(to.x)},${Math.round(to.y)} in ${zone}`);
    if (p.target) this.act({ op: "stop" });
  }
  // A click on something. It is used on arrival.
  use(key: string, at: Point, done: () => boolean, limit = 1200) {
    const { p } = this;
    for (let i = 0; i < limit && !done(); i++) {
      if (!p.target && p.cool <= this.w.t) this.act({ op: "go", key, x: at.x, y: at.y });
      if (done()) break;
      this.step();
    }
    if (!done()) throw new Snag(`Could not use ${key} · ${p.notice}`);
  }
  leave() {
    const { p, w } = this;
    if (!p.zone.includes("/")) return;
    const zone = p.zone, out = doors(p, w).find((d) => d.kind === "Outside")!;
    this.use("Outside", out, () => p.zone !== zone);
  }
  travel(to: string) {
    const { p, w } = this, goal = to === p.name ? "town" : to;
    for (let hops = 0; hops < 12; hops++) {
      this.leave();
      if (region(p.zone) === region(goal)) return;
      const next = route(p.zone, goal, undefined, w)[1];
      const exit = doors(p, w).find((d) => region(d.kind) === next);
      if (!exit) throw new Snag(`No trail from ${p.zone} to ${goal}`);
      const zone = p.zone;
      this.rushing = true;
      try { this.use(exit.kind, exit, () => p.zone !== zone, 2500); } finally { this.rushing = false; }
    }
    throw new Snag("Never arrived in " + to);
  }
  enter(b: Site) {
    const { p } = this;
    if (p.zone === p.name + "/" + b.kind && p.roomId === b.uid) return;
    this.goHome();
    this.use(b.kind, b, () => p.zone === p.name + "/" + b.kind);
    if (p.roomId !== b.uid) throw new Snag("Entered another " + b.kind);
  }
  goHome() { this.travel("town"); }
  // Stands at a workshop with its menu open.
  visit(b: Site) {
    const { p } = this;
    if (b.kind === "forge") return this.enter(b);
    this.goHome();
    if (!atStation(p, b) || dist(p, b) > 80) this.walk(b, 78);
    this.settle();
    this.act({ op: "go", key: b.kind, x: b.x, y: b.y });
    this.settle();
  }

  // --- Packs and shelves ----------------------------------------------------
  open(id: string) {
    const { p } = this;
    const c = containers(p).find((s) => s.id === id && s.uid);
    const b = c && p.buildings.find((s) => s.uid === c.uid);
    if (!c || !b) throw new Snag("No such container");
    if (currentContainer(p)?.id === id) return;
    const place = Number(id.split("-")[1]);
    if (b.kind === "crate") {
      this.goHome();
      this.walk(b, 80);
      this.act({ op: "go", key: "crate", x: b.x, y: b.y });
      return void this.until(() => currentContainer(p)?.id === id, 20);
    }
    this.enter(b);
    this.use("placed-" + id.slice(id.indexOf("-") + 1), b.placed![place], () => currentContainer(p)?.id === id, 300);
  }
  // Takes what is missing from the pack out of town storage, as far as it goes.
  withdraw(cost: Bill) {
    const { p } = this;
    // Branches serve as wood, and pebbles as stone.
    const likes = (k: Material): Material[] => (k === "wood" ? [k, "branch"] : k === "stone" ? [k, "pebble"] : [k]);
    for (const [want, n] of bill(cost)) for (const k of likes(want))
      for (let tries = 0; tries < 12 && p[want] < n && p.storage[k] > 0; tries++) {
        const c = containers(p).find((s) => s.uid && s.slots.some((x) => x?.id === k && !x.special));
        if (!c) break;
        if (roomFor(p, k) < 1) this.unpack(k);
        this.open(c.id);
        const slot = currentContainer(p)?.slots.findIndex((x) => x?.id === k && !x.special) ?? -1;
        if (slot < 0) continue;
        const amount = Math.min(n - p[want], currentContainer(p)!.slots[slot]!.amount, roomFor(p, k), 20);
        const before = p[k];
        if (amount > 0) this.act({ op: "take", key: k, i: slot, x: -1, y: amount });
        if (p[k] === before) break;
      }
  }
  // What stays in the pack when the rest goes on a shelf.
  private keep(k: Material) { return k === "food" ? 20 : k === "arrow" ? 40 : 0; }
  unpack(except?: Material) {
    const { p } = this;
    if (!containers(p).some((c) => c.uid)) return false;
    const spare = () => p.bag.findIndex((s, i) => !!s && isMaterial(s.id) && s.id !== except && !["wheel", "handcart", "huntingKnife", "basket"].includes(s.id) &&
      (this.keep(s.id) === 0 || p.bag.slice(0, i).reduce((n, x) => n + (x?.id === s.id ? x.amount : 0), 0) >= this.keep(s.id)) &&
      containers(p).some((c) => c.uid && containerRoom(c, s.id as Material) > 0));
    let moved = false;
    for (let n = 0; n < 60; n++) {
      const i = spare();
      if (i < 0) break;
      const k = p.bag[i]!.id as Material;
      const here = currentContainer(p);
      const c = here && containerRoom(here, k) > 0 ? here : containers(p).find((s) => s.uid && containerRoom(s, k) > 0)!;
      this.open(c.id);
      const before = p.bag[i]?.amount;
      this.act({ op: "store", key: k, i, x: -1, y: 0 });
      if (p.bag[i]?.amount === before) break;
      moved = true;
    }
    return moved;
  }
  // Keeps gear for the watch and drops what nobody needs.
  discard() {
    const { p } = this;
    for (let n = 0; n < 30 && space(p) < 5; n++) {
      const i = p.bag.findIndex((s) => s && !isMaterial(s.id) && s.id !== "bow" && s.gear?.source !== "Reed’s practice spear" && !s.gear?.sockets.length);
      const junk = i >= 0 ? i : p.bag.findIndex((s) => s && ["bone", "antler", "rawMeat", "rawSinew"].includes(s.id));
      if (junk < 0) return;
      this.settle();
      this.act({ op: "dropStack", key: p.bag[junk]!.id, i: junk, y: p.bag[junk]!.amount });
    }
  }

  // --- Gathering ------------------------------------------------------------
  pickUp(d: Drop, processing: string[] = []) {
    const { w, p } = this;
    if (!w.drops.includes(d)) return;
    this.walk(d, 70);
    this.settle();
    if (!w.drops.includes(d)) return;
    this.act({ op: "pickup", i: d.id });
    if (!("carcass" in d) || !d.carcass) return;
    for (const key of processing) {
      const part = () => d.portions?.find((s) => s.key === key);
      for (let i = 0; i < 400 && w.drops.includes(d) && part() && !part()!.done; i++) {
        if (dist(p, d) > 100) this.walk(d, 70);
        if (p.activeCarcass !== d.id) this.act({ op: "pickup", i: d.id });
        if (!d.processing) this.act({ op: "processCarcass", key, i: d.id });
        if (!d.processing) break;
        this.step();
      }
    }
  }
  // Collects whatever lies about nearby.
  tidy(range = 330) {
    const { w, p } = this;
    for (let n = 0; n < 12; n++) {
      const d = w.drops.filter((s) => s.zone === p.zone && (s.roomId ?? 0) === p.roomId && dist(s, p) < range && (s.owner === undefined || s.owner === p.id) &&
        !("returned" in s && s.returned) && !("carcass" in s && s.carcass) &&
        (s.kind === "gold" || s.kind === "gem" ? true : s.kind === "recipe" ? !p.recipes.includes(s.recipe) : s.kind === "gear" ? space(p) > 5 : roomFor(p, s.kind) >= s.amount && space(p) > 1))
        .sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (!d) break;
      this.pickUp(d);
      if (w.drops.includes(d)) break;
    }
  }
  harvest(n: World["nodes"][number]) {
    const { w, p } = this, tool = requiredTool(n.kind);
    if (p.zone !== n.zone) this.travel(n.zone);
    for (let i = 0; i < 1500 && !n.ready; i++) {
      if (tool && toolError(p, tool)) return;
      if (p.harvest < 0 ? !p.target : w.t + 1 >= p.cool) this.act({ op: "go", key: n.kind, x: n.x, y: n.y });
      this.step();
    }
    this.settle();
    if (tool || n.kind === "mushroom" || n.kind === "herb") this.tidy(150);
  }
  resin(i: number) {
    const { w, p } = this, n = w.nodes[i];
    this.travel(n.zone);
    for (let tries = 0; tries < 6 && resinAvailable(w, i); tries++) {
      this.walk(n, 80);
      this.settle();
      this.act({ op: "go", key: "resin-" + i, x: n.x, y: n.y });
      if (p.activePine !== i) { this.wait(5); continue; }
      const key = (w.resin[i]?.elapsed ?? 0) < 40 ? "loosen" : "collect";
      this.act({ op: "gatherResin", key, i });
      this.until(() => !p.resinStep, 120);
      if (toolError(p, "axe")) return;
    }
  }
  // Follows a boar until it falls, then dresses it.
  hunt(b: Boar, parts = ["hide", "rawSinew"]) {
    const { w, p } = this;
    this.travel(b.zone);
    this.arm();
    for (let tries = 0; tries < 8 && b.hp > 0; tries++) {
      this.walk(b, 95);
      this.fight(b, 900);
    }
    if (b.hp > 0) throw new Snag("The boar got away");
    this.settle();
    const body = w.drops.filter((d) => "carcass" in d && d.carcass && d.owner === p.id && d.zone === p.zone).sort((x, y) => dist(x, p) - dist(y, p))[0];
    if (body) this.pickUp(body, parts);
    this.tidy(200);
  }

  // --- Making ---------------------------------------------------------------
  component(key: ComponentKey) {
    const { p } = this;
    this.settle();
    this.act({ op: "makeComponent", key });
    if (!p.craft) throw new Snag(key + " · " + p.notice);
    this.craft(400);
  }
  private craft(limit: number) {
    const { p } = this;
    for (let i = 0; i < limit && p.craft; i++) {
      if (/^Hold/.test(p.craft.paused)) this.act({ op: "holdComponent", key: p.craft.id });
      this.step();
    }
    if (p.craft) { this.act({ op: "cancelCraft" }); throw new Snag("Craft unfinished · " + p.notice); }
  }
  // Assembles, equips or mends one of the four hand tools from raw supplies.
  tool(id: Tool) {
    const { p } = this, head = toolHeads[id];
    const usable = p.bag.findIndex((s) => s?.id === id && (s.tool?.hp ?? 0) > 0 && (!s.gear || (!equipReason(p, s.gear) && s.gear.source !== "Reed’s practice spear")));
    if (usable >= 0 && toolError(p, id)) return this.act({ op: "equip", key: id, i: usable });
    const part = (k: "head" | "cord") => {
      if (k === "cord") return available(p, "plantCord") ? undefined : this.component("plantCord");
      if (available(p, head)) return;
      if (fromFlake(id) && !available(p, "flake")) this.component("flake");
      this.component(head);
    };
    const parts = p.equipped[id] === id && !p.wornGear[id] ? p.toolCondition[id]?.parts : undefined;
    if (parts) {
      for (const [slot, piece] of Object.entries(parts)) {
        if (piece.hp > 0) continue;
        if (slot !== "handle") part(slot as "head" | "cord");
        const key = slot === "handle" ? "wood" : slot === "head" ? head : "plantCord";
        // Anything that turns up meanwhile interrupts the work.
        for (let n = 0; n < 5 && !(p.toolCondition[id]?.parts?.[slot as "head"].hp); n++) {
          this.settle();
          this.act({ op: "serviceTool", key: id + ":" + key });
          this.until(() => !p.toolCondition[id]?.service || this.foes().length > 0, 150);
        }
      }
      if (toolError(p, id)) throw new Snag("Mending the " + id + " · " + p.notice);
      return;
    }
    if (p.wornGear[id] && !p.toolCondition[id]?.hp && this.mendGear(p.wornGear[id]!)) return;
    if (!recovered(p, id)?.head) part("head");
    part("cord");
    this.settle();
    this.act({ op: "assembleTool", key: id + ":plantCord" });
    if (!p.craft) throw new Snag(id + " · " + p.notice);
    this.craft(500);
    const i = p.bag.findIndex((s) => s?.id === id && !s.gear);
    if (i >= 0 && toolError(p, id)) this.act({ op: "equip", key: id, i });
  }
  mendGear(g: Gear) {
    const { p } = this;
    const kind = serviceFor(g), b = this.building(kind);
    if (!b || b.workItem) return false;
    const cost = repairCost(g, p.wornGear.spear === g ? p.toolCondition.spear : undefined);
    if (bill(cost).some(([k, n]) => this.have(k) < n)) return false;
    this.visit(b);
    const bag = p.bag.findIndex((s) => s?.gear === g);
    this.act({ op: "putWork", key: g.uid, i: bag, x: b.uid ?? 0 });
    if (!b.workItem) return false;
    this.act({ op: "repairGear", key: g.uid, i: -2, x: b.uid ?? 0 });
    this.act({ op: bag < 0 ? "equipWork" : "takeWork", key: g.uid, x: b.uid ?? 0 });
    return !b.workItem;
  }
  collect(b: Site) {
    const { p } = this;
    if (!b.finished?.some(Boolean)) return;
    if (!atStation(p, b)) this.visit(b);
    b.finished.forEach((s, i) => {
      if (!s) return;
      if (!isMaterial(s.id) ? !space(p) : roomFor(p, s.id) < 1) return;
      this.act({ op: "collectCraft", key: stackKey(s), i, x: -1, y: stationAddress(p, b) });
    });
  }
  // Works a batch at its station and stays to feed the fire.
  produce(key: string, count = 1) {
    const { w, p } = this, r = industryRecipes[key];
    const b = p.buildings.filter((s) => s.kind === r.kind && s.level >= r.level)[0];
    if (!b) throw new Snag("No workshop for " + key);
    this.visit(b);
    const why = recipeReason(p, b, key);
    if (why) throw new Snag(key + " · " + why);
    this.collect(b);
    const y = stationAddress(p, b);
    const made = () => (b.finished ?? []).reduce((n, s) => n + (s?.id === r.id ? s.amount : 0), 0);
    const before = made();
    if (b.industry?.paused) this.act({ op: "industryPause", x: 0, y });
    if (r.heat) this.act({ op: "industryAuto", key: "wood", x: 1, y });
    const waiting = b.industry?.queue.find((o) => o.key === key && !o.delegate);
    if (!waiting && key !== "basket") this.act({ op: "industryQueue", key, i: count, x: 0, y });
    if (key !== "basket" && !b.industry?.queue.length) throw new Snag(key + " · " + p.notice);
    const limit = r.ticks * count * 3 + 800;
    let idle = 0, last = "";
    for (let i = 0; i < limit; i++) {
      if (!atStation(p, b)) this.visit(b);
      if (key === "basket" && !b.industry?.manual) {
        if (made() > before) break;
        this.settle();
        this.act({ op: "industryWeave", key, i: 1, x: 0, y });
      } else if (!b.industry?.queue.length) break;
      else if (!b.industry.manual && p.cool <= w.t) this.act({ op: "industryWork", x: 1, y });
      this.step();
      // Nothing moves when a supply has run out. Hand the problem back.
      const now = made() + ":" + (b.industry?.queue[0]?.elapsed ?? 0);
      idle = now === last ? idle + 1 : 0;
      last = now;
      if (idle > 90) break;
    }
    const got = made() - before;
    for (let n = 0; n < 6 && b.industry?.queue.length; n++) this.act({ op: "industryCancel", key: b.industry.queue[0].key, i: 0, y });
    this.collect(b);
    if (!got) throw new Snag(key + " unfinished · " + p.notice);
  }
  tan(input: "hide" | "rawSinew" = "hide") {
    const { w, p } = this, racks = p.buildings.filter((s) => s.kind === "rack");
    if (!racks.length) throw new Snag("No rack");
    for (const b of racks) {
      if (b.batch?.worker) continue;
      this.visit(b);
      if (b.batch) {
        this.until(() => w.t >= b.batch!.ready, 1300);
        this.act({ op: "go", key: "rack", x: b.x, y: b.y });
        this.act({ op: "tan", key: "collect", i: b.uid });
        if (!b.batch) return;
      }
      if (!p[input]) { this.withdraw({ [input]: 1 }); this.visit(b); }
      const x = p.bag.findIndex((s) => s?.id === input);
      if (x < 0) throw new Snag("No " + input);
      this.act({ op: "tan", key: input === "hide" ? "load" : "dry", i: b.uid, x });
      if (!b.batch) throw new Snag("Rack · " + p.notice);
      const { ready } = b.batch;
      this.until(() => w.t >= ready, 1300);
      if (dist(p, b) > 100) this.visit(b);
      this.act({ op: "go", key: "rack", x: b.x, y: b.y });
      this.act({ op: "tan", key: "collect", i: b.uid });
      return;
    }
  }

  // --- Building -------------------------------------------------------------
  // Open ground near the middle of town, away from grass and flint.
  spot(kind: Kind) {
    const { w, p } = this, all: Point[] = [];
    for (let y = -240; y <= 240; y += 20) for (let x = -480; x <= 480; x += 20) all.push({ x, y });
    const centre = kind === "tower" ? { x: 330, y: 60 } : { x: -40, y: 10 };
    const open = all.filter((at) => isBuildable(w, p, at, kind)).sort((a, b) => dist(a, centre) - dist(b, centre));
    const free = (at: Point) => !w.nodes.some((n) => n.zone === p.name && coversNode({ ...at, kind }, n));
    return open.find(free) ?? open[0];
  }
  place(kind: Kind) {
    const { p } = this;
    this.goHome();
    const at = this.spot(kind);
    if (!at) throw new Snag("No open ground for a " + kind);
    this.act({ op: "build", key: kind, ...at });
    const j = p.projects.find((s) => s.kind === kind && !s.upgrade);
    if (!j) throw new Snag(kind + " · " + p.notice);
    return j;
  }
  raise(kind: Kind) {
    const { p } = this, b = p.buildings.filter((s) => s.kind === kind).sort((x, y) => y.level - x.level)[0];
    this.goHome();
    this.act({ op: "upgrade", i: p.buildings.indexOf(b) });
    const j = p.projects.find((s) => s.upgrade === b.uid);
    if (!j) throw new Snag("Upgrade " + kind + " · " + p.notice);
    return j;
  }
  // Delivers and hammers until finished or until something runs out.
  construct(j: Project) {
    const { w, p } = this;
    for (let i = 0; i < 9000 && p.projects.includes(j); i++) {
      if (!supplied(j)) {
        const cost = stages(j.kind, j.fromLevel)[j.stage].cost, short: Bill = {};
        for (const [k] of bill(cost)) if (needed(j, k) > 0) short[k] = needed(j, k);
        if (bill(short).some(([k, n]) => p[k] < n)) this.withdraw(short);
        if (!bill(short).some(([k]) => p[k] > 0)) return false;
        this.goHome();
        this.walk(j, 85);
        this.act({ op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
        if (p.projects.includes(j) && !supplied(j) && bill(short).every(([k]) => needed(j, k) <= 0 || !this.have(k))) return false;
      } else {
        if (toolError(p, "hammer")) return false;
        if (p.zone !== p.name) this.goHome();
        if (dist(p, j) > 100) this.walk(j, 85);
        if (p.cool <= w.t) this.act({ op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
        this.step();
      }
    }
    this.settle();
    return !p.projects.includes(j);
  }
  furnish(kind: Kind, index: number) {
    const { p } = this;
    const free = (b: Site) => {
      for (let y = 30; y <= 280; y += 10) for (let x = -440; x <= 440; x += 20) if (fits(b, { x, y }, -1)) return { x, y };
    };
    const lacks = (b: Site) => kind === "house" && index < 2 && !b.placed?.some((f) => f.index === 1 - index);
    const b = p.buildings.filter((s) => s.kind === kind && (kind !== "tent" || s.placed!.filter((f) => f.index === 0).length < 2) && free(s))
      // A smith wants a hearth and a spare bed under one roof.
      .sort((x, y) => Number(lacks(x)) - Number(lacks(y)))[0];
    if (!b) throw new Snag("No room in a " + kind);
    if (bill(furnitureCost(kind, index)).some(([k, n]) => this.have(k) < n)) throw new Snag("Missing supplies for furniture");
    this.enter(b);
    const count = b.placed!.length;
    this.act({ op: "furnish", key: index + "-0", i: -1, ...free(b)! });
    if (b.placed!.length === count) throw new Snag("Furnish · " + p.notice);
    this.leave();
  }

  // --- People ---------------------------------------------------------------
  meet(key: string) {
    const { p } = this, base = contacts.find((c) => c.kind === key)!;
    this.travel(base.zone);
    const at = civilianContact(p, key, base);
    this.use("meet" + key, at, () => p.interaction === "meet" + key && dist(p, at) < interactionReach - 5);
  }
  // Carries a meal to anyone who has fallen in town.
  aid() {
    const { p } = this;
    for (const r of p.residents) {
      if (!(r.fallen || (r.wounded && r.hp <= 0)) || r.controlled || (r.escort && r.escort.zone !== p.name)) continue;
      if (!p.food) this.withdraw({ food: 4 });
      if (!p.food) return;
      this.goHome();
      this.walk(r, 80);
      this.act({ op: "aidRevive", i: r.id });
    }
  }
  // Mends whatever the night left broken.
  mend() {
    const { p } = this;
    for (let n = 0; n < 40; n++) {
      if (toolError(p, "hammer")) return;
      const b = p.buildings.find((s) => s.raidDamage && this.have("wood") >= damageCost(s).wood);
      const ruin = p.rubble.find((s) => this.have("wood") >= rebuildCost(s).wood && this.have("stone") >= rebuildCost(s).stone);
      const at = b ?? ruin;
      if (!at) break;
      this.goHome();
      this.walk(at, 85);
      this.settle();
      this.act(b ? { op: "repairSite", key: b.kind, i: p.buildings.indexOf(b) } : { op: "rebuildSite", key: ruin!.kind, i: p.rubble.indexOf(ruin!) });
      this.settle();
    }
    for (let n = 0; n < 6 && p.wall && p.wallHP < p.wall * 90 - 30 && this.have("stone") >= 5; n++) {
      this.goHome();
      this.act({ op: "mend" });
    }
  }
  // Goes to bed. Wakes for intruders, deals with them and lies down again.
  sleep() {
    const { w, p } = this;
    const bed = p.buildings.find((b) => (b.kind === "tent" || b.kind === "house") && b.placed?.some((f) => f.index === 0));
    if (!bed) return false;
    const dawn = w.t + dayTicks - this.clock;
    for (let tries = 0; tries < 60 && w.t < dawn && this.night; tries++) {
      const danger = nightThreat(w, p);
      if (danger || p.underAttack || p.raidAt) { this.patrol(); if (w.t >= dawn) break; }
      this.enter(bed);
      const i = bed.placed!.findIndex((f) => f.index === 0);
      this.walk(bed.placed![i], 60);
      this.settle();
      this.act({ op: "sleep", key: "dawn" });
      this.tick();
      if (!p.sleepUntil) { this.wait(20); continue; }
      for (let n = 0; n < dayTicks && p.sleepUntil; n++) this.tick();
      if (p.dead) this.recover();
    }
    return true;
  }
  // Clears intruders out of town.
  patrol() {
    const { w, p } = this;
    this.goHome();
    for (let n = 0; n < 25; n++) {
      const m = w.mobs.filter((x) => x.zone === p.name && x.hp > 0 && (!acrossGate(p, x, p) || p.underAttack)).sort((a, b) => dist(a, p) - dist(b, p))[0];
      if (!m) {
        if (!p.underAttack && !p.raidAt) return;
        this.walk({ x: 380, y: 130 }, 60);
        this.wait(20);
        n -= 0.9;
        continue;
      }
      if (dist(m, p) > 110) {
        for (let i = 0; i < 60 && m.hp > 0 && dist(m, p) > 110; i++) {
          if (!p.target || i % 8 === 0) this.act({ op: "go", key: "", x: m.x, y: m.y });
          this.tick();
          if (p.dead) return this.recover();
        }
      }
      if (m.hp > 0) this.fight(m, 900);
    }
  }
  rescue() {
    const { p } = this;
    if (!rescueUnlocked(p)) throw new Snag("Moss is not there yet");
    this.travel("Outskirts");
    for (let i = 0; i < 1200 && p.rescue.phase === "waiting"; i++) {
      if (!p.target) this.act({ op: "go", key: "", ...mossSpot });
      this.step();
    }
    for (let i = 0; i < 6000 && p.rescue.phase === "fighting"; i++) {
      if (this.foes().length) this.fight(); else this.step();
    }
    if (p.rescue.phase !== "saved") throw new Snag("The rescue failed");
  }
  den(zone: string, rank: string) { return dens.findIndex((d) => d.zone === zone && d.rank === rank); }
}
