import { arrowParts,benchParts,forgeParts,isWorkshopPart,partNames,partStation } from "./workshop-parts.ts";
import { clearWorkSlot } from "./work-slot.ts";
import {isHaftWeapon} from "./weapons.ts";
import { awardStation } from "./station-xp.ts";
import { smithPattern, type CraftedMaterial } from "./smith-patterns.ts";
export type { CraftedMaterial } from "./smith-patterns.ts";
import { craftSite, finishAt, outputReason } from "./craft-site.ts";
import {
  gearStation,
  stationSite,
  serviceFor,
  serviceNames,
  serviceName,
  canService,
  serviceCap,
  requiredTier,
  type GearStation,
} from "./stations.ts";
import { completeQuest } from "./quest-rewards.ts";
import { maxUses } from "./tools.ts";
import { currentContainer, containerRoom } from "./storage.ts";
import { knowsRecipe } from "./unlocks.ts";
import {
  catalog,
  isTool,
  itemsList,
  slots,
  type Condition,
  type Item,
  type Slot,
} from "./equipment.ts";
import {
  atHome,
  available,
  addStack,
  capacity,
  firstFree,
  roomFor,
  space,
  spend,
  type Material,
  materialName,
} from "./inventory.ts";
import {
  playerProgress,
  skillNames,
  skillProgress,
  type Skill,
} from "./progression.ts";
import { note, type Command, type Player, type World } from "./world.ts";

export const rarities = [
  "common",
  "uncommon",
  "rare",
  "epic",
  "legendary",
  "mythic",
] as const;
export type Rarity = (typeof rarities)[number];
export const rarityColor: Record<Rarity, string> = {
  common: "#cbc5b9",
  uncommon: "#66be69",
  rare: "#4e9bdf",
  epic: "#b578ee",
  legendary: "#f59b3e",
  mythic: "#f05975",
};
export const stats = [
  "damage",
  "armor",
  "speed",
  "gathering",
  "luck",
  "crit",
  "knockback",
  "beastDamage",
  "critDamage",
  "knockbackResist",
  "extraYield",
  "gold",
  "trade",
  "attackSpeed",
  "parry",
  "preserve",
  "buildSpeed",
  "gatherXP",
  "carryXP",
  "rangedDamage",
  "recover",
  "marsh",
  "resistance",
] as const;
export type Stat = (typeof stats)[number];
export const statNames: Record<Stat, string> = {
  damage: "Damage",
  armor: "Armor",
  speed: "Movement speed",
  gathering: "Gathering speed",
  luck: "Luck",
  crit: "Critical chance",
  knockback: "Knockback",
  beastDamage: "Beast damage",
  critDamage: "Critical damage",
  knockbackResist: "Knockback resistance",
  extraYield: "Extra yield chance",
  gold: "Gold found",
  trade: "Shop discount",
  attackSpeed: "Attack speed",
  parry: "Frontal parry chance",
  preserve: "Chance to save a tool use",
  buildSpeed: "Building progress",
  gatherXP: "Chance of +1 gathering skill XP",
  rangedDamage: "Ranged damage",
  recover: "Arrow recovery",
  marsh: "Marsh movement speed",
  resistance: "Poison and slow resistance",
  carryXP: "Chance of +1 Carrying XP",
};
export type Affix = { stat: Stat; value: number };
export const gems = [
  "ruby",
  "sapphire",
  "emerald",
  "amber",
  "diamond",
] as const;
export type Gem = (typeof gems)[number];
export const gemStats: Record<Gem, Affix> = {
  ruby: { stat: "damage", value: 1 },
  sapphire: { stat: "speed", value: 3 },
  emerald: { stat: "gathering", value: 4 },
  amber: { stat: "luck", value: 4 },
  diamond: { stat: "crit", value: 2 },
};
export const setBonuses = {
  "Autumn Ranger": [
    { stat: "rangedDamage", value: 10 },
    { stat: "recover", value: 20 },
  ],
  Fenwalker: [
    { stat: "marsh", value: 15 },
    { stat: "resistance", value: 30 },
  ],
  "Deepwood Hunter": [
    { stat: "beastDamage", value: 10 },
    { stat: "critDamage", value: 20 },
  ],
  "Iron Sentinel": [
    { stat: "armor", value: 5 },
    { stat: "knockbackResist", value: 25 },
  ],
  "Timberland Pioneer": [
    { stat: "gathering", value: 15 },
    { stat: "extraYield", value: 15 },
  ],
  "Merchant's Fortune": [
    { stat: "gold", value: 10 },
    { stat: "trade", value: 10 },
  ],
} as const satisfies Record<string, readonly [Affix, Affix]>;
export type SetName = keyof typeof setBonuses;
export type KnownSets = Partial<Record<SetName, number>>;
export const setNames = Object.keys(setBonuses) as SetName[];
export const maxUpgrade = 5;
export const upgradeLimit = (g: Gear) =>
  g.material ? g.level - 1 : maxUpgrade;
