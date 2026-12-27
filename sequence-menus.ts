// The towns and commands the random sequences draw from. Test support for
// sequences.test.ts. Arguments pick from what is there, so most commands apply.
import { grantKit, grantWorkerTool, kitSlots } from "./armory.ts";
import { founderId } from "./character-control.ts";
import { dayTicks } from "./clock.ts";
import { setupRoom } from "./construction.ts";
import { stackKey, stationAddress } from "./exchanges.ts";
import { newIndustry } from "./industry.ts";
import { isMaterial, type Stack } from "./inventory.ts";
import { makeFounder } from "./founder.ts";
import { joinTown, setPresence } from "./multiplayer.ts";
import { attackStructure } from "./night-damage.ts";
import { preset } from "./playtest.ts";
import { quests } from "./quest-rewards.ts";
import { raidHit } from "./raids.ts";
import { fallResident } from "./rescue-control.ts";
import { ensureResidents, setPriorities, type Resident } from "./residents.ts";
import { activeId } from "./sequence-ledger.ts";
import { Play, type Action, type Menu, type Suite } from "./sequence-runner.ts";
import { containers, currentContainer, storageRoom, syncStorage } from "./storage.ts";
import { withTools } from "./tool-fixture.ts";
import { handYield } from "./tools.ts";
import {
  command,
  dist,
  doors,
  exits,
  hurtPlayer,
  mob,
  restoreWorld,
  site,
  travel,
  type Kind,
  type Player,
  type Site,
} from "./world.ts";

const pick = <T>(list: readonly T[], n: number): T | undefined => list[n % list.length];
const near = (b: { x: number; y: number }) => ({ x: b.x, y: b.y + 45 });
const amount = (n: number) => [1, 2, 3, 5][n % 4];
const packed = (p: Player, ok: (s: Stack) => boolean = () => true) =>
  p.bag.flatMap((s, i) => (s && ok(s) ? [{ s, i }] : []));
const crew = (p: Player) =>
  (p.founder ? [p.founder, ...p.residents] : p.residents).filter((r) => r.id !== activeId(p));

// A clearing with a workshop of every kind, five residents and mixed stock.
// Story rewards are already claimed and nothing hostile is about, which leaves
// work, travel and handling as the only reasons for items to move.
export function workshopTown() {
  const run = preset("smelting"),
    w = run.world,
    p = w.players[0];
  for (const id of Object.keys(quests)) p.questHistory[id as keyof typeof quests] ??= 1;
  p.tutorial.legacy = true;
  p.townXP = 1400;
  const add = (kind: Kind, x: number, y: number, level = 1) =>
    p.buildings.push({ ...site(kind, x, y), level, uid: p.nextSite++ });
  add("crate", 30, 130);
  add("weaver", -90, 185);
  add("wagonshop", 150, 185);
  add("storehouse", -270, 215);
  setupRoom(p, p.buildings.at(-1)!);
  p.buildings.find((b) => b.kind === "haft")!.level = 2;
  p.buildings.find((b) => b.kind === "furnace")!.level = 2;
  p.workers = 4;
  p.specialists.push("flint");
  ensureResidents(p);
  Object.assign(p.storage, {
    arrowShaft:10, arrowPoint:10, fletching:10, treeResin:10,
    wood: 34, stone: 12, food: 14, fiber: 16, hide: 3, leather: 4, plank: 4, reed: 6, fern: 4,
    binding: 2, copperOre: 6, copper: 4, tin: 1, charcoal: 3, spearShaft: 1, plantCord: 2, flake: 1,
  });
  Object.assign(p, { rawSinew: 2, reed: 3, fern: 2, gold: 40, handcart: 0 });
  for (const tool of ["axe", "axe", "hammer", "hammer"] as const) grantWorkerTool(p, tool);
  grantKit(p, "basket");
  p.arrowTarget = 40;
  // Slow batches and a cart start near completion, or no run would finish one.
  const at = (kind: string) => p.buildings.find((b) => b.kind === kind)!;
  const slow = (key: string, elapsed: number, delegate: boolean) => ({ ...newIndustry(),
    queue: [{ key, mode: "quantity" as const, count: 2, delegate, elapsed }] });
  at("furnace").industry = { ...slow("copper", 330, true), heat: 90, autoFuel: true };
  at("kiln").industry = slow("charcoal", 1090, false);
  at("wagonshop").finished = [{ id: "wheel", amount: 1 }, null, null, null, null, null];
  p.wheel = 1;
  w.mobs = [];
  w.boars = [];
  w.prey = [];
  // Herb yields depend on bees, which have their own tests.
  for (const n of w.nodes) if (n.kind === "herb") n.ready = w.t + 9 * dayTicks;
  p.nextMeal = w.t + dayTicks;
  const [a, b, c, d] = p.residents;
  syncStorage(p);
  setPriorities(p, a.id, ["craft", "food"]);
  setPriorities(p, b.id, ["craft", "fiber"]);
  setPriorities(p, c.id, ["leather", "wood"]);
  setPriorities(p, d.id, ["fletcher", "build"]);
  syncStorage(p);
  // One resident has been led before and owns more than six slots hold.
  command(w, p, { op: "switchCharacter", i: a.id });
  p.gold = 9;
  const own = ["wood", "stone", "fiber", "food", "hide", "reed", "plank", "binding"] as const;
  own.forEach((id, i) => (p.bag[i] = { id, amount: 2 + i }));
  p.bag[8] = { id: "axe", amount: 1, tool: { hp: 100, reinforced: false } };
  command(w, p, { op: "equip", key: "axe", i: 8 });
  command(w, p, { op: "switchCharacter", i: founderId });
  return run;
}

