import { wagonItem } from "./inventory.ts";
import { catalog, isTool, type Condition, type Item } from "./equipment.ts";
import { gems, randomLoot, type Gem } from "./gear.ts";
import { capacity, space, isMaterial, validAmount, maxStack, type Stack } from "./inventory.ts";
import { gatheringQuests } from "./quest-rewards.ts";
import { emit } from "./feedback.ts";
import { skillProgress } from "./progression.ts";
import { validCondition } from "./tools.ts";
import {
  dist,
  interactionReach,
  note,
  type Command,
  type Player,
  type Point,
  type World,
} from "./world.ts";

export const chestSize = 12;
export type LootSpecial =
  | { id: "gold"; amount: number }
  | { id: "gem"; gem: Gem; amount: number }
  | { id: "recipe"; recipe: Item; amount: 1 };
export type ChestSlot = Stack | LootSpecial;
export type Chest = Point & {
  key: string;
  label: string;
  zone: string;
  kind: "guard" | "discovery";
  open: boolean;
  slots: (ChestSlot | null)[];
};
export function isSpecial(item: ChestSlot): item is LootSpecial {
  return item.id === "gold" || item.id === "gem" || item.id === "recipe";
}

export function claimSpecial(p: Player, item: LootSpecial) {
  if (item.id === "gold") p.gold += item.amount;
  else if (item.id === "gem") p.gems[item.gem] += item.amount;
  else {
    if (p.recipes.includes(item.recipe)) return false;
    p.recipes.push(item.recipe);
  }
  return true;
}

// Pay on the first opening, never on moving, storing, or reclaiming an item.
export function lootChance(p: Player) {
  return Math.min(50, 5 * (skillProgress(p.skills.looting).level - 1));
}
export function discover(p: Player, xp: number) {
  const chance = lootChance(p);
  p.skills.looting += xp;
  return chance > 0 && randomLoot(p) * 100 < chance;
}
export function guarded(w: World, chest: Chest) {
  return (
    chest.kind === "guard" &&
    w.mobs.some(
      (m) => m.zone === chest.zone && m.guard === chest.key && m.hp > 0,
    )
  );
}
function inReach(p: Player, chest: Chest) {
  return (
    !p.bot &&
    !p.dead &&
    !p.roomId &&
    p.zone === chest.zone &&
    dist(p, chest) < interactionReach
  );
}
export function activeChest(w: World, p: Player) {
  if (!p.openChest || p.interaction !== "loot") return;
  return w.chests.find(
    (c) => c.key === p.openChest && c.open && inReach(p, c) && !guarded(w, c),
  );
}
export function closeChest(p: Player) {
  p.openChest = "";
  if (p.interaction === "loot") p.interaction = "";
}
export function openChest(w: World, p: Player, chest: Chest) {
  if (!inReach(p, chest) || !w.chests.includes(chest)) return;
  if (guarded(w, chest)) return note(w, p, "Defeat the chest guardian first");
  if (!chest.open) {
    chest.open = true;
    const xp = chest.kind === "guard" ? 20 : 10;
    const bonus = discover(p, xp);
    const supplies = chest.slots.find(
      (s) => s && !isSpecial(s) && isMaterial(s.id),
    );
    if (
      bonus &&
      supplies &&
      !isSpecial(supplies) &&
      supplies.amount < maxStack(supplies.id)
    )
      supplies.amount++;
    note(
      w,
      p,
      chest.label +
        " · +" +
        xp +
        " Looting XP" +
        (bonus ? " · Extra supplies" : ""),
    );
  }
  p.openChest = chest.key;
  p.interaction = "loot";
  p.interacted++;
  emit(w, {
    type: "latch",
    player: p.id,
    zone: p.zone,
    x: chest.x,
    y: chest.y,
  });
}

export function haulReason(w: World, p: Player) {
  return activeChest(w, p) ? "" : "Open a nearby chest first";
}
export function detachChest(w: World, p: Player, key = p.openChest) {
  const chest = activeChest(w, p);
  if (!chest || key !== chest.key) return;
  w.chests.splice(w.chests.indexOf(chest), 1);
  // A second visitor cannot finish a withdrawal once the cart has departed.
  for (const visitor of w.players)
    if (visitor.openChest === key) closeChest(visitor);
  return chest;
}