export type Gear = {
  uid: string;
  poolVersion?: 1;
  material?: CraftedMaterial;
  id: Item;
  name: string;
  rarity: Rarity;
  level: number;
  requiredLevel: number;
  requiredSkills: Partial<Record<Skill, number>>;
  base: Affix;
  mods: Affix[];
  sockets: (Gem | null)[];
  set?: SetName;
  unique?: string;
  locked: boolean;
  source: string;
  upgrade: number;
  durability?: number;
  maxDurability?: number;
};

const baseStats: Record<Slot, Stat> = {
  hat: "luck",
  body: "armor",
  boots: "speed",
  pants: "knockbackResist",
  gloves: "crit",
  accessory: "gold",
  axe: "gathering",
  pickaxe: "gathering",
  hammer: "buildSpeed",
  ranged: "damage",
  spear: "damage",
};
// Eight or more choices per slot leave room for a distinct primary, six
// Mythic modifiers and at least one legal replacement.
const fieldStats = [
  "gathering",
  "extraYield",
  "preserve",
  "buildSpeed",
  "speed",
  "luck",
  "gatherXP",
  "carryXP",
] as const;
const pools: Record<Slot, readonly Stat[]> = {
  axe: fieldStats,
  pickaxe: fieldStats,
  hammer: fieldStats,
  spear: [
    "damage",
    "crit",
    "critDamage",
    "knockback",
    "beastDamage",
    "attackSpeed",
    "parry",
    "preserve",
  ],
  ranged: [
    "damage",
    "crit",
    "critDamage",
    "knockback",
    "beastDamage",
    "attackSpeed",
    "speed",
    "preserve",
  ],
  hat: [
    "luck",
    "crit",
    "critDamage",
    "armor",
    "gold",
    "trade",
    "gathering",
    "extraYield",
    "gatherXP",
  ],
  body: [
    "armor",
    "knockbackResist",
    "knockback",
    "speed",
    "beastDamage",
    "critDamage",
    "damage",
    "attackSpeed",
  ],
  boots: [
    "speed",
    "knockbackResist",
    "armor",
    "damage",
    "crit",
    "beastDamage",
    "carryXP",
    "attackSpeed",
  ],
  pants: [
    "knockbackResist",
    "armor",
    "speed",
    "carryXP",
    "gathering",
    "knockback",
    "beastDamage",
    "damage",
  ],
  gloves: [
    "crit",
    "damage",
    "critDamage",
    "attackSpeed",
    "gathering",
    "extraYield",
    "preserve",
    "buildSpeed",
  ],
  accessory: [
    "gold",
    "trade",
    "luck",
    "speed",
    "crit",
    "critDamage",
    "beastDamage",
    "extraYield",
    "gathering",
  ],
};
export const allowedStats = (id: Item) => pools[catalog[id].slot];
export const compatibleMod = (g: Gear, stat: Stat) =>
  allowedStats(g.id).includes(stat);
export const compatibleGem = (g: Gear, gem: Gem) =>
  compatibleMod(g, gemStats[gem].stat);

const skills: Record<Slot, Skill> = {
  hat: "foraging",
  body: "combat",
  boots: "fitness",
  pants: "fitness",
  gloves: "carrying",
  accessory: "foraging",
  axe: "logging",
  pickaxe: "mining",
  hammer: "carrying",
  ranged: "archery",
  spear: "combat",
};
const prefixes = [
  "Field",
  "Honed",
  "Runed",
  "Starlit",
  "Sovereign",
  "Dawnfire",
];
const uniquePowers = {
  Hearthguard: { stat: "knockbackResist", value: 15 },
  Galeheart: { stat: "speed", value: 8 },
  Foxfire: { stat: "critDamage", value: 20 },
  "Orchard Star": { stat: "extraYield", value: 12 },
  Stonewright: { stat: "buildSpeed", value: 15 },
  Wildfang: { stat: "beastDamage", value: 16 },
  "Briar Guard": { stat: "parry", value: 3 },
  "Guild Seal": { stat: "trade", value: 8 },
} as const satisfies Record<string, Affix>;
const powersBySlot: Record<Slot, readonly (keyof typeof uniquePowers)[]> = {
  spear: ["Foxfire", "Wildfang", "Briar Guard"],
  ranged: ["Wildfang", "Foxfire"],
  axe: ["Orchard Star", "Galeheart"],
  pickaxe: ["Orchard Star", "Galeheart"],
  hammer: ["Stonewright", "Orchard Star"],
  hat: ["Foxfire", "Guild Seal"],
  body: ["Hearthguard", "Wildfang"],
  boots: ["Galeheart", "Hearthguard"],
  pants: ["Hearthguard", "Galeheart"],
  gloves: ["Foxfire", "Stonewright"],
  accessory: ["Guild Seal", "Orchard Star"],
};
const lootItems = itemsList.filter((id) => id !== "wardenPin" && id !== "bow" && !isHaftWeapon(id));

