// Explains every change in a town's possessions by something that visibly
// happened: an order completed, a patch was cut, a meal was eaten. Whatever has
// no such cause is an error. Test support for sequences.test.ts.
import { dayTicks } from "./clock.ts";
import { founderId } from "./character-control.ts";
import { isMaterial, type Stack } from "./inventory.ts";
import { census, line, loaded, minus, plus, show, type Totals } from "./sequence-census.ts";
import type { Resident } from "./residents.ts";
import type { Player, World } from "./world.ts";

type Recipe = { cost: Totals; makes: Totals };
// Written out rather than read from the game, so a changed recipe is noticed.
export const recipes: Record<string, Recipe> = {
  ...Object.fromEntries(
    Object.entries(loaded).map(([k, cost]) => [k, { cost, makes: { [k]: { copper: 1, tin: 1, bronze: 10, ironBloom: 1, charcoal: 2 }[k]! } }]),
  ),
  plank: { cost: { wood: 4 }, makes: { plank: 2 } },
  binding: { cost: { fiber: 2 }, makes: { binding: 1 } },
  spearhead: { cost: { stone: 2, wood: 1 }, makes: { spearhead: 1 } },
  bowStave: { cost: { wood: 3 }, makes: { bowStave: 1 } },
  bowstring: { cost: { fiber: 3 }, makes: { bowstring: 1 } },
  spearShaft: { cost: { wood: 2 }, makes: { spearShaft: 1 } },
  fieldAxe: { cost: { axeHead: 1, wood: 1, plantCord: 1 }, makes: { "item:axe": 1 } },
  basket: { cost: { reed: 3, fern: 2 }, makes: { basket: 1 } },
  arrowShaft: {cost:{wood:1},makes:{arrowShaft:1}},
  arrowPoint: {cost:{flake:1},makes:{arrowPoint:1}},
  fletching: {cost:{flightFeather:1},makes:{fletching:1}},
  arrow: { cost: { arrowShaft:1,arrowPoint:1,fletching:1,fiber:1,treeResin:1 }, makes: { arrow: 10 } },
  wheel: { cost: { wood: 2, plank: 1 }, makes: { wheel: 1 } },
  handcart: { cost: { wood: 4, plank: 2, leather: 1, wheel: 2 }, makes: { handcart: 1 } },
  fitting: { cost: { copper: 1, wood: 1 }, makes: { fitting: 1 } },
  stoneEdge: { cost: { stone: 2 }, makes: { stoneEdge: 1 } },
  stoneWeight: { cost: { stone: 2 }, makes: { stoneWeight: 1 } },
  stoneClub: { cost: { stoneWeight: 1, wood: 2, binding: 1 }, makes: { "gear:club": 1 } },
  wildwoodHat: { cost: { hide: 1, binding: 1 }, makes: { "gear:beret": 1 } },
  hammerHead: { cost: { stone: 1 }, makes: { hammerHead: 1 } },
  plantCord: { cost: { fiber: 2 }, makes: { plantCord: 1 } },
  flake: { cost: { flintStone: 1 }, makes: { flake: 1 } },
};
const kitWork: Record<string, Recipe> = {
  woodenSpear: { cost: { spearShaft: 1, plantCord: 1 }, makes: { "kit:woodenSpear": 1 } },
  basket: { cost: { reed: 3, fern: 2 }, makes: { "kit:basket": 1 } },
  sickle: { cost: { wood: 1, flake: 1, plantCord: 1 }, makes: { "kit:sickle": 1 } },
};
export const stageCosts: Record<string, Totals[]> = {
  crate: [{ wood: 6 }],
  rack: [{ wood: 6, stone: 2 }],
  tent: [{ wood: 6 }, { leather: 2 }],
  bench: [{ wood: 8, stone: 4 }],
};
// Yield of one cut by kind of ground. Hand patches give one unit.
const patches: Record<string, [string, number]> = {
  branch: ["wood", 1],
  pebble: ["stone", 1],
  grass: ["fiber", 1],
  reed: ["reed", 1],
  fern: ["fern", 1],
  flintStone: ["flintStone", 1],
  tree: ["wood", 6],
  rock: ["stone", 6],
  mushroom: ["food", 6],
  herb: ["food", 3],
};
const toll = (n: number, id: string) => Math.min(n, Math.ceil(n * (id === "ore" || id === "gold" ? 0.5 : 0.35)));

type Person = {
  id: number;
  hunger: number;
  fallen: boolean;
  gold: number;
  toll: Totals;
  craft?: { id: string; batches: number };
  searching: boolean;
  lastBasketMealDay?: number;
  tool?: string;
  cargo?: string;
  fletching: number;
};
type Town = ReturnType<typeof townState>;
export type Moment = { totals: Totals; t: number; towns: Town[]; nodes: number[]; ready: number[]; loose: number[] };

