import { assembleTool,toolNames, type Cord } from "./axe-model.ts";
import { cuttingRate } from "./woodworking.ts";
import { catalog, isTool, type Item, type Condition } from "./equipment.ts";
import { kitDescription, kitRecipes, type KitId } from "./armory.ts";
import {
  allowedStats,
  craftedTemplate,
  forgeItems,
  gearStats,
  itemBase,
  modCap,
  stats,
  statNames,
  type Gear,
} from "./gear.ts";
import { smithRecipes } from "./smith-patterns.ts";
import { serviceCap, stationSite } from "./stations.ts";
import { playerProgress } from "./progression.ts";
import { maxUses, hammerFactor } from "./tools.ts";
import {
  proficiency,
  weaponDamage,
  weaponFamilies,
  swingProfile,
} from "./weapons.ts";
import { interactionReach, type Player } from "./world.ts";
import { bowRange } from "./archery.ts";

type Piece = Omit<Gear, "uid">;
type Reading = { value: number; unit: string };
type Stats = Map<string, Reading>;
function readings(p: Player, id: Item, g?: Piece, condition?: Condition) {
  const rows: Stats = new Map();
  const add = (name: string, value: number, unit = "") =>
    rows.set(name, { value, unit });
  const mods = g ? gearStats(g) : undefined;
  const weapon = weaponFamilies.find((f) => f === id);
  const broken = g?.durability === 0 || condition?.hp === 0;
  if (weapon) {
    const rank = proficiency(p, weapon);
    add(
      "Damage with skill",
      broken ? 0 : Math.round(weaponDamage(p, weapon, mods?.damage)),
    );
    add("Proficiency", rank.level);
    add("Reach", weapon === "bow" ? bowRange : interactionReach);
    if (weapon === "bow") add("Base recovery", 0.7, "s");
    if (weapon !== "bow") {
      const profile = swingProfile(weapon);
      add("Base recovery", profile.recovery / 20, "s");
      add("Push", profile.push);
      if (profile.stagger) add("Stagger", profile.stagger / 20, "s");
    }
  }
  if (isTool(id)) add("Durability", condition?.hp ?? maxUses(id));
  else if (g?.maxDurability) add("Durability", g.durability ?? 0);
  if (id === "axe") add("Plank speed", broken ? 0 : Math.round(cuttingRate(g?.material,condition)*100), "%");
  if (id === "hammer")
    add("Hammer power", broken ? 0 : hammerFactor(g, condition), "×");
  const armor = catalog[id].armor + (mods?.armor ?? 0);
  if (armor) add("Armor", armor);
  for (const k of stats) {
    if (!mods?.[k] || k === "armor" || (weapon && k === "damage")) continue;
    add(statNames[k], mods[k], k === "damage" ? "" : "%");
  }
  if (g?.sockets.length) add("Sockets", g.sockets.length);
  return rows;
}
function forgeTemplate(p: Player, id: Item): Piece {
  const level = Math.min(
    playerProgress(p.xp).level,
    serviceCap("forge", stationSite(p)?.level ?? 1),
  );
  return {
    id,
    name: "Rare " + catalog[id].name,
    level,
    requiredLevel: level,
    requiredSkills: {},
    rarity: "rare",
    source: "Town forge",
    base: itemBase(id, level, "rare"),
    mods: [],
    sockets: [null],
    durability: 120 + 2 * level,
    maxDurability: 120 + 2 * level,
    locked: false,
    upgrade: 0,
  };
}
function rollRange(g: Piece) {
  return allowedStats(g.id)
    .filter((k) => k !== g.base.stat)
    .map((k) => {
      const max = modCap(g, k),
        min = Math.max(1, Math.round(max * 0.45));
      return (
        statNames[k] +
        " +" +
        (min === max ? max : min + "–" + max) +
        (k === "damage" || k === "armor" ? "" : "%")
      );
    });
}
const format = ({ value, unit }: Reading) => Number(value.toFixed(2)) + unit;
export function recipeStats(p: Player, key: string, cord?: Cord) {
  if (key.startsWith("kit-")) {
    const id = key.slice(4) as KitId;
    if (!Object.hasOwn(kitRecipes, id)) return;
    const recipe = kitRecipes[id];
    return {
      name: recipe.name,
      detail: "Resident equipment",
      equipped: "",
      rows: [],
      note:
        kitDescription({ id, uid: "", hp: recipe.hp, locked: false }) +
        " · Durability " + recipe.hp,
      ranges: [],
    };
  }
  const pattern = Object.hasOwn(smithRecipes, key)
    ? smithRecipes[key]
    : undefined;
  const id = pattern?.id ?? (key as Item);
  const forge = forgeItems.some((k) => k === id) && !pattern;
  if (!pattern && !forge && !isTool(id) && id !== "bow") return;
  const candidate = pattern
    ? craftedTemplate(id, pattern.material)
    : forge
      ? forgeTemplate(p, id)
      : undefined;
  const slot = catalog[id].slot;
  const current = p.equipped[slot];
  const worn = current ? p.wornGear[slot] : undefined;
  const axe = isTool(id) && !candidate ? assembleTool(id,cord ?? "plantCord",cord ? p : undefined) : undefined;
  const output = readings(p, id, candidate, axe);
  const before = current
    ? readings(
        p,
        current,
        worn,
        isTool(current) ? p.toolCondition[current] : undefined,
      )
    : new Map<string, Reading>();
  const rows = Array.from(new Set([...output.keys(), ...before.keys()])).map(
    (label) => {
      const old = before.get(label),
        now = output.get(label);
      const delta =
        ((now?.value ?? 0) - (old?.value ?? 0)) *
        (label === "Base recovery" ? -1 : 1);
      return {
        label,
        old: old ? format(old) : "–",
        now: now ? format(now) : "–",
        delta,
      };
    },
  );
  return {
    name: axe && isTool(id) ? toolNames[id] : candidate?.name ?? catalog[id].name,
    detail: candidate
      ? "Requires Lv " +
        candidate.requiredLevel +
        " · " +
        candidate.rarity +
        (candidate.material ? " · " + candidate.material : "")
      : "Standard · Lv 1",
    equipped: current && isTool(current) && p.toolCondition[current]?.parts ? toolNames[current] : current ? (worn?.name ?? catalog[current].name) : "Empty slot",
    rows,
    note: forge
      ? "Guaranteed stats above. Rolls 2–3 distinct bonuses."
      : weaponFamilies.some((k) => k === id)
        ? "Damage includes weapon skill and Combat or Archery. Other gear and temporary bonuses excluded."
        : "",
    ranges: forge && candidate ? rollRange(candidate) : [],
  };
}