// Saved per-player stream, independent of rendering and other players' actions.
export function randomLoot(p: Player) {
  p.lootSeed = (Math.imul(p.lootSeed, 1664525) + 1013904223) >>> 0;
  return p.lootSeed / 4294967296;
}
function pick<T>(p: Player, values: readonly T[]): T {
  return values[Math.floor(randomLoot(p) * values.length)];
}
export function modCap(g: Pick<Gear, "level" | "rarity">, stat: Stat): number {
  const power = 2 + rarities.indexOf(g.rarity) + Math.sqrt(g.level);
  const factor =
    stat === "armor"
      ? 0.2
      : stat === "damage"
        ? 0.45
        : stat === "parry"
          ? 0.4
          : stat === "crit" || stat === "trade"
            ? 0.65
            : 1.4;
  const limit = stat === "armor" ? 3 : stat === "parry" ? 7 : statCaps[stat];
  return Math.min(limit, Math.max(1, Math.round(power * factor)));
}
function modifier(p: Player, g: Gear): Affix {
  const choices = allowedStats(g.id).filter(
    (stat) => stat !== g.base.stat && !g.mods.some((m) => m.stat === stat),
  );
  const stat = pick(p, choices);
  const value = Math.max(
    1,
    Math.round(modCap(g, stat) * (0.45 + 0.55 * randomLoot(p))),
  );
  return { stat, value };
}
export function itemBase(id:Item,level:number,rarity:Rarity):Affix {
  const slot=catalog[id].slot,tier=rarities.indexOf(rarity);
  const stat = baseStats[slot];
  const value =
    stat === "armor"
      ? 1 + Math.floor(tier / 3)
      : Math.ceil(
          (2 + tier + Math.sqrt(level)) *
            (stat === "damage" || stat === "crit" ? 0.55 : 1),
        );
  return {stat,value};
}
export function rollGear(
  p: Player,
  level: number,
  rarity: Rarity,
  source: string,
  options: { id?: Item; set?: SetName; unique?: boolean } = {},
): Gear {
  level = Math.max(1, Math.floor(level));
  const id = options.id ?? pick(p, lootItems);
  const { slot, name } = catalog[id],
    tier = rarities.indexOf(rarity);
  const {stat,value}=itemBase(id,level,rarity);
  const requiredSkills: Gear["requiredSkills"] = {};
  if (level >= 4 && tier >= 2 && randomLoot(p) < 0.5)
    requiredSkills[skills[slot]] = 1 + Math.floor(level / 4);
  const unique = options.unique ? pick(p, powersBySlot[slot]) : undefined;
  const sockets =
    [0, 0, 1, 1, 2, 3][tier] +
    ([1, 3, 4].includes(tier) && randomLoot(p) < 0.5 ? 1 : 0);
  const g: Gear = {
    uid: "g-" + p.id + "-" + p.gearSerial++,
    poolVersion: 1,
    id,
    level,
    rarity,
    source,
    requiredLevel: level,
    requiredSkills,
    name: (unique ?? options.set ?? prefixes[tier]) + " " + name,
    base: { stat, value },
    mods: [],
    sockets: Array<Gem | null>(sockets).fill(null),
    upgrade: 0,
    locked: false,
  };
  if (unique) g.unique = unique;
  if (options.set) g.set = options.set;
  if (!isTool(id)) g.durability = g.maxDurability = 80 + 20 * tier + 2 * level;
  const count = tier + (randomLoot(p) < 0.5 ? 1 : 0);
  while (g.mods.length < count) g.mods.push(modifier(p, g));
  return g;
}

export function smithArt(g?: Gear) {
  return g?.material ? smithPattern(g.id, g.material)?.art : undefined;
}

// Crafted pieces have fixed stats, independent of the treasure RNG. Copper and
// bronze have a replaceable modifier. Socketed finds remain special.
export function craftedGear(
  p: Player,
  id: Item,
  material: CraftedMaterial,
): Gear {
  const template = craftedTemplate(id,material);
  return {uid:"g-"+p.id+"-"+p.gearSerial++,...template};
}
export function craftedTemplate(id:Item,material:CraftedMaterial):Omit<Gear,"uid"> {
  const pattern = smithPattern(id, material);
  if (!pattern) throw Error("Unknown gear pattern");
  const { level, name, kind } = pattern;
  const { slot } = catalog[id];
  const stat = baseStats[slot];
  const value =
    stat === "damage" || stat === "armor" || stat === "crit"
      ? level
      : stat === "gathering" || stat === "buildSpeed"
        ? level * 5
        : level * 2;
  const bonus: Stat = isHaftWeapon(id) ? "knockback" : isTool(id)
    ? "preserve"
    : slot === "gloves"
      ? "gathering"
      : slot === "body"
        ? "knockbackResist"
        : "armor";
  const g: Omit<Gear,"uid"> = {
    poolVersion: 1,
    id,
    material,
    level,
    name,
    rarity: level === 1 ? "common" : "uncommon",
    source: serviceName(kind, level),
    requiredLevel: level,
    requiredSkills: {},
    base: { stat, value },
    mods: [],
    sockets: [],
    upgrade: 0,
    locked: false,
  };
  if (level > 1)
    g.mods.push({
      stat: bonus,
      value: Math.min(modCap(g, bonus), 2 * (level - 1)),
    });
  if (!isTool(id)) g.durability = g.maxDurability = 60 + level * 30;
  return g;
}

