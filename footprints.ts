import { outlines } from "./building-outlines.ts";
import type { Kind, Point } from "./world.ts";

// All exterior sprites use the bottom centre as their world anchor.
const heightAtLevelOne: Record<Kind, number> = {
  rack: 93,
  weaver: 82,
  wagonshop: 102,
  bench: 76,
  haft:86,leatherworks:98,kiln:91,furnace:113,
  jeweler: 92,
  crate: 57,
  tent: 105,
  storehouse: 142,
  hall: 206,
  house: 154,
  forge: 166,
  market: 129,
  farm: 115,
  tower: 180,
};
export const buildingHeight = (kind: Kind, level = 1) =>
  heightAtLevelOne[kind] + 8 * (level - 1);
export function buildingWidth(kind: Kind, level = 1) {
  const shape = outlines[kind];
  return (buildingHeight(kind, level) * shape.width) / shape.height;
}
type SiteShape = Point & {
  kind: string;
  level?: number;
  exteriorLevel?: number;
  flip?: boolean;
};
type Band = { top: number; bottom: number; left: number; right: number };
const cache = new Map<string, Band[]>();
function bands(site: SiteShape) {
  const kind = site.kind as Kind,
    level = site.exteriorLevel ?? site.level ?? 1;
  const key = kind + ":" + level + ":" + !!site.flip;
  const prior = cache.get(key);
  if (prior) return prior;
  const width = buildingWidth(kind, level),
    height = buildingHeight(kind, level);
  const { edges } = outlines[kind];
  const result: Band[] = [];
  for (let i = 0; i < edges.length; i += 2) {
    const left = (edges[i] / 1000 - 0.5) * width,
      right = (edges[i + 1] / 1000 - 0.5) * width;
    result.push({
      top: height * (i / edges.length - 1),
      bottom: height * ((i + 2) / edges.length - 1),
      left: site.flip ? -right : left,
      right: site.flip ? -left : right,
    });
  }
  // Two crates are drawn alongside the storehouse door, on the mirrored side when flipped.
  if (kind === "storehouse")
    result.push({
      left: site.flip ? -89 : 31,
      right: site.flip ? -31 : 89,
      top: -32,
      bottom: 6,
    });
  cache.set(key, result);
  return result;
}
export function overlaps(a: SiteShape, b: SiteShape) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    gap = 2;
  const first = bands(a),
    second = bands(b);
  for (const row of first) {
    for (const other of second) {
      if (
        dy + other.top >= row.bottom + gap ||
        dy + other.bottom <= row.top - gap
      )
        continue;
      if (
        dx + other.left < row.right + gap &&
        dx + other.right > row.left - gap
      )
        return true;
    }
  }
  return false;
}

// Resource clearance concerns the ground under a structure, not its roof.
export function coversNode(site: SiteShape, node: Point & { kind: string }) {
  const kind = site.kind as Kind;
  const size = site.exteriorLevel ?? site.level;
  const width = buildingWidth(kind, size);
  const radius =
    node.kind === "tree"
      ? 25
      : node.kind === "rock" || node.kind === "ore"
        ? 28
        : 12;
  const dx = node.x - site.x;
  const side =
    kind === "storehouse" && (site.flip ? -dx : dx) > 0 ? 89 : width / 2;
  return (
    Math.abs(dx) < side + radius &&
    node.y >
      site.y - Math.min(68, buildingHeight(kind, size) * 0.5) - radius * 0.7 &&
    node.y < site.y + radius * 0.7
  );
}
