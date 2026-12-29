// Only the Atlas and F8 attach counters. Observe completed actions at source,
// before the short visual-effects queue can drop or drain them.
import type { Player } from "./world.ts";
const empty = () => ({
  walked: 0,
  kills: 0,
  damage: 0,
  guardKills: 0,
  guardDamage: 0,
  crafts: 0,
  meals: 0,
});
export type Activity = ReturnType<typeof empty>;
const records = new WeakMap<Player, Activity>();
export function trackActivity(p: Player, previous?: Activity) {
  const counts = empty();
  for (const key of Object.keys(counts) as (keyof Activity)[]) {
    const n = previous?.[key];
    if (typeof n === "number" && Number.isFinite(n) && n >= 0) counts[key] = n;
  }
  records.set(p, counts);
}
export function activity(p: Player) {
  return { ...(records.get(p) ?? empty()) };
}
export function recordWalk(p: Player, x: number, y: number) {
  const a = records.get(p);
  if (a) a.walked += Math.hypot(p.x - x, p.y - y);
}
export function recordHit(
  p: Player,
  damage: number,
  kill: boolean,
  guard: boolean,
) {
  const a = records.get(p);
  if (!a) return;
  a[guard ? "guardDamage" : "damage"] += damage;
  if (kill) a[guard ? "guardKills" : "kills"]++;
}
export function recordCraft(p: Player, meal = false) {
  const a = records.get(p);
  if (a) a[meal ? "meals" : "crafts"]++;
}