export function equipReason(p: Player, g: Gear) {
  if (playerProgress(p.xp).level < g.requiredLevel)
    return "Requires level " + g.requiredLevel;
  for (const key of skillNames) {
    const need = g.requiredSkills[key];
    if (need && skillProgress(p.skills[key],key).level < need)
      return "Requires " + key + " level " + need;
  }
  return "";
}

const noStats = Object.fromEntries(stats.map((s) => [s, 0])) as Record<Stat, number>;
const emptyStats = () => ({ ...noStats });
function add(total: Record<Stat, number>, bonus: Affix) {
  total[bonus.stat] += bonus.value;
}
export function uniqueBonus(g: Pick<Gear,"unique">): Affix | undefined {
  return g.unique
    ? uniquePowers[g.unique as keyof typeof uniquePowers]
    : undefined;
}
export function gearStats(g: Omit<Gear,"uid">) {
  const total = emptyStats();
  add(total, g.base);
  total[g.base.stat] += g.upgrade;
  for (const m of g.mods) add(total, m);
  for (const socket of g.sockets) if (socket) add(total, gemStats[socket]);
  const power = uniqueBonus(g);
  if (power) add(total, power);
  return total;
}
type Loadout = Pick<Player, "wornGear" | "equipped" | "toolCondition"> & Partial<Pick<Player,"meleeSlot">>;
function active(p: Loadout, slot: Slot) {
  const g = p.wornGear?.[slot];
  if (
    !g ||
    p.equipped[slot] !== g.id ||
    g.durability === 0 ||
    (isTool(g.id) && !p.toolCondition[g.id]?.hp)
  )
    return;
  return g;
}
export function setCounts(p: Loadout) {
  const counts: Partial<Record<SetName, number>> = {};
  for (const slot of slots) {
    const set = active(p, slot)?.set;
    if (set) counts[set] = (counts[set] ?? 0) + 1;
  }
  return counts;
}
export const innateSpearParry = 5;
export const statCaps: Record<Stat, number> = {
  damage: 24,
  armor: 8,
  speed: 35,
  gathering: 60,
  luck: 80,
  crit: 45,
  knockback: 90,
  beastDamage: 100,
  critDamage: 100,
  knockbackResist: 70,
  extraYield: 60,
  gold: 80,
  trade: 25,
  attackSpeed: 40,
  parry: 12,
  preserve: 50,
  buildSpeed: 60,
  gatherXP: 50,
  carryXP: 50,
  rangedDamage: 10,
  recover: 20,
  marsh: 15,
  resistance: 30,
};
// The UI calls this with the discovered thresholds when previewing a swap.
// A preview must never mark a bonus as learned.
export function bonuses(p: Loadout, known?: KnownSets) {
  const total = emptyStats();
  for (const slot of slots) {
    const g = active(p, slot);
    if (!g) continue;
    if (slot === "spear" && p.meleeSlot && p.meleeSlot !== slot) continue;
    const piece = gearStats(g);
    for (const s of stats) total[s] += piece[s];
  }
  total.armor = Math.min(3, total.armor);
  const counts = setCounts(p);
  for (const set of setNames) {
    const visible = Math.min(counts[set] ?? 0, known ? (known[set] ?? 0) : 4);
    if (visible >= 2) add(total, setBonuses[set][0]);
    if (visible >= 4) add(total, setBonuses[set][1]);
  }
  total.parry =
    (!p.meleeSlot || p.meleeSlot === "spear") && p.equipped.spear === "spear" && p.toolCondition.spear?.hp
      ? innateSpearParry + total.parry
      : 0;
  for (const s of stats) total[s] = Math.min(statCaps[s], total[s]);
  return total;
}
export function validKnownSets(value: unknown): value is KnownSets {
  return (
    !!value &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.entries(value).every(
      ([set, tier]) =>
        setNames.includes(set as SetName) && (tier === 2 || tier === 4),
    )
  );
}

export function discoverSets(p: Player) {
  p.knownSets ??= {};
  const counts = setCounts(p);
  for (const set of setNames) {
    const n = counts[set] ?? 0;
    const tier = n >= 4 ? 4 : n >= 2 ? 2 : 0;
    if (tier > (p.knownSets[set] ?? 0)) p.knownSets[set] = tier;
  }
}

