export const skillNames = [
  "logging",
  "mining",
  "foraging",
  "beekeeping",
  "leadership",
  "combat",
  "archery",
  "throwing",
  "hunting",
  "processing",
  "looting",
  "carrying",
  "fitness",
] as const;
export type Skill = (typeof skillNames)[number];
export const skillStep = 50;
export const growingSkills = { hunting: 10, processing: 10 } as const;
export function skillProgress(total: number, skill?: Skill) {
  if (skill && Object.hasOwn(growingSkills, skill)) {
    const step = growingSkills[skill as keyof typeof growingSkills];
    // n completed levels cost 50n + step*n*(n-1)/2.
    const b = skillStep - step / 2;
    const completed = Math.floor(
      (Math.sqrt(b * b + 2 * step * total) - b) / step,
    );
    const current =
      total - completed * (skillStep + (step * (completed - 1)) / 2);
    const required = skillStep + completed * step;
    return {
      level: completed + 1,
      current,
      required,
      percent: (current * 100) / required,
    };
  }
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

// Reach half the eventual benefit at level 10. Keep level one unchanged.
function training(xp: number, skill: keyof typeof growingSkills) {
  const ranks = skillProgress(xp, skill).level - 1;
  return ranks / (ranks + 9);
}
export const huntingDamageBonus = (xp: number) => training(xp, "hunting") * 0.5;
export const huntingStealth = (xp: number) => training(xp, "hunting") * 0.4;
export const processingSpeedBonus = (xp: number) =>
  training(xp, "processing") * 0.8;
export const processingYieldChance = (xp: number) =>
  training(xp, "processing") * 0.35;
