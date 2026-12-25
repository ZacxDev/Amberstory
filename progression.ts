export const skillNames = [
  "logging",
  "mining",
  "foraging",
  "beekeeping",
  "leadership",
  "combat",
  "archery",
  "throwing",
  "looting",
  "carrying",
  "fitness",
] as const;
export type Skill = (typeof skillNames)[number];
export const skillStep = 50;
export function skillProgress(total: number) {
  const current = total % skillStep;
  return {
    level: 1 + Math.floor(total / skillStep),
    current,
    required: skillStep,
    percent: (current * 100) / skillStep,
  };
}
// Level costs start at 50 and grow by 25 XP each time.
export function playerProgress(total: number) {
  const completed = Math.floor((Math.sqrt(9 + (8 * total) / 25) - 3) / 2);
  const current = total - (25 * completed * (completed + 3)) / 2;
  const required = 50 + completed * 25;
  return {
    level: 1 + completed,
    current,
    required,
    percent: (100 * current) / required,
  };
}
