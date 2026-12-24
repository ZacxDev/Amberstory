import { groundSpeed, type TerrainState } from "./terrain.ts";
// World-space ground cells. IDs are stable across canvas sizes, zoom and saves.
import { region, trails, type Region } from "./geography.ts";
import type { Point, World } from "./world.ts";
export type Surface = "dirt" | "cobble" | "boardwalk";
export type PathMap = Record<number, Surface>;
export type PathUndo = {
  cells: number[];
  before: ("dirt" | "cobble" | null)[];
};
export const pathWidth = 32,
  pathHeight = 24;
export function pathId(x: number, y: number) {
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    Math.abs(x) > 1344 ||
    Math.abs(y) > 960
  )
    return -1;
  return (
    Math.round(x / pathWidth) + 64 + (Math.round(y / pathHeight) + 48) * 128
  );
}
export function pathCenter(id: number) {
  return {
    x: ((id % 128) - 64) * pathWidth,
    y: (Math.floor(id / 128) - 48) * pathHeight,
  };
}
export const surfaces = {
  dirt: { walk: 1, wheels: 1, stone: 0 },
  cobble: { walk: 1.15, wheels: 1.6, stone: 2 },
  boardwalk: { walk: 1.1, wheels: 1.35, stone: 0 },
};
export function pathBonus(map: PathMap, point: Point, wheeled = false, zone?: string, terrain?: TerrainState) {
  const kind = map?.[pathId(point.x, point.y)];
  return kind ? surfaces[kind][wheeled ? "wheels" : "walk"] : zone ? groundSpeed(zone,point.x,point.y,wheeled,terrain) : 1;
}

// Sample each of the original roads with the same control points as the
// painted landscape. Perimeter decoration follows the very same curves.
export function roadCurves(zone: string): Point[][] {
  const z = region(zone);
  const exits = [...trails[z]];
  if (z === "Crossroads")
    for (const x of [-320, 320])
      for (const y of [-125, 130]) exits.push({ x, y, level: 1, kind: "" });
  return exits.map(({ x, y, kind }) => {
    const points = [{ x: 0, y: 34 }];
    function curve(
      ax: number,
      ay: number,
      bx: number,
      by: number,
      cx: number,
      cy: number,
    ) {
      const start = points.at(-1)!;
      for (let i = 1; i <= 160; i++) {
        const t = i / 160,
          r = 1 - t;
        points.push({
          x:
            r ** 3 * start.x +
            3 * r * r * t * ax +
            3 * r * t * t * bx +
            t ** 3 * cx,
          y:
            r ** 3 * start.y +
            3 * r * r * t * ay +
            3 * r * t * t * by +
            t ** 3 * cy,
        });
      }
    }
    curve(x * 0.3, 34 + y * 0.13, x * 0.66, y * 0.84, x, y);
    if (z === "Crossroads" && kind === "Willowfen") curve(x, y, x, 850, x, 850);
    else if (z === "Crossroads" && !kind && x < 0 && y < 0)
      curve(-528, -246, -551, -554, -686, -880);
    else if (z === "Deepwood" || (z === "Crossroads" && !kind)) {
      if (x < 0) curve(x - 90, y + 26, -594, -68, -1270, -94);
      else curve(x + 189, y * 1.5, 961, y * 1.7, 1285, y * 1.7);
    } else if (Math.abs(y) > Math.abs(x))
      curve(x, y, x * 2.5, -880, x * 2.5, -880);
    else {
      const dir = Math.sign(x);
      const end = x < 0 ? Math.min(-58, y * 1.6) : y * 1.45;
      const lane = z === "town" && kind === "Outskirts" ? 118 : end;
      curve(
        x + dir * 206,
        y + 35 * Math.sign(y),
        dir * 881,
        lane,
        dir * 1280,
        lane,
      );
    }
    return points;
  });
}
const layouts = new Map<Region, PathMap>();
export function defaultPaths(zone: string): PathMap {
  const z = region(zone);
  const cached = layouts.get(z);
  if (cached) return cached;
  const map: PathMap = {};
  for (const curve of roadCurves(z))
    for (const point of curve) {
      const mid = pathId(point.x, point.y);
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const id = mid + j * 128 + i;
          const { x, y } = pathCenter(id);
          if (Math.hypot(x - point.x, y - point.y) > 42) continue;
          map[id] = z === "Crossroads" ? "cobble" : "dirt";
        }
    }
  if (z === "Crossroads") {
    for (let y = 336; y <= 576; y += 24)
      for (const x of [0, 32, 64, 96]) map[pathId(x, y)] = "boardwalk";
  }
  if (z === "Willowfen") {
    for (let y = -144; y <= 96; y += 24)
      for (let x = -384; x <= -96; x += 32) {
        const dx = x + 240,
          dy = y + 28;
        if (
          Math.abs(dx * 0.943 + dy * 0.334) < 128 &&
          Math.abs(dy * 0.943 - dx * 0.334) < 47
        )
          map[pathId(x, y)] = "boardwalk";
      }
  }
  layouts.set(z, Object.freeze(map));
  return map;
}
const empty: PathMap = Object.freeze({});
export function pathsFor(w: World, zone: string): PathMap {
  if (zone.includes("/")) return empty;
  return w.players.find((p) => p.name === zone)?.paths ?? defaultPaths(zone);
}
