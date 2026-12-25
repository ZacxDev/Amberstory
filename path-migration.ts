import { migrateRiverDeposits } from "./river-deposits.ts";
import {
  roadCurves,
  defaultPaths,
  pathId,
  signAnchor,
  type PathMap,
} from "./paths.ts";
import { region, trails, settlementTrails } from "./geography.ts";
import { bounds, dryRoots } from "./terrain.ts";
import { coversNode } from "./footprints.ts";
import { cutPath, validPaths } from "./path-build.ts";
import type { World, Player, Point } from "./world.ts";

type Nodes = World["nodes"];
// Do not filter the procedural node list. Saves, multiplayer and workers use
// its indices. Compute the displaced coordinates once for a fresh world.
let shifts: { i: number; to: Point }[] | undefined;
// The feathered shoulder may extend beyond the nearest occupied cell.
// Keep the trunk or deposit itself off that shoulder, including on bends.
const samples = new Map<string, Point[]>();
const shoulders = new Map<string, Point[]>();
// A root can be clear of a road while the canopy still hides the sign.
// Keep the painted post visible on both sides of a settlement entrance.
function hidesPost(n: Nodes[number], x = n.x, y = n.y) {
  const z = region(n.zone);
  if (n.kind !== "tree" || z === "town") return false;
  let markers = shoulders.get(z);
  if (!markers) {
    markers = [
      ...trails[z],
      ...(z === "Crossroads" ? settlementTrails : []),
    ].map((exit) => signAnchor(z, exit));
    shoulders.set(z, markers);
  }
  return markers.some(
    (a) =>
      Math.abs(a.x - x) < 66 && y >= a.y - 36 && y <= a.y + (n.height ?? 108),
  );
}
function onShoulder(n: Nodes[number], x = n.x, y = n.y) {
  if (hidesPost(n, x, y)) return true;
  const zone = region(n.zone);
  let points = samples.get(zone);
  if (!points) {
    points = roadCurves(zone).flat();
    samples.set(zone, points);
  }
  const radius = n.kind === "tree" ? 62 : 48;
  return points.some(
    (pt) => (pt.x - x) ** 2 + (pt.y - y) ** 2 < radius * radius,
  );
}
function relocate(nodes: Nodes, index: number, map: PathMap, owner?: Player) {
  const n = nodes[index];
  const wide = n.kind === "tree" || n.kind === "rock" || n.kind === "ore";
  const others = nodes.filter((m) => m !== n && m.zone === n.zone);
  const exits = trails[region(n.zone)];
  for (let r = 16; r <= 1200; r += 16) {
    for (let step = 0; step < 24; step++) {
      const a = ((step + index) * Math.PI) / 12;
      const x = n.x + Math.round(r * Math.cos(a)),
        y = n.y + Math.round(r * Math.sin(a));
      if (
        x < bounds.west ||
        x > bounds.east ||
        y < bounds.north ||
        y > bounds.south ||
        !dryRoots(x, y, n.height ?? 42)
      )
        continue;
      if (
        map[pathId(x, y)] ||
        map[pathId(x - 9, y)] ||
        map[pathId(x + 9, y)] ||
        map[pathId(x, y - 8)] ||
        map[pathId(x, y + 8)] ||
        onShoulder(n, x, y)
      )
        continue;
      if (exits.some((e) => Math.hypot(e.x - x, e.y - y) < (wide ? 85 : 36)))
        continue;
      if (others.some((m) => Math.hypot(m.x - x, m.y - y) < (wide ? 52 : 25)))
        continue;
      if (
        owner &&
        [...owner.buildings, ...owner.projects].some((b) =>
          coversNode(b, { x, y, kind: n.kind }),
        )
      )
        continue;
      return { x, y };
    }
  }
  throw Error("No clear ground for resource " + index);
}
export function clearAuthoredPaths(nodes: Nodes) {
  if (!shifts) {
    shifts = [];
    nodes.forEach((n, i) => {
      const map = defaultPaths(n.zone);
      if (map[pathId(n.x, n.y)] || onShoulder(n)) {
        const to = relocate(nodes, i, map);
        shifts!.push({ i, to });
        Object.assign(n, to);
      }
    });
  } else for (const { i, to } of shifts) Object.assign(nodes[i], to);
}
export function fitTownPaths(p: Player) {
  for (const site of [...p.buildings, ...p.projects]) cutPath(p, site, false);
}
export function restorePaths(w: World, layout: Nodes) {
  let legacy = false;
  for (const p of w.players) {
    if (p.paths === undefined) {
      legacy = true;
      p.paths = defaultPaths("town");
      fitTownPaths(p);
    }
    if (!validPaths(p)) throw Error("Invalid town paths");
  }
  migrateRiverDeposits(w, layout);
  w.nodes.forEach((n, i) => {
    if (!legacy && !hidesPost(n)) return;
    if (n.kind === "flintStone") return;
    const owner = w.players.find((p) => p.name === n.zone);
    const roads = owner?.paths ?? defaultPaths(n.zone);
    if (!roads[pathId(n.x, n.y)] && !onShoulder(n)) return;
    const base = layout[i];
    const to =
      base &&
      base.zone === n.zone &&
      base.kind === n.kind &&
      !roads[pathId(base.x, base.y)] &&
      !owner?.buildings.some((b) => coversNode(b, base)) &&
      !owner?.projects.some((j) => coversNode(j, base))
        ? base
        : relocate(w.nodes, i, roads, owner);
    for (const p of w.players)
      if (
        p.zone === n.zone &&
        p.target?.x === n.x &&
        p.target.y === n.y &&
        p.focus === n.kind
      ) {
        p.target.x = to.x;
        p.target.y = to.y;
      }
    const flowers = w.habitats.colonies[n.zone]?.flowers;
    const herb = flowers?.find(
      (f) => f.kind === "herb" && f.x === n.x && f.y === n.y,
    );
    if (herb) {
      herb.x = to.x;
      herb.y = to.y;
    }
    n.x = to.x;
    n.y = to.y;
  });
}
