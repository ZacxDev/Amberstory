import { weapons } from "./kit-weapons.ts";
import { skillStep } from "./progression.ts";
import { isTool, type Tool } from "./equipment.ts";
import type { Player } from "./world.ts";

export const weaponFamilies = [
  "spear",
  "club",
  "flail",
  "axe",
  "pickaxe",
  "hammer",
  "bow",
] as const;
export type WeaponFamily = (typeof weaponFamilies)[number];
export const weaponNames: Record<WeaponFamily, string> = {
  spear: "Spear",
  club: "Club",
  flail: "Flail",
  bow: "Bow",
  axe: "Axe",
  pickaxe: "Pickaxe",
  hammer: "Hammer",
};
export const isHaftWeapon = (id: string): id is "club" | "flail" =>
  id === "club" || id === "flail";
export type Loose = "branch" | "pebble";
export type Throwable = Loose | "spear";
export function weaponState() {
  return {
    meleeSlot: "spear" as Tool,
    weaponMode: "auto" as "auto" | "melee" | "ranged",
    readyMelee: null as Loose | null,
    readyThrow: null as Throwable | null,
    aimSeed: 0,
    preferredDrop: 0,
    preferBow: false,
    weaponXP: Object.fromEntries(weaponFamilies.map((id) => [id, 0])) as Record<
      WeaponFamily,
      number
    >,
  };
}
export function restoreWeapons(p: ReturnType<typeof weaponState>) {
  p.weaponMode ??= "auto";
  p.readyMelee ??= null;
  p.readyThrow ??= null;
  p.aimSeed ??= 0;
  p.preferredDrop ??= 0;
  p.preferBow ??= false;
  p.meleeSlot ??= "spear";
  p.weaponXP ??= weaponState().weaponXP;
}
export function validWeapons(p: ReturnType<typeof weaponState>) {
  return (
    ["auto", "melee", "ranged"].includes(p.weaponMode) &&
    (p.readyMelee === null || p.readyMelee === "branch" || p.readyMelee === "pebble") &&
    (p.readyThrow === null || p.readyThrow === "branch" || p.readyThrow === "pebble" || p.readyThrow === "spear") &&
    Number.isSafeInteger(p.aimSeed) && p.aimSeed >= 0 && p.aimSeed <= 0xffffffff &&
    Number.isSafeInteger(p.preferredDrop) && p.preferredDrop>=0 &&
    typeof p.preferBow==="boolean" &&
    isTool(p.meleeSlot) &&
    !!p.weaponXP &&
    typeof p.weaponXP === "object" &&
    Object.keys(p.weaponXP).length === weaponFamilies.length &&
    weaponFamilies.every(
      (id) => Number.isSafeInteger(p.weaponXP[id]) && p.weaponXP[id] >= 0,
    )
  );
}
// A fabricated armory weapon has its own identity and durability. Leave it
// with the resident instead of manufacturing an inventory stack on takeover.
type Loadout = Partial<
  Pick<Player, "controlledCharacterId" | "residents" | "equipped">
>;
export function issuedWeapon(p: Loadout, family: "bow" | "spear") {
  if (
    p.controlledCharacterId == null ||
    p.equipped?.[family === "bow" ? "ranged" : "spear"]
  )
    return;
  const kit = p.residents?.find((r) => r.id === p.controlledCharacterId)?.kit;
  for (const item of [kit?.weapon, kit?.backup]) {
    if (!item || !("uid" in item) || !item.hp) continue;
    const id = item.id;
    if (
      family === "bow"
        ? id === "bow" || id === "reinforcedBow"
        : id === "woodenSpear" || id === "ironSpear"
    )
      return item;
  }
}
export function wearIssuedSpear(p: Player) {
  const item = issuedWeapon(p, "spear");
  if (!item) return false;
  item.hp--;
  return true;
}
export function equippedMelee(p: Player, slot = p.meleeSlot) {
  if (slot === "spear" && issuedWeapon(p, "spear")) return "spear";
  const id = p.equipped[slot];
  if (!id) return;
  if (isTool(id) && id === slot && p.toolCondition[id]?.hp) return id;
  const gear = p.wornGear.spear;
  if (
    slot === "spear" &&
    isHaftWeapon(id) &&
    gear?.id === id &&
    gear.durability
  )
    return id;
}

