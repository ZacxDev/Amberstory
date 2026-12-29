import { workshopParts,emptyParts,partArt,isWorkshopPart,partNames } from "./workshop-parts.ts";
import { trackSpending } from "./needs.ts";
import type { Gear } from "./gear.ts";
import type { Condition, Item } from "./equipment.ts";
import type { Player } from "./world.ts";
import { skillStep } from "./progression.ts";

export const materials = [
  "wood",
  "stone",
  "food",
  "ore",
  "hide",
  "leather",
  "plank",
  "fiber",
  "arrow",
  "reed",
  "fern",
  "basket",
  "wheel",
  "handcart",
  "binding",
  "spearhead",
  "fitting",
  "copperOre",
  "tinOre",
  "copper",
  "tin",
  "bronze",
  "ironBloom",
  "charcoal",
  "flintStone",
  "flake",
  "pickHead",
  "hammerHead",
  "spearPoint",
  "axeHead",
  "plantCord",
  "rawSinew",
  "driedSinew",
  "sinewCord",
  ...workshopParts,
  "rawMeat",
  "huntingKnife",
  "treeResin",
  "branch",
  "pebble",
  "bone",
  "antler",
  "flightFeather",
  "rackCrossbar",
] as const;
export type Material = (typeof materials)[number];
export const emptyStock = () => ({
  wood: 0,
  stone: 0,
  food: 0,
  ore: 0,
  hide: 0,
  leather: 0,
  plank: 0,
  fiber: 0,
  arrow: 0,
  reed: 0,
  fern: 0,
  basket: 0,
  wheel: 0,
  handcart: 0,
  binding: 0,
  spearhead: 0,
  fitting: 0,
  copperOre: 0,
  tinOre: 0,
  copper: 0,
  tin: 0,
  bronze: 0,
  ironBloom: 0,
  charcoal: 0,
  flintStone: 0,
  flake: 0,
  pickHead: 0,
  hammerHead: 0,
  spearPoint: 0,
  axeHead: 0,
  plantCord: 0,
  rawSinew: 0,
  driedSinew: 0,
  sinewCord: 0,
  ...emptyParts(),
  rawMeat: 0,
  huntingKnife: 0,
  treeResin: 0,
  branch: 0,
  pebble: 0,
  bone: 0,
  antler: 0,
  flightFeather: 0,
  rackCrossbar: 0,
});
export const materialArt = {
  wood: "tree",
  stone: "rock",
  food: "mushroom",
  ore: "ore",
  hide: "hide",
  leather: "leather",
  plank: "plank",
  fiber: "grass",
  arrow: "kit-arrows",
  reed: "reed",
  fern: "fern",
  basket: "basket",
  wheel: "wheel",
  handcart: "handcart",
  binding: "binding",
  spearhead: "spearhead",
  fitting: "fitting",
  copperOre: "copperOre",
  tinOre: "tinOre",
  copper: "copper",
  tin: "tin",
  bronze: "bronze",
  ironBloom: "ironBloom",
  charcoal: "charcoal",
  flintStone: "flintStone",
  flake: "flake",
  pickHead: "pickHead",
  hammerHead: "hammerHead",
  spearPoint: "spearPoint",
  axeHead: "axeHead",
  plantCord: "plantCord",
  rawSinew: "rawSinew",
  driedSinew: "driedSinew",
  sinewCord: "sinewCord",
  ...partArt,
  rawMeat: "rawMeat",
  huntingKnife: "flint-knife",
  treeResin: "treeResin",
  branch: "branch",
  pebble: "pebble",
  bone: "bone",
  antler: "raw-antler",
  flightFeather: "feather",
  rackCrossbar: "plank",
} as const satisfies Record<Material, string>;
export const packs = [
  { name: "Field pouch", bonus: 0 },
  { name: "Trail pack", bonus: 24 },
  { name: "Expedition pack", bonus: 60 },
];
export const carryingMilestones: readonly number[] = [
  2, 3, 5, 8, 13, 21, 34, 55,
];
export const nextCarryingLevel = (xp: number) =>
  carryingMilestones.find((level) => xp < (level - 1) * skillStep);
