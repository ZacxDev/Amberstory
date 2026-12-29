import { leaveCarcass } from "./carcass.ts";
import {dayTicks} from "./clock.ts";
import { beasts, type Species, provinces } from "./field-data.ts";
import { region } from "./geography.ts";
import {
  openChest,
  guarded,
  discover,
  chestSize,
  type Chest,
  type ChestSlot,
  validChestSlots,
} from "./chests.ts";
import { axeHits, enterCamp } from "./camps.ts";
import { tentPoint } from "./tent.ts";
import { catalog, isTool, type Item, type Slot } from "./equipment.ts";
import { maxUses } from "./tools.ts";
import {
  bonuses,
  randomLoot,
  rollGear,
  gems,
  setNames,
  type Gem,
  type Rarity,
  type Gear,
  type SetName,
} from "./gear.ts";
import { materialArt, type Stack, type Material } from "./inventory.ts";
import { onLand } from "./terrain.ts";
import {
  dist,
  interactionReach,
  note,
  names,
  type World,
  type Player,
  type Point,
} from "./world.ts";
import { emit } from "./feedback.ts";
import { raiderNames, type RaiderRole } from "./raider-roles.ts";

export const zoneLoot: Record<string, readonly [number, number]> = {
  Willowfen: [4, 7],
  Ridge: [9, 12],
  Outskirts: [2, 6],
  Deepwood: [6, 12],
  Crossroads: [3, 6],
};
export function lootState(id: number, seed: number) {
  const roll = Math.imul(seed ^ (id + 1), 2654435761) >>> 0 || 1;
  return {
    openChest: "",
    testCache: null as (Point & { zone: string }) | null,
    gearSerial: 1,
    lootSeed: roll,
    cacheSeed: roll,
    dryFinds: 0,
    dryGear: 0,
    opened: {} as Record<string, number>,
    gearChest: [] as Stack[],
    wornGear: {} as Partial<Record<Slot, Gear>>,
    gems: { ruby: 0, sapphire: 0, emerald: 0, amber: 0, diamond: 0 } as Record<
      Gem,
      number
    >,
    recipes: [] as Item[],
  };
}
export function restoreLoot(p: Player, seed: number) {
  const defaults = lootState(p.id, seed);
  for (const [key, value] of Object.entries(defaults)) {
    if (p[key as keyof Player] == null) Object.assign(p, { [key]: value });
  }
}
type Source =
  | "discovery"
  | "cache"
  | "camp"
  | "guard"
  | "slime"
  | "cap"
  | "wolf"
  | "boar"
  | "npc3";
