import type { Player } from "./world.ts";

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
  job.manualPause = !job.manualPause;
  job.paused = job.manualPause ? pauseHint : "";
}
