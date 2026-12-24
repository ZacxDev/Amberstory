import { duration, stages, type Project } from "./construction.ts";
import { materialName, type Material } from "./inventory.ts";
import { plans, type Point } from "./world.ts";

export function siteStatus(j: Project) {
  const steps = stages(j.kind, j.fromLevel);
  const stage = steps[j.stage];
  const items = (Object.keys(stage.cost) as Material[]).map((key) => ({
    key,
    name: materialName(key),
    have: j.paid[key] ?? 0,
    total: stage.cost[key]!,
  }));
  const paid = items.reduce((sum, item) => sum + item.have, 0);
  const total = items.reduce((sum, item) => sum + item.total, 0);
  const ready = paid >= total;
  const percent = Math.floor((100 * j.progress) / duration(j));
  const supply = items
    .map((i) => i.name + " " + i.have + "/" + i.total)
    .join(", ");
  const title = plans[j.kind][0] + (j.upgrade ? " upgrade" : "");
  const stageName = stage.name + " · " + (j.stage + 1) + "/" + steps.length;
  const label =
    (ready ? "Hold to hammer" : "Deliver") +
    " · " +
    stageName +
    " · " +
    title +
    " · " +
    supply +
    " · Built " +
    percent +
    "%";
  return {
    title,
    stageName,
    items,
    ready,
    percent,
    label,
    ring: ready ? percent : Math.round((100 * paid) / total),
  };
}

export type Rect = { left: number; top: number; right: number; bottom: number };
export function box(at: Point, width: number, height = width): Rect {
  return {
    left: at.x - width / 2,
    top: at.y - height / 2,
    right: at.x + width / 2,
    bottom: at.y + height / 2,
  };
}

function overlap(a: Rect, b: Rect) {
  return (
    Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) *
    Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top))
  );
}

// Prefer the roofline, then the sides. Never detach a marker from its own site
// just because the edge of the screen or a nearby tracker is crowded.
export function placeSite(
  at: Point,
  height: number,
  size: number,
  blocked: Rect[],
  view: Point,
) {
  const top = at.y - height - size / 2 - 4;
  const choices = [
    { x: at.x, y: top },
    { x: at.x - size, y: top },
    { x: at.x + size, y: top },
    { x: at.x, y: top - size },
    { x: at.x - size, y: at.y - height / 2 },
    { x: at.x + size, y: at.y - height / 2 },
    { x: at.x, y: at.y + size / 2 + 5 },
  ];
  let best: Point | undefined;
  let score = Infinity;
  for (const pos of choices) {
    const b = box(pos, size);
    if (
      b.left < 2 ||
      b.right > view.x - 2 ||
      b.top < 2 ||
      b.bottom > view.y - 2
    )
      continue;
    const area = blocked.reduce((n, r) => n + overlap(b, r), 0);
    if (!area) return pos;
    if (area < score) {
      score = area;
      best = pos;
    }
  }
  return best;
}

export function placeDetails(
  at: Point,
  width: number,
  height: number,
  avoid: Rect[],
  view: Point,
) {
  const edge = 8,
    dx = width / 2 + 32,
    dy = height / 2 + 32;
  let best = at,
    score = Infinity;
  for (const [x, y] of [
    [0, -dy],
    [0, dy],
    [dx, 0],
    [-dx, 0],
    [dx, -dy],
    [-dx, -dy],
    [dx, dy],
    [-dx, dy],
    [0, dy + 96],
    [0, -dy - 96],
  ]) {
    const pos = {
      x: Math.max(
        edge + width / 2,
        Math.min(view.x - width / 2 - edge, at.x + x),
      ),
      y: Math.max(
        edge + height / 2,
        Math.min(view.y - height / 2 - edge, at.y + y),
      ),
    };
    const rect = box(pos, width + 8, height + 8);
    const area = avoid.reduce((n, r) => n + overlap(rect, r), 0);
    if (area < score) {
      score = area;
      best = pos;
    }
    if (!area) break;
  }
  return best;
}