type Table = {
  gear: number;
  gem: number;
  recipe: number;
  supplies: Material[];
  set?: SetName;
};
export const lootTables: Record<Source, Table> = {
  discovery: {
    gear: 1,
    gem: 0.4,
    recipe: 0.15,
    supplies: ["food", "fiber"],
    set: "Timberland Pioneer",
  },
  guard: {
    gear: 1,
    gem: 1,
    recipe: 0.65,
    supplies: ["ore", "leather"],
    set: "Iron Sentinel",
  },
  cache: {
    gear: 0.45,
    gem: 0.25,
    recipe: 0.1,
    supplies: ["stone", "wood", "fiber"],
  },
  camp: {
    gear: 0.28,
    gem: 0.18,
    recipe: 0.18,
    supplies: ["food", "leather", "plank"],
    set: "Merchant's Fortune",
  },
  slime: { gear: 0.28, gem: 0.2, recipe: 0, supplies: ["fiber", "food"] },
  cap: { gear: 0.34, gem: 0.27, recipe: 0.08, supplies: ["food", "ore"] },
  wolf: {
    gear: 0.42,
    gem: 0.3,
    recipe: 0.1,
    supplies: ["hide", "leather"],
    set: "Deepwood Hunter",
  },
  boar: { gear: 0.14, gem: 0.1, recipe: 0, supplies: ["hide"] },
  npc3: {
    gear: 0.25,
    gem: 0.12,
    recipe: 0.04,
    supplies: ["stone", "plank"],
    set: "Iron Sentinel",
  },
};
type Discovery = {
  zone: string;
  key: string;
  label: string;
  kind: "cache" | "camp" | "guard" | "discovery";
  spots: [number, number][];
};
export const locations: Discovery[] = [
  {
    zone: "Outskirts",
    key: "cache-trail",
    label: "Trail chest",
    kind: "discovery",
    spots: [[-250, 135]],
  },
  {
    zone: "Outskirts",
    key: "cache-road",
    label: "Abandoned tent",
    kind: "camp",
    spots: [
      [-445, -235],
      [58, 175],
      [465, 25],
    ],
  },
  {
    zone: "Outskirts",
    key: "cache-slope",
    label: "Supply cache",
    kind: "cache",
    spots: [
      [40, -226],
      [470, -230],
      [0, 255],
    ],
  },
  {
    zone: "Outskirts",
    key: "cache-slime",
    label: "Marsh chest",
    kind: "guard",
    spots: [[145, -110]],
  },
  {
    zone: "Deepwood",
    key: "cache-wolf",
    label: "Wolf den",
    kind: "guard",
    spots: [[355, 80]],
  },
  {
    zone: "Deepwood",
    key: "cache-glade",
    label: "Hidden chest",
    kind: "discovery",
    spots: [[-380, 280]],
  },
  {
    zone: "Deepwood",
    key: "cache-grove",
    label: "Supply cache",
    kind: "cache",
    spots: [
      [440, -225],
      [-525, -250],
      [5, -266],
    ],
  },
  {
    zone: "Deepwood",
    key: "cache-wood",
    label: "Abandoned tent",
    kind: "camp",
    spots: [
      [-115, 205],
      [133, 235],
      [505, 75],
    ],
  },
  {
    zone: "Crossroads",
    key: "cache-wagon",
    label: "Abandoned tent",
    kind: "camp",
    spots: [
      [285, 5],
      [-275, 10],
      [-80, -196],
    ],
  },
  {
    zone: "Crossroads",
    key: "cache-cross",
    label: "Supply cache",
    kind: "cache",
    spots: [
      [420, -220],
      [-445, -225],
      [98, 130],
    ],
  },
  {
    zone: "Willowfen",
    key: "cache-reeds",
    label: "Fen supplies",
    kind: "cache",
    spots: [
      [90, -185],
      [225, 177],
    ],
  },
  {
    zone: "Willowfen",
    key: "cache-camp-fen",
    label: "Abandoned tent",
    kind: "camp",
    spots: [[-275, 112]],
  },
  {
    zone: "Ridge",
    key: "cache-pass",
    label: "Miner’s supplies",
    kind: "cache",
    spots: [
      [250, -166],
      [-305, 175],
    ],
  },
  {
    zone: "Ridge",
    key: "cache-camp-ridge",
    label: "Abandoned tent",
    kind: "camp",
    spots: [[-293, -127]],
  },
];
export const refillTicks = dayTicks;
type VisibleFind = Point & {
  key: string;
  kind: Discovery["kind"];
  label: string;
  art: string;
  guarded: boolean;
  open: boolean;
};
export function treasures(p: Player, w: World): VisibleFind[] {
  if (p.roomId || p.bot) return [];
  const visible: VisibleFind[] = [];
  for (const [index, loc] of locations.entries()) {
    const { zone, key, label, kind, spots } = loc;
    if (p.zone !== zone) continue;
    if (kind === "guard" || kind === "discovery") {
      const c = w.chests.find((c) => c.key === key);
      if (c)
        visible.push({
          key,
          label,
          kind,
          x: c.x,
          y: c.y,
          open: c.open,
          guarded: guarded(w, c),
          art: c.open ? "trail-open" : "trail-closed",
        });
      continue;
    }
    if (kind === "camp" && w.camps[zone]?.hits >= axeHits) continue;
    const due = kind === "camp" ? 0 : (p.opened[key] ?? 0);
    const seed = kind === "camp" ? w.players[0].cacheSeed : p.cacheSeed;
    if (due < 0 || due > w.t) continue;
    const pick =
      (Math.imul(seed ^ (index * 383), 2246822519) >>> 0) +
      Math.floor(due / refillTicks);
    const [x, y] = spots[pick % spots.length];
    visible.push({
      key,
      label,
      kind,
      x,
      y,
      open: false,
      guarded: false,
      art: kind === "camp" ? "tent" : "crate",
    });
  }
  if (w.seed !== undefined) {
    const c = w.chests.find((c) => c.key === "cache-test" && c.zone === p.zone);
    if (c)
      visible.push({
        ...c,
        guarded: false,
        art: c.open ? "trail-open" : "trail-closed",
      });
  }
  return visible;
}

