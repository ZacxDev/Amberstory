import { delivered, waitForHandoff } from "./handoff-metrics.ts";
// A single order owns the ingredients in transit. Only an arrived batch can
// advance. Displaced workers return unfinished loads through normal town storage.
import type { Cost } from "./construction.ts";
import type { IndustryOrder } from "./industry.ts";
import { containers, storageSite, syncStorage } from "./storage.ts";
import { handYield } from "./tools.ts";
import { isMaterial, materialName, type Material } from "./inventory.ts";
import { harvestReady } from "./resource-calendar.ts";
import { emit } from "./feedback.ts";
import { working } from "./activity.ts";
import { approach, safeRoute, workCrew, type Resident } from "./residents.ts";
import { stationAddress } from "./exchanges.ts";
import { fenceBlocked } from "./fence-grid.ts";
import { waypoint } from "./resident-routing.ts";
import {
  covered,
  dist,
  type Player,
  type Point,
  type Site,
  type World,
} from "./world.ts";

type Ask = { at: number; one: Cost; all: Cost; count: number };
export type Load = {
  worker: number;
  items: Cost;
  ask?: Ask;
  given?: true;
  // Record physical substitutes so refunds cannot turn branches into logs.
  loose?: { wood?: number; stone?: number };
};
type Request = { request: Omit<Ask, "at"> };
export type Offer = Ask & {
  worker: number;
  station: number;
  name: string;
  recipe: string;
  token: string;
};
const snooze = new WeakMap<IndustryOrder, number>();
const batches = (o: IndustryOrder) => (o.mode === "quantity" ? o.count : 1);
const askDuration = 200;
const askRange = 85;
type Source = {
  at: Point;
  kind: Material;
  amount: number;
  node?: World["nodes"][number];
  drop?: World["drops"][number];
  bin?: string;
};
const visits = new WeakMap<IndustryOrder, number>();

export function validLoad(order: IndustryOrder, cost: Cost) {
  const load = order.load;
  if (load === undefined) return true;
  const validAmounts = (items: Cost, count: number) =>
    !!items &&
    typeof items === "object" &&
    !Array.isArray(items) &&
    Object.entries(items).every(
      ([k, n]) =>
        isMaterial(k) &&
        Number.isSafeInteger(n) &&
        n > 0 &&
        n <= (cost[k] ?? 0) * count,
    );
  return (
    !!load &&
    Number.isSafeInteger(load.worker) &&
    (load.given === undefined || load.given === true) &&
    validAmounts(load.items, load.given ? batches(order) : 1) &&
    (load.loose === undefined ||
      (!!load.given &&
        !!load.loose &&
        typeof load.loose === "object" &&
        !Array.isArray(load.loose) &&
        Object.entries(load.loose).every(
          ([k, n]) =>
            (k === "wood" || k === "stone") &&
            Number.isSafeInteger(n) &&
            n > 0 &&
            n <= (load.items[k] ?? 0),
        ))) &&
    (load.ask === undefined ||
      (!!load.ask &&
        Number.isSafeInteger(load.ask.at) &&
        load.ask.at >= 0 &&
        Number.isInteger(load.ask.count) &&
        load.ask.count >= 1 &&
        load.ask.count <= 99 &&
        validAmounts(load.ask.one, 1) &&
        validAmounts(load.ask.all, load.ask.count)))
  );
}
// Deduct just one batch from a delivery. Unspent materials stay assigned.
export function consumeLoad(o: IndustryOrder, cost: Cost) {
  const load = o.load!;
  for (const [key, n] of Object.entries(cost)) {
    const k = key as Material;
    const left = load.items[k]! - n;
    if (left) load.items[k] = left;
    else delete load.items[k];
    if ((k === "wood" || k === "stone") && load.loose?.[k]) {
      if (left) load.loose[k] = Math.min(load.loose[k]!, left);
      else delete load.loose[k];
    }
  }
  if (!Object.keys(load.items).length) delete o.load;
}
export function returnLoad(p: Player, o: IndustryOrder) {
  if (!o.load) return;
  for (const [kind, n] of Object.entries(o.load.items)) {
    const loose =
      kind === "wood" || kind === "stone" ? (o.load.loose?.[kind] ?? 0) : 0;
    p.storage[kind as Material] += n - loose;
    if (loose) p.storage[kind === "wood" ? "branch" : "pebble"] += loose;
  }
  delete o.load;
  syncStorage(p);
}
// A load gathered for an older price goes back too. The worker starts again.
export function releaseUnattended(
  p: Player,
  o: IndustryOrder,
  tick: number,
  cost: Cost,
) {
  if (!o.load) return;
  if (!validLoad(o, cost)) return returnLoad(p, o);
  if (visits.get(o) === tick) return;
  delete o.load.ask;
  const worker = workCrew(p).find((r) => r.id === o.load!.worker);
  if (
    o.load.given &&
    worker &&
    !worker.escort &&
    !worker.assignment &&
    (worker.priorities?.includes("craft") ||
      (!worker.priorities && worker.job === "craft"))
  )
    return;
  returnLoad(p, o);
}

