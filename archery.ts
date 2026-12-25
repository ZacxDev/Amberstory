import {
  equippedMelee,
  issuedWeapon,
  weaponDamage,
  type Throwable,
} from "./weapons.ts";
import { rates } from "./clock.ts";
import {
  dist,
  interactionReach,
  note,
  type Point,
  type Player,
  type World,
} from "./world.ts";
import { direction } from "./movement.ts";
import { bonuses, randomLoot } from "./gear.ts";
import { emit } from "./feedback.ts";
import { subtract } from "./inventory.ts";
import { wearTool } from "./tools.ts";
import { skillStep } from "./progression.ts";
import { weapons } from "./kit-weapons.ts";
import { onLand } from "./terrain.ts";
import type { Thrown } from "./thrown.ts";
export { recoverThrow, validThrows, type Thrown } from "./thrown.ts";

function archer(p: Player) {
  if (p.controlledCharacterId != null)
    return p.residents.find((r) => r.id === p.controlledCharacterId);
}
export const hasBow = (p: Player) =>
  p.equipped.ranged === "bow" || !!issuedWeapon(p, "bow");
export const ammo = (p: Player) => p.arrow + (archer(p)?.quiver ?? 0);
export const bowRange = 320;
export const ranges = { bow: bowRange, spear: 245, branch: 175, pebble: 215 };

export function improvisedMelee(p: Player) {
  return p.readyMelee && p[p.readyMelee] > 0 ? p.readyMelee : undefined;
}
export function rangedWeapon(p: Player) {
  const key = p.readyThrow;
  if (key === "spear" && equippedMelee(p, "spear") === "spear") return key;
  if (key && key !== "spear" && p[key] > 0) return key;
  if (hasBow(p)) return "bow";
}
export function rangedRange(p: Player) {
  const id = rangedWeapon(p);
  return id ? ranges[id] : 0;
}
export function canShoot(p: Player) {
  const id = rangedWeapon(p);
  return p.weaponMode !== "melee" && !!id && (id !== "bow" || ammo(p) > 0);
}

// Readiness references a physical item. A toggle never clones a tool or
// consumes a stack, and spending the last unit elsewhere invalidates it.
export function readyWeapon(w: World, p: Player, key: string) {
  if (key === "melee") {
    p.weaponMode = "melee";
    return;
  }
  if (key === "branchMelee" || key === "pebbleMelee") {
    const id = key === "branchMelee" ? "branch" : "pebble";
    if (!p[id]) return note(w, p, "Carry one first");
    p.readyMelee = id;
    p.weaponMode = "melee";
    return;
  }
  if (key === "bow" && hasBow(p)) p.readyThrow = null;
  else if (key === "spear" && equippedMelee(p, "spear") === "spear")
    p.readyThrow = key;
  else if ((key === "branch" || key === "pebble") && p[key]) p.readyThrow = key;
  else return note(w, p, "Equip a ranged weapon first");
  p.weaponMode = "ranged";
  if (key === "bow" && !ammo(p)) note(w, p, "No arrows");
}
export function toggleWeapon(w: World, p: Player) {
  const id = rangedWeapon(p);
  if (p.weaponMode === "ranged") {
    if (
      !equippedMelee(p) &&
      !improvisedMelee(p) &&
      (id === "branch" || id === "pebble")
    )
      p.readyMelee = id;
    return readyWeapon(w, p, "melee");
  }
  const fallback = improvisedMelee(p) ?? equippedMelee(p);
  return readyWeapon(
    w,
    p,
    id ?? (fallback === "spear" ? "spear" : (improvisedMelee(p) ?? "")),
  );
}

type Target = Point & {
  kind: string;
  fleeUntil?: number;
  target?: unknown;
  moving?: boolean;
};
function training(p: Player, id: Throwable | "bow") {
  return Math.min(
    20,
    Math.floor(p.skills[id === "bow" ? "archery" : "throwing"] / skillStep),
  );
}
export function accuracy(
  p: Player,
  m: Point & { fleeUntil?: number; target?: unknown; moving?: boolean },
  moving = false,
) {
  const id = rangedWeapon(p);
  if (!id || dist(p, m) > ranges[id]) return 0;
  const level = training(p, id);
  const running =
    moving ||
    m.moving ||
    (m.fleeUntil ?? 0) > 0 ||
    (typeof m.target === "number" && m.target >= 0);
  const far = Math.max(0, dist(p, m) / ranges[id] - 0.35);
  const penalty = (far * 40 + (running ? 16 : 0)) * (1 - level * 0.035);
  return Math.max(
    5,
    Math.round(Math.min(98, (id === "bow" ? 95 : 81) + level * 2) - penalty),
  );
}

// A separate deterministic stream keeps misses from changing loot rolls.
function roll(w: World, p: Player) {
  const seed = p.aimSeed || w.terrain.seed ^ Math.imul(p.id + 1, 0x9e3779b1);
  p.aimSeed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return p.aimSeed / 4294967296;
}

