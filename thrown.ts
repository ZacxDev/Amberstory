import {
  dist,
  interactionReach,
  note,
  type World,
  type Player,
  type Point,
} from "./world.ts";
import { addStack, firstFree, roomFor } from "./inventory.ts";
import { validCondition } from "./tools.ts";
import { kitRecipes, stockItemKey, type ArmoryItem } from "./armory.ts";
import { validGear, type Gear } from "./gear.ts";
import type { Condition } from "./equipment.ts";
import { strongest, usableSpear } from "./throw-choice.ts";
import type { Throwable } from "./weapons.ts";

export type Thrown = Point & {
  kind: Throwable;
  id: number;
  zone: string;
  owner: number;
  from: Point;
  at: number;
  quarry?: { group: "prey" | "boar" | "wild"; index: number };
  gear?: Gear;
  tool?: Condition;
  issued?: ArmoryItem;
  resident?: number;
  stockUid?: string;
  slot?: "weapon" | "backup";
};

// Keep the landing coordinates as a fallback when the animal falls or leaves.
export function followSpears(w: World) {
  for (const d of w.throws) {
    if (!d.quarry) continue;
    const { group, index } = d.quarry;
    const a =
      group === "wild"
        ? w.habitats.game[d.zone + "-" + index]
        : group === "prey"
          ? w.prey[index]
          : w.boars[index];
    if (!a || !a.hp || ("zone" in a && a.zone !== d.zone)) {
      delete d.quarry;
      d.from = { x: d.x, y: d.y };
      continue;
    }
    d.x = a.x;
    d.y = a.y;
  }
}

export function isPreferredThrow(p: Player, d: Thrown) {
  return (
    d.owner === p.id &&
    d.resident === p.controlledCharacterId &&
    p.preferredDrop === d.id
  );
}
export function recoveryLabel(d: Thrown) {
  const name =
    d.gear?.name ??
    (d.issued?.id === "woodenSpear"
      ? "wooden spear"
      : d.issued?.id === "ironSpear"
        ? "iron spear"
        : d.kind === "branch"
          ? "stick"
          : d.kind);
  return "Recover " + name;
}
export function nearestRecovery(w: World, p: Player, reach = interactionReach) {
  let best: Thrown | undefined;
  for (const drop of w.throws) {
    if (
      drop.owner !== p.id ||
      drop.zone !== p.zone ||
      w.t < drop.at + 6 ||
      drop.resident !== p.controlledCharacterId ||
      dist(drop, p) > reach
    )
      continue;
    if (
      !best ||
      (isPreferredThrow(p, drop) && !isPreferredThrow(p, best)) ||
      (!isPreferredThrow(p, best) && dist(drop, p) < dist(best, p))
    )
      best = drop;
  }
  return best;
}

// Keep the item itself in the world. The flight and the recovery marker
// reference the same entry, including through a disconnect mid-throw.
export function recoverThrow(w: World, p: Player, id: number) {
  const i = w.throws.findIndex((d) => d.id === id);
  const d = w.throws[i];
  if (
    !d ||
    d.owner !== p.id ||
    d.resident !== p.controlledCharacterId ||
    d.zone !== p.zone ||
    p.dead ||
    p.offline ||
    w.t < d.at + 6 ||
    dist(d, p) > interactionReach
  )
    return false;
  const preferred = isPreferredThrow(p, d);
  let message = recoveryLabel(d).replace("Recover ", "Recovered ");
  let stored = false;
  if (d.issued) {
    const r = p.residents.find((r) => r.id === d.resident);
    if (r && d.slot && !r.kit[d.slot] && r.id === p.controlledCharacterId) {
      r.kit[d.slot] = d.issued;
    } else {
      p.armory.push(d.issued);
      stored = true;
      message = "Spear returned to the armory";
    }
  } else if (
    d.kind === "spear" &&
    !p.equipped.spear &&
    d.slot !== "backup" &&
    (preferred || d.slot === "weapon") &&
    usableSpear(p, d.tool, d.gear)
  ) {
    p.equipped.spear = "spear";
    p.toolCondition.spear = d.tool;
    if (d.gear) p.wornGear.spear = d.gear;
    if (d.slot === "weapon") {
      (p.issued ??= {}).spear = "weapon";
      (p.issueKeys ??= {}).spear = d.stockUid;
    }
  } else if (d.kind === "spear" && d.slot) {
    const stock = {
      id: "spear",
      amount: 1,
      gear: d.gear,
      tool: d.tool,
      stockUid: d.stockUid ?? "k-" + p.id + "-" + p.armorySerial++,
    } as const;
    const resident = p.residents.find((r) => r.id === d.resident);
    if (d.slot === "backup" && resident && !resident.kit.backup)
      resident.kit.backup = stock;
    else {
      p.gearChest.push(stock);
      stored = true;
      message = "Spear returned to the armory";
    }
  } else {
    if (!roomFor(p, d.kind)) {
      note(w, p, "Pack full");
      return false;
    }
    if (d.kind === "spear")
      p.bag[firstFree(p)] = {
        id: "spear",
        amount: 1,
        gear: d.gear,
        tool: d.tool,
      };
    else addStack(p, d.kind, 1);
  }
  w.throws.splice(i, 1);
  if (preferred) {
    p.preferredDrop = 0;
    if (
      !stored &&
      (d.kind !== "spear" ||
        (d.issued ? d.issued.hp > 0 : usableSpear(p, d.tool, d.gear)))
    ) {
      p.readyThrow = d.kind;
      p.weaponMode = "ranged";
    }
  } else if (p.preferredDrop) {
    const next = strongest(p);
    if (next) {
      p.readyThrow = next;
      p.weaponMode = "ranged";
    }
  }
  note(w, p, message);
  return true;
}

