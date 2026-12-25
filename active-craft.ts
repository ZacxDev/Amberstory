import type { Player } from "./world.ts";

import { isComponent } from "./axe-model.ts";

// Input is transient. A loaded checkpoint must never synthesize a held button.
const held = new WeakSet<object>();
// A cord distinguishes a hand assembly from pre-component saves and station jobs.
export function requiresHold(job: NonNullable<Player["craft"]>) {
  return (
    job.id === "basket" ||
    isComponent(job.id) ||
    !!job.cord ||
    job.id === "food" ||
    job.id === "huntingKnife"
  );
}
export function holdComponent(
  p: Player,
  down: boolean,
  key: string | undefined = p.craft?.id,
) {
  const job = p.craft;
  if (!job || job.id !== key || !requiresHold(job)) return;
  if (down) held.add(job);
  else held.delete(job);
  delete job.manualPause;
  job.paused = down ? "" : "Hold to continue";
}
const looms = new WeakMap<
  Player,
  NonNullable<Player["buildings"][number]["industry"]>
>();
export function releaseLoom(p: Player) {
  const loom = looms.get(p);
  if (loom) loom.manual = false;
  looms.delete(p);
}
export function holdLoom(
  p: Player,
  loom: NonNullable<Player["buildings"][number]["industry"]>,
) {
  releaseLoom(p);
  looms.set(p, loom);
  loom.manual = true;
}
export function loomHeld(p: Player, b: Player["buildings"][number]) {
  return !!b.industry && looms.get(p) === b.industry && b.industry.manual;
}
export function forgetHold(p: Player) {
  releaseLoom(p);
  if (p.craft) held.delete(p.craft);
}
export function componentHeld(job: object) {
  return held.has(job);
}

export const pauseHint = "Crafting paused";

// An explicit pause belongs to this job, including across a save. Temporary
// interruptions are checked each tick and never toggle the player's choice.
export function craftInterruption(p: Player, tick: number, work?: object) {
  if (work && "manualPause" in work && work.manualPause) return pauseHint;
  if (
    p.offline ||
    p.dead ||
    p.sleepUntil ||
    p.target ||
    p.harvest >= 0 ||
    p.anim > tick ||
    p.cool > tick ||
    p.motion.rollUntil >= tick ||
    p.motion.jumpUntil >= tick ||
    (work === p.craft && p.craft && tick < p.craft.resumeAt)
  )
    return "Stand idle to resume";
  return "";
}

export function pauseCraft(p: Player) {
  const job = p.craft ?? (p.cart.job ? p.cart : undefined);
  if (!job) return;
  if (p.craft && requiresHold(p.craft)) return holdComponent(p, !held.has(job));
  job.manualPause = !job.manualPause;
  job.paused = job.manualPause ? pauseHint : "";
}
