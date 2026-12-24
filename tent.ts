import type { Player, Point, Site, World } from "./world.ts";

// The painted wall meets the ground at y=0. The sides flare toward the flap.
export const tent = {
  width: 704,
  height: 396,
  exit: 168,
  entry: 132,
  grid: 24,
};
export const inTent = (p: Player) => p.zone.endsWith("/tent");
export function tentPoint(x: number, y: number) {
  y = Math.max(16, Math.min(tent.exit, y));
  const edge = Math.min(213, 164 + y * 0.45);
  return { x: Math.max(-edge, Math.min(edge, x)), y };
}
export function tentFits(b: Site, pt: Point, move: number) {
  if (
    !b.placed ||
    pt.y < 48 ||
    pt.y > 144 ||
    Math.abs(pt.x) > Math.min(168, 120 + pt.y / 2)
  )
    return false;
  // Keep a walking lane at the entrance and clearance around both bedrolls.
  if (Math.abs(pt.x) < 84 && pt.y > 96) return false;
  return !b.placed.some(
    (f, i) =>
      i !== move && Math.abs(f.x - pt.x) < 93 && Math.abs(f.y - pt.y) < 90,
  );
}
export function arrangeTent(b: Site) {
  if (!b.placed) return;
  if (b.placed.every((f, i) => tentFits(b, f, i))) return;
  let first = true;
  for (const f of b.placed) {
    f.x = f.index === 1 ? 144 : first ? -144 : -48;
    f.y = 72;
    if (f.index === 0) first = false;
  }
}
// Previous saves used the cottage footprint. Keep furniture order and slot IDs.
export function restoreTents(w: World) {
  for (const p of w.players) {
    for (const b of p.buildings) if (b.kind === "tent") arrangeTent(b);
    if (inTent(p)) {
      const at = tentPoint(p.x, p.y);
      if (at.x !== p.x || at.y !== p.y) {
        p.x = 0;
        p.y = tent.entry;
        p.focus = "";
        p.target = null;
      }
      if (p.target) p.target = tentPoint(p.target.x, p.target.y);
    }
  }
  for (const d of w.drops)
    if (d.zone.endsWith("/tent")) Object.assign(d, tentPoint(d.x, d.y));
}
