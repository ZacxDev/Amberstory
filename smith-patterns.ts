import {
  headMaterials,
  isWorkshopPart,
  partArt,
  partNames,
} from "./workshop-parts.ts";
import type { Item } from "./equipment.ts";
import type { Material } from "./inventory.ts";

export type CraftedMaterial = "stone" | "wildwood" | "copper" | "bronze";
type Cost = Partial<Record<Material, number>>;
type Pattern = {
  kind: "haft" | "leatherworks";
  id: Item;
  name: string;
  cost: Cost;
  ticks: number;
  level: 1 | 2 | 3;
  material: CraftedMaterial;
  amount: 1;
  heat: boolean;
  art?: string;
};
export const smithRecipes: Record<string, Pattern> = {};
export const workingEnds: Partial<
  Record<
    Material,
    {
      kind: "haft";
      id: Material;
      name: string;
      cost: Cost;
      ticks: number;
      level: 1 | 2 | 3;
      amount: 1;
      heat: boolean;
      art: string;
    }
  >
> = {};
// The same eleven patterns remain usable throughout the three station levels.
// The key, unlike the underlying wardrobe ID, identifies the exact pattern.
function pattern(
  slot: string,
  name: string,
  local: Item,
  metal: Item,
  localCost: Cost,
  ingots: number,
  kind: Pattern["kind"],
) {
  const early = kind === "haft" ? "stone" : "wildwood";
  for (const material of [early, "copper", "bronze"] as const) {
    const level = material === early ? 1 : material === "copper" ? 2 : 3;
    const metalCost: Cost = { leather: 1, binding: 1 };
    let assembly =
      level === 1 ? localCost : { ...metalCost, [material]: ingots };
    if (kind === "haft" && material !== "wildwood") {
      const part =
        headMaterials[material][slot as keyof typeof headMaterials.stone];
      if (!part) throw Error("No working end for " + slot);
      if (part !== "spearhead") {
        const units =
          material === "stone"
            ? part === "stoneWeight"
              ? 2
              : localCost.stone!
            : ingots;
        const name = isWorkshopPart(part)
          ? partNames[part]
          : part === "pickHead"
            ? "Pickaxe head"
            : "Hammer head";
        workingEnds[part] = {
          kind: "haft",
          id: part,
          name,
          cost: { [material]: units },
          ticks: 60,
          level,
          amount: 1,
          heat: level > 1,
          art: isWorkshopPart(part) ? partArt[part] : part,
        };
      }
      assembly = {
        [part]: 1,
        ...(level === 1 ? { wood: 2 } : { plank: 1 }),
        binding: 1,
        ...(slot === "flail" ? { plantCord: 1 } : {}),
        ...(slot === "spear" ? { treeResin: 1 } : {}),
      };
    }
    const prefix =
      material === "stone"
        ? "Honed stone"
        : material[0].toUpperCase() + material.slice(1);
    smithRecipes[material + slot[0].toUpperCase() + slot.slice(1)] = {
      kind,
      id: level === 1 ? local : metal,
      name: prefix + " " + name,
      cost: assembly,
      ticks: 80 + 40 * (level - 1) + 20 * (ingots - 1),
      level,
      material,
      amount: 1,
      heat: level > 1,
      art:
        level === 1 && slot !== "club" && slot !== "flail"
          ? undefined
          : material + "-" + slot,
    };
  }
}
pattern(
  "axe",
  "axe",
  "axe",
  "axe",
  { wood: 2, stone: 2, binding: 1 },
  2,
  "haft",
);
pattern(
  "pickaxe",
  "pickaxe",
  "pickaxe",
  "pickaxe",
  { wood: 2, stone: 2, binding: 1 },
  2,
  "haft",
);
pattern(
  "hammer",
  "hammer",
  "hammer",
  "hammer",
  { wood: 2, stone: 1, binding: 1 },
  3,
  "haft",
);
pattern(
  "spear",
  "spear",
  "spear",
  "spear",
  { wood: 2, spearhead: 1, binding: 1 },
  1,
  "haft",
);
pattern(
  "club",
  "club",
  "club",
  "club",
  { wood: 2, stone: 3, binding: 1 },
  2,
  "haft",
);
pattern(
  "flail",
  "flail",
  "flail",
  "flail",
  { wood: 2, stone: 2, binding: 2, fiber: 2 },
  2,
  "haft",
);
pattern(
  "hat",
  "helm",
  "beret",
  "beret",
  { hide: 1, binding: 1 },
  1,
  "leatherworks",
);
pattern(
  "body",
  "vest",
  "scout",
  "mail",
  { leather: 2, binding: 2 },
  3,
  "leatherworks",
);
pattern(
  "gloves",
  "gloves",
  "workGloves",
  "gauntlets",
  { hide: 1, fiber: 2 },
  1,
  "leatherworks",
);
pattern(
  "pants",
  "leggings",
  "trail",
  "greaves",
  { leather: 1, hide: 1, binding: 1 },
  2,
  "leatherworks",
);
pattern(
  "boots",
  "boots",
  "hikers",
  "sabatons",
  { leather: 1, binding: 1 },
  2,
  "leatherworks",
);

const byMaterial = new Map(
  Object.values(smithRecipes).map((recipe) => [
    recipe.material + "-" + recipe.id,
    recipe,
  ]),
);
export function smithPattern(id: Item, material: CraftedMaterial) {
  return byMaterial.get(material + "-" + id);
}