export const carryingBonus = (xp: number) =>
  carryingMilestones.reduce(
    (bonus, level) => bonus + Number(xp >= (level - 1) * skillStep),
    0,
  );
const baseCapacity = (p: Player) =>
  24 + (p.field?.crafted.rucksack ? 6 : 0) + packs[p.pack].bonus;
export const capacity = (p: Player) =>
  baseCapacity(p) + carryingBonus(p.skills.carrying);
// Previously each level granted a slot. Accept those indices on import and
// keep occupied slots addressable until the player empties them.
export const legacyCapacity = (p: Player) =>
  baseCapacity(p) + Math.floor(p.skills.carrying / skillStep);
export function visiblePackSlots(p: Player) {
  const cap = capacity(p);
  let end = p.bag.length;
  while (end > cap && !p.bag[end - 1]) end--;
  return Math.max(cap, end);
}
export const overflowCount = (p: Player) =>
  p.bag.slice(capacity(p)).filter(Boolean).length;
export type Stack = {
  id: Material | Item;
  amount: number;
  gear?: Gear;
  tool?: Condition;
};
export const isMaterial = (id: string): id is Material =>
  materials.some((k) => id === k);
export const materialName = (id: Material | "gold") =>
  isWorkshopPart(id) ? partNames[id] :
  id === "rackCrossbar" ? "Rack crossbar" :
  id === "flintStone" ? "Flint" :
  id === "flake" ? "Flint flake" :
  id === "pickHead" ? "Pickaxe head" :
  id === "hammerHead" ? "Hammer head" :
  id === "spearPoint" ? "Flint spear point" :
  id === "axeHead" ? "Flint axe head" :
  id === "plantCord" ? "Plant cord" :
  id === "sinewCord" ? "Sinew cord" :
  id === "rawMeat" ? "Raw meat" :
  id === "flightFeather" ? "Feather" :
  id === "huntingKnife" ? "Knife durability" :
  id === "treeResin" ? "Raw tree resin" :
  id === "rawSinew" ? "Raw sinew" :
  id === "driedSinew" ? "Dried sinew" :
  id === "ore" ? "Ironstone" :
  id === "ironBloom" ? "Iron bloom" :
  id === "copperOre"
    ? "Copper ore"
    : id === "tinOre"
      ? "Tin ore"
      : id[0].toUpperCase() + id.slice(1);
export const wagonItem = (id: string) => id === "wheel" || id === "handcart";
// Only the knife stack measures durability in quarter units.
export const validAmount = (id: string, n: number) =>
  Number.isFinite(n) && Number.isSafeInteger(id === "huntingKnife" ? n * 4 : n);
export const maxStack = (id: Stack["id"]) =>
  isMaterial(id) && !wagonItem(id) && id !== "basket" ? 20 : 1;
export const load = (p: Player) => p.bag.filter(Boolean).length;
export const space = (p: Player) => Math.max(0, capacity(p) - load(p));
export const roomFor = (p: Player, id: Stack["id"]) => {
  const cap = capacity(p);
  return p.bag.reduce(
    (n, s, i) => (i < cap && s?.id === id ? n + maxStack(id) - s.amount : n),
    space(p) * maxStack(id),
  );
};
export const firstFree = (p: Player) => {
  const i = p.bag.findIndex((s) => !s);
  return i < 0 ? p.bag.length : i;
};
export function addStack(
  p: Player,
  id: Stack["id"],
  amount: number,
  tool?: Condition,
) {
  const limit = maxStack(id);
  const end = Math.min(capacity(p), p.bag.length);
  for (let i = 0; i < end && amount; i++) {
    const stack = p.bag[i];
    if (stack?.id !== id) continue;
    const n = Math.min(amount, limit - stack.amount);
    stack.amount += n;
    amount -= n;
  }
  while (amount > 0) {
    const n = Math.min(amount, limit);
    p.bag[firstFree(p)] = tool ? { id, amount: n, tool } : { id, amount: n };
    amount -= n;
  }
}
export function subtract(p: Player, i: number, n: number) {
  const stack = p.bag[i]!;
  stack.amount -= n;
  if (!stack.amount) p.bag[i] = null;
}
// A branch is usable as wood, but a log cannot be thrown as a branch.
// Keep physical stacks distinct for transfers, equipment and recovery.
const substitute = (k: Material) =>
  k === "wood" ? "branch" : k === "stone" ? "pebble" : undefined;
