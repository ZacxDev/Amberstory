// Numeric session counters only. No names, recipes or inventory contents.
import type { Player } from "./world.ts";
const empty = () => ({ asked: 0, given: 0, waitTicks: 0 });
type Counts = ReturnType<typeof empty>;
const records = new WeakMap<Player, Counts>();
export function trackHandoffs(p: Player, previous?: Counts) {
  const counts = empty();
  for (const k of Object.keys(counts) as (keyof Counts)[]) {
    const n = previous?.[k];
    if (n !== undefined && Number.isSafeInteger(n) && n >= 0) counts[k] = n;
  }
  records.set(p, counts);
}
function active(p: Player) {
  let counts = records.get(p);
  if (!counts) records.set(p, (counts = empty()));
  return counts;
}
export function waitForHandoff(p: Player, fresh: boolean) {
  const counts = active(p);
  if (fresh) counts.asked++;
  counts.waitTicks++;
}
export function delivered(p: Player, amount: number) {
  active(p).given += amount;
}
export function handoffMetrics(p: Player) {
  return { ...(records.get(p) ?? empty()) };
}
export function handoffReport(p: Player) {
  const counts = records.get(p);
  return counts && (counts.asked || counts.given || counts.waitTicks)
    ? { ...counts }
    : undefined;
}
