import { wagonItem } from "./inventory.ts";
import { emit } from "./feedback.ts";
import {
  chestSize,
  claimSpecial,
  isSpecial,
  validSpecial,
  type Chest,
  type LootSpecial,
} from "./chests.ts";
import { stock, stockItemKey } from "./armory.ts";
import {
  addStack,
  capacity,
  emptyStock,
  firstFree,
  isMaterial, validAmount,
  materials,
  maxStack,
  recordDelivery,
  roomFor,
  space,
  subtract,
  type Material,
  type Stack,
} from "./inventory.ts";
import {
  dist,
  interactionReach,
  note,
  type Player,
  type World,
  type Command,
  type Site,
  type Point,
} from "./world.ts";

export type Stored = {
  id: string;
  amount: number;
  stockKey?: string;
  special?: LootSpecial;
};

// Keep all twelve positions intact. Normal stacks join the town's usable
// totals, while valuables stay in their slots until claimed in person.
export function installChest(p: Player, chest: Chest, at: Point) {
  const uid = p.nextSite++;
  p.buildings.push({
    kind: "crate",
    level: 1,
    uid,
    x: at.x,
    y: at.y,
    hauled: true,
    chestKey: chest.key,
  });
  p.bins[uid + "--1"] = chest.slots.map((item): Stored | null => {
    if (!item) return null;
    if (isSpecial(item))
      return { id: item.id, amount: item.amount, special: item };
    if (isMaterial(item.id)) {
      p.storage[item.id] += item.amount;
      return { id: item.id, amount: item.amount };
    }
    return stashEquipment(p, item);
  });
}

export function recoverItems(p: Player, slots?: (Stack | null)[]) {
  for (const s of slots ?? []) {
    if (!s) continue;
    if (!isMaterial(s.id)) stashEquipment(p, s);
    else if (wagonItem(s.id)) p.pending[s.id] += s.amount;
    else p.storage[s.id] += s.amount;
  }
}
function stashEquipment(p: Player, item: Stack): Stored {
  if (item.gear) item.gear.locked = false;
  else
    Object.assign(item, {
      stockLocked: false,
      stockUid: "k-" + p.id + "-" + p.armorySerial++,
    });
  p.gearChest.push(item);
  return { id: item.id, amount: 1, stockKey: stockItemKey(item) };
}
export type Container = {
  id: string;
  uid: number;
  label: string;
  capacity: number;
  slots: (Stored | null)[];
};
type Kind = Material | "gear";
export const storedKey = (p: Player, i: number) =>
  p.gearChest[i] ? stockItemKey(p.gearChest[i]!) : "";

