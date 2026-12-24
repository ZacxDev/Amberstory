import type { Site } from "./world.ts";

// Craft skill belongs to one physical site. Its construction tier is independent.
export function stationProgress(site: Site) {
  const total = site.workXP ?? 0;
  // The sum of the first n costs (100, 125, ...) is 25n(n + 7)/2.
  const n = Math.floor((Math.sqrt(49 + (8 * total) / 25) - 7) / 2);
  const current = total - (25 * n * (n + 7)) / 2;
  const required = 100 + n * 25;
  return {
    level: n + 1,
    current,
    required,
    percent: (100 * current) / required,
    bonus: (0.25 * n) / (n + 9),
  };
}

// One XP per second of base work, including a minimum for instant services.
// Yield, operator bonuses and time spent waiting never affect the award.
export const stationAward = (baseTicks: number) =>
  Math.max(1, Math.round(baseTicks / 20));

export function awardStation(site: Site | undefined, baseTicks = 0) {
  if (site)
    site.workXP = Math.min(
      Number.MAX_SAFE_INTEGER,
      (site.workXP ?? 0) + stationAward(baseTicks),
    );
}

export function stationRate(site?: Site) {
  return site && (site.workXP ?? 0) >= 100
    ? 1 + stationProgress(site).bonus
    : 1;
}

export const stationTicks = (site: Site | undefined, baseTicks: number) =>
  Math.ceil(baseTicks / stationRate(site) - 1e-9);

// Existing campaigns store integer units of base work. Derive the bonus
// tick from completed work so pausing/reloading can't skip a fraction or
// accelerate a batch by waiting for a particular world tick.
export function stationStep(site: Site | undefined, elapsed: number, work = 1) {
  const rate = stationRate(site);
  if (rate === 1 || !work) return work;
  if (!Number.isInteger(work) || !Number.isInteger(elapsed)) return work * rate;
  const before = Math.ceil(elapsed / rate - 1e-9);
  return Math.floor((before + work) * rate + 1e-9) - elapsed;
}
