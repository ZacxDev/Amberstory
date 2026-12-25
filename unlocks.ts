import type { Player } from "./world.ts";
import { isForgePart } from "./workshop-parts.ts";
const built = (p: Player, kind: string) =>
  p.buildings.some((b) => b.kind === kind);
export const rescueUnlocked = (p: Player) =>
  !p.tutorial.legacy &&
  Object.hasOwn(p.questHistory, "patrol") &&
  built(p, "bench");
export function jobUnlocked(p: Player, key: string): boolean {
  if (p.bot || p.tutorial.legacy) return true;
  const q = p.questHistory;
  switch (key) {
    case "idle":
    case "food":
      return true;
    case "lamp":return p.lighting.next>1;
    case "wood":
    case "stone":
    case "repair":
    case "build":
      return "forage" in q;
    case "leather":
      return "forage" in q && built(p, "rack");
    case "guard":
      return p.tutorial.guardId >= 0;
    case "craft":
      return built(p,"weaver") || built(p,"wagonshop") || ("patrol" in q && built(p,"bench"));
    case "plank":
    case "fiber":
      return "patrol" in q && built(p, "bench");
    case "archer":
      return "rescue" in q;
    case "fletcher":
      return "arrowDelivery" in q && p.tutorial.fletcherId >= 0;
    case "farm":
      return "fletcher" in q && built(p, "farm");
    default:
      return false;
  }
}
export function kitUnlocked(p: Player, id: string): boolean {
  if (p.bot || p.tutorial.legacy) return true;
  const harvest = p.farmDelivery || "harvest" in p.questHistory;
  switch (id) {
    case "woodenSpear":
    case "bow":
      return harvest;
    case "ironSpear":
    case "reinforcedBow":
      return (
        harvest &&
        ("ember" in p.questHistory ||
          p.recruits.includes("forge") ||
          p.specialists.includes("forge")) &&
        built(p, "forge")
      );
    case "basket":
      return "basketGift" in p.questHistory || "explore" in p.questHistory;
    case "sickle":
      return jobUnlocked(p, "fiber");
    case "hoe":
      return jobUnlocked(p, "farm");
    case "fletcherKnife":
      return jobUnlocked(p, "fletcher");
    default:
      return false;
  }
}
export function knowsRecipe(p: Player, id: string) {
  if (id === "basket") return !!p.workers;
  if (id === "arrow") return "rescue" in p.questHistory || p.tutorial.legacy;
  // Ember and the forge itself are the gate for these.
  if (isForgePart(id)) return true;
  if (id === "oreRepair") return "ember" in p.questHistory;
  return (
    ["axe", "pickaxe", "hammer", "spear", "beret"].includes(id) ||
    p.recipes.some((k) => k === id) ||
    (kitUnlocked(p, id) &&
      [
        "woodenSpear",
        "bow",
        "ironSpear",
        "reinforcedBow",
        "basket",
        "sickle",
        "hoe",
        "fletcherKnife",
      ].includes(id))
  );
}
export function nextJobHint(p: Player) {
  if (!jobUnlocked(p, "wood"))
    return "Wood, Stone and Build · Wait for Fern’s first food delivery";
  if (!jobUnlocked(p, "guard")) return "Spearman · Meet Reed in the Maplewilds";
  if (!jobUnlocked(p, "fiber"))
    return "Fiber and Planks · Finish Reed’s patrol and build a workbench";
  if (!jobUnlocked(p, "archer")) return "Archer · Rescue Moss in the Maplewilds";
  if (!jobUnlocked(p, "fletcher"))
    return "Fletcher · Store 10 crafted arrows and welcome the next settler";
  if (!jobUnlocked(p, "farm")) return "Farmer · Recruit Pip and build a farm";
  return "";
}
export function recipeHint(p: Player) {
  if (!knowsRecipe(p, "basket")) return "Gathering basket · Welcome Fern";
  if (!kitUnlocked(p, "basket"))
    return "Basket orders · Give Fern your first basket";
  if (!kitUnlocked(p, "sickle"))
    return "Sickle · Complete Reed’s patrol and build a workbench";
  if (!knowsRecipe(p, "arrow")) return "Arrows · Rescue Moss in the Maplewilds";
  if (!kitUnlocked(p, "bow"))
    return "Bows and wooden spears · Receive your first farm delivery";
  if (!kitUnlocked(p, "ironSpear"))
    return "Iron spears and reinforced bows · Recruit Ember and build a forge";
  return "";
}