function choose<T>(p: Player, xs: readonly T[]) {
  return xs[Math.floor(randomLoot(p) * xs.length)];
}
function integer(p: Player, min: number, max: number) {
  return min + Math.floor(randomLoot(p) * (max - min + 1));
}
// First discovery odds are fixed across all five item levels. Looting can
// improve the supply stack but never rerolls gear when a chest is opened.
export function trailRarity(roll: number): Rarity {
  return roll < 0.005
    ? "epic"
    : roll < 0.125
      ? "rare"
      : roll < 0.475
        ? "uncommon"
        : "common";
}
function rarityFor(
  p: Player,
  level: number,
  kind: Source,
  luck: number,
): Rarity {
  const draw = randomLoot(p);
  const guard = kind === "guard";
  const roll = draw / (1 + luck / 100 + level * 0.035 + (guard ? 0.65 : 0));
  const rare = guard || p.dryGear >= 5;
  const early = !["Deepwood", "Ridge"].includes(p.zone.split("/")[0]);
  const rarity: Rarity =
    kind === "discovery" && p.zone === "Outskirts"
      ? trailRarity(draw)
      : !early && roll < 0.0005
        ? "mythic"
        : !early && roll < 0.003
          ? "legendary"
          : roll < (early ? 0.006 : 0.02)
            ? "epic"
            : roll < 0.16 || rare
              ? "rare"
              : roll < 0.47
                ? "uncommon"
                : "common";
  p.dryGear = rarity === "uncommon" || rarity === "common" ? p.dryGear + 1 : 0;
  return rarity;
}

export function gearStack(gear: Gear): Stack {
  return {
    id: gear.id,
    amount: 1,
    gear,
    ...(isTool(gear.id)
      ? { tool: { hp: maxUses(gear.id), reinforced: false } }
      : {}),
  };
}
function rollFind(p: Player, kind: Source, source: string, level?: number) {
  const table = lootTables[kind],
    stats = bonuses(p);
  const [low, high] = zoneLoot[p.zone.split("/")[0]] ?? [1, 3];
  const guard = kind === "guard";
  const strong =
    level !== undefined && level >= high - 3 && (kind === "wolf" || level >= 5);
  const base =
    level === undefined
      ? integer(p, low, high)
      : Math.max(low, Math.min(high, level + integer(p, 0, 2)));
  const itemLevel = guard
    ? high + integer(p, 1, 2)
    : strong && randomLoot(p) < 0.18
      ? high + 1
      : base;
  const gold = Math.round(
    (integer(p, 3, 7) + itemLevel) * (1 + stats.gold / 100),
  );
  const mat = choose(p, table.supplies);
  const amount =
    kind === "boar" ? 2 : integer(p, 1, 2 + Math.floor(itemLevel / 3));
  const gem = randomLoot(p) < table.gem ? choose(p, gems) : undefined;
  const patterns: Item[] = ["mail", "gauntlets", "greaves", "sabatons"];
  const unknown = patterns.filter((k) => !p.recipes.includes(k));
  const recipe =
    unknown.length && randomLoot(p) < table.recipe
      ? choose(p, unknown)
      : undefined;
  let gear: Gear | undefined;
  if (p.dryFinds >= 4 || randomLoot(p) < table.gear * (1 + stats.luck / 100)) {
    p.dryFinds = 0;
    const rarity = rarityFor(p, itemLevel, kind, stats.luck);
    const unique = (guard || kind === "wolf") && randomLoot(p) < 0.1;
    const area = provinces[region(p.zone)];
    const set = !unique && randomLoot(p) < 0.5 ? area.set : undefined;
    gear = rollGear(p, itemLevel, rarity, p.zone + " · " + source, {
      set,
      id: set ? choose(p, area.pieces) : undefined,
      unique,
    });
  } else p.dryFinds++;
  return { gold, mat, amount, gem, recipe, gear };
}

function chestContents(
  source: Player,
  kind: Chest["kind"],
  label: string,
  claimed = false,
) {
  const slots = Array<ChestSlot | null>(chestSize).fill(null);
  if (claimed) return slots;
  const loot = rollFind(source, kind, label);
  slots[0] = { id: "gold", amount: loot.gold };
  slots[1] = { id: loot.mat, amount: loot.amount };
  if (loot.gear) slots[2] = gearStack(loot.gear);
  if (loot.gem) slots[3] = { id: "gem", gem: loot.gem, amount: 1 };
  if (loot.recipe) slots[4] = { id: "recipe", recipe: loot.recipe, amount: 1 };
  return slots;
}

// One playtest-only chest, subject to the same ownership and transfer rules
// as a discovery. Never replace stored items or duplicate a hauled chest.
export function spawnTestChest(w: World) {
  const p = w.players[0],
    key = "cache-test";
  if (w.seed === undefined) return "Open a playtest first.";
  if (p.roomId || p.zone.includes("/")) return "Go outside to place a chest.";
  const existing = w.chests.find((c) => c.key === key);
  if (existing) return "Test chest already in " + existing.zone + ".";
  if (p.cart.cargo?.key === key || p.buildings.some((b) => b.chestKey === key))
    return "The test chest is already on your cart or in town.";
  const label = "Test chest";
  w.chests.push({
    key,
    label,
    zone: p.zone,
    kind: "discovery",
    open: false,
    ...onLand(p.x + (p.x > 0 ? -75 : 75), p.y),
    slots: chestContents(p, "discovery", label),
  });
  return "Test chest placed beside you.";
}

