// Ground markings use the combat plane. Keep the boundary and the direction
// visible even when motion effects are turned off.
import type { Graphics, Sprite } from "pixi.js";
import { warning, type Threat } from "./combat";
import type { Point } from "./world";

const aspect = 1.45;
function offset(p: Point, angle: number, radius: number) {
  return {
    x: p.x + Math.cos(angle) * radius,
    y: p.y + (Math.sin(angle) * radius) / aspect,
  };
}
function arc(
  g: Graphics,
  center: Point,
  radius: number,
  angle: number,
  spread: number,
  sector = false,
) {
  const start = offset(center, angle - spread, radius);
  if (sector) g.moveTo(center.x, center.y).lineTo(start.x, start.y);
  else g.moveTo(start.x, start.y);
  for (let i = 1; i <= 18; i++) {
    const pt = offset(center, angle + spread * ((2 * i) / 18 - 1), radius);
    g.lineTo(pt.x, pt.y);
  }
  if (sector) g.closePath();
  return g;
}
function spores(g: Graphics, center: Point, size: number) {
  for (let i = 0; i < 7; i++) {
    const pt = offset(center, i * 2.39, size * (0.3 + 0.08 * i));
    g.circle(pt.x, pt.y, i % 2 ? 3 : 5)
      .fill({ color: 0xf8e4ff, alpha: 0.85 })
      .stroke({ color: 0x592959, width: 1 });
  }
}
export function showCloud(g: Graphics, center: Point, radius: number) {
  g.ellipse(center.x, center.y, radius, radius / aspect)
    .fill({ color: 0x9236aa, alpha: 0.42 })
    .stroke({ color: 0x592959, width: 3 });
  spores(g, center, radius);
}
export function paintThreat(
  g: Graphics,
  attack: Threat,
  sprite: Sprite,
  tick: number,
  reduced: boolean,
  guarded: boolean,
) {
  const { radius, progress, lift } = warning(attack, tick);
  const { origin, x, y, move } = attack;
  const angle = Math.atan2((y - origin.y) * aspect, x - origin.x);
  const edge = { color: 0xa22214, width: 4 };
  const rim = { color: 0xffda84, width: 1.5 };
  const fill = { color: 0xd93b18, alpha: 0.26 };
  const advance = { color: 0xff7726, alpha: 0.42 };
  if (move === "Tusk sweep") {
    arc(g, origin, radius, angle, Math.PI / 2, true)
      .fill(fill)
      .stroke(edge);
    arc(g, origin, radius, angle, Math.PI / 2, true).stroke(rim);
    if (!reduced)
      arc(g, origin, radius * progress, angle, Math.PI / 2, true).fill(advance);
    return;
  }
  if (move === "Charge" || move === "Pounce" || move === "Bash") {
    const width = move === "Charge" ? 8 : 4;
    g.moveTo(origin.x, origin.y)
      .lineTo(x, y)
      .stroke({ color: edge.color, width });
    g.moveTo(origin.x, origin.y).lineTo(x, y).stroke(rim);
    const tail = offset(attack, angle, -15);
    const a = offset(tail, angle - Math.PI / 2, 12),
      b = offset(tail, angle + Math.PI / 2, 12);
    g.moveTo(a.x, a.y)
      .lineTo(x, y)
      .lineTo(b.x, b.y)
      .stroke({ color: rim.color, width: 4 });
  }
  g.ellipse(x, y, radius, radius / aspect)
    .fill(fill)
    .stroke(edge)
    .ellipse(x, y, radius, radius / aspect)
    .stroke(rim);
  if (!reduced) {
    g.ellipse(x, y, radius * progress, (radius * progress) / aspect).fill(
      advance,
    );
    sprite.anchor.y += lift / sprite.height;
  }
  if (move === "Spores") spores(g, attack, radius);
  if (move === "Slam")
    g.ellipse(x, y, radius - 9, (radius - 9) / aspect).stroke(rim);
  if (guarded) {
    arc(g, origin, 35, angle, Math.PI / 3).stroke({
      color: 0x26354a,
      width: 10,
    });
    arc(g, origin, 35, angle, Math.PI / 3).stroke({
      color: 0xaaf5fb,
      width: 6,
    });
  }
}
