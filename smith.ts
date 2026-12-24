import type { Player, Site } from "./world.ts";
import { craftedGear } from "./gear.ts";
import { gearStack } from "./treasure.ts";
import { smithRecipes } from "./smith-patterns.ts";
export { smithRecipes };

export function smithReason(_p: Player, b: Site, key: string) {
  if (!Object.hasOwn(smithRecipes, key)) return "Unknown pattern";
  const recipe = smithRecipes[key];
  if (recipe.kind !== b.kind) return "Use the matching workstation";
  if (recipe.level > b.level)
    return "Upgrade this station to Tier " + recipe.level;
  return "";
}

export function smithOutput(p: Player, b: Site, key: string) {
  const reason = smithReason(p, b, key);
  if (reason) throw Error(reason);
  const { id, material } = smithRecipes[key];
  return gearStack(craftedGear(p, id, material));
}
