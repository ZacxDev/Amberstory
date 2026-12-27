import { fenceBlocked, fenceWaypoint } from "./fence-grid.ts";
import { pathBonus, pathCenter, surfaces, type PathMap } from "./paths.ts";
import { dist, type Player, type Point } from "./world.ts";
import { onLand } from "./terrain.ts";

// Allow neighbouring stations to be serviced independently. Their avoidance
// rings should never cross, even in a row of tightly packed crates.
type Obstacle = Point & { original: Point; radius: number };
const routingLayout = new WeakMap<Player, Obstacle[]>();
function obstaclesFor(p: Player) {
  const sites = [...p.buildings, ...p.projects.filter((j) => !j.upgrade)];
  const saved = routingLayout.get(p);
  if (
    saved &&
    saved.length === sites.length &&
    saved.every(
      (s, i) =>
        s.original === sites[i] && s.x === sites[i].x && s.y === sites[i].y,
    )
  )
    return saved;
  const obstacles = sites.map((site) => {
    let radius = 50;
    for (const other of sites)
      if (other !== site) radius = Math.min(radius, dist(site, other) * 0.45);
    return { original: site, x: site.x, y: site.y, radius };
  });
  routingLayout.set(p, obstacles);
  return obstacles;
}
const aspect = 1.45;

function clear(a: Point, b: Point, sites: Obstacle[]) {
  const dx = b.x - a.x,
    dy = (b.y - a.y) * aspect;
  const length2 = dx * dx + dy * dy || 1;
  for (const site of sites) {
    const x = site.x - a.x,
      y = (site.y - a.y) * aspect;
    const t = Math.max(0, Math.min(1, (dx * x + dy * y) / length2));
    if ((x - t * dx) ** 2 + (y - t * dy) ** 2 < site.radius ** 2) return false;
  }
  return true;
}

// The octagon’s edges clear its circle at 1.1 times the radius.
const offsets = Array.from({ length: 8 }, (_, i) => ({
  x: 1.1 * Math.cos((i * Math.PI) / 4),
  y: (1.1 * Math.sin((i * Math.PI) / 4)) / aspect,
}));

type Vertex = Point & {
  cost: number;
  score: number;
  from?: Vertex;
  road?: boolean;
};

// Road edits replace the map, so all walkers share one immutable list until
// construction or demolition changes it. Dirt is no faster than open ground.
const lanes = new WeakMap<PathMap, Point[]>();
function fastTiles(map: PathMap) {
  let points = lanes.get(map);
  if (!points) {
    points = Object.keys(map)
      .filter((id) => map[+id] !== "dirt")
      .map((id) => pathCenter(+id));
    lanes.set(map, points);
  }
  return points;
}