export function improvisedHit(w: World, p: Player, m: Point) {
  const id = improvisedMelee(p);
  if (!id || p.dead || p.cool > w.t || dist(p, m) > interactionReach) return 0;
  p.harvest = -1;
  p.action = id;
  p.motion.dir = direction(m.x - p.x, m.y - p.y);
  p.anim = p.meleeUntil = w.t + 6;
  p.cool = w.t + Math.round(10 * rates(p).recovery);
  p.skills.combat++;
  p.xp++;
  return Math.max(1, Math.round((id === "branch" ? 3 : 4) * rates(p).damage));
}

function release(w: World, p: Player, id: Throwable, to: Point) {
  const drop: Thrown = {
    kind: id,
    id: w.nextDrop++,
    owner: p.id,
    zone: p.zone,
    from: { x: p.x, y: p.y },
    at: w.t,
    x: to.x,
    y: to.y,
  };
  if (id === "spear") {
    const item = issuedWeapon(p, "spear");
    if (item) {
      const r = archer(p)!;
      const slot = r.kit.weapon === item ? "weapon" : "backup";
      item.hp--;
      drop.issued = item;
      drop.resident = r.id;
      drop.slot = slot;
      delete r.kit[slot];
    } else {
      wearTool(w, p, "spear");
      drop.resident = p.controlledCharacterId;
      if (p.issued?.spear === "weapon") {
        drop.slot = "weapon";
        drop.stockUid = p.issueKeys?.spear;
      }
      drop.tool = p.toolCondition.spear;
      drop.gear = p.wornGear.spear;
      delete p.toolCondition.spear;
      delete p.wornGear.spear;
      delete p.equipped.spear;
      if (p.issued) delete p.issued.spear;
      if (p.issueKeys) delete p.issueKeys.spear;
    }
  } else {
    subtract(
      p,
      p.bag.findIndex((s) => s?.id === id),
      1,
    );
  }
  w.throws.push(drop);
  if (id === "spear" || !p[id]) {
    p.readyThrow = null;
    p.weaponMode = "melee";
    if (p.readyMelee === id) p.readyMelee = null;
  }
}

export function rangedHit(w: World, p: Player, m: Target) {
  const id = rangedWeapon(p);
  if (
    !id ||
    p.dead ||
    p.cool > w.t ||
    !canShoot(p) ||
    dist(p, m) > ranges[id] ||
    (p.weaponMode !== "ranged" && dist(p, m) <= interactionReach)
  )
    return 0;
  const stats = bonuses(p);
  const level = training(p, id);
  const chance = accuracy(p, m);
  const hit = roll(w, p) * 100 < chance;
  const to = hit
    ? { x: m.x, y: m.y }
    : onLand(m.x + (roll(w, p) < 0.5 ? -1 : 1) * 36, m.y + 26);
  let damage: number;
  if (id === "bow") {
    damage =
      weaponDamage(p, "bow", stats.damage) + (p.field.crafted.longbow ? 3 : 0);
    const bow = issuedWeapon(p, "bow");
    if (bow) bow.hp--;
    if (!stats.recover || randomLoot(p) * 100 >= stats.recover) {
      const r = archer(p);
      if (r?.quiver) r.quiver--;
      else p.arrow--;
    }
    emit(w, { type: "arrow", zone: p.zone, x: p.x, y: p.y, to });
  } else {
    const kit = issuedWeapon(p, "spear")?.id;
    const spear =
      kit === "woodenSpear" || kit === "ironSpear" ? weapons[kit].damage : 12;
    damage =
      (id === "spear" ? spear + 3 + stats.damage : id === "branch" ? 2 : 5) *
      (1 + level * 0.05);
    release(w, p, id, to);
  }
  p.harvest = -1;
  p.action = id === "bow" ? "bow" : "throw";
  p.motion.dir = direction(m.x - p.x, m.y - p.y);
  p.anim = w.t + 8;
  const speed = stats.attackSpeed + level * 2;
  p.cool =
    w.t +
    Math.max(
      8,
      Math.round(
        ((id === "spear" ? 1800 : id === "bow" ? 1400 : 1200) *
          rates(p).recovery) /
          (100 + speed),
      ),
    );
  if (!hit) {
    note(w, p, "Miss · " + chance + "% chance");
    return 0;
  }
  if (id === "bow") {
    p.weaponXP.bow++;
    p.skills.archery++;
  } else p.skills.throwing++;
  p.xp++;
  if (stats.crit && randomLoot(p) * 100 < stats.crit)
    damage *= 1.5 + stats.critDamage / 100;
  return Math.max(
    1,
    Math.round(
      damage *
        (1 + stats.rangedDamage / 100) *
        rates(p).damage *
        (["wolf", "boar"].includes(m.kind) ? 1 + stats.beastDamage / 100 : 1),
    ),
  );
}
