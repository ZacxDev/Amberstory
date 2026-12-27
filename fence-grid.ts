import { pathCenter, pathHeight, pathId, pathWidth } from "./paths.ts";
import { onLand } from "./terrain.ts";
import type { Player, Point } from "./world.ts";

export type Fence = { hp: number; gate?: true; open?: true; passing?: number };
export const emptyFences = (): Record<number, Fence> => ({});
type Side = "N" | "E" | "S" | "W";
type Mode = "player" | "resident" | "animal" | "raider";
const row = 128;
const steps = [1, row, -1, -row];
const cell = (a: Point) => pathId(a.x, a.y);
export function dryGround(a: Point) {
  const b = onLand(a.x, a.y);
  return b.x === a.x && b.y === a.y;
}

// Store each shared edge once. The low bit distinguishes north from west.
// Placing a fence along a row doesn't consume the land beneath either side.
export function fenceEdge(id: number, side: Side) {
  if (!Number.isSafeInteger(id) || id < 0) return -1;
  switch (side) {
    case "N":
      return 2 * id;
    case "S":
      return 2 * (id + row);
    case "W":
      return 2 * id + 1;
    case "E":
      return 2 * (id + 1) + 1;
  }
}
export function fenceEnds(id: number): [Point, Point] {
  const c = pathCenter(Math.floor(id / 2)),
    x = c.x - pathWidth / 2,
    y = c.y - pathHeight / 2;
  return [
    { x, y },
    id % 2 ? { x, y: y + pathHeight } : { x: x + pathWidth, y },
  ];
}
export function nearestEdge(at: Point) {
  const id = cell(at),
    c = pathCenter(id);
  const dx = at.x - c.x,
    dy = at.y - c.y;
  return fenceEdge(
    id,
    Math.abs(dx / pathWidth) > Math.abs(dy / pathHeight)
      ? dx > 0
        ? "E"
        : "W"
      : dy > 0
        ? "S"
        : "N",
  );
}
export function fenceLine(first: number, last: number) {
  if (
    !Number.isSafeInteger(first) ||
    !Number.isSafeInteger(last) ||
    first < 0 ||
    last < 0 ||
    first >= row * 192 ||
    last >= row * 192
  )
    return [];
  const start = Math.floor(first / 2),
    end = Math.floor(last / 2);
  const delta =
    first % 2
      ? Math.floor(end / row) - Math.floor(start / row)
      : (end % row) - (start % row);
  const stride = (first % 2 ? row : 1) * 2 * Math.sign(delta);
  return Array.from(
    { length: Math.min(64, Math.abs(delta) + 1) },
    (_, i) => first + i * stride,
  );
}
function edgeBetween(a: number, b: number) {
  return Math.max(a, b) * 2 + Number(Math.abs(a - b) === 1);
}
function solid(s?: Fence) {
  return !!s?.hp && !s.open;
}
type Layout = Player["fences"];
const boundaries = new WeakMap<Layout, number[]>();
export function fenceIds(p: Player) {
  const layout = p.fences;
  if (!layout) return [];
  let ids = boundaries.get(layout);
  if (!ids) {
    ids = Object.keys(layout).map(Number);
    boundaries.set(layout, ids);
  }
  return ids;
}

// Flood the connected region only once per fence edit. A river bank or
// the map limit is not a fence. A damaged gap or open gate connects outside.
type Region = { closed: boolean };
const regions = new WeakMap<
  Layout,
  { public: Map<number, Region>; crew: Map<number, Region> }
>();
function regionAt(p: Player, id: number, resident: boolean) {
  if (id < 0 || !dryGround(pathCenter(id))) return { closed: false };
  const maps = regions.get(p.fences) ?? {
    public: new Map<number, Region>(),
    crew: new Map<number, Region>(),
  };
  regions.set(p.fences, maps);
  const known = resident ? maps.crew : maps.public;
  const found = known.get(id);
  if (found) return found;
  const queue = new Set([id]);
  const region = { closed: true };
  for (const a of queue) {
    known.set(a, region);
    for (const d of steps) {
      const b = a + d,
        segment = p.fences[edgeBetween(a, b)];
      if (queue.has(b) || (solid(segment) && !(resident && segment.gate)))
        continue;
      if (!dryGround(pathCenter(b))) {
        region.closed = false;
        continue;
      }
      queue.add(b);
    }
  }
  return region;
}
export function enclosed(p: Player, id: number) {
  if (
    !p.fences ||
    fenceIds(p).length < 4 ||
    id < 0 ||
    !dryGround(pathCenter(id))
  )
    return false;
  return regionAt(p, id, false).closed;
}
export function fieldReachable(p: Player, actor: Point, target: Point) {
  if (!fenceBlocked(p, actor, target, true)) return true;
  return regionAt(p, cell(actor), true) === regionAt(p, cell(target), true);
}