const major = locations.filter(
  (l) => l.kind === "guard" || l.kind === "discovery",
);
// Roll once per world, using a separate stream. Reserve the generated IDs
// in player zero's sequence so future finds never collide after a transfer.
export function createChests(players: Player[]): Chest[] {
  const owner = players[0];
  const source: Player = {
    ...owner,
    lootSeed: (owner.cacheSeed ^ 0x45c0ffee) >>> 0,
    dryFinds: 0,
    dryGear: 0,
    wornGear: {},
    recipes: [],
  };
  const result: Chest[] = [];
  for (const { key, kind, zone, label, spots } of major) {
    if (kind !== "guard" && kind !== "discovery") continue;
    const [x, y] = spots[0];
    const open = players.some((p) => p.opened?.[key] === -1);
    source.zone = zone;
    const slots = chestContents(source, kind, label, open);
    result.push({ key, kind, zone, label, x, y, slots, open });
  }
  owner.gearSerial = source.gearSerial;
  return result;
}
export function restoreChests(w: World) {
  if (w.chests === undefined) w.chests = createChests(w.players);
  // Earlier checkpoints kept the summoned chest as a position only.
  const marker = w.players[0].testCache;
  if (
    w.seed !== undefined &&
    marker &&
    !w.chests.some((c) => c.key === "cache-test")
  ) {
    const source = w.players[0];
    const label = "Test chest";
    w.chests.push({
      key: "cache-test",
      label,
      x: marker.x,
      y: marker.y,
      zone: marker.zone,
      kind: "discovery",
      open: false,
      slots: chestContents(source, "discovery", label),
    });
    source.testCache = null;
  }
  for (const p of w.players) {
    p.skills.looting ??= 0;
    p.openChest ??= "";
  }
}
export function validChests(
  w: World,
  validInstance: Parameters<typeof validChestSlots>[1],
) {
  const keys = new Set<string>();
  const add = (key: string) => {
    if (
      keys.has(key) ||
      (!(w.seed !== undefined && key === "cache-test") &&
        !major.some((m) => m.key === key))
    )
      return false;
    keys.add(key);
    return true;
  };
  function valid(c: Chest) {
    if (!c || !add(c.key)) return false;
    if (c.key === "cache-test") {
      if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) return false;
      const at = onLand(c.x, c.y);
      return (
        c.label === "Test chest" &&
        c.kind === "discovery" &&
        typeof c.open === "boolean" &&
        (names.includes(c.zone) || Object.hasOwn(zoneLoot, c.zone)) &&
        c.x === at.x &&
        c.y === at.y &&
        validChestSlots(c, validInstance)
      );
    }
    const spec = major.find((m) => m.key === c.key)!;
    return (
      c.label === spec.label &&
      c.zone === spec.zone &&
      c.kind === spec.kind &&
      c.x === spec.spots[0][0] &&
      c.y === spec.spots[0][1] &&
      typeof c.open === "boolean" &&
      validChestSlots(c, validInstance)
    );
  }
  if (!Array.isArray(w.chests) || !w.chests.every(valid)) return false;
  for (const p of w.players) {
    if (
      !Number.isSafeInteger(p.skills.looting) ||
      p.skills.looting < 0 ||
      typeof p.openChest !== "string"
    )
      return false;
    if (p.cart?.cargo && (!p.cart.cargo.open || !valid(p.cart.cargo)))
      return false;
    for (const b of p.buildings) {
      if (b.chestKey === undefined && !b.hauled) continue;
      if (
        b.kind !== "crate" ||
        b.hauled !== true ||
        !b.chestKey ||
        !add(b.chestKey)
      )
        return false;
    }
  }
  // Each chest exists in exactly one place: a trail, a cart or a town.
  return major.every((m) => keys.has(m.key));
}