// Integrate time along each candidate leg. Sampling at less than half a
// tile prevents an isolated cobble from speeding up the entire approach.
function travelTime(
  p: Player,
  zone: string,
  map: PathMap,
  a: Point,
  b: Point,
  stop = 0,
) {
  const d = dist(a, b);
  const length = d - stop;
  if (length <= 0) return 0;
  const count = Math.ceil(length / 10);
  const step = length / count;
  let cost = 0;
  for (let i = 0; i < count; i++) {
    const t = ((i + 0.5) * step) / d;
    cost +=
      step /
      pathBonus(
        map,
        { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        false,
        zone,
        p.terrain,
      );
  }
  return cost;
}

// A* over station clearance points and useful paved tiles. Use the fastest
// possible walking speed for the admissible lower bound, including off-road.
function detour(
  p: Player,
  zone: string,
  start: Point,
  end: Point,
  sites: Obstacle[],
  map?: PathMap,
  stop = 0,
) {
  const open: Vertex[] = [{ x: start.x, y: start.y, cost: 0, score: 0 }];
  const speed = map ? surfaces.cobble.walk : 1;
  const estimate = (at: Point) => Math.max(0, dist(at, end) - stop) / speed;
  let bestTime = Infinity;
  let finish: Vertex | undefined;
  if (map) {
    if (clear(start, end, sites)) {
      bestTime = travelTime(p, zone, map, start, end, stop);
      finish = open[0];
      if (bestTime <= estimate(start) + 0.01) return [];
    }
    for (const point of fastTiles(map)) {
      if (
        dist(start, point) / speed + estimate(point) >= bestTime ||
        dist(point, end) <= stop
      )
        continue;
      const land = onLand(point.x, point.y);
      if (land.x !== point.x || land.y !== point.y) continue;
      open.push({ ...point, cost: Infinity, score: Infinity, road: true });
    }
    if (open.length === 1 && finish) return [];
  }
  for (const site of sites) {
    for (const offset of offsets) {
      const point = onLand(
        site.x + site.radius * offset.x,
        site.y + site.radius * offset.y,
      );
      if (dist(start, point) / speed + estimate(point) < bestTime)
        open.push({ ...point, cost: Infinity, score: Infinity });
    }
  }
  while (open.length) {
    let best = 0;
    for (let i = 1; i < open.length; i++)
      if (open[i].score < open[best].score) best = i;
    const [at] = open.splice(best, 1);
    if (at.score >= bestTime) break;
    if (clear(at, end, sites)) {
      const total =
        at.cost +
        (map ? travelTime(p, zone, map, at, end, stop) : dist(at, end));
      if (total < bestTime) {
        bestTime = total;
        finish = at;
      }
      if (!map) break;
    }
    for (const next of open) {
      // A dense pavement needs only local road links. Every road tile still
      // sees the destination and every unobstructed station corner directly.
      const d = dist(at, next);
      if (at.road && next.road && d > 100) continue;
      const bound = at.cost + d / speed;
      if (
        bound >= next.cost ||
        bound + estimate(next) >= bestTime ||
        !clear(at, next, sites)
      )
        continue;
      const cost = at.cost + (map ? travelTime(p, zone, map, at, next) : d);
      if (cost >= next.cost) continue;
      next.cost = cost;
      next.score = cost + estimate(next);
      next.from = at;
    }
  }
  const path: Point[] = [];
  for (let node = finish; node?.from; node = node.from)
    path.push({ x: node.x, y: node.y });
  return path;
}

// Ordinary saves and multiplayer do not carry disposable paths. Playtests
// also keep the current detour so equal-cost choices replay exactly.
const routes = new WeakMap<
  Point,
  {
    x: number;
    y: number;
    path: Point[];
    map?: PathMap;
    sites?: Obstacle[];
    // Where a search last found no way through.
    blocked?: { x: number; y: number; stop: number; obstacles: number };
  }
>();
const outdoors: Obstacle[] = [];

export function routeSnapshot(r: Point) {
  const route = routes.get(r);
  if (route)
    return {
      x: route.x,
      y: route.y,
      path: route.path.map(({ x, y }) => ({ x, y })),
    };
}
export function restoreRoute(
  r: Point,
  route: ReturnType<typeof routeSnapshot> | null,
) {
  if (!route) return;
  const valid = (p: Point) => Number.isFinite(p.x) && Number.isFinite(p.y);
  if (!valid(route) || !Array.isArray(route.path) || !route.path.every(valid))
    throw Error("Invalid checkpoint path.");
  routes.set(r, route);
}

// Someone standing against a building is inside its clearance ring, where no
// route can end. Walk to clear ground within reach of them instead.
export function besideWaypoint(
  p: Player,
  r: Point,
  target: Point,
  reach: number,
  bearing: number,
  map?: PathMap,
  allowed = (_: Point) => true,
) {
  for (let i = 0; i < 8; i++) {
    const angle = bearing + (i * Math.PI) / 4;
    const edge = onLand(
      target.x + reach * Math.cos(angle),
      target.y + (reach * Math.sin(angle)) / aspect,
    );
    if (dist(edge, target) > reach + 2 || !allowed(edge)) continue;
    const next = waypoint(p, r, edge, map);
    if (next) return next;
  }
}
// Straight out from the nearest building. This turns only when the target
// moves, so a walker keeps one planned route instead of a new one each tick.
export function openSide(p: Player, target: Point) {
  const nearest = [...p.buildings].sort(
    (a, b) => dist(a, target) - dist(b, target),
  )[0];
  return nearest
    ? Math.atan2((target.y - nearest.y) * aspect, target.x - nearest.x)
    : 0;
}

export function waypoint(
  p: Player, r: Point, target: Point, map?:PathMap,stop=0,
  wilderness=false,zone=p.name,
) {
  if(!wilderness&&zone===p.name&&fenceBlocked(p,r,target,true))
    return fenceWaypoint(p,r,target,"resident");
  const next=stationWaypoint(p,r,target,map,stop,wilderness,zone);
  // Keep paved routes unless they would cut through a new fence.
  if(next&&!wilderness&&zone===p.name&&fenceBlocked(p,r,next,true))
    return fenceWaypoint(p,r,next,"resident");
  return next;
}

function stationWaypoint(
  p: Player,
  r: Point,
  target: Point,
  map?: PathMap,
  stop = 0,
  wilderness = false,
  zone = p.name,
) {
  const sites = wilderness ? outdoors : obstaclesFor(p);
  // New construction or a legacy save can start a walker inside a footprint.
  // Walk out radially before steering around the rest of the settlement.
  const inside = sites.find((s) => dist(s, r) < s.radius);
  if (inside) {
    routes.delete(r);
    const toward = dist(inside, r) ? r : target;
    const k = (inside.radius * 1.1) / (dist(inside, toward) || 1);
    return {
      x: inside.x + (toward.x - inside.x) * k,
      y: inside.y + (toward.y - inside.y) * k,
    };
  }
  // Stop at the edge of the destination rather than treating its center
  // as a walkable waypoint. Other sites remain solid for the whole trip.
  const obstacles = sites.filter((s) => s.original !== target);
  const weighted = map && fastTiles(map).length ? map : undefined;
  const direct = clear(r, target, obstacles);
  if (!weighted && direct) {
    routes.delete(r);
    return target;
  }
  const saved = routes.get(r);
  if (
    saved &&
    saved.x === target.x &&
    saved.y === target.y &&
    (!saved.sites || (saved.sites === sites && saved.map === weighted))
  ) {
    // A restored checkpoint has only positions. Bind its first valid route to
    // this layout so subsequent road edits can invalidate the remaining legs.
    saved.sites = sites;
    saved.map = weighted;
    if (saved.path.length && dist(r, saved.path.at(-1)!) < 0.01)
      saved.path.pop();
    const next = saved.path.at(-1);
    if (next && clear(r, next, obstacles)) return next;
    if (!next && direct) return target;
    // A walker who cannot get there stands still. Searching again from the
    // same spot, around the same sites, would only fail again.
    const { blocked } = saved;
    if (
      blocked &&
      blocked.x === r.x &&
      blocked.y === r.y &&
      blocked.stop === stop &&
      blocked.obstacles === obstacles.length
    )
      return;
  }
  const path = detour(
    p,
    zone,
    r,
    target,
    obstacles,
    weighted,
    weighted ? stop : 0,
  );
  routes.set(r, {
    x: target.x,
    y: target.y,
    path,
    sites,
    map: weighted,
    blocked:
      path.length || direct
        ? undefined
        : { x: r.x, y: r.y, stop, obstacles: obstacles.length },
  });
  return path.at(-1) ?? (direct ? target : undefined);
}
