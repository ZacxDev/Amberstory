import { clearGuard, spendEnergy } from "./tactics.ts";
import { inTent, tentPoint } from "./tent.ts";
import { emit } from "./feedback.ts";
import type { Player, Point, World } from "./world.ts";
import { skillStep } from "./progression.ts";
import { bridgeOpen, bridgeSite } from "./geography.ts";
import { onLand } from "./terrain.ts";
export const rollTicks = 9,
  jumpTicks = 14;
export const newMotion = () => ({
  rollUntil: 0,
  jumpUntil: 0,
  rollReady: 0,
  jumpReady: 0,
  dir: { x: 1, y: 0 },
  roll: { x: 0, y: 0 },
});
export function fitness(p: Player) {
  const training = Math.min(10, Math.floor(p.skills.fitness / skillStep));
  return {
    rollDelay: 70 - training * 2,
    jumpDelay: 30 - training,
    height: 48 + training * 1.5,
  };
}
export function crossingLand(w: World, p: Player, x: number, y: number) {
  if (p.zone !== "Crossroads" || y < bridgeSite.y || !bridgeOpen(w))
    return onLand(x, y);
  // Keep steering and rolls on the timber deck, including the far bank.
  if (
    Math.abs(x - bridgeSite.x) <= 44 ||
    (Math.abs(p.x - bridgeSite.x) <= 44 && p.y > onLand(p.x, p.y).y)
  )
    return {
      x: Math.max(bridgeSite.x - 44, Math.min(x, bridgeSite.x + 44)),
      y: Math.min(617, y),
    };
  return onLand(x, y);
}
export function destination(p: Player, x: number, y: number, w?: World) {
  if (inTent(p)) return tentPoint(x, y);
  return p.zone.includes("/")
    ? { x: Math.min(458, Math.max(-458, x)), y: Math.min(316, Math.max(30, y)) }
    : w
      ? crossingLand(w, p, x, y)
      : onLand(x, y);
}
export function direction(x: number, y: number): Point {
  const length = Math.hypot(x, y * 1.45);
  return length && Number.isFinite(length)
    ? { x: x / length, y: y / length }
    : { x: 1, y: 0 };
}
export function gainFitness(p: Player, xp: number) {
  p.skills.fitness += xp;
}
export function maneuver(
  w: World,
  p: Player,
  op: "roll" | "jump",
  x: number,
  y: number,
) {
  const m = p.motion;
  if (
    p.dead ||
    m.rollUntil > w.t ||
    m.jumpUntil > w.t ||
    w.t < m[op === "roll" ? "rollReady" : "jumpReady"]
  )
    return;
  if (!spendEnergy(p,w.t,op==="roll"?22:8,op==="roll"?.16:.05)) return;
  clearGuard(p);
  if(op==="roll")p.lastRoll={x:p.x,y:p.y,at:w.t};
  p.harvest = -1;
  p.anim = 0;
  if (p.focus) p.target = null;
  p.focus = "";
  const stats = fitness(p);
  if (op === "roll") {
    m.roll =
      x || y
        ? direction(x, y)
        : p.target
          ? direction(p.target.x - p.x, p.target.y - p.y)
          : m.dir;
    m.rollUntil = w.t + rollTicks;
    m.rollReady = w.t + stats.rollDelay;
    p.target = null;
    p.invulnerable = Math.max(p.invulnerable, w.t + 7);
  } else {
    m.jumpUntil = w.t + jumpTicks;
    m.jumpReady = w.t + stats.jumpDelay;
  }
  emit(w, { type: op, x: p.x, y: p.y, zone: p.zone });
  gainFitness(p, 1);
}
export function rollStep(w: World, p: Player) {
  const { roll, rollUntil } = p.motion;
  const t = (rollUntil - w.t) / rollTicks;
  const distance = 12 + 13 * Math.sin(Math.PI * t);
  Object.assign(
    p,
    destination(p, p.x + roll.x * distance, p.y + roll.y * distance, w),
  );
  p.motion.dir = roll;
}