// Use the same loot rolls as before. A batch is committed exactly once,
// including specials; nothing enters the purse, book or pack until pickup.
export function dropFind(
  w: World,
  p: Player,
  at: Point,
  kind: "cache" | "camp",
  label: string,
  zone = p.zone,
) {
  const loot = rollFind(p, kind, label);
  const amount = loot.amount + Number(discover(p, 5));
  // Leave the center of the tent free for the player and the entrance.
  // In the field fan out toward the side away from the approaching player.
  const indoor = zone.endsWith("/tent");
  const direction = at.x < p.x ? -1 : 1;
  const next = (x: number, y: number, insideX: number, insideY: number) => {
    const point = indoor
      ? tentPoint(insideX, insideY)
      : onLand(at.x + direction * x, at.y + y);
    return { ...point, zone, owner: p.id, id: w.nextDrop++ };
  };
  w.drops.push({
    ...next(-22, 28, -64, 112),
    kind: "gold",
    source: "gold",
    amount: loot.gold,
  });
  w.drops.push({
    ...next(46, 28, 64, 62),
    kind: loot.mat,
    source: materialArt[loot.mat],
    amount,
  });
  if (loot.gem)
    w.drops.push({
      ...next(-14, 65, -106, 88),
      kind: "gem",
      source: "gem",
      gem: loot.gem,
      amount: 1,
    });
  if (loot.recipe)
    w.drops.push({
      ...next(37, 65, 106, 88),
      kind: "recipe",
      source: "recipe",
      recipe: loot.recipe,
      amount: 1,
    });
  if (loot.gear) {
    const { tool } = gearStack(loot.gear);
    w.drops.push({
      ...next(9, -3, -62, 62),
      kind: "gear",
      source: loot.gear.id,
      gear: loot.gear,
      tool,
      amount: 1,
    });
  }
  emit(w, {
    type: "treasure",
    player: p.id,
    zone,
    x: at.x,
    y: at.y,
    owner: p.id,
  });
}

function reward(
  w: World,
  p: Player,
  at: Point,
  kind: Source,
  source: string,
  level?: number,
) {
  const {
    gold,
    mat,
    gem,
    recipe,
    gear,
    amount: base,
  } = rollFind(p, kind, source, level);
  p.gold += gold;
  const summary = ["+" + gold + " gold"];
  if(kind==="boar") leaveCarcass(w,p,at,"boar");
  else w.drops.push({
    id: w.nextDrop++,
    owner: p.id,
    zone: p.zone,
    kind: mat,
    source: materialArt[mat],
    amount: base,
    x: at.x,
    y: at.y,
  });
  if (gem) {
    p.gems[gem]++;
    summary.push("+" + gem);
  }
  if (recipe) {
    p.recipes.push(recipe);
    summary.push(catalog[recipe].name + " pattern");
  }
  if (gear) {
    const stack = gearStack(gear);
    const pos = (p.zone.endsWith("/tent") ? tentPoint : onLand)(
      at.x + (at.x > p.x ? -36 : 36),
      at.y + 14,
    );
    w.drops.push({
      ...pos,
      id: w.nextDrop++,
      owner: p.id,
      zone: p.zone,
      kind: "gear",
      source: gear.id,
      amount: 1,
      gear,
      tool: stack.tool,
    });
    summary.push(gear.rarity + " gear");
  }
  note(w, p, "Found · " + summary.join(" · "));
  emit(w, { type: "treasure", player: p.id, zone: p.zone, x: at.x, y: at.y });
}
export function nearestTreasure(w: World, p: Player) {
  if (w.seed === undefined && !Object.hasOwn(zoneLoot, p.zone)) return;
  return treasures(p, w)
    .filter((s) => dist(p, s) < interactionReach)
    .sort((a, b) => dist(p, a) - dist(p, b))[0];
}
export function openTreasure(w: World, p: Player, key: string) {
  const spot = treasures(p, w).find((s) => s.key === key);
  if (!spot || p.dead || dist(p, spot) >= interactionReach) return;
  const chest = w.chests.find((c) => c.key === key);
  if (chest) return openChest(w, p, chest);
  if (spot.kind === "camp") return enterCamp(w, p, spot);
  if (spot.kind !== "cache") return;
  p.opened[key] = w.t + refillTicks;
  dropFind(w, p, spot, "cache", spot.label);
}
export function monsterLoot(
  w: World,
  p: Player,
  enemy: Point & {
    kind: string;
    zone: string;
    level: number;
    role?: RaiderRole; species?: Species;
  },
) {
  if (
    p.bot ||
    p.zone !== enemy.zone ||
    p.dead ||
    !Object.hasOwn(lootTables, enemy.kind)
  )
    return;
  reward(
    w,
    p,
    enemy,
    enemy.kind as Source,
    enemy.species
      ? beasts[enemy.species][0]
      : enemy.role
        ? raiderNames[enemy.role]
      : enemy.kind === "npc3"
        ? "Guard"
        : enemy.kind,
    enemy.level,
  );
}
