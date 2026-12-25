import { dayTicks, daylightTicks } from "./clock.ts";
import { hammerTicks, structureUid } from "./construction.ts";
import { emit } from "./feedback.ts";
import { recoverIndustry } from "./industry.ts";
import { returnLoad } from "./craft-supply.ts";
import { dropStationCraft } from "./craft-site.ts";
import {
  available,
  materials,
  roomFor,
  space,
  spend,
  maxStack,
} from "./inventory.ts";
import { acrossGate, nocturnal } from "./night.ts";
import { recordNightDamage } from "./night-report.ts";
import { buildingMaxHP } from "./raids.ts";
import { waypoint } from "./resident-routing.ts";
import { ensureResidents, workCrew } from "./residents.ts";
import { wake } from "./sleep.ts";
import { recoverItems, syncStorage } from "./storage.ts";
import { furnishings } from "./rooms.ts";
import { onLand } from "./terrain.ts";
import { toolError, wearTool } from "./tools.ts";
import {
  dist,
  interactionReach,
  maxHP,
  note,
  plans,
  travel,
  type Player,
  type Kind,
  type Mob,
  type Point,
  type Site,
  type World,
} from "./world.ts";

const name = (b: Site) => plans[b.kind as Kind][0];
export const repairCost = (b: Site) => ({
  wood: Math.min(4, Math.ceil((b.raidDamage ?? 0) / 10)),
  stone: 0,
});
export function rebuildCost(b: Site) {
  const [, wood, stone] = plans[b.kind as Kind];
  return {
    wood: Math.ceil(wood / 2) + b.level - 1,
    stone: Math.ceil(stone / 2),
  };
}
export function salvageCost(b: Site) {
  const [, wood, stone] = plans[b.kind as Kind];
  return {
    wood: Math.max(1, Math.floor(wood / 4)),
    stone: Math.floor(stone / 4),
  };
}
function access(p: Player, b: Site) {
  if (p.dead) return "Respawn first";
  if (p.zone !== p.name) return "Return to your town";
  if (dist(p, b) >= interactionReach) return "Move closer to the site";
  return "";
}
function supplies(p: Player, cost: ReturnType<typeof repairCost>) {
  if (available(p, "wood") < cost.wood || available(p, "stone") < cost.stone)
    return (
      "Need " +
      cost.wood +
      " wood" +
      (cost.stone ? " and " + cost.stone + " stone" : "")
    );
  return "";
}
export function repairReason(p: Player, b: Site) {
  return !b.raidDamage
    ? "Already repaired"
    : access(p, b) || toolError(p, "hammer") || supplies(p, repairCost(b));
}
export function rebuildReason(p: Player, b: Site) {
  return access(p, b) || toolError(p, "hammer") || supplies(p, rebuildCost(b));
}
export function clearReason(p: Player, b: Site) {
  const reason = access(p, b);
  if (reason) return reason;
  const cost = salvageCost(b);
  const slots = space(p);
  const extra = (k: "wood" | "stone") =>
    Number(roomFor(p, k) - slots * maxStack(k) < cost[k]);
  return extra("wood") + extra("stone") > slots
    ? "Free pack space for the recovered materials"
    : "";
}

function swing(w: World, p: Player, b: Site) {
  wearTool(w, p, "hammer");
  p.action = "hammer";
  p.cool = w.t + hammerTicks;
  p.anim = p.cool + 1;
  p.motion.dir = { x: Math.sign(b.x - p.x) || 1, y: 0 };
}
export function mend(w: World, p: Player, b: Site) {
  b.raidDamage = Math.max(0, (b.raidDamage ?? 0) - 40);
  emit(w, {
    type: "build",
    zone: p.name,
    uid: structureUid(b),
    x: b.x,
    y: b.y,
    final: !b.raidDamage,
  });
}
export function repairBuilding(w: World, p: Player, i: number, kind: string) {
  const b = p.buildings[i];
  if (!b || b.kind !== kind || !b.raidDamage || p.cool > w.t) return;
  const reason = repairReason(p, b);
  if (reason) return note(w, p, reason);
  if (!spend(p, repairCost(b))) return;
  swing(w, p, b);
  mend(w, p, b);
  p.xp += 2;
  note(w, p, "Repaired " + name(b));
}