export function shopCost(p: Player, base: number) {
  return base <= 0
    ? 0
    : Math.max(1, Math.floor((base * (100 - bonuses(p).trade)) / 100));
}
export function wearGear(p: Player) {
  for (const slot of slots) {
    const g = active(p, slot);
    if (g?.durability && !isHaftWeapon(g.id)) g.durability--;
  }
}

export const forgeItems = [
  "beret",
  "mail",
  "gauntlets",
  "greaves",
  "sabatons",
] as const;
export type ForgeItem = (typeof forgeItems)[number];
export const forgeRecipes: Record<
  ForgeItem,
  Partial<Record<Material, number>>
> = {
  beret: { fiber: 3, leather: 1 },
  mail: { ironBar: 2, leather: 2 },
  gauntlets: { ironBar: 1, leather: 1 },
  greaves: { ironBar: 1, leather: 2 },
  sabatons: { ironBar: 1, leather: 1 },
};
export function forgeReason(p: Player, id: string) {
  if (!Object.hasOwn(forgeRecipes, id)) return "Unknown pattern";
  if (!knowsRecipe(p, id)) return "Find this pattern in treasure";
  const reason = stationReason(p, "forge");
  if (reason) return reason;
  const full = outputReason(p, id as ForgeItem);
  if (full) return full;
  for (const [k, n] of Object.entries(forgeRecipes[id as ForgeItem]))
    if (available(p, k as Material) < n) return "Gather the missing materials";
  return "";
}
export function finishForge(w: World, p: Player, id: ForgeItem) {
  if (forgeReason(p, id) || !spend(p, forgeRecipes[id])) return;
  const gear = rollGear(
    p,
    Math.min(
      playerProgress(p.xp).level,
      serviceCap("forge", stationSite(p)!.level),
    ),
    "rare",
    "Town forge",
    {
      id,
    },
  );
  // A learned pattern gives an immediately wearable result.
  gear.requiredSkills = {};
  finishAt(p, id, { id, amount: 1, gear });
  p.craft = null;
  note(w, p, gear.name + " ready · Collect it at the anvil");
}

export const partRecipes = {
  ...benchParts,
  ...forgeParts,
  binding: { fiber: 2 },
  spearhead: { stone: 2, wood: 1 },
  fitting: { copper: 1, wood: 1 },
} as const;
export type Part = keyof typeof partRecipes;
export const isPart = (id: string): id is Part =>
  Object.hasOwn(partRecipes, id);
type Cost = Partial<Record<Material, number>>;
export function stationReason(p: Player, station: GearStation, level = 1) {
  if (station === "bench" && !Object.hasOwn(p.questHistory, "patrol"))
    return "Complete First patrol";
  if (station === "forge" && p.residents.some(r=>r.specialty==="forge" && r.companion))
    return "Bring Ember home first";
  if (station === "forge" && !p.specialists.includes("forge"))
    return "Recruit Ember";
  if (station === "jeweler" && !Object.hasOwn(p.questHistory, "blade"))
    return "Complete Ember blade";
  if (gearStation(p) === station) {
    const building = stationSite(p)!;
    if (level <= serviceCap(station, building.level)) return "";
    const tier = requiredTier(station, level);
    return tier
      ? "Upgrade " +
          serviceNames[station] +
          " to Tier " +
          tier +
          " at the station"
      : "Above maximum service level";
  }
  return station === "forge"
    ? "Enter Ember’s forge"
    : station === "jeweler"
      ? "Visit the jeweler"
      : "Visit the " + serviceName(station, requiredTier(station, level));
}
function missingParts(p: Player, cost: Cost) {
  for (const [id, n] of Object.entries(cost))
    if (available(p, id as Material) < n) return "Need " + n + " " + materialName(id as Material).toLowerCase();
  return "";
}
// Older worlds with an established smith can finish their current Ember lesson.
function legacyFitting(p: Player) {
  return (
    !p.campaign ||
    (!("firstGear" in p.questHistory) && p.specialists.includes("forge"))
  );
}
export function partCost(p: Player, id: Part): Cost {
  return id === "fitting" && legacyFitting(p)
    ? { ore: 1, wood: 1 }
    : partRecipes[id];
}
export function knowsPart(p: Player, id: Part) {
  if(Object.hasOwn(arrowParts,id))return knowsRecipe(p,"arrow");
  return (
    id !== "fitting" ||
    legacyFitting(p) ||
    p.buildings.some(
      (b) => (b.kind === "haft" || b.kind === "leatherworks") && b.level >= 2,
    )
  );
}
export function partReason(p: Player, id: string) {
  if (!isPart(id)) return "Unknown part";
  if (!knowsPart(p, id))
    return Object.hasOwn(arrowParts,id)?"Rescue Moss first":"Upgrade the Hafting Bench or Leatherworker’s Frame to Tier 2";
  return (
    stationReason(p, partStation(id)) ||
    outputReason(p, id) ||
    missingParts(p, partCost(p, id))
  );
}
export function finishPart(w: World, p: Player, id: Part) {
  if (partReason(p, id) || !spend(p, partCost(p, id))) return;
  finishAt(p, id, { id, amount: 1 });
  p.craft = null;
  note(
    w,
    p,
    "Collect " +
      (isWorkshopPart(id)?partNames[id]:id === "spearhead" ? "stone spearhead" : id) +
      (partStation(id) === "forge"
        ? " at Ember’s forge"
        : " at the Trestle Bench"),
  );
}
export const improvementRecipes = [
  { name: "Keen", stat: "crit", quest: "salvage", station: "bench" },
  { name: "Sturdy", stat: "armor", quest: "salvage", station: "bench" },
  { name: "Swift", stat: "speed", quest: "blade", station: "forge" },
  { name: "Fierce", stat: "damage", quest: "blade", station: "forge" },
  { name: "Thrifty", stat: "preserve", quest: "salvage", station: "bench" },
  { name: "Heavy", stat: "knockback", quest: "blade", station: "forge" },
] as const;
export function improvement(g: Gear, index: number): Affix {
  const { stat } = improvementRecipes[index];
  return { stat, value: modCap(g, stat) };
}
function craftedPart(g: Gear): Material {
  if (g.material === "wildwood")
    return g.id === "beret" || g.id === "workGloves" ? "hide" : "leather";
  if (g.material === "stone" && g.id === "spear") return "spearhead";
  return g.material!;
}
function craftedCost(g: Gear, n: number): Cost {
  return { [craftedPart(g)]: n, binding: 1 };
}
export const upgradeCost = (g: Gear): Cost =>
  g.material
    ? craftedCost(g, 1 + g.upgrade)
    : g.id === "spear"
      ? { spearhead: 1, fitting: 1 + g.upgrade }
      : { binding: 1, fitting: 1 + g.upgrade };