export const activeId = (p: Player) => p.controlledCharacterId ?? founderId;
const stacksOf = (r: Resident) => [...(r.personal ?? []), ...(r.body?.reserve ?? [])];

// The leader is charged on what a pack is worth to spend, so branches count
// as wood. A follower is charged on each kind they hold.
function fallToll(stacks: (Stack | null)[], leader: boolean, gold: number) {
  const held: Totals = {};
  for (const s of stacks) {
    if (!s || !isMaterial(s.id) || s.id === "wheel" || s.id === "handcart") continue;
    const k = leader ? line(s.id) : s.id;
    held[k] = (held[k] ?? 0) + s.amount;
  }
  const due: Totals = {};
  for (const [k, n] of Object.entries(held)) due[line(k)] = (due[line(k)] ?? 0) + toll(n, k);
  return plus(due, { gold: toll(gold, "gold") });
}
const craftOf = (job: Player["craft"] | undefined) =>
  job ? { id: job.id as string, batches: job.batches ?? 1 } : undefined;
// Progress on a batch of arrows, or -1 for anyone not at that work.
const fletching = (r?: Resident) => (r?.job === "fletcher" && r.status === "Fletching" ? r.progress : -1);
function people(p: Player): Person[] {
  // A member can finish a trip and take control within one tick, so the
  // leader's own record still matters for work.
  const lead = p.residents.find((r) => r.controlled);
  const list: Person[] = [
    {
      id: activeId(p),
      hunger: p.hunger,
      fallen: p.dead,
      gold: p.gold,
      toll: fallToll(p.bag, true, p.gold),
      craft: craftOf(p.craft),
      searching: !!lead?.search,
      lastBasketMealDay: lead?.wildFood?.amount === 9 ? lead.wildFood.day : undefined,
      tool: lead?.kit.tool?.id,
      cargo: lead?.cargo?.kind,
      fletching: fletching(lead),
    },
  ];
  for (const r of p.founder ? [p.founder, ...p.residents] : p.residents) {
    if (r.id === activeId(p)) continue;
    const gold = r.body?.gold ?? 0;
    list.push({
      id: r.id,
      hunger: r.hunger,
      fallen: !!r.fallen,
      gold,
      toll: fallToll(stacksOf(r), false, gold),
      craft: craftOf(r.body?.craft),
      searching: !!r.search,
      lastBasketMealDay: r.wildFood?.amount === 9 ? r.wildFood.day : undefined,
      tool: r.kit.tool?.id,
      cargo: r.cargo?.kind,
      fletching: fletching(r),
    });
  }
  return list;
}
function townState(p: Player) {
  return {
    p,
    people: people(p),
    logging: p.skills.logging,
    mining: p.skills.mining,
    xp: p.xp,
    splitting: p.production.plank,
    cart: { job: p.cart.job, remaining: p.cart.remaining },
    sites: p.buildings.map((b) => ({
      uid: b.uid,
      kind: b.kind,
      level: b.level,
      saw: !!b.bronzeSaw,
      heat: b.industry?.heat ?? 0,
      batch: b.batch && { ...b.batch },
      queue: (b.industry?.queue ?? []).map((o) => ({ ref: o, key: o.key, mode: o.mode, count: o.count, elapsed: o.elapsed })),
    })),
    projects: p.projects.map((j) => ({ uid: j.uid, kind: j.kind as string, stage: j.stage, upgrade: j.upgrade })),
    kits: p.orders.map((o) => ({ ref: o, id: o.id })),
  };
}
const nodeCache = new WeakMap<World["nodes"], number[]>();
export function moment(w: World): Moment {
  const humans = w.players.filter((p) => !p.bot);
  let nodes = nodeCache.get(w.nodes);
  if (!nodes) {
    nodes = w.nodes.flatMap((n, i) => (humans.some((p) => p.name === n.zone) ? [i] : []));
    nodeCache.set(w.nodes, nodes);
  }
  return {
    totals: census(w),
    t: w.t,
    towns: humans.map(townState),
    nodes,
    ready: nodes.map((i) => w.nodes[i].ready),
    loose: nodes.map((i) => w.nodes[i].loose?.amount ?? 0),
  };
}

export class Causes {
  totals: Totals = {};
  names: string[] = [];
  add(name: string, change: Totals) {
    this.names.push(name);
    plus(this.totals, change);
  }
  work(name: string, r: Recipe | undefined, times = 1) {
    if (!r) throw Error("No pinned recipe for " + name);
    this.add("made " + name, plus(plus({}, r.makes, times), r.cost, -times));
  }
}