// Plan the entire remaining bill before committing the worker to a trip.
// Only loose, hand-gatherable materials within the home clearing qualify.
function plan(
  w: World,
  p: Player,
  b: Site,
  r: Resident,
  o: IndustryOrder,
  cost: Cost,
  reserved?: Set<number>,
  count = 1,
) {
  const short: Cost = {};
  const reachable = (point: Point, range: number) =>
    dist(r, point) <= range || !!waypoint(p, r, point, p.paths, range);
  let best: Source | undefined;
  const offer = (candidate: Source) => {
    if (!best || dist(candidate.at, r) < dist(best.at, r)) best = candidate;
  };
  for (const [key, qty] of Object.entries(cost)) {
    const kind = key as Material;
    let missing = qty * count - (o.load?.items[kind] ?? 0);
    if (missing <= 0) continue;
    const reserve = kind === "wood" ? b.industry!.reserve : 0;
    let stock = Math.max(0, p.storage[kind] - reserve);
    if (stock && !p.campaign) {
      const store = storageSite(p, kind);
      if (store && reachable(store, 58)) {
        const amount = Math.min(stock, missing);
        offer({ kind, amount, at: store });
        missing -= amount;
      }
    } else if (stock) {
      for (const c of containers(p)) {
        if (!c.capacity || !stock || !missing) continue;
        const available = c.slots.reduce(
          (sum, s) => sum + (s?.id === kind && !s.stockKey ? s.amount : 0),
          0,
        );
        if (!available) continue;
        const site = p.buildings.find((s) => s.uid === c.uid);
        if (!site || !reachable(site, 58)) continue;
        const amount = Math.min(stock, available, missing);
        offer({ kind, amount, at: site, bin: c.id });
        stock -= amount;
        missing -= amount;
      }
    }
    if (!missing) continue;
    const local = (pt: Point) =>
      dist(b, pt) <= 500 && safeRoute(w, p, r, pt, true) && reachable(pt, 45);
    for (const drop of w.drops) {
      if (
        drop.kind !== kind ||
        drop.zone !== p.name ||
        drop.roomId ||
        drop.owner !== undefined ||
        ("carcass" in drop && drop.carcass) ||
        !local(drop)
      )
        continue;
      const amount = Math.min(missing, drop.amount);
      offer({ kind, amount, at: drop, drop });
      missing -= amount;
      if (!missing) break;
    }
    if (!missing) continue;
    for (let i = 0; i < w.nodes.length; i++) {
      const node = w.nodes[i];
      if (
        node.ready ||
        node.zone !== p.name ||
        handYield(node.kind) !== kind ||
        reserved?.has(i) ||
        covered(w, node) ||
        !local(node)
      )
        continue;
      offer({ kind, amount: 1, at: node, node });
      if (!--missing) break;
    }
    if (missing) short[kind] = missing;
  }
  return { best, short };
}
function fromPack(p: Player, short: Cost) {
  const offer: Cost = {};
  for (const [key, n] of Object.entries(short)) {
    const k = key as Material;
    if (p[k] > 0) offer[k] = Math.min(n, p[k]);
  }
  return offer;
}

