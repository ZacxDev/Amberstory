// Standalone working ends are made at the tier where they will be fitted.
// Existing hand tools and the practice spear share their physical parts.
// A unit of each part represents a set for one batch, not one arrow.
export const arrowParts = {
  arrowShaft: { wood: 1 },
  arrowPoint: { flake: 1 },
  fletching: { flightFeather: 1 },
} as const;
export const arrowCost = {
  arrowShaft: 1,
  arrowPoint: 1,
  fletching: 1,
  fiber: 1,
  treeResin: 1,
} as const;
export const arrowKeys = Object.keys(arrowCost) as (keyof typeof arrowCost)[];
export const benchParts = {
  ...arrowParts,
  bowStave: { wood: 3 },
  bowstring: { fiber: 3 },
  spearShaft: { wood: 2 },
};
// Iron is only worked hot, so its parts belong at Ember's forge. A bloom loses
// its slag under the hammer before it can be shaped.
export const forgeParts = {
  ironBar: { ironBloom: 1 },
  ironPoint: { ironBar: 1 },
  bowPlate: { ironBar: 1, plank: 1 },
};
export const isForgePart = (id: string): id is keyof typeof forgeParts =>
  Object.hasOwn(forgeParts, id);
export const partStation = (id: string) =>
  isForgePart(id) ? "forge" : "bench";
export const headMaterials = {
  stone: {
    axe: "stoneEdge",
    pickaxe: "pickHead",
    hammer: "hammerHead",
    spear: "spearhead",
    club: "stoneWeight",
    flail: "stoneWeight",
  },
  copper: {
    axe: "copperAxeHead",
    pickaxe: "copperPickHead",
    hammer: "copperHammerHead",
    spear: "copperPoint",
    club: "copperWeight",
    flail: "copperWeight",
  },
  bronze: {
    axe: "bronzeAxeHead",
    pickaxe: "bronzePickHead",
    hammer: "bronzeHammerHead",
    spear: "bronzePoint",
    club: "bronzeWeight",
    flail: "bronzeWeight",
  },
} as const;
export const partNames = {
  stoneEdge: "Stone axe head",
  stoneWeight: "Stone weight",
  copperAxeHead: "Copper axe head",
  copperPickHead: "Copper pickaxe head",
  copperHammerHead: "Copper hammer head",
  copperPoint: "Copper spear point",
  copperWeight: "Copper weight",
  bronzeAxeHead: "Bronze axe head",
  bronzePickHead: "Bronze pickaxe head",
  bronzeHammerHead: "Bronze hammer head",
  bronzePoint: "Bronze spear point",
  bronzeWeight: "Bronze weight",
  arrowShaft: "Arrow shafts",
  arrowPoint: "Flint arrowheads",
  fletching: "Feather fletching",
  bowStave: "Bow stave",
  bowstring: "Bowstring",
  spearShaft: "Pointed shaft",
  ironBar: "Iron bar",
  ironPoint: "Iron spear point",
  bowPlate: "Bow plate",
};
export type WorkshopPart = keyof typeof partNames;
export const workshopParts = Object.keys(partNames) as WorkshopPart[];
export const isWorkshopPart = (key: string): key is WorkshopPart =>
  Object.hasOwn(partNames, key);
export const emptyParts = () =>
  Object.fromEntries(workshopParts.map((k) => [k, 0])) as Record<
    WorkshopPart,
    number
  >;
export const partArt = Object.fromEntries(
  workshopParts.map((k) => [
    k,
    k === "arrowShaft"
      ? "branch"
      : k === "arrowPoint"
        ? "spearPoint"
        : k === "fletching"
          ? "feather"
          : k === "stoneEdge"
            ? "axeHead"
            : k,
  ]),
) as Record<
  WorkshopPart,
  WorkshopPart | "axeHead" | "branch" | "spearPoint" | "feather"
>;
export const bowCost = { bowStave: 1, bowstring: 1, leather: 1 };
