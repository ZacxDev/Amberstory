import type { Player } from "./world.ts";

// Only a finished station counts. A rack, crate or kiln alone is not a workshop.
const workshops = new Set([
  "bench",
  "weaver",
  "wagonshop",
  "haft",
  "leatherworks",
  "furnace",
  "forge",
  "jeweler",
]);

// Derive the picture from the current settlement, including after a load or
// demolition. A building upgrade does not add another building.
export function settlementArt({ buildings }: Pick<Player, "buildings">) {
  let tents = 0,
    cottages = 0,
    workshop = false,
    hall = false;
  for (const { kind } of buildings) {
    if (kind === "house") cottages++;
    else if (kind === "tent") tents++;
    else if (kind === "hall") hall = true;
    else if (workshops.has(kind)) workshop = true;
  }
  if (hall && cottages && (cottages > 1 || workshop)) return "settlement-town";
  if (cottages > 1 && workshop) return "settlement-village";
  if (cottages) return "settlement-hamlet";
  if (tents > 1) return "settlement-camp";
  return tents ? "settlement-tent" : "settlement-clearing";
}
