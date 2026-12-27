import { timeAt } from "./clock.ts";
import { nightVisitors, type NightSpecies } from "./field-data.ts";
import { playerProgress } from "./progression.ts";
import { townLevel } from "./town.ts";
import type { Player, World } from "./world.ts";

// Count shelved material, excluding packs, overflow and the storage buildings
// themselves. A larger reserve matters without making risk linear in stacks.
export function wealthRisk(p: Player) {
  const stock = Object.values(p.storage).reduce((sum, n) => sum + n, 0);
  return Math.floor(4 * Math.log2(1 + stock / 64));
}
const productive = new Set([
  "rack",
  "weaver",
  "wagonshop",
  "bench",
  "haft",
  "leatherworks",
  "furnace",
  "kiln",
  "jeweler",
  "farm",
  "market",
  "forge",
]);

export type NightSnapshot = {
  day: number;
  residents: number;
  buildings: number;
  townLevel: number;
  playerLevel: number;
  wealth?: number;
};
function measure(p: Player, day: number): NightSnapshot {
  return {
    day,
    // Party members already settled. A new recruit on the road hasn't.
    residents: p.residents.filter((r) => !r.escort || r.companion).length,
    buildings: p.buildings.filter((b) => productive.has(b.kind)).length,
    townLevel: townLevel(p),
    playerLevel: playerProgress(p.xp).level,
    wealth: wealthRisk(p),
  };
}

export function validNightSnapshot(
  snapshot: NightSnapshot | undefined,
  tick: number,
) {
  if (snapshot === undefined) return true; // Legacy worlds
  if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot))
    return false;
  const { day, residents, buildings, townLevel, playerLevel } = snapshot;
  return (
    [day, residents, buildings, townLevel, playerLevel].every(
      Number.isSafeInteger,
    ) &&
    (snapshot.wealth === undefined ||
      (Number.isSafeInteger(snapshot.wealth) && snapshot.wealth >= 0 && snapshot.wealth <= 256)) &&
    day >= 1 &&
    day <= timeAt(tick).day &&
    residents >= 0 &&
    residents <= 1000 &&
    buildings >= 0 &&
    buildings <= 1000 &&
    townLevel >= 1 &&
    townLevel <= 1_000_000 &&
    playerLevel >= 1 &&
    playerLevel <= 100_000_000
  );
}

// Persist inputs only. Arrivals and the Night Watch derive the same caps,
// and imported text can never become a tier name or visitor species.
export function snapshotNight(p: Player, day: number) {
  if (p.nightRisk?.day !== day) p.nightRisk = measure(p, day);
}

const bands = [
  { threshold: 0, label: "Quiet", normal: 1, deep: 1, minHP: 16, maxHP: 24 },
  { threshold: 10, label: "Low", normal: 1, deep: 2, minHP: 24, maxHP: 32 },
  {
    threshold: 25,
    label: "Moderate",
    normal: 2,
    deep: 3,
    minHP: 30,
    maxHP: 42,
  },
  {
    threshold: 45,
    label: "Dangerous",
    normal: 3,
    deep: 4,
    minHP: 38,
    maxHP: 52,
  },
  { threshold: 70, label: "Severe", normal: 4, deep: 6, minHP: 48, maxHP: 65 },
  {
    threshold: 100,
    label: "Extreme",
    normal: 5,
    deep: 8,
    minHP: 60,
    maxHP: 80,
  },
] as const;
const visitors: NightSpecies[] = [
  ...nightVisitors.town,
  "hollowhound",
  "nightfang",
  "phantom",
];

export function riskBand(score: number) {
  const tier = bands.findLastIndex((b) => score >= b.threshold);
  return { tier, ...bands[tier] };
}

export function nightRisk(w: World, p: Player) {
  const { day, night } = timeAt(w.t);
  const values =
    night && p.nightRisk?.day === day ? p.nightRisk : measure(p, day);
  const score =
    (values.wealth ?? 0) +
    values.residents * 3 +
    values.buildings * 2 +
    (values.townLevel - 1) * 2 +
    Math.min(5, Math.floor(values.playerLevel / 5));
  const band = riskBand(score);
  const cap = day === 1 ? 0 : 1;
  return {
    ...values,
    ...band,
    score,
    protected: day <= 2,
    normal: day <= 2 ? cap : band.normal,
    deep: day <= 2 ? cap : band.deep,
    minHP: day <= 2 ? 16 : band.minHP,
    maxHP: day <= 2 ? 16 : band.maxHP,
    species: visitors.slice(
      0,
      day <= 2 ? 2 : Math.min(visitors.length, band.tier + 3),
    ),
  };
}