// Place -1 is the building itself. The rest are its furniture.
function binAt(b: Site, i: number) {
  if (i < 0)
    return b.kind !== "crate"
      ? undefined
      : b.hauled
        ? { name: "Treasure chest", capacity: chestSize }
        : { name: "Outdoor crate", capacity: 10 };
  const { index } = b.placed![i];
  if (b.kind === "tent" && index === 1) return { name: "Tent pouch", capacity: 6 };
  if (b.kind === "house" && index === 2) return { name: "Cottage chest", capacity: 10 };
  if (b.kind === "storehouse")
    return index === 0
      ? { name: "Shelf", capacity: 8 + 8 * b.level }
      : { name: "Storage rack", capacity: (8 + 8 * b.level) * 2 };
}
function layout(p: Player) {
  const result: Container[] = [];
  for (const b of p.buildings) {
    const uid = b.uid;
    if (!uid) continue;
    for (let i = -1; i < (b.placed?.length ?? 0); i++) {
      const bin = binAt(b, i);
      if (!bin) continue;
      const id = uid + "-" + i;
      result.push({
        id,
        uid,
        label:
          bin.name +
          " #" +
          uid +
          (i > 0 && b.kind !== "tent" ? " · " + (i + 1) : ""),
        capacity: bin.capacity,
        slots: p.bins[id] ?? Array(bin.capacity).fill(null),
      });
    }
  }
  return result;
}
export function containers(p: Player): Container[] {
  const all = layout(p);
  const slots: Stored[] = [];
  for (const id of materials)
    if (p.pending?.[id]) slots.push({ id, amount: p.pending[id] });
  const protectedGear = p.bins?.overflow ?? [];
  if (slots.length || protectedGear.length)
    all.push({
      id: "overflow",
      uid: 0,
      label: "Awaiting space",
      capacity: 0,
      slots: [...slots, ...protectedGear],
    });
  return all;
}
export function currentContainer(p: Player) {
  if (!p.campaign || !p.openStorage || p.dead) return;
  const c = layout(p).find((c) => c.id === p.openStorage);
  if (!c) return;
  const b = p.buildings.find((b) => b.uid === c.uid)!;
  const outside = b.kind === "crate";
  if (
    outside
      ? p.zone !== p.name
      : p.zone !== p.name + "/" + b.kind || p.roomId !== c.uid
  )
    return;
  const pos = outside ? b : b.placed?.[Number(c.id.split("-")[1])];
  if (pos && dist(p, pos) <= interactionReach) return c;
}
export function openContainer(w: World, p: Player, uid: number, index: number) {
  p.openStorage = uid + "-" + index;
  const c = currentContainer(p);
  if (!c) {
    p.openStorage = "";
    return note(w, p, "Move closer to your container");
  }
  const hauled =
    index === -1 && p.buildings.find((b) => b.uid === uid && b.hauled);
  if (hauled)
    emit(w, {
      type: "latch",
      player: p.id,
      zone: p.zone,
      x: hauled.x,
      y: hauled.y,
    });
  p.interaction = "storage";
  p.interacted++;
}
export function containerRoom(c: Container, k: Kind) {
  if (!c.capacity) return 0;
  return c.slots.reduce(
    (n, s) =>
      n +
      (!s
        ? k === "gear"
          ? 1
          : maxStack(k)
        : k !== "gear" && s.id === k && !s.stockKey
          ? maxStack(k) - s.amount
          : 0),
    0,
  );
}
function put(c: Container, k: Material, n: number, index = -1) {
  const add = (i: number) => {
    const s = c.slots[i];
    if (!n || (s && (s.stockKey || s.id !== k))) return;
    const count = Math.min(n, maxStack(k) - (s?.amount ?? 0));
    c.slots[i] = { id: k, amount: (s?.amount ?? 0) + count };
    n -= count;
  };
  if (index >= 0) add(index);
  else {
    for (let i = 0; i < c.capacity && n; i++) if (c.slots[i]) add(i);
    for (let i = 0; i < c.capacity && n; i++) if (!c.slots[i]) add(i);
  }
  return n;
}
const unmatched = new Map<string, string>();
const uncounted = {} as Record<Material, number>;
// On most ticks every total already matches its shelves. Confirm that in one
// pass, without the copies and labels that moving something needs. Goods that
// still wait for space stay put while every place they could go is full.
function settled(p: Player) {
  let waiting = false;
  for (const k of materials) {
    if (p.pending[k]) waiting = true;
    uncounted[k] = p.storage[k];
  }
  unmatched.clear();
  for (const item of p.gearChest) unmatched.set(stockItemKey(item), item.id);
  for (const item of p.armory) unmatched.set(stockItemKey(item), item.id);
  const ids = Object.keys(p.bins);
  let found = 0;
  for (const b of p.buildings) {
    if (!b.uid) continue;
    for (let i = -1; i < (b.placed?.length ?? 0); i++) {
      const bin = binAt(b, i);
      if (!bin) continue;
      const id = b.uid + "-" + i;
      const slots = p.bins[id];
      if (ids[found++] !== id || slots.length !== bin.capacity) return false;
      for (const s of slots) {
        if (!s || s.special) {
          if (waiting) return false;
          continue;
        }
        if (s.stockKey) {
          if (unmatched.get(s.stockKey) !== s.id) return false;
          unmatched.delete(s.stockKey);
        } else {
          if (!isMaterial(s.id) || !(uncounted[s.id] > 0) || s.amount > uncounted[s.id])
            return false;
          if (p.pending[s.id] && s.amount !== maxStack(s.id)) return false;
          uncounted[s.id] -= s.amount;
        }
      }
    }
  }
  return found === ids.length && !unmatched.size && materials.every((k) => uncounted[k] === 0);
}
// Town systems debit the shared material totals. Retain the location of every
// unchanged stack and allocate only newly produced goods, refunds and rewards.
// Equipment is referenced by stock key so its stats have one authoritative copy.
export function syncStorage(p: Player, preferred = "") {
  if (!p.campaign) return;
  if (settled(p)) {
    if (p.openStorage && !currentContainer(p)) p.openStorage = "";
    return;
  }
  const all = layout(p),
    remaining = { ...p.storage };
  const gear = new Map(stock(p).map(({ key, item }) => [key, item.id]));
  const bins: Player["bins"] = {};
  for (const c of all) {
    const old = c.slots;
    if (old.length !== c.capacity)
      c.slots = Array.from({ length: c.capacity }, (_, i) => old[i] ?? null);
    bins[c.id] = c.slots;
    c.slots.forEach((s, i) => {
      if (!s || s.special) return;
      if (s.stockKey) {
        if (gear.get(s.stockKey) === s.id) gear.delete(s.stockKey);
        else c.slots[i] = null;
      } else if (isMaterial(s.id) && remaining[s.id] > 0) {
        s.amount = Math.min(s.amount, remaining[s.id]);
        remaining[s.id] -= s.amount;
      } else c.slots[i] = null;
    });
  }
  if (preferred)
    all.sort((a, b) => Number(b.id === preferred) - Number(a.id === preferred));
  for (const [stockKey, id] of gear) {
    const c = all.find((c) => c.slots.includes(null));
    const slot = { id, stockKey, amount: 1 };
    if (c) c.slots[c.slots.indexOf(null)] = slot;
    else (bins.overflow ??= []).push(slot);
  }
  p.bins = bins;
  for (const k of materials) {
    let n = remaining[k] + p.pending[k];
    if (!n) continue;

    for (const c of all) {
      n = put(c, k, n);
      if (!n) break;
    }
    p.storage[k] += p.pending[k] - n;
    p.pending[k] = n;
  }
  if (p.openStorage && !currentContainer(p)) p.openStorage = "";
}
export function storageRoom(p: Player, k: Kind) {
  if (!p.campaign) return Infinity;
  syncStorage(p);
  return layout(p).reduce((n, c) => n + containerRoom(c, k), 0);
}
// Food waiting for space is still food. Losing the storehouse costs shelves,
// so residents can eat and carry rescue meals from what was inside.
export const homeMeals = (p: Player) =>
  p.storage.food + (p.pending?.food ?? 0);
