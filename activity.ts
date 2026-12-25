import type { Player } from "./world.ts";
import type { Resident } from "./residents.ts";
import { skillStep } from "./progression.ts";
import { daylightTicks, dayTicks } from "./clock.ts";

// Charge only the dominant effort, even when motion and work overlap.
const effort = {
  Idle: [1, 1],
  Sleeping: [1, 0],
  Walking: [1.2, 1.1],
  "Pulling cart": [2, 1.7],
  "Loaded cart": [2.2, 2],
  Gathering: [1.3, 1.3],
  Sewing: [1.3, 1.3],
  Crafting: [1.6, 1.6],
  Chopping: [2, 2],
  Building: [2, 2],
  Mining: [2.2, 2.2],
  Melee: [2.5, 2.5],
  Archery: [1.5, 1.5],
  Throwing: [1.8, 1.8],
  Jumping: [1.6, 1.6],
  Rolling: [1.8, 1.8],
} as const;
export type Activity = keyof typeof effort;
const active = new WeakMap<object, { tick: number; kind: Activity }>();
export function working(person: object, tick: number, kind: Activity) {
  const last = active.get(person);
  if (!last || last.tick !== tick || effort[last.kind][0] < effort[kind][0])
    active.set(person, { tick, kind });
}
export function playerActivity(p: Player, t: number): Activity {
  if (p.sleepUntil) return "Sleeping";
  if (p.dead) return "Idle";
  const event = active.get(p);
  const work = event?.tick === t ? event.kind : "Idle";
  if (p.anim > t) {
    if (p.meleeUntil === p.anim) return "Melee";
    if (p.action === "hammer") return "Building";
    if (p.action === "axe") return "Chopping";
    if (p.action === "pickaxe") return "Mining";
    if (p.action === "bow") return "Archery";
    if (p.action === "throw") return "Throwing";
    if (p.action === "gather") return "Gathering";
    if (p.action) return "Melee";
  }
  if (p.motion.rollUntil > t) return "Rolling";
  if (p.motion.jumpUntil > t) return "Jumping";
  if (work === "Walking" && p.cart.hitched)
    return p.cart.cargo || Object.values(p.cart.freight ?? {}).some(Boolean)
      ? "Loaded cart"
      : "Pulling cart";
  return work;
}
export function residentActivity(r: Resident, t: number): Activity {
  if (r.status === "Resting" || r.status === "Recovering") return "Sleeping";
  if (r.lastStrike && t - r.lastStrike < 8)
    return r.status === "Shooting" ? "Archery" : "Melee";
  const event = active.get(r);
  if (event?.tick === t) return event.kind;
  if (r.moving) return "Walking";
  switch (r.status) {
    case "Repairing":
      return "Building";
    case "Mining":
      return "Mining";
    case "Chopping":
      return "Chopping";
    case "Foraging":
    case "Cutting fiber":
    case "Farming":
      return "Gathering";
    case "Fletching":
    case "Tending lights":
      return "Crafting";
    default:
      return "Idle";
  }
}
export const fitnessSaving = (p: Player) =>
  Math.min(10, Math.floor(p.skills.fitness / skillStep)) * 0.025;
export function effortRates(person: Player | Resident, activity: Activity) {
  const [hunger, rest] = effort[activity];
  const factor = "equipped" in person ? 1 - fitnessSaving(person) : 1;
  return {
    hunger: 1 + (hunger - 1) * factor,
    rest: rest ? 1 + (rest - 1) * factor : 0,
  };
}
export const restCost = (t: number) =>
  t % dayTicks >= daylightTicks
    ? 25 / (dayTicks - daylightTicks)
    : 27 / daylightTicks;
