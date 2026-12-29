import { spendEnergy,clearGuard } from "./tactics.ts";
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
import { bonuses, equipReason, randomLoot } from "./gear.ts";
import { emit } from "./feedback.ts";
import { subtract } from "./inventory.ts";
import { wearCondition } from "./axe-model.ts";
import { skillStep } from "./progression.ts";
import {
  chosenSpear,
  strongest,
  throwProfile,
  throwingLevel,
} from "./throw-choice.ts";
import { onLand } from "./terrain.ts";
import {looseArrow,type Thrown} from "./thrown.ts";
export { recoverThrow, validThrows, type Thrown } from "./thrown.ts";

function archer(p: Player) {
  if (p.controlledCharacterId != null)
    return p.residents.find((r) => r.id === p.controlledCharacterId);
}
export function hasBow(p:Player) {
  if(p.equipped.ranged==="bow"){
    const gear=p.wornGear.ranged;
    return !gear || (!gear.locked && gear.durability!==0 && !equipReason(p,gear));
  }
  const bow=issuedWeapon(p,"bow");
  return !!bow && !bow.locked;
}
export const ammo = (p: Player) => p.arrow + (archer(p)?.quiver ?? 0);
export const bowRange = 320;
export const ranges = { bow: bowRange, spear: 245, branch: 175, pebble: 215 };

export function improvisedMelee(p: Player) {
  return p.readyMelee && p[p.readyMelee] > 0 ? p.readyMelee : undefined;
}
export function rangedWeapon(p: Player) {
  const key = p.readyThrow;
  if (key === "spear" && chosenSpear(p)) return key;
  if (key && key !== "spear" && p[key] > 0) return key;
  if(p.preferredDrop) {
    // A queued spare can be stored, locked or spent before the next press.
    const next=strongest(p);
    if(next)return next;
    if(!p.preferBow || !ammo(p))return;
  }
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
  if (key === "auto") {
    p.weaponMode = "auto";
    return;
  }
  if (key === "melee") {
    p.preferredDrop = 0;
    p.weaponMode = "melee";
    return;
  }
  if (key === "branchMelee" || key === "pebbleMelee") {
    const id = key === "branchMelee" ? "branch" : "pebble";
    if (!p[id]) return note(w, p, "Carry one first");
    p.readyMelee = id;
    p.preferredDrop = 0;
    p.weaponMode = "melee";
    return;
  }
  if (key === "bow" && hasBow(p)) {
    p.readyThrow = null;
    p.preferBow = true;
  } else if (key === "spear" && chosenSpear(p, false)) p.readyThrow = key;
  else if ((key === "branch" || key === "pebble") && p[key]) p.readyThrow = key;
  else return note(w, p, "Equip a ranged weapon first");
  p.preferredDrop = 0;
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
  if(!id && p.preferredDrop && hasBow(p)&&ammo(p))return readyWeapon(w,p,"bow");
  return readyWeapon(
    w,
    p,
    id ??
      (fallback === "spear" && chosenSpear(p,false)
        ? "spear"
        : (improvisedMelee(p) ?? strongest(p) ?? "")),
  );
}

type Target = Point & {
  kind: string;
  fleeUntil?: number;
  target?: unknown;
  moving?: boolean;
};
function training(p: Player, id: Throwable | "bow") {
  return id === "bow"
    ? Math.min(20, Math.floor(p.skills.archery / skillStep))
    : throwingLevel(p);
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
  if(!spendEnergy(p,w.t,7,.03))return 0;
  clearGuard(p);
  p.action = id;
  p.motion.dir = direction(m.x - p.x, m.y - p.y);
  p.anim = p.meleeUntil = w.t + 6;
  p.cool = w.t + Math.round(10 * rates(p).recovery);
  p.skills.combat++;
  p.xp++;
  return Math.max(1, Math.round((id === "branch" ? 3 : 4) * rates(p).damage));
}

function release(
  w: World,
  p: Player,
  profile: ReturnType<typeof throwProfile>,
  to: Point,
) {
  const { id, spear, stats } = profile;
  const drop: Thrown = {
    kind: id,
    id: w.nextDrop++,
    owner: p.id,
    zone: p.zone,
    from: { x: p.x, y: p.y },
    at: w.t,
    x: to.x,
    y: to.y,
    resident: p.controlledCharacterId,
  };
  if (spear) {
    if (spear.issued) {
      spear.issued.hp--;
      drop.issued = spear.issued;
    } else {
      if (!stats.preserve || randomLoot(p) * 100 >= stats.preserve)
        wearCondition(spear.tool!);
      drop.tool = spear.tool;
      drop.gear = spear.gear;
    }
    if (spear.source === "pack") {
      p.bag[spear.index!] = null;
    } else if (spear.source === "equipped") {
      if (p.issued?.spear === "weapon") {
        drop.slot = "weapon";
        drop.stockUid = p.issueKeys?.spear;
      }
      delete p.toolCondition.spear;
      delete p.wornGear.spear;
      delete p.equipped.spear;
      if (p.issued) delete p.issued.spear;
      if (p.issueKeys) delete p.issueKeys.spear;
    } else {
      drop.slot = spear.source;
      drop.stockUid = spear.stockUid;
      delete archer(p)!.kit[spear.source];
    }
  } else {
    subtract(
      p,
      p.bag.findIndex((s) => s?.id === id),
      1,
    );
    if (p.readyMelee === id && !p[p.readyMelee]) p.readyMelee = null;
  }
  w.throws.push(drop);
  // Only the original choice can take back priority on pickup.
  if (!p.preferredDrop) p.preferredDrop = drop.id;
  p.readyThrow = strongest(p) ?? null;
  p.weaponMode =
    p.readyThrow || (p.preferBow && hasBow(p) && ammo(p) > 0)
      ? "ranged"
      : "melee";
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
  if (!spendEnergy(p,w.t,id==="bow"?6:9,.035)) return 0;
  clearGuard(p);
  const profile =
    id === "bow"
      ? undefined
      : throwProfile(p, id, id === "spear" ? chosenSpear(p) : undefined);
  const stats = profile?.stats ?? bonuses(p);
  const level = training(p, id);
  const chance = accuracy(p, m);
  const hit = roll(w, p) * 100 < chance;
  const to = hit
    ? { x: m.x, y: m.y }
    : onLand(m.x + (roll(w, p) < 0.5 ? -1 : 1) * 36, m.y + 26);
  let damage: number;
  if (!profile) {
    damage =
      weaponDamage(p, "bow", stats.damage) + (p.field.crafted.longbow ? 3 : 0);
    const bow = issuedWeapon(p, "bow");
    if (bow) bow.hp--;
    const r = archer(p);
    if(r?.quiver)r.quiver--;else p.arrow--;
    looseArrow(w,p,p,to,hit?m:undefined,!!stats.recover && randomLoot(p)*100<stats.recover);
    const privateShot = p.rescue.enemies.some(enemy => enemy === m);
    emit(w, { type: "arrow", zone: p.zone, x: p.x, y: p.y, to,
      ...(privateShot ? { owner: p.id } : {}) });
    if (p.weaponMode === "ranged" && (!ammo(p) || !hasBow(p)))
      p.weaponMode = "melee";
  } else {
    damage = profile.damage;
    release(w, p, profile, to);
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