const orders: Record<string, string[]> = {
  bench: ["binding", "plank", "spearhead", "bowstring", "fieldAxe", "fitting", "arrow"],
  weaver: ["basket"],
  wagonshop: ["wheel", "handcart"],
  furnace: ["copper", "bronze", "tin"],
  kiln: ["charcoal"],
  haft: ["stoneEdge", "stoneWeight", "stoneClub", "hammerHead"],
  leatherworks: ["wildwoodHat"],
};
// Price of rebuilding at the first tier, then what clearing gives back.
const rubbleCosts: Record<string, { wood: [number, number]; stone: [number, number] }> = {
  crate: { wood: [3, 1], stone: [0, 0] },
  rack: { wood: [3, 1], stone: [1, 0] },
  bench: { wood: [4, 2], stone: [2, 1] },
  weaver: { wood: [2, 1], stone: [0, 0] },
  wagonshop: { wood: [4, 2], stone: [2, 1] },
  storehouse: { wood: [7, 3], stone: [4, 2] },
  furnace: { wood: [2, 1], stone: [4, 2] },
  haft: { wood: [2, 1], stone: [1, 0] },
  leatherworks: { wood: [2, 1], stone: [0, 0] },
  kiln: { wood: [2, 1], stone: [2, 1] },
};
const stations = (p: Player) => p.buildings.filter((b) => orders[b.kind]);
const queued = (p: Player) => stations(p).filter((b) => b.industry?.queue.length);
// Orders in someone's hands or on the fire are where cancelling can go wrong.
const busiest = (p: Player, n: number, ok: (b: Site) => boolean = () => true) => {
  const all = queued(p).filter(ok);
  const live = all.filter((b) => b.industry!.queue[0].load || b.industry!.queue[0].elapsed);
  return pick(n % 3 && live.length ? live : all, n);
};
function headHome(play: Play, p = play.p) {
  const exit = doors(p,play.w).find(d => d.kind === "Outside" || d.kind === "Home");
  if (!exit || p.dead) return;
  return play.send({ op:"go", key:exit.kind, x:exit.x, y:exit.y }, undefined,p);
}
const visit = (play: Play, b: Site) => {
  if (play.p.dead) return;
  if (play.p.zone !== play.p.name) return headHome(play);
  play.approach(near(b));
};
function atOrder(op: string, x?: (n: number) => number, ok?: (b: Site) => boolean): Action {
  return (play, a, b, c) => {
    const s = busiest(play.p, a, ok);
    if (!s) return;
    visit(play, s);
    const q = s.industry!.queue;
    const i = b % 4 ? 0 : c % Math.max(1, q.length);
    if (!q[i]) return;
    return play.send({ op, key: q[i].key, i, x: x?.(b) ?? 0, y: stationAddress(play.p, s) });
  };
}
const openBin = (play: Play, n: number) => {
  const b = pick(play.p.buildings.filter((s) => s.kind === "crate"), n);
  if (!b || play.p.dead) return;
  visit(play, b);
  if (currentContainer(play.p)?.uid !== b.uid)
    play.act("open crate " + b.uid, () => command(play.w, play.p, { op: "go", key: "crate", x: b.x, y: b.y }));
  return containers(play.p).find((c) => c.uid === b.uid);
};
const shelf = (play: Play, n: number, ok: (s: { stockKey?: string }) => boolean) => {
  const bin = openBin(play, 0);
  return pick(bin?.slots.flatMap((s, i) => (s && ok(s) ? [{ s, i }] : [])) ?? [], n);
};
const jobs = ["craft", "food", "fiber", "wood", "leather", "fletcher", "build", "plank"];

const wait: Action = (play, a, b) => void play.tick([10, 1, 40, 90, 160, 250][a % 6] + b);
const carrying = (p: Player) =>
  p.buildings.some((b) => Object.keys(b.industry?.queue[0]?.load?.items ?? {}).length);
// Prefer to save while someone has materials in their hands.
const reload: Action = (play, a) => {
  if (a % 3 && queued(play.p).length) play.tick(120, "tick", () => carrying(play.p));
  if (carrying(play.p)) play.stats.savedLoads++;
  play.reload();
};
const change = (from: (p: Player) => number, name: string, cost: Record<string, number>) => {
  return (play: Play) => {
    const was = from(play.p);
    return () => (from(play.p) !== was ? ([name, cost] as [string, Record<string, number>]) : undefined);
  };
};
const ate = change((p) => p.hp, "healing meal", { food: -4 });

const handling: Menu = {
  store: [2, (play, a, b) => {
    if (!openBin(play, b)) return;
    const item = pick(packed(play.p, (s) => isMaterial(s.id)), a);
    return item && play.send({ op: "store", key: item.s.id, i: item.i, x: -1, y: b % 2 ? 1 : 0 });
  }],
  take: [2, (play, a, b) => {
    const item = shelf(play, a, (s) => !s.stockKey);
    return item && play.send({ op: "take", key: item.s.id, i: item.i, x: -1, y: b % 2 ? 1 : 0 });
  }],
  stash: [1, (play, a, b) => {
    if (!openBin(play, b)) return;
    const item = pick(packed(play.p, (s) => !isMaterial(s.id)), a);
    return item && play.send({ op: "stashItem", key: item.s.id, i: item.i, x: -1 });
  }],
  unstash: [1, (play, a) => {
    const item = shelf(play, a, (s) => !!s.stockKey);
    return item && play.send({ op: "takeItem", key: item.s.stockKey, i: item.i, x: -1 });
  }],
  sweep: [1, (play, a, b) => (openBin(play, b) ? play.send({ op: a % 2 ? "quickStack" : "storeAll" }) : undefined)],
  drop: [2, (play, a, b) => {
    const item = pick(packed(play.p), a);
    return item && play.send({ op: "dropStack", key: item.s.id, i: item.i, y: b % 2 ? 1 : item.s.amount });
  }],
  pickup: [2, (play) => {
    const p = play.p;
    const d = play.w.drops.filter((d) => d.zone === p.zone).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!d) return;
    play.approach({ x: d.x, y: d.y });
    return play.send({ op: "pickup", i: d.id });
  }],
  split: [1, (play, a) => {
    const item = pick(packed(play.p, (s) => s.amount > 1), a);
    return item && play.send({ op: "split", key: item.s.id, i: item.i, y: 1 });
  }],
  rearrange: [1, (play, a, b) => {
    const item = pick(packed(play.p), a);
    return item && play.send({ op: "moveStack", key: item.s.id, i: item.i, x: b });
  }],
  wear: [1, (play, a) => {
    const item = pick(packed(play.p, (s) => !isMaterial(s.id)), a);
    return item && play.send({ op: "equip", key: item.s.id, i: item.i });
  }],
  remove: [1, (play, a) => {
    const id = pick(Object.values(play.p.equipped).filter(Boolean), a);
    return id && play.send({ op: "unequip", key: id, x: play.p.bag.length });
  }],
  give: [2, (play, a, b) => {
    const p = play.p;
    const r = pick(crew(p).filter((r) => r.id !== founderId && !r.escort && !r.fallen && r.status !== "Resting"), a);
    if (!r || p.dead || p.zone !== p.name) return;
    play.approach({ x: r.x, y: r.y });
    const item = pick(packed(p, (s) => s.id !== "bow"), b);
    if (!item) return;
    const lent = r.kit.tool;
    // Handing a basket to a forager turns it into their issued tool.
    return play.send({ op: "givePersonal", key: stackKey(item.s), i: item.i, x: -1, y: r.id }, () =>
      item.s.id === "basket" && r.kit.tool !== lent ? ["basket issued", { basket: -1, "kit:basket": 1 }] : undefined);
  }],
  ask: [1, (play, a) => {
    const p = play.p;
    const r = pick(crew(p).filter((r) => r.id !== founderId && r.personal?.some(Boolean) && !r.escort && !r.fallen && r.status !== "Resting"), a);
    if (!r || p.dead || p.zone !== p.name) return;
    play.approach({ x: r.x, y: r.y });
    const i = r.personal!.findIndex(Boolean);
    return i < 0 ? undefined : play.send({ op: "takePersonal", key: stackKey(r.personal![i]!), i, x: -1, y: r.id });
  }],
};