export const improveCost = (g: Gear): Cost =>
  g.material
    ? craftedCost(g, 1)
    : g.id === "spear"
      ? { binding: 1, spearhead: 1 }
      : { binding: 1, fitting: 1 };
export function salvageValue(g: Gear): Cost {
  if (g.material) return { [craftedPart(g)]: 1 };
  // Ember's own work gives back one of its ingredients, never new metal.
  if (g.source === "Town forge" && Object.hasOwn(forgeRecipes, g.id))
    return { [forgeRecipes[g.id as ForgeItem].ironBar ? "ironBar" : "leather"]: 1 };
  const n = 1 + rarities.indexOf(g.rarity);
  if (g.id === "spear") return { spearhead: n };
  if (isTool(g.id) || catalog[g.id].armor > 0) return { fitting: n };
  return { binding: n };
}
export function gearCondition(p: Player, g: Gear) {
  if (!isTool(g.id)) return;
  const work = stationSite(p)?.workItem;
  if (work?.gear?.uid === g.uid) return work.tool;
  if (p.wornGear[g.id]?.uid === g.uid) return p.toolCondition[g.id];
  return p.bag.find((s) => s?.gear?.uid === g.uid)?.tool;
}
export function repairCost(g: Gear, condition?: Condition): Cost {
  const wear = isTool(g.id)
    ? condition
      ? maxUses(g.id, condition) - condition.hp
      : 0
    : (g.maxDurability ?? 0) - (g.durability ?? 0);
  if (wear <= 0) return {};
  const amount = Math.min(3, Math.ceil(wear / 40));
  return g.material
    ? { [craftedPart(g)]: 1, binding: amount }
    : { binding: amount };
}
export const valuable = (g: Gear) =>
  !!(
    g.set ||
    g.unique ||
    g.upgrade ||
    g.sockets.some(Boolean) ||
    rarities.indexOf(g.rarity) >= 2
  );
const gearOps = new Set([
  "stashGear",
  "takeGear",
  "upgradeGear",
  "improveGear",
  "craftPart",
  "repairGear",
  "salvageGear",
  "socketGear",
  "craftGear",
]);

function selected(p: Player, c: Command) {
  const i = c.i ?? -1;
  if (!Number.isInteger(i) || !c.key) return;
  if (c.op === "takeGear" || c.y === 1) return p.gearChest[i]?.gear;
  if (i === -2) return stationSite(p)?.workItem?.gear;
  if (i === -1) return Object.values(p.wornGear).find((g) => g?.uid === c.key);
  return p.bag[i]?.gear;
}