export function bagTotal(p: Pick<Player, "bag">, k: Material) {
  const alt = substitute(k);
  let total = 0;
  for (const stack of p.bag)
    if (stack && (stack.id === k || stack.id === alt)) total += stack.amount;
  return total;
}
// Material totals used by recipes, quests and network snapshots are derived from
// the slots. Spending consumes later stacks first without shifting other items.
export function bindBag(p: Player) {
  p.arrows ??= p.storage.arrow ?? 0;
  Object.defineProperty(p.storage, "arrow", {
    enumerable: true,
    configurable: true,
    get: () => p.arrows,
    set: (n: number) => {
      p.arrows = n;
    },
  });
  const old = p.bag as unknown as Item[] | undefined;
  const migrate = !old?.length || typeof old[0] === "string";
  if (migrate) {
    p.bag = [];
    for (const id of old ?? []) addStack(p, id, 1);
    for (const k of materials) addStack(p, k, p[k] ?? 0);
  }
  for (const k of materials) {
    Object.defineProperty(p, k, {
      enumerable: true,
      configurable: true,
      get: () => bagTotal(p, k),
      set: (amount: number) => {
        let diff = p[k] - amount;
        if (diff < 0) return addStack(p, k, -diff);
        if (!diff) return;
        // Spend regular wood or stone first, saving throwable stacks for last.
        for (const id of [k, substitute(k)]) {
          if (!id || !diff) break;
          for (let i = p.bag.length - 1; i >= 0 && diff > 0; i--) {
            const s = p.bag[i];
            if (s?.id !== id) continue;
            const n = Math.min(diff, s.amount);
            subtract(p, i, n);
            diff -= n;
          }
        }
      },
    });
  }
}
export const atHome = (p: Player) => p.zone.split("/")[0] === p.name;
export const hasStorage = (p: Player) =>
  p.campaign
    ? Object.keys(p.bins).some((id) => id !== "overflow")
    : p.buildings.length > 0;
export const accessible = (p: Player) => hasStorage(p) && atHome(p);
export function available(p: Player, k: Material) {
  const alt = substitute(k);
  return p[k] + (accessible(p) ? p.storage[k] + (alt ? p.storage[alt] : 0) : 0);
}

// Everything in the pack and on the shelves at home, wherever the player is.
export function owned(p: Player, k: Material) {
  const alt = substitute(k);
  return p[k] + p.storage[k] + (alt ? p.storage[alt] : 0);
}

const paymentOrder = [...new Set<Material>(["branch", "pebble", ...materials])];

// Validate all ingredients before spending any. Town supplies are used first.
export function spend(p: Player, cost: Partial<Record<Material, number>>) {
  for (const k of materials) {
    const alt = substitute(k);
    if (available(p, k) < (cost[k] ?? 0) + (alt ? cost[alt] ?? 0 : 0)) return false;
  }
  // Pay specific inputs before flexible ones to avoid counting a stack twice.
  for (const k of paymentOrder) {
    const amount = cost[k] ?? 0;
    if (!amount) continue;
    const stored = accessible(p) ? Math.min(amount, p.storage[k]) : 0;
    if (k === "food" && stored) trackSpending(p, stored);
    p.storage[k] -= stored;
    const alt = substitute(k);
    const extra = alt && accessible(p) ? Math.min(amount - stored, p.storage[alt]) : 0;
    if (alt) p.storage[alt] -= extra;
    p[k] -= amount - stored - extra;
  }
  return true;
}
export function deposit(p: Player, k: Material) {
  if (wagonItem(k)) return;
  if (k === "arrow") recordDelivery(p, p[k]);
  const alt = substitute(k);
  const count = p[k] - (alt ? p[alt] : 0);
  p.storage[k] += count;
  p[k] -= count;
}

// Count deposits only after the personal crafting milestone.
export function recordDelivery(p: Player, n: number) {
  if ("arrowCraft" in p.questHistory)
    p.tutorial.delivered = Math.min(10, p.tutorial.delivered + n);
}