function safe(w: World, p: Player, r: Resident) {
  return (
    !p.bot &&
    !p.dead &&
    !p.offline &&
    !p.sleepUntil &&
    !p.underAttack &&
    p.zone === p.name &&
    !p.roomId &&
    !r.escort &&
    !r.assignment &&
    !r.controlled &&
    !r.wounded &&
    !r.fallen &&
    r.hp > 0 &&
    r.leavingFor === undefined &&
    safeRoute(w, p, r, p, true)
  );
}
export function supplyTrip(
  w: World,
  p: Player,
  b: Site,
  r: Resident,
  o: IndustryOrder,
  cost: Cost,
  reserved?: Set<number>,
): Source | Request | true | undefined {
  if (o.load && o.load.worker !== r.id) return;
  const { best, short } = plan(w, p, b, r, o, cost, reserved);
  if (!Object.keys(short).length) return best ?? true;
  if (!safe(w, p, r) || (snooze.get(o) ?? 0) > w.t) return;
  // Workers with fallback tasks check for new player supplies every eight seconds.
  if (!o.load && r.priorities?.length && (w.t + r.id) % 160 !== 0) return;
  if (o.load?.ask && w.t - o.load.ask.at >= askDuration) {
    snooze.set(o, w.t + 600);
    return;
  }
  const one = fromPack(p, short);
  if (!Object.keys(one).length) return;
  if (dist(r, p) > askRange && !waypoint(p, r, p, p.paths, askRange)) return;
  const count = batches(o);
  const all =
    count === 1
      ? one
      : fromPack(p, plan(w, p, b, r, o, cost, reserved, count).short);
  return { request: { one, all, count } };
}
function closeEnough(p: Player, r: Resident) {
  return dist(r, p) <= askRange && !fenceBlocked(p, r, p, true);
}
function offerFor(
  w: World,
  p: Player,
  b: Site,
  r: Resident,
  o: IndustryOrder,
): Offer | undefined {
  const a = o.load?.ask;
  if (
    !a ||
    b.industry?.paused ||
    o.load?.worker !== r.id ||
    r.job !== "craft" ||
    r.status !== "Requesting materials" ||
    a.count !== batches(o) ||
    w.t < a.at ||
    w.t - a.at >= askDuration ||
    !safe(w, p, r) ||
    !closeEnough(p, r)
  )
    return;
  const station = stationAddress(p, b);
  const amounts = (items: Cost) =>
    Object.entries(items)
      .map(([k, n]) => k + "." + n)
      .join(",");
  const token = [
    station,
    r.id,
    o.key,
    a.at,
    a.count,
    amounts(a.one),
    amounts(a.all),
  ].join("/");
  return { ...a, station, worker: r.id, recipe: o.key, name: r.name, token };
}
export function handoffOffer(w: World, p: Player) {
  for (const b of p.buildings) {
    const o = b.industry?.queue[0];
    if (!o?.load?.ask) continue;
    const r = workCrew(p).find((r) => r.id === o.load!.worker);
    const offer = r && offerFor(w, p, b, r, o);
    if (offer) return offer;
  }
}
// Recompute the exact public bill before touching the private pack. Old clicks,
// other residents and repeated packets cannot withdraw a second load.
export function giveSupplies(
  w: World,
  p: Player,
  b: Site,
  r: Resident,
  o: IndustryOrder,
  cost: Cost,
  all: boolean,
  token: string,
) {
  const offer = offerFor(w, p, b, r, o);
  if (!offer || offer.token !== token) return false;
  const source = supplyTrip(
    w,
    p,
    b,
    r,
    o,
    cost,
    new Set(workCrew(p).map((a) => a.node)),
  );
  if (!source || source === true || !("request" in source)) return false;
  const bill = all ? offer.all : offer.one;
  if (
    JSON.stringify(bill) !==
    JSON.stringify(all ? source.request.all : source.request.one)
  )
    return false;
  const load = o.load!;
  for (const [key, amount] of Object.entries(bill)) {
    const k = key as Material;
    if (k === "wood" || k === "stone") {
      const loose = Math.max(
        0,
        amount - p[k] + p[k === "wood" ? "branch" : "pebble"],
      );
      if (loose) {
        load.loose ??= {};
        load.loose[k] = (load.loose[k] ?? 0) + loose;
      }
    }
    p[k] -= amount;
    load.items[k] = (load.items[k] ?? 0) + amount;
  }
  delivered(p,Object.values(bill).reduce((n,v)=>n+v,0));
  load.given = true;
  delete load.ask;
  r.status = "Delivering materials";
  return true;
}
export function fetchSupply(
  w: World,
  p: Player,
  r: Resident,
  o: IndustryOrder,
  source: Source | Request | true,
) {
  visits.set(o, w.t);
  const load = (o.load ??= { worker: r.id, items: {} });
  if (source !== true && "request" in source) {
    r.status = "Seeking supplies";
    if (approach(p, r, p, askRange)) {
      r.status = "Requesting materials";
      waitForHandoff(p,!load.ask);
      load.ask = { ...source.request, at: load.ask?.at ?? w.t };
    }
    return false;
  }
  delete load.ask;
  if (source === true) return true;
  const { kind, at, amount, node, drop, bin } = source;
  r.status =
    (node || drop ? "Gathering " : "Fetching ") +
    materialName(kind).toLowerCase();
  if (!approach(p, r, at, node || drop ? 45 : 58)) return false;
  if (node) {
    if (w.t < r.cool) return false;
    node.ready = harvestReady(w, node);
    node.hits = 1;
    r.cool = w.t + 6;
    working(r, w.t, "Gathering");
    emit(w, {
      type: "harvest",
      zone: node.zone,
      x: node.x,
      y: node.y,
      source: node.kind,
      node: w.nodes.indexOf(node),
      final: true,
    });
  } else if (drop) {
    drop.amount -= amount;
    if (!drop.amount) w.drops.splice(w.drops.indexOf(drop), 1);
  } else {
    if (bin) {
      const slots = p.bins[bin];
      let left = amount;
      for (let i = 0; i < slots.length && left; i++) {
        const slot = slots[i];
        if (slot?.id !== kind || slot.stockKey) continue;
        const take = Math.min(left, slot.amount);
        slot.amount -= take;
        left -= take;
        if (!slot.amount) slots[i] = null;
      }
    }
    p.storage[kind] -= amount;
    syncStorage(p);
  }
  load.items[kind] = (load.items[kind] ?? 0) + amount;
  return false;
}