export function rubbleCommand(
  w: World,
  p: Player,
  i: number,
  kind: string,
  rebuild: boolean,
) {
  const b = p.rubble[i];
  if (!b || b.kind !== kind) return;
  const reason = rebuild ? rebuildReason(p, b) : clearReason(p, b);
  if (reason) return note(w, p, reason);
  if (rebuild) {
    if (p.cool > w.t || !spend(p, rebuildCost(b))) return;
    swing(w, p, b);
    delete b.raidDamage;
    p.buildings.push(b);
    emit(w, {
      type: "build",
      zone: p.name,
      uid: structureUid(b),
      x: b.x,
      y: b.y,
      final: true,
    });
  } else {
    const { wood, stone } = salvageCost(b);
    p.wood += wood;
    p.stone += stone;
    // Only clearing is permanent. Restore all physical items and any batch
    // whose materials have already been consumed.
    if (b.workItem) recoverItems(p, [b.workItem]);
    recoverItems(p, b.finished);
    recoverIndustry(p, b);
    if (b.batch) {
      const ready = w.t >= b.batch.ready;
      p.storage[b.batch.sinew ? (ready ? "driedSinew" : "rawSinew") : (ready ? "leather" : "hide")]++;
    }
  }
  p.rubble.splice(i, 1);
  syncStorage(p);
  ensureResidents(p);
  note(w, p, (rebuild ? "Rebuilt " : "Cleared ") + name(b));
}

// Preserve the exact site, furnishings, XP, service item and queued orders.
// Destroyed stations cannot produce or supply a bed until rebuilt.
function ruin(w: World, p: Player, b: Site) {
  p.buildings.splice(p.buildings.indexOf(b), 1);
  p.rubble.push(b);
  // Nobody can deliver to rubble. Keep the order and hand back its materials.
  if (b.industry?.queue[0]) returnLoad(p, b.industry.queue[0]);
  // Refund the current delivery of interrupted upgrades once.
  if (b.uid) {
    for (const j of p.projects.filter((j) => j.upgrade === b.uid)) {
      for (const k of materials) p.storage[k] += j.paid[k] ?? 0;
      p.projects.splice(p.projects.indexOf(j), 1);
    }
    dropStationCraft(p, b.uid);
    if (p.cart.station === b.uid) {
      p.cart.job = "";
      p.cart.station = undefined;
      p.cart.batches = undefined;
      p.cart.remaining = 0;
      p.cart.paused = "";
    }
    if (p.activeWorkshop === b.uid) p.activeWorkshop = 0;
    if (p.activeRack === b.uid) p.activeRack = 0;
  }
  for (const a of w.players) {
    for (const r of workCrew(a)) {
      if (!r.body || !r.escort || r.escort.zone !== p.name + "/" + b.kind || r.body.roomId !== (b.uid ?? 0)) continue;
      r.body.roomId = 0;
      r.escort.zone = p.name;
      r.x = b.x;
      r.y = b.y;
    }
    if (a.zone !== p.name + "/" + b.kind || a.roomId !== (b.uid ?? 0)) continue;
    wake(a);
    travel(a, p.name, b.x, b.y);
  }
  for (const d of w.drops) {
    if (d.zone !== p.name + "/" + b.kind || (d.roomId ?? 0) !== (b.uid ?? 0))
      continue;
    Object.assign(d, { zone: p.name, roomId: 0, x: b.x, y: b.y });
  }
  p.health = Math.min(p.health, maxHP(p));
  syncStorage(p);
  ensureResidents(p);
  note(w, p, name(b) + " destroyed · Rebuild or clear the rubble");
}

