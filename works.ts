import type { Site } from "./world.ts";
import type { Cost } from "./construction.ts";
export const works = {
  haft: ["Hafting Bench", "Bladesmith’s Hearth", "Bronze Smithy"],
  leatherworks: [
    "Leatherworker’s Frame",
    "Armorer’s Hearth",
    "Armorer’s Workshop",
  ],
  furnace: ["Smelting Furnace", "Alloy Furnace", "Bloomery"],
  kiln: ["Charcoal Kiln"],
} as const;
export type WorksKind = keyof typeof works;
export const isWorks = (kind: string): kind is WorksKind =>
  Object.hasOwn(works, kind);
export function worksName(b: Site) {
  return isWorks(b.kind)
    ? (works[b.kind][b.level - 1] ?? works[b.kind][0])
    : b.kind;
}
export function worksArt(b: Site) {
  if (b.kind === "bench" && b.bronzeSaw) return "bronze-bench";
  return isWorks(b.kind) && b.level > 1 ? b.kind + "-hot" : b.kind;
}
export function foundryCost(kind: WorksKind, level: number): Cost {
  if (level === 2) return { wood: 4, stone: 6, bronze: 3 };
  if (level === 1)
    return { wood: 4, stone: 4, copper: kind === "furnace" ? 2 : 1 };
  switch (kind) {
    case "haft":
      return { wood: 4, stone: 2, fiber: 2 };
    case "leatherworks":
      return { wood: 4, fiber: 2, hide: 1 };
    case "kiln":
      return { stone: 4, wood: 3 };
    case "furnace":
      return { stone: 8, wood: 3 };
  }
}