function explainTown(a: Town, b: Town, now: number, ticking: boolean, c: Causes) {
  for (const was of a.people) {
    const is = b.people.find((q) => q.id === was.id);
    if (!is) {
      // A departing member hands back everything, purse included.
      continue;
    }
    // A rescue costs one carried meal. Only the founder's recovery after everyone
    // has fallen is free. A revived member can also take control in the same tick.
    const alone = !b.people.some((q) => q.id !== was.id && !q.fallen);
    if (was.fallen && !is.fallen && !(alone && was.id === activeId(b.p))) c.add("rescue of " + was.id, { food: -1 });
    if (is.fallen && !was.fallen) c.add("fall of " + was.id, plus({}, was.toll, -1));
    if (ticking && is.hunger > was.hunger) c.add("meal for " + was.id, { food: -1 });
    if (ticking && was.craft && (!is.craft || is.craft.batches < was.craft.batches)) {
      const saw = a.sites.some((s) => s.kind === "bench" && s.saw);
      if (saw) throw Error("Saw yields are not modelled");
      c.work(was.craft.id, recipes[was.craft.id]);
    }
    if (ticking && was.fletching > 0 && is.fletching === 0) c.work("arrow", recipes.arrow);
    if (ticking && is.cargo && !was.cargo) {
      // A bare-ground search yields a meal without cutting a patch.
      if (was.searching && !is.searching) c.add("foraged by " + was.id, { food: 1 });
      // With nine already gathered the final search only fits one meal.
      // Use the count before the search, independent of the actual haul.
      if (is.cargo === "food" && was.tool === "basket" &&
          was.lastBasketMealDay !== Math.floor(now / dayTicks))
        c.add("basket carried by " + was.id, { food: 1 });
      if (is.cargo === "fiber" && was.tool === "sickle") c.add("sickle used by " + was.id, { fiber: 1 });
    }
  }
  // Splitters share one counter, which only falls when a batch is stored.
  if (ticking && b.splitting < a.splitting) c.work("plank", recipes.plank);
  if (ticking && a.cart.job && (!b.cart.job || b.cart.remaining > a.cart.remaining))
    c.work(a.cart.job === "cart" ? "handcart" : "wheel", recipes[a.cart.job === "cart" ? "handcart" : "wheel"]);
  for (const was of a.sites) {
    const is = b.sites.find((s) => s.uid === was.uid);
    if (!is) continue;
    if (is.heat > was.heat) {
      const fuel = is.heat > 600 ? "charcoal" : "wood";
      c.add("fire lit at " + was.uid, { [fuel]: -1 });
    }
    if (!ticking) continue;
    for (const o of was.queue) {
      const left = is.queue.find((q) => q.ref === o.ref);
      const done = !left || left.count < o.count || (o.mode !== "quantity" && o.elapsed > 0 && left.elapsed === 0);
      if (done) c.work(o.key, recipes[o.key]);
    }
    if (was.batch?.worker && was.batch.ready <= now && is.batch?.ready !== was.batch.ready)
      c.add("tanned at " + was.uid, { hide: -1, leather: 1 });
  }
  for (const j of a.projects) {
    const left = b.projects.find((q) => q.uid === j.uid);
    const level = (sites: typeof a.sites) => sites.find((s) => s.uid === (j.upgrade ?? j.uid))?.level ?? 0;
    const built = level(b.sites) > level(a.sites);
    if (left ? left.stage > j.stage : built)
      c.add("built stage " + j.stage + " of " + j.kind, plus({}, stageCosts[j.kind][j.stage], -1));
  }
  if (ticking)
    for (const o of a.kits) if (!b.kits.some((q) => q.ref === o.ref)) c.work("kit " + o.id, kitWork[o.id]);
}

export function explain(w: World, a: Moment, b: Moment, ticking: boolean, c = new Causes()) {
  a.towns.forEach((town, i) => explainTown(town, b.towns[i], b.t, ticking, c));
  if (ticking)
    a.nodes.forEach((index, k) => {
      const n = w.nodes[index];
      const chip = b.loose[k] - a.loose[k];
      const [id, base] = patches[n.kind] ?? [];
      if (!a.ready[k] && b.ready[k]) {
        if (!id) throw Error("No pinned yield for " + n.kind);
        const owner = a.towns.findIndex((town) => town.p.name === n.zone);
        const skill = n.kind === "tree" ? "logging" : n.kind === "rock" ? "mining" : undefined;
        const before = skill ? a.towns[owner][skill] : 0;
        const mine = skill && b.towns[owner][skill] >= before + 4;
        c.add("cut " + n.kind + " " + index, { [id]: base! + (mine ? Math.floor(before / 50) : 0) - a.loose[k] });
      } else if (chip > 0) c.add("chip from " + n.kind + " " + index, { [id!]: chip });
    });
  const moved = minus(b.totals, a.totals);
  const wrong = minus(moved, c.totals);
  if (Object.keys(wrong).length)
    throw Error(`Unexplained ${show(wrong)} (${ticking ? "tick " + b.t : "command"}; causes: ${c.names.join("; ") || "none"})`);
  return c;
}