export function validThrows(
  w: World,
  instance?: (id: string, g: unknown, tool?: Condition) => boolean,
) {
  if (!Array.isArray(w.throws)) return false;
  const ids = new Set(w.drops.map((d) => d.id));
  const issued = new Set<string>(),
    gear = new Set<string>();
  for (const p of w.players) {
    const validPreference = (id: number | undefined, resident?: number) =>
      !id ||
      w.throws.some(
        (d) => d && d.owner === p.id && d.resident === resident && d.id === id,
      );
    if (
      !validPreference(p.preferredDrop, p.controlledCharacterId) ||
      !validPreference(p.founder?.body?.preferredDrop) ||
      p.residents.some((r) => !validPreference(r.body?.preferredDrop, r.id))
    )
      return false;
    for (const item of [
      ...p.armory,
      ...p.gearChest,
      ...p.residents.flatMap((r) => Object.values(r.kit)),
    ]) {
      if (!item) continue;
      if ("uid" in item) issued.add(item.uid);
      else {
        issued.add(stockItemKey(item));
        if (item.gear) gear.add(item.gear.uid);
      }
    }
    for (const uid of Object.values(p.issueKeys ?? {}))
      if (uid) issued.add(uid);
    for (const s of p.bag) if (s?.gear) gear.add(s.gear.uid);
    for (const g of Object.values(p.wornGear)) if (g) gear.add(g.uid);
  }
  return (
    Array.isArray(w.throws) &&
    w.throws.every((d) => {
      if (
        !d ||
        !Number.isSafeInteger(d.id) ||
        d.id < 1 ||
        d.id >= w.nextDrop ||
        ids.has(d.id) ||
        !Number.isSafeInteger(d.at) ||
        d.at < 0 ||
        d.at > w.t ||
        !Number.isSafeInteger(d.owner) ||
        !w.players[d.owner] ||
        !d.from ||
        ![d.x, d.y, d.from.x, d.from.y].every(Number.isFinite) ||
        !d.zone ||
        typeof d.zone !== "string" ||
        (d.quarry !== undefined
          ? !d.quarry ||
            d.kind !== "spear" ||
            !Number.isSafeInteger(d.quarry.index) ||
            d.quarry.index < 0 ||
            !["wild", "prey", "boar"].includes(d.quarry.group)
          : dist(d, d.from) > 320)
      )
        return false;
      ids.add(d.id);
      if (d.issued !== undefined) {
        const item = d.issued;
        const p = w.players[d.owner];
        if (
          !item ||
          d.kind !== "spear" ||
          d.stockUid !== undefined ||
          d.gear ||
          d.tool ||
          typeof item.uid !== "string" ||
          (item.id !== "woodenSpear" && item.id !== "ironSpear") ||
          !Number.isSafeInteger(item.hp) ||
          item.hp < 0 ||
          item.hp > kitRecipes[item.id].hp ||
          item.locked !== false ||
          !Number.isSafeInteger(d.resident) ||
          (d.slot !== "weapon" && d.slot !== "backup") ||
          issued.has(item.uid)
        )
          return false;
        const n = Number(item.uid.split("-")[2]);
        if (
          !Number.isSafeInteger(n) ||
          n < 1 ||
          n >= p.armorySerial ||
          item.uid !== "k-" + p.id + "-" + n
        )
          return false;
        issued.add(item.uid);
        return true;
      }
      if (
        d.resident !== undefined &&
        (!Number.isSafeInteger(d.resident) || d.resident < 0)
      )
        return false;
      if (
        d.slot !== undefined &&
        ((d.slot !== "weapon" && d.slot !== "backup") || d.kind !== "spear")
      )
        return false;
      if (d.stockUid !== undefined) {
        if (!d.slot || typeof d.stockUid !== "string" || issued.has(d.stockUid))
          return false;
        const n = Number(d.stockUid.split("-")[2]);
        if (
          !Number.isSafeInteger(n) ||
          n < 1 ||
          n >= w.players[d.owner].armorySerial ||
          d.stockUid !== "k-" + d.owner + "-" + n
        )
          return false;
        issued.add(d.stockUid);
      }
      if (d.kind !== "spear")
        return (
          (d.kind === "branch" || d.kind === "pebble") && !d.gear && !d.tool
        );
      if (!validCondition("spear", d.tool, !!d.gear)) return false;
      if (d.gear === undefined) return true;
      if (!validGear(d.gear) || d.gear.id !== "spear" || gear.has(d.gear.uid))
        return false;
      gear.add(d.gear.uid);
      return !instance || instance("spear", d.gear, d.tool);
    })
  );
}