// Called by both the menu and authoritative simulation. No RNG or costs on failure.
export function gearReason(p: Player, c: Command): string {
  const { op, x = 0, i = -1, key = "" } = c;
  if (!gearOps.has(op)) return "Unknown action";
  if (p.dead) return "Respawn first";
  if (op === "craftGear" || op === "craftPart") {
    if (!p.customized) return "Finish your character first";
    if (p.craft) return "Finish or cancel the current craft";
    return op === "craftPart" ? partReason(p, key) : forgeReason(p, key);
  }
  const g = selected(p, c);
  if (!g || g.uid !== key) return "Select the item again";
  if (!atHome(p)) return "Return home";
  if (p.campaign && (op === "stashGear" || op === "takeGear")) {
    const c = currentContainer(p);
    if (!c) return "Visit a storage container";
    if (op === "stashGear" && !containerRoom(c, "gear"))
      return "Container full";
    if (op === "takeGear" && !c.slots.some((s) => s?.stockKey === key))
      return "Visit this item's container";
  }
  if (op === "takeGear") return space(p) ? "" : "Free a pack slot";
  if (c.y === 1) return "Take the item out of the chest";
  if (op === "stashGear") return i >= 0 ? "" : "Unequip this item first";
  if (p.craft) return "Finish or cancel the current craft";
  if (op === "salvageGear") {
    const reason = stationReason(
      p,
      g.material ? serviceFor(g) : "bench",
      g.level,
    );
    if (reason) return reason;
    if (i === -1) return "Unequip this item first";
    if (i === -2) {
      const [[part, count]] = Object.entries(salvageValue(g));
      if (roomFor(p, part as Material) < count) return "Free a pack slot for salvage";
    }
    if (i >= capacity(p) && !space(p))
      return "Move this item into a regular pack slot first";
    if (
      g.source === "Reed’s practice spear" &&
      !Object.hasOwn(p.questHistory, "repair")
    )
      return "Repair Reed’s practice spear first";
    return valuable(g) && x !== 1
      ? "Confirm salvage of this valuable item"
      : "";
  }
  if (op === "socketGear") {
    const reason = stationReason(p, "jeweler", g.level);
    if (reason) return reason;
    const gem = gems[x];
    if (!Number.isInteger(x) || !gem || !(p.gems[gem] > 0))
      return "Find this gem first";
    if (!compatibleGem(g, gem)) return "Choose a compatible gem";
    return g.sockets.includes(null) ? "" : "No empty socket";
  }
  if (op === "improveGear") {
    if (!Number.isInteger(x) || !g.mods[x]) return "Choose a modifier";
    const index = (c.y ?? 0) - 2;
    const recipe = improvementRecipes[index];
    if (!Number.isInteger(c.y) || !recipe) return "Choose an improvement";
    if (!Object.hasOwn(p.questHistory, recipe.quest))
      return recipe.quest === "blade"
        ? "Complete Ember blade"
        : "Complete your first salvage";
    const reason = stationReason(
      p,
      g.material ? serviceFor(g) : recipe.station,
      g.level,
    );
    if (reason) return reason;
    if (!compatibleMod(g, recipe.stat))
      return "Choose a compatible improvement";
    if (
      g.base.stat === recipe.stat ||
      g.mods.some((m, i) => m.stat === recipe.stat && i !== x)
    )
      return "Already has this stat";
    if (
      g.mods[x].stat === recipe.stat &&
      g.mods[x].value >= modCap(g, recipe.stat)
    )
      return "Already at maximum";
    return missingParts(p, improveCost(g));
  }
  const service = gearStation(p);
  const target = service && canService(g, service) ? service : serviceFor(g);
  const reason = stationReason(p, target, g.level);
  if (op === "upgradeGear") {
    if (g.upgrade >= upgradeLimit(g)) return "Fully upgraded";
    return reason || missingParts(p, upgradeCost(g));
  }
  const cost = repairCost(g, gearCondition(p, g));
  return (
    reason ||
    (!cost.binding ? "Already at full durability" : missingParts(p, cost))
  );
}