// Keep stable slot indices for simultaneous clients. Transfer only what fits
// and never reconstruct an equipment instance from its base catalog ID.
export function transfer(
  from: (ChestSlot | null)[],
  i: number,
  to: (ChestSlot | null)[],
  limit: number,
  dest: number,
  qty: number,
  newSlots = limit,
) {
  const stack = from[i];
  if (!stack || isSpecial(stack) || qty > stack.amount) return false;
  let left = qty || stack.amount;
  const before = left;
  const put = (j: number) => {
    const target = to[j];
    if (!target && !newSlots) return;
    if (target && (target.id !== stack.id || !isMaterial(stack.id))) return;
    const n = Math.min(left, maxStack(stack.id) - (target?.amount ?? 0));
    if (n <= 0) return;
    if (target) target.amount += n;
    else {
      to[j] = { ...stack, amount: n };
      newSlots--;
    }
    stack.amount -= n;
    left -= n;
  };
  if (dest !== -1) put(dest);
  else {
    for (let j = 0; j < limit && left; j++) if (to[j]) put(j);
    for (let j = 0; j < limit && left; j++) if (!to[j]) put(j);
  }
  if (!stack.amount) from[i] = null;
  return left < before;
}
function take(
  w: World,
  p: Player,
  chest: Chest,
  i: number,
  dest: number,
  quantity: number,
) {
  const item = chest.slots[i];
  if (!item || quantity > item.amount) return false;
  if (isSpecial(item)) {
    const n = quantity || item.amount;
    if (item.id === "recipe") {
      if (!claimSpecial(p, item)) return false;
      chest.slots[i] = null;
    } else {
      claimSpecial(p, { ...item, amount: n });
      item.amount -= n;
      if (!item.amount) chest.slots[i] = null;
    }
    return true;
  }
  if (!transfer(chest.slots, i, p.bag, capacity(p), dest, quantity, space(p)))
    return false;
  if (isMaterial(item.id)) gatheringQuests(w, p);
  return true;
}
const commands = new Set([
  "takeLoot",
  "putLoot",
  "moveLoot",
  "takeAllLoot",
  "closeLoot",
]);
export function chestCommand(w: World, p: Player, c: Command) {
  if (!commands.has(c.op)) return false;
  const { key, i = -1, x = -1, y = 0 } = c;
  if (c.op === "closeLoot") {
    if (!key || p.openChest === key) closeChest(p);
    return true;
  }
  const chest = activeChest(w, p);
  if (!chest || chest.key !== key) return true;
  if (c.op === "takeAllLoot") {
    for (let j = 0; j < chest.slots.length; j++) take(w, p, chest, j, -1, 0);
    if (chest.slots.some(Boolean))
      note(w, p, "Some items remain · Check pack space and known patterns");
    return true;
  }
  if (
    !Number.isSafeInteger(i) ||
    i < 0 ||
    !Number.isSafeInteger(x) ||
    x < -1 ||
    !validAmount((c.op === "putLoot" ? p.bag : chest.slots)[i]?.id ?? "", y) ||
    y < 0
  )
    return true;
  if (c.op === "takeLoot") {
    if (i >= chest.slots.length || x >= capacity(p)) return true;
    if (chest.slots[i] && !take(w, p, chest, i, x, y))
      note(
        w,
        p,
        chest.slots[i]?.id === "recipe"
          ? "Pattern already known"
          : "Check pack space and stack size",
      );
  } else if (c.op === "putLoot") {
    if (i >= p.bag.length || x >= chest.slots.length) return true;
    const stack = p.bag[i];
    if (!stack) return true;
    if (
      wagonItem(stack.id) ||
      (stack.id === "bow" && !stack.gear)
    ) {
      note(w, p, "Keep this protected item in your pack");
      return true;
    }
    if (!transfer(p.bag, i, chest.slots, chest.slots.length, x, y))
      note(w, p, "Choose a matching or empty chest slot");
  } else {
    const slots = chest.slots,
      item = slots[i];
    if (!item || x < 0 || x >= slots.length || i === x || y > item.amount)
      return true;
    if (
      !isSpecial(item) &&
      ((slots[x]?.id === item.id && isMaterial(item.id)) ||
        (y > 0 && y < item.amount))
    ) {
      transfer(slots, i, slots, chest.slots.length, x, y);
    } else if (!y || y === item.amount) [slots[i], slots[x]] = [slots[x], item];
  }
  return true;
}

export function validSpecial(s: LootSpecial) {
  if (
    !s ||
    typeof s !== "object" ||
    !isSpecial(s) ||
    !Number.isSafeInteger(s.amount) ||
    s.amount <= 0 ||
    "gear" in s ||
    "tool" in s
  )
    return false;
  if (s.id === "gold") return s.amount <= 1000;
  if (s.id === "gem") return gems.includes(s.gem) && s.amount <= 20;
  return (
    s.amount === 1 &&
    ["mail", "gauntlets", "greaves", "sabatons"].includes(s.recipe)
  );
}
export function validChestSlots(
  chest: Chest,
  validInstance: (id: string, g: unknown, tool?: Condition) => boolean,
) {
  return (
    Array.isArray(chest.slots) &&
    chest.slots.length === chestSize &&
    validSlots(chest.slots, validInstance)
  );
}
export function validSlots(
  slots: (ChestSlot | null)[],
  validInstance: (id: string, g: unknown, tool?: Condition) => boolean,
) {
  return slots.every((s) => {
    if (s === null) return true;
    if (!s || !validAmount(s.id,s.amount) || s.amount <= 0) return false;
    if (isSpecial(s)) return validSpecial(s);
    if (isMaterial(s.id))
      return !s.gear && !s.tool && s.amount <= maxStack(s.id);
    if (!Object.hasOwn(catalog, s.id) || s.amount !== 1) return false;
    if (isTool(s.id)) {
      if (!validCondition(s.id, s.tool, !!s.gear)) return false;
    } else if (s.tool) return false;
    return !s.gear || validInstance(s.id, s.gear, s.tool);
  });
}
