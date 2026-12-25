import { isMineOre } from "./mining.ts";
import { dayTicks, hourTicks } from "./clock.ts";
import type { Good } from "./field-data.ts";
import type { Player, World } from "./world.ts";

const resource = (label: string, hits: number, days: number) => ({
  label,
  hits,
  days,
  seconds: (days * dayTicks) / 20,
});
export const resources = {
  branch: resource("Fallen branch", 1, 2),
  flintStone: resource("Flint nodule", 1, 0),
  pebble: resource("Pebble", 1, 5),
  grass: resource("Long grass", 1, 2),
  reed: resource("River reeds", 1, 7),
  fern: resource("Wild fern", 1, 7),
  herb: resource("Herbs", 1, 4),
  mushroom: resource("Mushrooms", 2, 3),
  tree: resource("Tree", 6, 60),
  rock: resource("Stone", 10, 90),
  copperOre: resource("Copper vein", 6, 90),
  tinOre: resource("Tin vein", 8, 120),
  ore: resource("Ironstone", 12, 120),
};
export type NodeKind = keyof typeof resources;
type Deposit = { kind: NodeKind; zone: string; level?: number };

export const patchDays: Partial<Record<Good, number>> = {
  flax: 7,
  sap: 14,
  heartwood: 60,
  lily: 10,
  bogiron: 90,
  bark: 14,
  elderwood: 120,
  glowcap: 3,
  vine: 7,
  iron: 90,
  silver: 150,
  moonstone: 180,
  wool: 7,
};

export function maturityTicks(n: Deposit) {
  return (
    dayTicks *
    (n.kind === "tree" && n.zone === "Deepwood" ? 120 : resources[n.kind].days)
  );
}

// A flood or low water uncovers another nodule after half a year to a year.
// Hash the harvest itself: the simulation's evolving loot RNG stays untouched
// and a replay of the same world gives the same dates.
export const flintDays = { least: 180, most: 360 };
export function flintReturn(w: Pick<World, "t" | "terrain">, index: number) {
  let h = (w.terrain.seed ^ Math.imul(index + 1, 0x9e3779b1) ^ w.t) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  h = (h ^ (h >>> 16)) >>> 0;
  const spread = (flintDays.most - flintDays.least) * dayTicks;
  return w.t + flintDays.least * dayTicks + (h % (spread + 1));
}
export const harvestReady = (w: World, n: World["nodes"][number]) =>
  n.kind === "flintStone"
    ? flintReturn(w, w.nodes.indexOf(n))
    : w.t + maturityTicks(n);

// Whole game days and hours, rounded up. A partially grown node stays unavailable
// until the simulation releases it, even if the client receives a late snapshot.
export function growthTime(ticks: number) {
  const hours = Math.max(1, Math.ceil(ticks / hourTicks));
  if (hours < 24) return hours + "h";
  const days = Math.floor(hours / 24),
    remainder = hours % 24;
  return days + "d" + (remainder ? " " + remainder + "h" : "");
}

export function expeditionYield(n: Deposit, p: Pick<Player, 'wornGear'|'toolCondition'>) {
  if (
    n.kind !== "tree" &&
    n.kind !== "rock" &&
    n.kind !== "ore" &&
    !isMineOre(n.kind)
  )
    return 0;
  const tool = n.kind === "tree" ? "axe" : "pickaxe";
  const level = p.wornGear[tool]?.level ?? 1;
  const quality = Math.min(
    3,
    Math.floor(level / 5) + Number(!!p.toolCondition[tool]?.reinforced),
  );
  if (isMineOre(n.kind)) return quality + ((n.level ?? 1) > 1 ? 3 : 0);
  const vein =
    n.zone === "Ridge"
      ? n.kind === "ore"
        ? 3
        : n.kind === "rock"
          ? 6
          : 0
      : n.zone === "Deepwood"
        ? n.kind === "tree"
          ? 3
          : 0
        : n.zone === "Outskirts" && n.kind === "rock"
          ? 2
          : 0;
  return quality + vein;
}

export function growthExample(w: World) {
  const p = w.players[0];
  const counts: Partial<Record<NodeKind, number>> = {};
  for (const n of w.nodes) {
    if (n.zone !== p.name || Math.abs(n.x) > 490 || Math.abs(n.y) > 290)
      continue;
    const i = counts[n.kind] ?? 0;
    const ages = [0.05, 0.36, 0.78];
    if (
      i >= ages.length ||
      !["tree", "mushroom", "rock", "herb", "reed", "fern"].includes(n.kind)
    )
      continue;
    counts[n.kind] = i + 1;
    n.hits = resources[n.kind].hits;
    n.ready = w.t + Math.round(maturityTicks(n) * (1 - ages[i]));
  }
}