export const workshopMenu: Menu = {
  wait: [12, wait],
  reload: [3, reload],
  order: [8, (play, a, b, c) => {
    const s = pick(stations(play.p), a);
    if (!s) return;
    visit(play, s);
    const key = pick(orders[s.kind], b)!;
    const residents = key === "arrow" ? 0 : Number(c % 3 > 0);
    const op = residents && c % 5 === 4 && s.kind !== "wagonshop" ? (c % 2 ? "industryMaintain" : "industryProcess") : "industryQueue";
    return play.send({ op, key, i: s.kind === "wagonshop" ? 1 : amount(c), x: residents, y: stationAddress(play.p, s) });
  }],
  cancel: [4, atOrder("industryCancel")],
  delegate: [3, atOrder("industryDelegate", (n) => n % 2)],
  adjust: [1, atOrder("industryAdjust", (n) => amount(n))],
  reorder: [2, atOrder("industryMove", (n) => (n % 4 ? 1 : 0), (b) => b.industry!.queue.length > 1)],
  pause: [2, atOrder("industryPause", () => 1, (b) => !b.industry!.paused)],
  // Interrupt a delivery at the moment materials are in someone's hands. Left
  // to chance, pausing or swapping such an order almost never happens.
  intercept: [3, (play, a, b, c) => {
    const p = play.p;
    const s = pick(stations(p).filter((s) => ["bench", "weaver"].includes(s.kind) && !s.industry?.paused), a);
    if (!s) return;
    visit(play, s);
    const y = stationAddress(p, s);
    const add = (key: string) => play.send({ op: "industryQueue", key, i: 1, x: 1, y });
    if (!s.industry?.queue.length) add(s.kind === "bench" ? "binding" : "basket");
    if (s.kind === "bench" && s.industry?.queue.length === 1) add("plank");
    for (let i = 0; i < 90 && !s.industry?.queue[0]?.load; i++) play.tick();
    const order = s.industry?.queue[0];
    if (!order?.load || p.dead) return;
    visit(play, s);
    const swap = s.industry!.queue.length > 1;
    const op = pick([...(swap ? ["industryMove", "industryMove", "industryMove"] : []), "industryPause", "industryCancel", "industryDelegate", "industryTake"], b)!;
    const x = op === "industryPause" || op === "industryMove" ? 1 : 0;
    const from = op === "industryMove" ? c % 2 : 0;
    return play.send({ op, key: s.industry!.queue[from].key, i: from, x: from ? 0 : x, y });
  }],
  resume: [2, (play, a) => {
    const s = pick(queued(play.p).filter((s) => s.industry!.paused || !s.industry!.manual), a);
    if (!s) return;
    visit(play, s);
    return play.send({ op: s.industry!.paused ? "industryPause" : "industryWork", x: s.industry!.paused ? 0 : 1, y: stationAddress(play.p, s) });
  }],
  takeOver: [2, atOrder("industryTake", undefined, (b) => ["bench", "weaver", "wagonshop"].includes(b.kind))],
  weave: [2, (play) => {
    const s = play.p.buildings.find((b) => b.kind === "weaver");
    if (!s) return;
    visit(play, s);
    return play.send({ op: "industryWeave", key: "basket", y: stationAddress(play.p, s) });
  }],
  fuel: [2, (play, a) => {
    const s = play.p.buildings.find((b) => b.kind === "furnace");
    if (!s) return;
    visit(play, s);
    return play.send({ op: a % 3 ? "industryFuel" : "industryAuto", key: a % 2 ? "wood" : "charcoal", x: a % 3 ? 0 : 1, y: stationAddress(play.p, s) });
  }],
  craft: [4, (play, a, b) => {
    const [op, key, kind] = pick([
      ["craftPart", "binding", "bench"], ["saw", "", "bench"], ["makeComponent", "plantCord", ""],
      ["craftWheel", "", "wagonshop"], ["craftBasket", "", "weaver"], ["craftCart", "", "wagonshop"],
      ["craftArrows", "", "bench"], ["craftPart", "bowStave", "bench"],
    ], a)!;
    const s = play.p.buildings.find((x) => x.kind === kind);
    if (kind && !s) return;
    if (s) visit(play, s);
    return play.send({ op, key, ...(op === "makeComponent" ? { i: amount(b) } : op === "craftCart" ? {} : { x: amount(b) }) });
  }],
  stopCraft: [2, (play, a) => {
    const { craft, cart } = play.p;
    const op = pick(craft ? ["cancelCraft", "pauseCraft", "releaseComponent"] : cart.job ? ["cancelCart", "pauseCraft"] : [], a);
    if (!op) return;
    return play.send({ op, key: play.p.craft?.id ?? "" });
  }],
  handoff: [2, (play) => {
    const uid = play.p.craft?.station ?? play.p.cart.station;
    const s = play.p.buildings.find((b) => b.uid === uid);
    if (!uid || !s) return;
    visit(play, s);
    return play.send({ op: "handoffCraft" });
  }],
  collect: [5, (play, a, b) => {
    const s = pick(play.p.buildings.filter((s) => s.finished?.some(Boolean)), a);
    if (!s) return;
    visit(play, s);
    const slots = s.finished!.flatMap((x, i) => (x ? [{ x, i }] : []));
    const { x, i } = pick(slots, b)!;
    return play.send({ op: "collectCraft", key: stackKey(x), i, x: -1, y: stationAddress(play.p, s) });
  }],
  tan: [3, (play, a) => {
    const s = play.p.buildings.find((b) => b.kind === "rack");
    // Look in on a hanging hide now and then, not every time.
    if (!s || (s.batch && (s.batch.worker || s.batch.ready > play.w.t) && a % 6)) return;
    visit(play, s);
    if (play.p.dead || dist(play.p, s) > 112) return;
    const batch = s.batch;
    play.act("open rack", () => command(play.w, play.p, { op: "go", key: "rack", x: s.x, y: s.y }));
    if (batch)
      return play.send({ op: "tan", key: "collect", i: s.uid }, () =>
        s.batch ? undefined : batch.sinew ? ["sinew dried", { rawSinew: -1, driedSinew: 1 }] : ["hide tanned", { hide: -1, leather: 1 }]);
    const id = a % 2 ? "rawSinew" : "hide";
    return play.send({ op: "tan", key: a % 2 ? "dry" : "load", i: s.uid, x: play.p.bag.findIndex((s) => s?.id === id) });
  }],
  gather: [4, (play, a) => {
    const p = play.p;
    if (p.dead || p.zone !== p.name) return;
    const kinds = a % 4 ? handYield : (k: string) => k === "tree";
    const list = play.w.nodes.filter((n) => n.zone === p.name && !n.ready && kinds(n.kind)).sort((x, y) => dist(x, p) - dist(y, p));
    const n = pick(list.slice(0, 5), a);
    if (!n) return;
    play.approach(near(n));
    const was = n.hits;
    for (let i = 0; i < 12 && !n.ready && !p.dead; i++) {
      play.send({ op: "go", key: n.kind, x: n.x, y: n.y });
      play.tick(13);
    }
    return n.hits !== was || !!n.ready;
  }],
  build: [2, (play, a, b) => {
    if (play.p.zone !== play.p.name) return;
    const at = pick([[-390, -90], [330, -30], [420, 0], [-450, -180], [450, 60], [-390, 60]], b)!;
    return play.send({ op: "build", key: pick(["crate", "rack", "tent"], a), x: at[0], y: at[1] });
  }],
  supply: [3, (play, a) => {
    const j = pick(play.p.projects, a);
    if (!j) return;
    visit(play, j as unknown as Site);
    return play.send({ op: "supply", i: j.uid });
  }],
  hammer: [3, (play, a) => {
    const j = pick(play.p.projects, a);
    if (!j) return;
    visit(play, j as unknown as Site);
    let worked = false;
    for (let i = 0; i < 18 && play.p.projects.includes(j); i++) {
      worked = play.send({ op: "go", key: "work-" + j.uid, x: j.x, y: j.y }) || worked;
      play.tick(10);
    }
    return worked;
  }],
  abandon: [1, (play, a) => {
    const j = pick(play.p.projects, a);
    return j && play.send({ op: "abandon", i: j.uid });
  }],
  assign: [3, (play, a, b, c) => {
    const r = pick(crew(play.p).filter((r) => !r.specialty), a);
    if (!r) return;
    if (r.id === founderId) return play.send({ op: "founderTown", key: jobs[b % 8] });
    if (c % 3 === 0) return play.send({ op: "job", key: jobs[b % 8], i: r.id });
    return play.send({ op: "priorities", key: [jobs[b % 8], jobs[(b + 1 + c) % 8 === b % 8 ? (b + 2) % 8 : (b + 1 + c) % 8]].join(","), i: r.id });
  }],
  switch: [3, (play, a) => {
    const r = pick(crew(play.p), a);
    return r && play.send({ op: "switchCharacter", i: r.id });
  }],
  kit: [2, (play, a) =>
    a % 3 && play.p.orders.length
      ? play.send({ op: "cancelKit", i: a % play.p.orders.length })
      : play.send({ op: "kitCraft", key: pick(["woodenSpear", "sickle", "basket"], a) })],
  returnKit: [1, (play, a, b) => {
    const r = pick(crew(play.p).filter((r) => Object.keys(r.kit).length), a);
    if (!r) return;
    const slot = pick(kitSlots.filter((k) => r.kit[k]), b)!;
    return play.send({ op: r.kitLocks[slot] ? "lockKit" : "returnKit", i: r.id, key: slot });
  }],
  cart: [2, (play, a, b) => {
    const p = play.p;
    if (!p.cart.built) {
      const shop = p.buildings.find((s) => s.kind === "wagonshop");
      if (!shop || !p.handcart) return;
      visit(play, shop);
      return play.send({ op: "hitch" });
    }
    if (p.dead || p.zone !== p.cart.zone) return;
    if (!p.cart.hitched) play.approach(near(p.cart));
    return play.send({ op: pick(["fieldLoad", "fieldUnload", "hitch", "unhitch"], a)!, key: pick(["wood", "stone", "food", "fiber"], b) });
  }],
  sell: [1, (play) => {
    const was = play.p.relations[1];
    return play.send({ op: "trade", i: 1 }, () =>
      play.p.relations[1] !== was ? ["bought from the AI town", { gold: -10, wood: 10 }] : undefined);
  }],
  upgrade: [1, (play) => {
    const i = play.p.buildings.findIndex((b) => b.kind === "bench" && b.level === 1);
    if (i < 0 || play.p.zone !== play.p.name) return;
    return play.send({ op: "upgrade", i });
  }],
  // A raider only strikes a standing building. Restore town health so one
  // loss does not also trigger the separate overrun penalty.
  raid: [1, (play, a) => {
    const p = play.p;
    const all = p.buildings.filter((b) => !b.hauled && b.kind !== "tent");
    const held = all.filter((b) => b.batch || p.projects.some((j) => j.upgrade === b.uid));
    const b = pick(a % 2 && held.length ? held : all, a);
    if (!b || p.buildings.length < 6) return;
    const batch = b.batch,
      done = batch && play.w.t >= batch.ready;
    return play.act("raiders destroy " + b.kind + " " + b.uid, () => {
      while (p.buildings.includes(b)) {
        p.health = 100;
        raidHit(play.w, p, b);
      }
      syncStorage(p); // The rest of the raid tick does this.
    }, () => {
      if (!done) return;
      return batch.sinew ? ["finished rack", { rawSinew: -1, driedSinew: 1 }] : ["finished rack", { hide: -1, leather: 1 }];
    });
  }],
  // Night damage leaves rubble that still owns its orders and tray. Borrow
  // the hour for the blow itself, the rest of the run stays in daylight.
  ruin: [2, (play, a) => {
    const { w, p } = play;
    const all = p.buildings.filter((b) => !b.hauled && b.kind !== "tent");
    // A delivery under way is the interesting loss, then a hide on the rack.
    const awaited = all.filter((b) => b.industry?.queue[0]?.load),
      hung = all.filter((b) => b.batch);
    const b = pick(a % 4 && awaited.length ? awaited : a % 2 && hung.length ? hung : all, a);
    if (!b || p.buildings.length < 6) return;
    return play.act("night visitors ruin " + b.kind + " " + b.uid, () => {
      const { t } = w,
        watch = p.watch;
      const m = { ...mob(p.name, "slime", b.x, b.y), species: "shadowslime" as const };
      w.t = dayTicks - 1;
      while (p.buildings.includes(b) && attackStructure(w, p, m)) m.cd = 0;
      w.t = t;
      p.watch = watch;
    });
  }],
  rubble: [3, (play, a, b) => {
    const p = play.p;
    const i = p.rubble.length ? a % p.rubble.length : -1;
    const s = p.rubble[i];
    if (!s) return;
    visit(play, s);
    const plan = rubbleCosts[s.kind],
      batch = s.batch,
      hung = batch && play.w.t >= batch.ready;
    return play.send({ op: b % 2 ? "rebuildSite" : "clearRubble", i, key: s.kind }, () => {
      if (p.rubble.includes(s)) return;
      if (p.buildings.includes(s)) return ["rebuilt " + s.kind, { wood: -plan.wood[0] - (s.level - 1), stone: -plan.stone[0] }];
      const gain = { wood: plan.wood[1], stone: plan.stone[1] };
      if (hung) return ["cleared rubble", batch.sinew ? { ...gain, rawSinew: -1, driedSinew: 1 } : { ...gain, hide: -1, leather: 1 }];
      return ["cleared rubble", gain];
    });
  }],
  // The fifth unsafe day in a row, without playing the first four.
  depart: [1, (play, a) => {
    const p = play.p;
    const able = p.residents.filter((r) => !r.controlled && !r.escort && !r.fallen && !r.specialty);
    // Someone the player has led before owns more than a worker does.
    const r = pick(able.some((r) => r.body) ? able.filter((r) => r.body) : able, a);
    if (!r || p.workers < 3) return;
    play.trace.push(r.name + " has had enough");
    r.stress = 80;
    p.exposed = true;
    p.nextMeal = play.w.t + 1;
    play.tick();
    return !p.residents.includes(r);
  }],
  ...handling,
};
export const workshop: Suite = {
  menu: workshopMenu,
  start: () => ({
    play: (stats) => {
      const play = new Play(workshopTown(), stats);
      play.checks.push(controlHolds);
      return play;
    },
  }),
};