// Intersect every grid edge on a world-space movement segment. A diagonal
// passing exactly through a joint must clear both sides of that joint.
export function firstFence(p: Player, a: Point, b: Point, resident = false) {
  if (!p.fences || !fenceIds(p).length) return;
  let i = cell(a);
  const end = cell(b);
  if (i === end || i < 0 || end < 0) return;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const sx = Math.sign(dx),
    sy = Math.sign(dy);
  const barrier = (u: number, v: number) => {
    const id = edgeBetween(u, v),
      s = p.fences[id];
    return solid(s) && !(resident && s.gate) ? id : undefined;
  };
  while (i !== end) {
    const c = pathCenter(i);
    const tx =
      i % row === end % row
        ? Infinity
        : (c.x + (sx * pathWidth) / 2 - a.x) / dx;
    const ty =
      Math.floor(i / row) === Math.floor(end / row)
        ? Infinity
        : (c.y + (sy * pathHeight) / 2 - a.y) / dy;
    if (Math.abs(tx - ty) < 1e-9) {
      const x = i + sx,
        y = i + sy * row,
        j = x + sy * row;
      const hit =
        barrier(i, x) ?? barrier(i, y) ?? barrier(x, j) ?? barrier(y, j);
      if (hit !== undefined) return hit;
      i = j;
    } else {
      const next = tx < ty ? i + sx : i + sy * row;
      const hit = barrier(i, next);
      if (hit !== undefined) return hit;
      i = next;
    }
  }
}
export function fenceBlocked(p: Player, a: Point, b: Point, resident = false) {
  return firstFence(p, a, b, resident) !== undefined;
}
export function residentFenceStep(p: Player, a: Point, b: Point) {
  const id = firstFence(p, a, b);
  if (id === undefined) return true;
  if (fenceBlocked(p, a, b, true)) return false;
  // A worker opens the gate only for this crossing. Keep a brief visual
  // indication without changing the owner's chosen open/closed setting.
  p.fences[id].passing = 6;
  return true;
}

type Route = {
  layout: Layout;
  target: number;
  mode: Mode;
  from: number;
  route: number[];
};
const routes = new WeakMap<Point, Route>();
type Step = { id: number; cost: number; score: number; prior?: Step };
const distance = (a: number, b: number) =>
  Math.abs((a % row) - (b % row)) +
  Math.abs(Math.floor(a / row) - Math.floor(b / row));
// Only blocked journeys need a grid search. Go around short stretches.
// Attackers may also pay the cost of forcing a gate or breaking a panel.
function search(p: Player, start: number, goal: number, mode: Mode) {
  const open: Step[] = [{ id: start, cost: 0, score: 0 }];
  const best = new Map([[start, 0]]);
  const buildings = new Set([...p.buildings, ...p.projects].map(cell));
  while (open.length) {
    let min = 0;
    for (let i = 1; i < open.length; i++)
      if (open[i].score < open[min].score) min = i;
    const [at] = open.splice(min, 1);
    if (best.get(at.id)! < at.cost) continue;
    if (at.id === goal) {
      const route: number[] = [];
      for (let a: Step | undefined = at; a?.prior; a = a.prior)
        route.push(a.id);
      return route;
    }
    for (const d of steps) {
      const id = at.id + d;
      if (id !== goal && buildings.has(id)) continue;
      const s = p.fences[edgeBetween(at.id, id)];
      let cost = at.cost + 1;
      if (solid(s) && !(mode === "resident" && s.gate)) {
        if (mode !== "raider") continue;
        cost += s.gate ? 8 : 32;
      }
      if ((best.get(id) ?? Infinity) <= cost || !dryGround(pathCenter(id)))
        continue;
      best.set(id, cost);
      open.push({ id, cost, score: cost + distance(id, goal), prior: at });
    }
  }
  return [];
}
export function fenceWaypoint(
  p: Player,
  actor: Point,
  target: Point,
  mode: Mode,
): Point | undefined {
  if (!fenceBlocked(p, actor, target, mode === "resident")) return target;
  const from = cell(actor),
    goal = cell(target);
  if (goal < 0 || from < 0) return;
  if (
    mode !== "raider" &&
    regionAt(p, from, mode === "resident") !==
      regionAt(p, goal, mode === "resident")
  )
    return;
  let plan = routes.get(actor);
  if (
    !plan ||
    plan.layout !== p.fences ||
    plan.target !== goal ||
    plan.mode !== mode ||
    (plan.from !== from && plan.route.at(-1) !== from)
  ) {
    plan = {
      layout: p.fences,
      target: goal,
      mode,
      from,
      route: search(p, from, goal, mode),
    };
    routes.set(actor, plan);
  }
  plan.from = from;
  const route = plan.route;
  if (!route.length) return;
  // Finish reaching the center of a cell before pivoting at its corner.
  if (route.at(-1) === from) {
    const center = pathCenter(from);
    if (Math.hypot(actor.x - center.x, actor.y - center.y) > 0.1) return center;
    route.pop();
  }
  const next = route.at(-1);
  if (next === undefined) return target;
  return pathCenter(next);
}