export function gearCommand(w: World, p: Player, c: Command): boolean {
  if (!gearOps.has(c.op)) return false;
  const service = c.op === "upgradeGear" || c.op === "socketGear" ||
    c.op === "improveGear" || c.op === "repairGear" || c.op === "salvageGear";
  const reason = service && c.i !== -2 ? "Place the item in the work slot first" : gearReason(p, c);
  if (reason) {
    note(w, p, reason);
    return true;
  }
  const { op, i = -1, x = 0 } = c;
  if (op === "craftGear" || op === "craftPart") {
    const id = c.key as ForgeItem | Part;
    p.craft = {
      id,
      station: craftSite(p, id)?.uid,
      elapsed: 0,
      paused: "",
      resumeAt: w.t,
    };
    return true;
  }
  const g = selected(p, c)!;
  if (service) awardStation(stationSite(p));
  switch (op) {
    case "stashGear":
      g.locked = false;
      p.gearChest.push(p.bag[i]!);
      p.bag[i] = null;
      break;
    case "takeGear":
      p.bag[firstFree(p)] = p.gearChest.splice(i, 1)[0];
      break;
    case "upgradeGear":
      spend(p, upgradeCost(g));
      if (gearStation(p) === "forge") completeQuest(w, p, "enhance");
      g.upgrade++;
      // Preserve the existing wear deficit while adding value at the armor cap.
      if (
        g.base.stat === "armor" &&
        g.maxDurability !== undefined &&
        g.durability !== undefined
      ) {
        g.maxDurability += 10;
        g.durability += 10;
      }
      note(w, p, g.name + " +" + g.upgrade);
      break;
    case "socketGear": {
      const gem = gems[x];
      p.gems[gem]--;
      g.sockets[g.sockets.indexOf(null)] = gem;
      completeQuest(w, p, "inlay");
      note(w, p, gem + " socketed");
      break;
    }
    case "improveGear":
      spend(p, improveCost(g));
      g.mods[x] = improvement(g, c.y! - 2);
      note(
        w,
        p,
        g.name + " · " + statNames[g.mods[x].stat] + " +" + g.mods[x].value,
      );
      break;
    case "repairGear": {
      const condition = gearCondition(p, g);
      spend(p, repairCost(g, condition));
      if (isTool(g.id) && condition) condition.hp = maxUses(g.id, condition);
      else g.durability = g.maxDurability;
      completeQuest(w, p, "repair");
      note(w, p, g.name + " repaired");
      break;
    }
    case "salvageGear": {
      for (const gem of g.sockets) if (gem) p.gems[gem]++;
      clearWorkSlot(stationSite(p)!);
      const [[part, n]] = Object.entries(salvageValue(g));
      addStack(p, part as Material, n);
      if (Object.hasOwn(p.questHistory, "repair"))
        completeQuest(w, p, "salvage");
      note(w, p, "Salvaged " + g.name + " · +" + n + " " + part);
      break;
    }
  }
  return true;
}

function natural(
  value: unknown,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= min &&
    value <= max
  );
}
function affix(value: unknown): value is Affix {
  if (!value || typeof value !== "object") return false;
  const m = value as Affix;
  return stats.includes(m.stat) && natural(m.value, 1);
}
export function validGear(value: unknown): value is Gear {
  if (!value || typeof value !== "object") return false;
  const g = value as Gear;
  if (!itemsList.includes(g.id) || !rarities.includes(g.rarity)) return false;
  if (g.material !== undefined) {
    if (typeof g.material !== "string") return false;
    const pattern = smithPattern(g.id, g.material);
    if (
      !pattern ||
      pattern.level !== g.level ||
      g.requiredLevel !== g.level ||
      g.rarity !== (g.level === 1 ? "common" : "uncommon") ||
      g.set ||
      g.unique ||
      !Array.isArray(g.sockets) ||
      g.sockets.length ||
      g.poolVersion !== 1
    )
      return false;
  }
  const tier = rarities.indexOf(g.rarity);
  return (
    typeof g.uid === "string" &&
    /^g-\d+-\d+$/.test(g.uid) &&
    [g.name, g.source].every(
      (s) =>
        typeof s === "string" &&
        s.length > 0 &&
        s.length <= 160 &&
        !/[<>&"\x00-\x1f]/.test(s),
    ) &&
    natural(g.level, 1) &&
    natural(g.requiredLevel, 1) &&
    !!g.requiredSkills &&
    typeof g.requiredSkills === "object" &&
    !Array.isArray(g.requiredSkills) &&
    Object.entries(g.requiredSkills).every(
      ([k, n]) => skillNames.includes(k as Skill) && natural(n, 1),
    ) &&
    typeof g.locked === "boolean" &&
    natural(g.upgrade, 0, upgradeLimit(g)) &&
    (g.set === undefined || setNames.includes(g.set)) &&
    (g.unique === undefined ||
      (typeof g.unique === "string" &&
        Object.hasOwn(uniquePowers, g.unique))) &&
    affix(g.base) &&
    Array.isArray(g.mods) &&
    g.mods.length >= tier &&
    g.mods.length <= tier + 1 &&
    g.mods.every(affix) &&
    new Set([g.base, ...g.mods].map((m) => m.stat)).size ===
      g.mods.length + 1 &&
    Array.isArray(g.sockets) &&
    g.sockets.length >= [0, 0, 1, 1, 2, 3][tier] &&
    g.sockets.length <= [0, 1, 1, 2, 3, 3][tier] &&
    g.sockets.every((s) => s === null || gems.includes(s)) &&
    // Older stored gear used a universal pool. Keep its original rolls.
    (g.poolVersion === undefined ||
      (g.poolVersion === 1 &&
        g.base.stat === baseStats[catalog[g.id].slot] &&
        g.mods.every(
          (m) => compatibleMod(g, m.stat) && m.value <= modCap(g, m.stat),
        ) &&
        g.sockets.every((s) => s === null || compatibleGem(g, s)) &&
        (g.unique === undefined ||
          powersBySlot[catalog[g.id].slot].includes(
            g.unique as keyof typeof uniquePowers,
          )))) &&
    (isTool(g.id)
      ? g.durability === undefined && g.maxDurability === undefined
      : natural(g.maxDurability, 1) &&
        natural(g.durability, 0, g.maxDurability))
  );
}