// Falls, control and rescue. The same clearing with packs worth losing.
export function rescueTown() {
  const run = workshopTown(),
    p = run.world.players[0];
  p.workers = 3;
  p.residents = p.residents.filter((r) => r.name !== p.residents[3].name && !r.specialty);
  p.specialists = [];
  p.founder = makeFounder(p);
  const pack = (r: Resident, ...items: Stack[]) =>
    (r.personal = Array.from({ length: 6 }, (_, i) => items[i] ?? null));
  pack(p.residents[0], { id: "food", amount: 7 }, { id: "wood", amount: 9 });
  pack(p.residents[1], { id: "copperOre", amount: 5 }, { id: "food", amount: 2 });
  pack(p.residents[2], { id: "stone", amount: 4 }, { id: "branch", amount: 3 });
  p.food = 12;
  syncStorage(p);
  return run;
}
const able = (r: Resident) => !r.fallen && !r.wounded && r.hp > 0;
const need = (ok: unknown, message: string) => {
  if (!ok) throw Error(message);
};
const stranded = new WeakMap<Site, number>();
export function controlHolds(play: Play) {
  for (const p of play.w.players) {
    if (p.bot) continue;
    const id = p.controlledCharacterId;
    const led = p.residents.filter((r) => r.controlled);
    need(led.length === Number(id !== undefined) && led.every((r) => r.id === id), "Control is not held by exactly one member of this settlement");
    const others = crew(p);
    for (const r of others) need(!r.fallen || r.hp === 0, r.name + " is fallen with health left");
    if (!play.ticking || p.offline) continue;
    if (p.dead) need(!others.some(able), "Control stayed on a fallen leader with an able member waiting");
    else need(p.hp > 0 && !led[0]?.fallen, "The leader is down without being marked as fallen");
    // A load is put down on the tick after its carrier stops work, so one
    // sighting is a carrier who has just taken control or fallen.
    for (const b of [...p.buildings, ...p.rubble]) {
      const worker = b.industry?.queue[0]?.load?.worker;
      const lost = worker !== undefined && (p.rubble.includes(b) || !others.some((r) => r.id === worker && able(r)));
      need(!lost || stranded.get(b) !== play.w.t - 1, "A load is held by nobody who can deliver it");
      if (lost) stranded.set(b, play.w.t);
    }
  }
}
// Whatever happened, someone can still lead, walk, and bring everyone back.
function recoverable(play: Play) {
  const { w } = play;
  const p = play.p;
  w.mobs = [];
  play.tick();
  if (p.dead) play.act("respawn", () => command(w, p, { op: "respawn" }));
  play.tick();
  need(!p.dead && p.hp > 0, "Nobody can lead after emergency recovery");
  for (const r of crew(p).filter((r) => !able(r))) {
    Object.assign(p, { zone: r.escort?.zone ?? p.name, roomId: r.body?.roomId ?? 0, x: r.x, y: r.y });
    if (!p.food) {
      p.bag[p.bag.findIndex((s) => !s) < 0 ? p.bag.length : p.bag.findIndex((s) => !s)] = { id: "food", amount: 1 };
      play.rebase();
    }
    play.act("revive " + r.name, () => command(w, p, { op: "aidRevive", i: r.id }));
    need(able(r), r.name + " cannot be revived");
  }
  const next = crew(p)[0];
  play.act("switch to " + next.name, () => command(w, p, { op: "switchCharacter", i: next.id }));
  need(activeId(p) === next.id, "Control cannot pass to a recovered member");
  play.act("return fixture to town", () => travel(p, p.name));
  const from = p.x;
  play.act("walk", () => command(w, p, { op: "go", x: p.x - 60, y: p.y }));
  play.tick(8);
  need(p.x < from, "The leader cannot walk");
}
export const rescueMenu: Menu = {
  wait: [6, wait],
  reload: [2, reload],
  strike: [4, (play, a) => {
    const hit = a % 4 === 3 ? 30 : 2000;
    return play.act("leader takes " + hit, () => void hurtPlayer(play.p, hit));
  }],
  fell: [4, (play, a) => {
    const r = pick(crew(play.p).filter(able), a);
    return r && play.act(r.name + " is struck down", () => fallResident(play.w, play.p, r));
  }],
  // A blow already in the air can land after the fall it caused.
  lateBlow: [2, (play, a) => {
    const down = crew(play.p).filter((r) => r.fallen);
    if (!down.length && !play.p.dead) return;
    play.act("late blow", () => {
      if (play.p.dead) hurtPlayer(play.p, 500);
      else fallResident(play.w, play.p, pick(down, a)!);
    });
    return true;
  }],
  revive: [5, (play, a) => {
    const p = play.p;
    const r = pick(crew(p).filter((r) => r.fallen && (r.escort?.zone ?? p.name) === p.zone), a);
    if (!r || p.dead) return;
    play.approach(near(r));
    return play.send({ op: "aidRevive", i: r.id });
  }],
  respawn: [3, (play, a) => {
    if (!play.p.dead && a % 6) return;
    const down = play.p.dead,
      rescuer = crew(play.p).some(able),
      asWritten = !play.spoil;
    const worked = play.send({ op: "respawn" });
    if (down && asWritten) {
      need(!play.p.dead, "Recovery left nobody in control");
      if (!rescuer) need(activeId(play.p) === founderId && play.p.hp === 70 && play.p.zone === play.p.name, "Emergency recovery must bring the founder home at 70 HP");
    }
    return worked;
  }],
  switch: [4, (play, a) => {
    const fit = crew(play.p).filter(able);
    const r = pick(a % 6 && fit.length ? fit : crew(play.p), a);
    if (!r) return;
    const may = !play.p.dead && able(r),
      from = activeId(play.p);
    const spoiled = play.spoil;
    const worked = play.send({ op: "switchCharacter", i: r.id });
    if (!spoiled) need(activeId(play.p) === (may ? r.id : from), "Control went to the wrong member");
    return worked;
  }],
  standby: [2, (play, a, b) => {
    const r = pick(crew(play.p), a);
    return r && play.send({ op: "rescuePriority", i: r.id, key: b % 4 ? "on" : "off" });
  }],
  travel: [3, (play, a) => {
    const p = play.p;
    if (p.dead) return;
    const door = pick(doors(p).filter((d) => d.kind !== "Deepwood" && !play.w.players.some((o) => o.name === d.kind)), a);
    if (!door) return;
    play.approach(door);
    const from = p.zone;
    play.send({ op: "go", key: door.kind, x: door.x, y: door.y });
    play.tick(20, "walking", () => p.zone !== from || !p.target);
    return p.zone !== from;
  }],
  home: [1, (play) => headHome(play)],
  wolf: [2, (play) => {
    const p = play.p;
    if (p.zone === p.name || p.dead || play.w.mobs.filter((m) => m.zone === p.zone).length > 1) return;
    play.trace.push("a wolf appears");
    play.w.mobs.push(mob(p.zone, "wolf", p.x + 60, p.y));
    play.tick(40);
    return true;
  }],
  calm: [1, (play) => {
    if (!play.w.mobs.length) return;
    play.trace.push("the area clears");
    play.w.mobs = [];
    return true;
  }],
  party: [2, (play, a, b) => {
    const r = pick(play.p.residents.filter((r) => !r.controlled && (r.companion || (!r.escort && able(r) && play.p.zone === play.p.name))), a);
    if (!r) return;
    return r.companion ? play.send({ op: "partyOrder", i: r.id, key: pick(["home", "hold", "resume"], b) }) : play.send({ op: "partyJoin", i: r.id });
  }],
  order: workshopMenu.order.with(0, 2) as Menu[string],
  craft: workshopMenu.craft.with(0, 1) as Menu[string],
  eat: [2, (play) => (play.p.hp < 100 ? play.send({ op: "eat" }, ate(play)) : undefined)],
  depart: workshopMenu.depart,
  give: handling.give,
  ask: handling.ask,
  store: [1, handling.store[1]],
  take: [1, handling.take[1]],
  drop: [1, handling.drop[1]],
};
export const rescue: Suite = {
  menu: rescueMenu,
  start: () => ({
    play: (stats) => {
      const play = new Play(rescueTown(), stats);
      play.checks.push(controlHolds);
      return play;
    },
    finish: recoverable,
  }),
};