export function takeMeal(p: Player) {
  if (p.storage.food > 0) p.storage.food--;
  else if (p.pending?.food > 0) p.pending.food--;
  else return false;
  return true;
}
export function storageSite(p: Player, k: Material): Site | undefined {
  if (!p.campaign)
    return (
      p.buildings.find((b) => b.kind === "crate") ??
      p.buildings.find((b) => b.kind === "tent" || b.kind === "house") ??
      p.buildings[0]
    );
  syncStorage(p);
  const c = layout(p).find((c) => containerRoom(c, k) > 0);
  return c && p.buildings.find((b) => b.uid === c.uid);
}
export function restoreStorage(p: Player) {
  p.campaign ??= false;
  p.townXP ??= 0;
  p.bins ??= {};
  p.openStorage ??= "";
  p.pending ??= emptyStock();
  for (const k of materials) {
    p.pending[k] ??= 0;
    p.storage[k] ??= 0;
  }
  if (
    typeof p.campaign !== "boolean" ||
    typeof p.openStorage !== "string" ||
    !materials.every((k) =>
      [p.pending[k], p.storage[k]].every(
        (n) => validAmount(k,n) && n >= 0,
      ),
    )
  )
    throw Error("Invalid stored supplies");
  if (p.campaign) {
    for (const b of p.buildings)
      if (!Number.isSafeInteger(b.level) || b.level < 1 || b.level > 3)
        throw Error("Invalid building level");
    for (const [id, slots] of Object.entries(p.bins)) {
      if (
        !Array.isArray(slots) ||
        !slots.every(
          (s) =>
            s === null ||
            (s &&
              typeof s.id === "string" &&
              validAmount(s.id,s.amount) &&
              s.amount > 0 &&
              (s.special
                ? !s.stockKey &&
                  validSpecial(s.special) &&
                  s.special.id === s.id &&
                  s.special.amount === s.amount &&
                  p.buildings.some((b) => b.hauled && b.uid + "--1" === id) &&
                  slots.length === chestSize
                : s.amount <= (isMaterial(s.id) ? maxStack(s.id) : 1) &&
                  (!s.stockKey || s.amount === 1))),
        )
      )
        throw Error("Invalid storage slot");
    }
  }
  syncStorage(p);
}
function depositSlot(p: Player, c: Container, i: number, x: number, y: number) {
  const s = p.bag[i];
  if (!s || !isMaterial(s.id) || wagonItem(s.id) || y > s.amount) return 0;
  const n = y || s.amount;
  const count = n - put(c, s.id, n, x);
  if (count) {
    if (s.id === "arrow") recordDelivery(p, count);
    p.storage[s.id] += count;
    subtract(p, i, count);
  }
  return count;
}
function remove(c: Container, i: number, n: number) {
  const s = c.slots[i]!;
  s.amount -= n;
  if (!s.amount) c.slots[i] = null;
}
export function storageCommand(
  w: World,
  p: Player,
  { op, key = "", i = -1, x = -1, y = 0 }: Command,
) {
  if (
    !p.campaign ||
    ![
      "claimSpecial",
      "moveStored",
      "bankGold",
      "store",
      "take",
      "stashItem",
      "takeItem",
      "deliverArrows",
      "takeArrows",
      "quickStack",
      "storeAll",
    ].includes(op)
  )
    return false;
  const c = currentContainer(p);
  const fail = (msg = "Check the selected slot") => {
    note(w, p, msg);
    return true;
  };
  if (!c) return fail("Visit a pouch, crate, chest or shelf");
  if (
    !Number.isSafeInteger(x) ||
    x < -1 ||
    !validAmount(op === "take" || op === "store" ? key : "", y) ||
    y < 0 ||
    y > 20
  )
    return fail();
  switch (op) {
    case "claimSpecial": {
      const entry = c.slots[i];
      if (!entry?.special || (key && key !== entry.id)) return fail();
      if (!claimSpecial(p, entry.special)) return fail("Pattern already known");
      c.slots[i] = null;
      return true;
    }
    case "moveStored": {
      const source = c.slots[i],
        dest = c.slots[x];
      if (
        !source ||
        x < 0 ||
        x >= c.capacity ||
        i === x ||
        key !== (source.stockKey ?? source.id)
      )
        return fail();
      if (
        dest &&
        isMaterial(source.id) &&
        !dest.stockKey &&
        !source.stockKey &&
        dest.id === source.id
      ) {
        const amount = Math.min(
          isMaterial(dest.id) ? maxStack(dest.id) - dest.amount : 0,
          source.amount,
        );
        dest.amount += amount;
        remove(c, i, amount);
      } else {
        c.slots[x] = source;
        c.slots[i] = dest;
      }
      break;
    }
    case "bankGold": {
      if (!p.buildings.some((b) => b.uid === c.uid && b.kind === "house"))
        return fail("Visit a cottage chest");
      if (p.savings) {
        p.gold += p.savings;
        p.savings = 0;
        note(w, p, "Withdrew 10 gold");
      } else if (p.gold >= 10) {
        p.gold -= 10;
        p.savings = 10;
        note(w, p, "Stored 10 gold safely");
      } else return fail("Need 10 gold");
      break;
    }
    case "quickStack": {
      let moved = 0;
      for (const [slot, target] of c.slots.entries()) {
        if (
          !target ||
          target.stockKey ||
          target.special ||
          !isMaterial(target.id)
        )
          continue;
        const limit = maxStack(target.id);
        for (let j = 0; j < p.bag.length && c.slots[slot]!.amount < limit; j++)
          if (p.bag[j]?.id === target.id)
            moved += depositSlot(p, c, j, slot, 0);
      }
      return fail(
        moved ? "Stacked " + moved + " supplies" : "No matching partial stacks",
      );
    }
    case "storeAll": {
      for (let j = 0; j < p.bag.length; j++) depositSlot(p, c, j, -1, 0);
      return fail(
        p.bag.some((s) => s && isMaterial(s.id))
          ? "Container full · extras kept in pack"
          : "Supplies stored",
      );
    }
    case "store": {
      if (x >= c.capacity || p.bag[i]?.id !== key || !isMaterial(key))
        return fail();
      const n = depositSlot(p, c, i, x, y);
      if (!n) return fail("Choose a matching stack or empty slot");
      break;
    }
    case "take": {
      const s = c.slots[i];
      if (
        !s ||
        s.id !== key ||
        s.stockKey ||
        !isMaterial(key) ||
        x >= capacity(p)
      )
        return fail();
      const held = p.bag[x];
      if (x >= 0 && !held && !space(p)) return fail("Pack full");
      if (held && held.id !== key) return fail();
      const n = Math.min(
        s.amount,
        x < 0 ? roomFor(p, key) : maxStack(key) - (held?.amount ?? 0),
        y || 20,
      );
      if (!n || y > n) return fail("Check stack size and pack space");
      remove(c, i, n);
      p.storage[key] -= n;
      if (x === -1) addStack(p, key, n);
      else p.bag[x] = { id: key, amount: (held?.amount ?? 0) + n };
      break;
    }
    case "stashItem": {
      const item = p.bag[i];
      const dest = x < 0 ? c.slots.indexOf(null) : x;
      if (
        !item ||
        item.id !== key ||
        isMaterial(item.id) ||
        dest < 0 ||
        dest >= c.capacity ||
        c.slots[dest]
      )
        return fail("Choose an empty storage slot");
      c.slots[dest] = stashEquipment(p, item);
      p.bag[i] = null;
      break;
    }
    case "takeItem": {
      if (!key || c.slots[i]?.stockKey !== key || !space(p))
        return fail("Check the item and pack space");
      const j = p.gearChest.findIndex((s) => stockItemKey(s) === key);
      const dest = x < 0 ? firstFree(p) : x;
      if (j < 0 || dest >= capacity(p) || p.bag[dest]) return fail();
      const item = p.gearChest.splice(j, 1)[0];
      const copy: Stack = {
        id: item.id,
        amount: 1,
        ...(item.tool ? { tool: item.tool } : {}),
        ...(item.gear ? { gear: item.gear } : {}),
      };
      if (copy.gear) copy.gear.locked = false;
      p.bag[dest] = copy;
      c.slots[i] = null;
      break;
    }
    case "deliverArrows":
      if (p.arrow < 10 || containerRoom(c, "arrow") < 10)
        return fail("Need 10 arrows and space here");
      put(c, "arrow", 10);
      p.arrow -= 10;
      p.arrows += 10;
      recordDelivery(p, 10);
      break;
    case "takeArrows": {
      let left = Math.min(10, roomFor(p, "arrow"));
      c.slots.forEach((s, j) => {
        if (left && s?.id === "arrow") {
          const n = Math.min(left, s.amount);
          remove(c, j, n);
          left -= n;
          p.arrows -= n;
          p.arrow += n;
        }
      });
      break;
    }
  }
  return true;
}