// The first four ranks come quickly. Higher ranks take progressively more
// hits. Compute the level directly so restoring a late save has bounded cost.
export function proficiency(p: Pick<Player, "weaponXP">, family: WeaponFamily) {
  const hits = p.weaponXP[family];
  const ranks = Math.floor((Math.sqrt(49 + 8 * hits) - 7) / 2);
  const current = hits - (ranks * (ranks + 7)) / 2;
  const required = ranks + 4;
  const level = ranks + 1;
  return {
    level,
    current,
    required,
    percent: (100 * current) / required,
    multiplier: damageMultiplier(family, level),
  };
}
const curves: Record<WeaponFamily, readonly [number, number, number, number]> =
  {
    club: [90, 102, 109, 120],
    spear: [80, 100, 112, 127],
    flail: [35, 100, 122, 148],
    bow: [100, 105, 109, 118],
    axe: [85, 100, 108, 120],
    pickaxe: [85, 100, 108, 120],
    hammer: [85, 100, 108, 120],
  };
// Interpolate between balance milestones with a taper in the long tail.
// Proficiency scales the weapon itself. Combat, Archery and buffs stay additive.
export function damageMultiplier(family: WeaponFamily, level: number) {
  const [a, b, c, d] = curves[family];
  if (level <= 5) return (a + ((b - a) * (level - 1)) / 4) / 100;
  if (level <= 10) return (b + ((c - b) * (level - 5)) / 5) / 100;
  return (
    (c +
      ((d - c) * (Math.min(level, 50) - 10) * 52) /
        (40 * (Math.min(level, 50) + 2))) /
    100
  );
}
const bases: Record<WeaponFamily, number> = {
  club: 11,
  flail: 12,
  spear: 12,
  bow: 10,
  axe: 14,
  pickaxe: 9,
  hammer: 10,
};
export const weaponBase = (family: WeaponFamily) => bases[family];
export const trainedDamage = (
  p: Pick<Player, "weaponXP">,
  family: WeaponFamily,
  baseDamage = weaponBase(family),
) => baseDamage * proficiency(p, family).multiplier;
export function weaponDamage(
  p: Pick<Player, "weaponXP" | "skills"> & Loadout,
  family: WeaponFamily,
  bonusDamage = 0,
) {
  const ranged = family === "bow";
  const kit =
    family === "bow" || family === "spear"
      ? issuedWeapon(p, family)
      : undefined;
  const id = kit?.id;
  const base =
    id === "woodenSpear" ||
    id === "ironSpear" ||
    id === "bow" ||
    id === "reinforcedBow"
      ? weapons[id].damage
      : undefined;
  return (
    trainedDamage(p, family, base) +
    bonusDamage +
    (ranged ? 2 : 3) *
      Math.floor(p.skills[ranged ? "archery" : "combat"] / skillStep)
  );
}

// Attack animation and recovery are measured in simulation ticks. Applying
// stagger after damage preserves the enemy's guard during the incoming hit.
const swings = {
  spear: { ticks: 7, recovery: 15, push: 42, stagger: 0 },
  club: { ticks: 7, recovery: 10, push: 32, stagger: 4 },
  flail: { ticks: 8, recovery: 11, push: 24, stagger: 0 },
  axe: { ticks: 7, recovery: 11, push: 26, stagger: 0 },
  pickaxe: { ticks: 7, recovery: 10, push: 20, stagger: 0 },
  hammer: { ticks: 8, recovery: 12, push: 52, stagger: 3 },
  sword: { ticks: 6, recovery: 9, push: 18, stagger: 0 },
};
export const swingProfile = (action: string) =>
  swings[
    Object.hasOwn(swings, action) ? (action as keyof typeof swings) : "sword"
  ];
export const meleeTicks = (action: string) => swingProfile(action).ticks;
export function meleeImpact(
  t: number,
  p: Player,
  enemy: { cd: number; threat?: { at: number } },
) {
  const { push, stagger } = swingProfile(p.action);
  if (stagger) {
    if (enemy.threat) enemy.threat.at += stagger;
    else enemy.cd = Math.max(enemy.cd, t + stagger);
  }
  return p.action === "sword" && p.quest >= 2 ? 31 : push;
}
