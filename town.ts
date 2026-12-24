import type { Player, World } from "./world.ts";

// Pay for completed tasks. A haul earns its award once, even when the
// resident has to make multiple deposits before the last unit fits.
export const townRewards = {
  food: 1,
  fiber: 1,
  wood: 3,
  stone: 5,
  farm1: 6,
  farm2: 12,
  farm3: 24,
  pip1: 12,
  pip2: 24,
  pip3: 48,
  plank: 8,
  leather: 12,
  trade: 12,
  fletcher: 18,
  kit: 20,
  forgeKit: 70,
  defense: 60,
  recruit: 45,
  build: 25,
  upgrade: 80,
  furnish: 15,
  storehouse: 100,
  forge: 150,
} as const;
export type TownTask = keyof typeof townRewards;

export function awardTown(p: Player, task: string) {
  if (p.bot || !Object.hasOwn(townRewards, task)) return 0;
  const xp = townRewards[task as TownTask];
  p.townXP = (p.townXP ?? 0) + xp;
  return xp;
}

type ProgressSource = Pick<Player, "townXP">;
// L -> L+1 costs 100 * L². Summing those costs gives the entry threshold.
const threshold = (level: number) =>
  (100 * (level - 1) * level * (2 * level - 1)) / 6;

export function townLevel(p: ProgressSource) {
  const total = p.townXP ?? 0;
  // The leading cubic term gives either the true level or one above it.
  const guess = 1 + Math.floor(Math.cbrt((3 * total) / 100));
  return total < threshold(guess) ? guess - 1 : guess;
}

export function townProgress(p: ProgressSource) {
  const level = townLevel(p);
  const total = p.townXP ?? 0;
  const current = total - threshold(level);
  const required = 100 * level * level;
  return {
    level,
    current,
    required,
    percent: (100 * current) / required,
    total,
  };
}

const townUnlocks = [
  [2, "Outdoor storage crate"],
  [3, "Extra storehouse racks"],
  [4, "Level 2 storehouse"],
  [6, "Level 3 storehouse"],
] as const;
export function localTown(w: World, p: Player) {
  const name = p.zone.split("/")[0];
  return w.players.find((t) => t.name === name);
}
export function townReward(level: number) {
  return townUnlocks.find(([at]) => at === level)?.[1];
}
export function nextTownReward(p: ProgressSource) {
  const level = townLevel(p);
  const next = townUnlocks.find(([at]) => at > level);
  return next
    ? "Lv " + next[0] + " · " + next[1]
    : "All town upgrades unlocked";
}