// Two human towns and the AI seat between them.
export function sharedWorld() {
  const w = rescueTown().world,
    host = w.players[0],
    guest = joinTown(w, 2);
  Object.assign(guest, { customized: true, lootSeed: 77, cacheSeed: 77, gold: 35 });
  guest.tutorial.legacy = true;
  for (const id of Object.keys(quests)) guest.questHistory[id as keyof typeof quests] ??= 1;
  withTools(guest);
  guest.buildings.push({ ...site("crate", 0, 0), uid: guest.nextSite++ });
  syncStorage(guest);
  guest.storage.wood = 12;
  host.gold = 25;
  guest.arrival = w.t + dayTicks;
  syncStorage(guest);
  return w;
}
const offers = new WeakMap<Play, Map<number, number>>();
const frozen = new WeakMap<Play, Map<number, string>>();
const wood = (p: Player) => p.wood + p.storage.wood + p.pending.wood;
const seats = (play: Play) => play.w.players.filter((p) => !p.bot);
const seat = (play: Play, n: number) => pick(seats(play), n)!;
const other = (play: Play, p: Player) => seats(play).find((q) => q !== p)!;

// Everything a paused town could lose or gain, with deadlines as time left.
function paused(p: Player, t: number) {
  const left = (at: number) => Math.max(0, at - t);
  return JSON.stringify([
    p.hp, p.rest, p.hunger, p.hungerTicks, p.xp, p.gold, p.townXP, p.zone, p.x, p.y, p.bag, p.storage, p.bins, p.pending,
    p.foodLog, p.orders, p.projects, p.dead, p.health, p.wallHP, p.skills, p.gearChest, p.armory, left(p.nextMeal), left(p.raidAt),
    p.craft && [p.craft.id, p.craft.elapsed, p.craft.batches], p.cart.job, p.cart.remaining,
    p.buildings.map((b) => [b.uid, b.industry, b.finished, b.workXP, b.raidDamage, b.batch && left(b.batch.ready)]),
    crew(p).map((r) => [r.id, r.hp, r.x, r.y, r.hunger, r.hungerTicks, r.rest, r.status, r.cargo, r.personal, r.stress, r.progress, r.quiver, left(r.cool)]),
  ]);
}
function difference(was: string, now: string) {
  const a = JSON.parse(was),
    b = JSON.parse(now);
  const i = a.findIndex((v: unknown, i: number) => JSON.stringify(v) !== JSON.stringify(b[i]));
  const [x, y] = [JSON.stringify(a[i]), JSON.stringify(b[i])];
  let from = 0;
  while (x[from] === y[from]) from++;
  return `field ${i} … ${x.slice(Math.max(0, from - 60), from + 90)} became ${y.slice(Math.max(0, from - 60), from + 90)}`;
}
function sharedHolds(play: Play) {
  const book = offers.get(play)!,
    still = frozen.get(play)!;
  for (const p of seats(play)) {
    need(p.tradeWith === book.get(p.id), `Town ${p.id} offers a trade to ${p.tradeWith}, expected ${book.get(p.id)}`);
    if (!p.offline) continue;
    const now = paused(p, play.w.t);
    if (still.get(p.id) !== now) throw Error(`Town ${p.id} changed while offline: ${difference(still.get(p.id)!, now)}`);
    need(!p.target && !p.focus && !p.openChest && !p.openStorage && !p.interaction && p.harvest === -1 && !p.sleepVote && !p.sleepUntil,
      `Town ${p.id} is offline but still acting`);
    const hunted = [...play.w.mobs, ...play.w.boars].some((m) => {
      const id = m.threat?.target;
      return id === p.id || (id !== undefined && id < 0 && (-id - 1) % 5 === p.id) || ("target" in m && m.target === p.id);
    });
    need(!hunted, `Town ${p.id} is offline but still hunted`);
  }
}
// Aim answers at the town that was asked, and now and then at the wrong one.
const asked = (play: Play, a: number, side: 0 | 1) => {
  const open = [...offers.get(play)!][0];
  return open && a % 5 ? play.w.players[open[side]] : a % 5 ? undefined : seat(play, a);
};
const canTrade = (buyer: Player, seller: Player) =>
  !buyer.dead && !buyer.offline && !seller.offline && buyer.gold >= 10 && storageRoom(buyer, "wood") >= 10;
