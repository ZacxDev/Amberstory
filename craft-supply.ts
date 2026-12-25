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
import { approach, safeRoute, type Resident } from "./residents.ts";
import { waypoint } from "./resident-routing.ts";
import {
  covered,
  dist,
  type Player,
  type Point,
  type Site,
  type World,
} from "./world.ts";

export type Load = { worker: number; items: Cost };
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
  return (
    !!load &&
    Number.isSafeInteger(load.worker) &&
    !!load.items &&
    typeof load.items === "object" &&
    !Array.isArray(load.items) &&
    Object.entries(load.items).every(
      ([k, n]) =>
        isMaterial(k) &&
        Number.isSafeInteger(n) &&
        n > 0 &&
        n <= (cost[k] ?? 0),
    )
  );
}
export function returnLoad(p: Player, o: IndustryOrder) {
  if (!o.load) return;
  for (const [kind, n] of Object.entries(o.load.items))
    p.storage[kind as Material] += n;
  delete o.load;
  syncStorage(p);
}
// A load gathered for an older price goes back too. The worker starts again.
export function releaseUnattended(p: Player, o: IndustryOrder, tick: number, cost: Cost) {
  if (o.load && (visits.get(o) !== tick || !validLoad(o, cost))) returnLoad(p, o);
}

// Plan the entire remaining bill before committing the worker to a trip.
// Only loose, hand-gatherable materials within the home clearing qualify.
export function supplyTrip(
  w: World,
  p: Player,
  b: Site,
  r: Resident,
  o: IndustryOrder,
  cost: Cost,
  reserved?: Set<number>,
): Source | true | undefined {
  if (o.load && o.load.worker !== r.id) return;
  const reachable = (point: Point, range: number) =>
    dist(r, point) <= range || !!waypoint(p, r, point, p.paths, range);
  let best: Source | undefined;
  const offer = (candidate: Source) => {
    if (!best || dist(candidate.at, r) < dist(best.at, r)) best = candidate;
  };
  for (const [key, qty] of Object.entries(cost)) {
    const kind = key as Material;
    let missing = qty - (o.load?.items[kind] ?? 0);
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
    if (missing) return;
  }
  return best ?? true;
}
export function fetchSupply(
  w: World,
  p: Player,
  r: Resident,
  o: IndustryOrder,
  source: Source | true,
) {
  visits.set(o, w.t);
  const load = (o.load ??= { worker: r.id, items: {} });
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