export function validRubble(p: Player) {
  if (!Array.isArray(p.rubble) || p.rubble.length > 24) return false;
  const ids = new Set(p.buildings.map(structureUid).filter(Boolean));
  return p.rubble.every((b) => {
    if (
      !b ||
      !Object.hasOwn(plans, b.kind) ||
      b.hauled ||
      !Number.isFinite(b.x) ||
      !Number.isFinite(b.y) ||
      Math.abs(b.x) > 1000 ||
      Math.abs(b.y) > 600 ||
      !Number.isInteger(b.level) ||
      b.level < 1 ||
      b.level > 3 ||
      (b.workXP !== undefined &&
        (!Number.isSafeInteger(b.workXP) || b.workXP < 0)) ||
      (b.placed !== undefined &&
        (!Array.isArray(b.placed) ||
          !b.placed.every(
            (f) =>
              f &&
              Number.isSafeInteger(f.index) &&
              furnishings[b.kind]?.[f.index] &&
              Number.isFinite(f.x) &&
              Number.isFinite(f.y),
          ))) ||
      (b.batch !== undefined &&
        (b.kind !== "rack" ||
          !b.batch ||
          (b.batch.sinew !== undefined && (b.batch.sinew !== true || b.batch.worker)) ||
          typeof b.batch.worker !== "boolean" ||
          !Number.isSafeInteger(b.batch.ready) ||
          b.batch.ready < 0)) ||
      b.raidDamage !== buildingMaxHP(b)
    )
      return false;
    if (b.uid !== undefined) {
      if (!Number.isSafeInteger(b.uid) || b.uid <= 0 || ids.has(b.uid))
        return false;
      ids.add(b.uid);
    }
    return true;
  });
}

export function repairTarget(p: Player, r: Point) {
  let best: Site | undefined;
  for (const b of p.buildings) {
    if (
      !b.raidDamage ||
      repairCost(b).wood > p.storage.wood ||
      (best && dist(r, b) >= dist(r, best))
    )
      continue;
    if (dist(r, b) <= 62 || waypoint(p, r, b, p.paths, 62)) best = b;
  }
  return best;
}

export function attackStructure(w: World, p: Player, m: Mob): boolean {
  if (
    p.offline ||
    p.bot ||
    m.zone !== p.name ||
    m.hp <= 0 ||
    !nocturnal(m) ||
    w.t % dayTicks < daylightTicks ||
    (m.expires !== undefined && m.expires <= w.t)
  )
    return false;
  // Route only to reachable buildings and respect a closed wall. Do not
  // charge town HP or invoke formal raid defeat logic for a nocturnal hit.
  const targets = p.buildings
    .filter((b) => !b.hauled && !acrossGate(p, m, b))
    .sort((a, b) => dist(m, a) - dist(m, b));
  for (const b of targets) {
    if (dist(m, b) > 62) {
      const to = waypoint(p, m, b, undefined, 62);
      if (!to) continue;
      const k = Math.min(1, 2.4 / Math.max(1, dist(m, to)));
      const next = onLand(m.x + (to.x - m.x) * k, m.y + (to.y - m.y) * k);
      if (acrossGate(p, m, next)) continue;
      Object.assign(m, next);
      return true;
    }
    if (w.t < m.cd) return true;
    m.cd = w.t + 160;
    const damage = Math.min(5, buildingMaxHP(b) - (b.raidDamage ?? 0));
    b.raidDamage = (b.raidDamage ?? 0) + damage;
    const destroyed = b.raidDamage >= buildingMaxHP(b);
    emit(w, { type: "hurt", zone: p.name, x: b.x, y: b.y, damage });
    recordNightDamage(w, p, b, destroyed);
    if (destroyed) ruin(w, p, b);
    return true;
  }
  return false;
}