const by = (f: (play: Play, p: Player, b: number, c: number) => boolean | undefined): Action => (play, a, b, c) => f(play, seat(play, a), b, c);

function deal(play: Play, p: Player, op: string, moves?: { buyer: Player; seller: Player; gold: number; wood: number }) {
  const all = seats(play);
  const before = all.map((q) => [q.gold, wood(q)]);
  play.spoil = 0; // The book of offers assumes the command arrives as written.
  const worked = play.send({ op, i: other(play, p).id }, undefined, p);
  all.forEach((q, i) => {
    const sign = !moves ? 0 : q === moves.buyer ? 1 : q === moves.seller ? -1 : 0;
    const want = [before[i][0] - sign * (moves?.gold ?? 0), before[i][1] + sign * (moves?.wood ?? 0)];
    need(q.gold === want[0] && wood(q) === want[1], `${op}: town ${q.id} has ${q.gold} gold and ${wood(q)} wood, expected ${want}`);
  });
  return worked;
}
export const sharedMenu: Menu = {
  wait: [5, wait],
  reload: [2, (play) =>
    void play.reload((w) => {
      const loaded = restoreWorld(JSON.parse(JSON.stringify(w)));
      setPresence(loaded, play.online!);
      return loaded;
    })],
  presence: [5, (play, a) => {
    const p = seats(play).find((q) => q.offline) ?? seat(play, a),
      book = offers.get(play)!;
    const leaving = play.online!.has(p.id);
    if (leaving) {
      play.online!.delete(p.id);
      book.delete(p.id);
      for (const [buyer, seller] of book) if (seller === p.id) book.delete(buyer);
    } else play.online!.add(p.id);
    return play.act(`town ${p.id} ${leaving ? "leaves" : "returns"}`, () => {
      setPresence(play.w, play.online!);
      if (leaving) frozen.get(play)!.set(p.id, paused(p, play.w.t));
    });
  }],
  offer: [6, by((play, p) => {
    const q = other(play, p);
    if (canTrade(p, q)) offers.get(play)!.set(p.id, q.id);
    return deal(play, p, "trade");
  })],
  accept: [6, (play, a) => {
    const p = asked(play, a, 1);
    if (!p) return;
    const q = other(play, p),
      book = offers.get(play)!;
    const ok = !p.dead && book.get(q.id) === p.id && canTrade(q, p) && p.storage.wood >= 10;
    if (ok) book.delete(q.id);
    return deal(play, p, "acceptTrade", ok ? { buyer: q, seller: p, gold: 10, wood: 10 } : undefined);
  }],
  decline: [1, (play, a) => {
    const p = asked(play, a, 1);
    if (!p) return;
    const q = other(play, p),
      book = offers.get(play)!;
    if (!p.dead && !p.offline && !q.offline && book.get(q.id) === p.id) book.delete(q.id);
    return deal(play, p, "declineTrade");
  }],
  withdraw: [1, (play, a) => {
    const p = asked(play, a, 0);
    if (!p) return;
    if (!p.dead && !p.offline) offers.get(play)!.delete(p.id);
    return deal(play, p, "cancelTrade");
  }],
  gift: [2, by((play, p) => {
    const q = other(play, p);
    const ok = !p.dead && !p.offline && !q.offline && p.gold >= 10;
    return deal(play, p, "gift", ok ? { buyer: p, seller: q, gold: 10, wood: 0 } : undefined);
  })],
  // Walk in through the real gate at the crossing.
  visit: [3, by((play, p) => {
    const q = other(play, p);
    if (p.dead || p.offline || p.zone === q.name) return;
    const gate = exits.Crossroads.find((d) => d.kind === q.name)!;
    play.act("travel to the crossing", () => travel(p, "Crossroads", gate.x, gate.y));
    play.send({ op: "go", key: q.name, x: gate.x, y: gate.y }, undefined, p);
    play.tick(2);
    return p.zone === q.name;
  })],
  // Try everything a visitor must not do with the owner's supplies.
  meddle: [5, by((play, p, b, c) => {
    const q = other(play, p);
    if (p.dead || p.offline || p.zone !== q.name) return;
    const s = pick(q.buildings, b)!;
    Object.assign(p, { x: s.x, y: s.y + 40 });
    const held = () => JSON.stringify([q.storage, q.bins, q.gold, q.gearChest, q.armory, q.buildings, q.projects, q.tradeWith]);
    const was = held();
    const y = stationAddress(q, s);
    play.send(pick([
      { op: "go", key: s.kind, x: s.x, y: s.y }, { op: "take", key: "wood", i: 0, x: -1, y: 5 },
      { op: "industryCancel", key: "binding", i: 0, y }, { op: "collectCraft", key: "binding", i: 0, x: -1, y },
      { op: "use" }, { op: "storeAll" }, { op: "abandon", i: 1 }, { op: "industryPause", x: 1, y },
    ], c)!, undefined, p);
    need(held() === was, "A visitor changed the owner's supplies");
    return p.zone === q.name;
  })],
  handOver: [3, by((play, p, b) => {
    if (p.dead || p.offline) return;
    const item = pick(packed(p, (s) => isMaterial(s.id)), b);
    return item && play.send({ op: "dropStack", key: item.s.id, i: item.i, y: 1 }, undefined, p);
  })],
  pickup: [3, by((play, p) => {
    const d = play.w.drops.find((d) => d.zone === p.zone);
    if (!d || p.dead || p.offline) return;
    play.approach(d, p);
    return play.send({ op: "pickup", i: d.id }, undefined, p);
  })],
  // Two seats around one shared chest.
  chest: [4, by((play, p, b, c) => {
    if (p.dead || p.offline) return;
    const chest = play.w.chests.find((x) => x.key === "cache-trail");
    if (!chest) return;
    if (p.openChest !== chest.key) {
      play.act("town " + p.id + " opens the trail chest", () => {
        travel(p, chest.zone, chest.x, chest.y + 40);
        command(play.w, p, { op: "go", key: "cache-trail", x: chest.x, y: chest.y });
      });
      play.tick(2);
    }
    if (p.openChest !== chest.key) return false;
    const i = c % 2 ? chest.slots.findIndex(Boolean) : (packed(p, (s) => isMaterial(s.id))[0]?.i ?? 0);
    return play.send({ op: c % 2 ? "takeLoot" : "putLoot", key: chest.key, i, x: -1, y: b % 3 ? 1 : 0 }, undefined, p);
  })],
  menace: [2, by((play, p) => {
    if (p.dead || p.offline || p.zone.includes("/") || play.w.mobs.some((m) => m.threat)) return;
    // Left at home it would raze the town, which has its own storage toll.
    if (seats(play).some((q) => q.name === p.zone)) play.act("travel to the Maplewilds", () => travel(p, "Outskirts"));
    play.trace.push("a wolf turns on town " + p.id);
    const m = mob(p.zone, "wolf", p.x + 70, p.y);
    m.threat = { target: p.id, at: play.w.t + 12, x: p.x, y: p.y, origin: { x: m.x, y: m.y }, move: "Slam" };
    play.w.mobs.push(m);
    return true;
  })],
  calm: [1, rescueMenu.calm[1]],
  wander: [2, by((play, p, b) => {
    if (p.dead) return;
    const n = pick(play.w.nodes.filter((n) => n.zone === p.zone && n.kind === "tree"), b);
    return n && play.send({ op: "go", key: "tree", x: n.x, y: n.y }, undefined, p);
  })],
  home: [2, by((play, p) => headHome(play,p))],
  revive: [1, by((play, p) => (p.dead && !p.offline ? play.send({ op: "respawn" }, undefined, p) : undefined))],
  ghost: [2, by((play, p, b) => {
    if (!p.offline) return;
    const cmd = pick([{ op: "go", x: 0, y: 0 }, { op: "trade", i: other(play, p).id }, { op: "pickup" }, { op: "storeAll" }, { op: "respawn" }], b)!;
    need(!play.send(cmd, undefined, p), "An offline town obeyed a command");
    return true;
  })],
  store: [1, handling.store[1]],
  take: [1, handling.take[1]],
};
export const shared: Suite = {
  menu: sharedMenu,
  start: () => ({
    play: (stats) => {
      const play = new Play(sharedWorld(), stats, new Set([0, 2]));
      setPresence(play.w, play.online!);
      offers.set(play, new Map());
      frozen.set(play, new Map());
      play.checks.push(controlHolds, sharedHolds);
      return play;
    },
  }),
};
