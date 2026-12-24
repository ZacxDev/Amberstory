// Visuals use the level reached, independently for each skill, player and town.
// Diminishing growth keeps even long-running saves within the same frame budget.
export function levelEffects(kind: "player" | "town" | "skill", level: number) {
  const major = kind !== "skill";
  const tier = Math.floor(level / 10);
  const milestone = tier > 0 && level % 10 === 0;
  const strength = tier / (tier + 4);
  const particles =
    (major ? 36 : 0) +
    Math.round(strength * (major ? 52 : 38)) +
    (milestone ? (major ? 14 : 8) : 0);
  const duration =
    (major ? 3000 : 1700) + Math.round(strength * 600) + (milestone ? 450 : 0);
  return { tier, milestone, strength, particles, duration };
}
export type LevelEffects = ReturnType<typeof levelEffects>;
