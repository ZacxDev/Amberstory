// Shared regions have no single town owner. A posted defender can cover
// another merchant, but all combat uses the defender's own physical kit.
import { validSlots, isSpecial } from "./chests.ts";
import { validGear } from "./gear.ts";
import { defenseStats, defenseWeapon } from "./armory.ts";
import { dayTicks, daylightTicks } from "./clock.ts";
import {
  isDefendedOffline,
  dropStolen,
  stealStock,
  stockedStalls,
} from "./commerce.ts";
import { attackEscort, escortId } from "./escort.ts";
import { emit } from "./feedback.ts";
import { dens, nightBeasts } from "./field-data.ts";
import { residentStrike } from "./military.ts";
import { damagePublic, publicTargets } from "./public-works.ts";
import { approach, workCrew, type Resident } from "./residents.ts";
import { bounds, onLand } from "./terrain.ts";
import {
  dist,
  note,
  type Point,
  type World,
  type Player,
  type Mob,
} from "./world.ts";

function nearest<T extends Point>(at: Point, targets: T[], radius = Infinity) {
  let pick: T | undefined;
  for (const t of targets) {
    const d = dist(at, t);
    if (d < radius) {
      radius = d;
      pick = t;
    }
  }
  return pick;
}

export function validStolen(
  w: World,
  check?: Parameters<typeof validSlots>[1],
) {
  const seen = new Set<string>();
  const valid =
    check ??
    ((id, g) => {
      if (!validGear(g) || g.id !== id || seen.has(g.uid)) return false;
      seen.add(g.uid);
      return true;
    });
  return w.mobs.every((m) => {
    const loot = m.stolen;
    return (
      loot === undefined ||
      !!(
        loot &&
        m.hp > 0 &&
        (m.role === "pillager" ||
          (m.species && Object.hasOwn(nightBeasts, m.species))) &&
        Number.isSafeInteger(loot.owner) &&
        w.players[loot.owner] &&
        loot.stack &&
        !isSpecial(loot.stack) &&
        validSlots([loot.stack], valid)
      )
    );
  });
}

// A town's ordinary simulation stays frozen while its owner is away.
// Only staff physically posted at an opted-in or engaged stall participate.
export function activePost(w: World, p: Player, r: Resident) {
  const a = r.assignment;
  if (!a || !r.escort || r.escort.zone === p.name) return false;
  const site = w.publicWorks.sites.find((s) => s.id === a.site);
  return (
    !!site &&
    site.zone === r.escort.zone &&
    site.owner === p.id &&
    site.built &&
    (a.arrived || ((site.battleUntil ?? 0) > w.t && dist(site, r) < 420)) &&
    isDefendedOffline(w, a.site)
  );
}

// The settlement sends a real resident with a meal when daylight clears
// the route. The normal rescue and walking-home commands handle the trip.
export function prepareFieldAid(w: World) {
  for (const p of w.players) {
    if (
      !p.bot ||
      p.offline ||
      p.underAttack ||
      !p.residents.some((r) => r.assignment && !r.hp)
    )
      continue;
    const medic = p.residents.find(
      (r) => r.hp && !r.wounded && !r.assignment && !r.escort && !r.cargo,
    );
    if (
      medic &&
      !p.residents.some((r) => r.rescue && !r.assignment && r.hp && !r.wounded)
    )
      medic.rescue = true;
  }
}

export function regionalDefense(w: World, p: Player, r: Resident): boolean {
  const assignment = r.assignment,
    zone = r.escort?.zone;
  if (
    !assignment ||
    !zone ||
    !r.hp ||
    r.controlled ||
    r.fallen ||
    (p.offline && !activePost(w, p, r))
  )
    return false;
  const guarding = assignment.role === "guard";
  const destination = w.publicWorks.sites.find(
    (site) => site.id === assignment.site,
  );
  const transit = assignment.returning || zone !== destination?.zone;
  // The direct route across the Maplewilds clips a sapling den. Follow
  // the southern road instead of oscillating in and out of its radius.
  if (
    !guarding &&
    !assignment.returning &&
    zone === "Outskirts" &&
    destination?.zone === "Crossroads" &&
    r.x < -90
  ) {
    r.status = "Travelling";
    if (!approach(p, r, { x: -70, y: 135 }, 12)) return true;
  }
  // The market's eastern stalls lie beyond the finite pack. Use the
  // northern perimeter in either direction while the pack is alive.
  if (
    !guarding &&
    zone === "Crossroads" &&
    w.t % dayTicks < daylightTicks &&
    w.mobs.some((m) => m.zone === zone && m.roamOrigin && m.hp > 0)
  ) {
    const east =
      !assignment.returning &&
      destination?.zone === zone &&
      destination.x > 650 &&
      r.x < 620;
    const west = assignment.returning && r.x > 70 && r.y < 0;
    if (east || west) {
      r.status = east ? "Travelling" : "Returning home";
      const x = east ? (r.x < 0 ? 30 : 655) : r.x > 660 ? 637 : 10;
      if (!approach(p, r, { x, y: -510 }, 12)) return true;
    }
  }
  const danger = nearest(
    r,
    w.mobs.filter(
      (m) =>
        m.zone === zone &&
        m.hp > 0 &&
        (m.den === undefined || dens[m.den]?.rank !== "guardian") &&
        (guarding ||
          !transit ||
          Object.hasOwn(nightBeasts, m.species ?? "") ||
          m.threat?.target === escortId(p, r)),
    ),
    guarding ? 320 : 190,
  );
  if (!danger) return false;
  if (!guarding) {
    const shelter = nearest(
      r,
      w.publicWorks.sites.filter(
        (s) =>
          s.zone === zone &&
          s.built &&
          s.hp > 0 &&
          (s.kind === "camp" || s.kind === "guard"),
      ),
      430,
    );
    if (shelter) approach(p, r, shelter, 32);
    else {
      const k = 150 / Math.max(1, dist(danger, r));
      const retreat = onLand(
        r.x + (r.x - danger.x) * k,
        r.y + (r.y - danger.y) * k,
      );
      approach(p, r, retreat, 15);
    }
    r.status = "Sheltering";
    return true;
  }
  const choice = defenseWeapon(r),
    stats = defenseStats(r, choice);
  if (dist(r, danger) > stats.range) {
    approach(p, r, danger, stats.range - 8);
    r.status = "Intercepting";
    return true;
  }
  return residentStrike(
    w,
    p,
    r,
    danger,
    choice.backup,
    choice.ranged,
    stats,
    choice.unarmed,
  );
}

// A guard standing close can intercept before a visitor attacks a civilian
// or the stall. Never redirect a committed attack.
export function interceptRegional(w: World, m: Mob, connected?: Set<number>) {
  if (m.threat) return false;
  let guard: Resident | undefined,
    range = 180;
  for (const p of w.players) {
    if (!p.offline && !p.bot && connected && !connected.has(p.id)) continue;
    for (const r of workCrew(p)) {
      if (
        !r.hp ||
        r.escort?.zone !== m.zone ||
        r.assignment?.role !== "guard" ||
        (p.offline && !activePost(w, p, r)) ||
        r.escort.protectedUntil > w.t ||
        (r.aidedUntil ?? 0) > w.t
      )
        continue;
      const gap = dist(m, r);
      if (gap <= range) {
        guard = r;
        range = gap;
      }
    }
  }
  return !!guard && attackEscort(w, m, connected, guard);
}

function advance(m: Mob, at: Point, speed: number) {
  const scale = Math.min(1, speed / Math.max(1, dist(m, at)));
  Object.assign(
    m,
    onLand(m.x + (at.x - m.x) * scale, m.y + (at.y - m.y) * scale),
  );
}
export function returnStolen(w: World, m: Mob) {
  const loot = m.stolen;
  if (!loot) return;
  delete m.stolen;
  dropStolen(w, loot.owner, m.zone, m, loot.stack);
}

// An escaped thief removes its single listing from circulation. Until then,
// the exact stack remains on this mob and can be recovered by killing it.
export function publicAttack(w: World, m: Mob, connected?: Set<number>) {
  if (m.hp <= 0 || w.t % dayTicks < daylightTicks) return false;
  if (m.stolen) {
    const edge = onLand(m.x < 0 ? bounds.west : bounds.east, m.y);
    if (dist(m, edge) < 10) m.expires = w.t + 1;
    else advance(m, edge, 3.1);
    return true;
  }
  if (!w.publicWorks.sites.length || m.threat) return false;
  const targets = publicTargets(w, m.zone, connected);
  if (!targets.length) return false;
  const stocked = stockedStalls(w).filter((s) => targets.includes(s));
  const chosen = nearest(m, stocked) ?? nearest(m, targets);
  if (!chosen) return false;
  // Mark the incident as soon as an attacker approaches. Disconnecting
  // cannot make a fight against public property vanish.
  if (chosen.kind === "stall" && dist(m, chosen) < 680)
    chosen.battleUntil = w.t + 400;
  if (interceptRegional(w, m, connected)) return true;
  if (
    w.players.some(
      (p) => !p.offline && !p.dead && p.zone === m.zone && dist(p, m) < 210,
    )
  )
    return false;
  if (attackEscort(w, m, connected)) return true;
  if (dist(m, chosen) > 60) {
    advance(m, chosen, 2.9);
    return true;
  }
  if (w.t < m.cd) return true;
  m.cd = w.t + 160;
  if (stocked.includes(chosen)) {
    const stack = stealStock(w, chosen.id);
    if (stack) {
      m.stolen = { owner: chosen.owner, stack };
      note(
        w,
        w.players[chosen.owner],
        "Stock stolen · Defeat the thief before it escapes",
      );
      return true;
    }
  }
  const damage = damagePublic(w, chosen, 5);
  if (damage)
    emit(w, { type: "hurt", zone: m.zone, x: chosen.x, y: chosen.y, damage });
  return true;
}

// A stocked counter or food shed is a stronger draw than an empty road.
export function regionalFocus(
  w: World,
  zone: string,
  seed: number,
): Point | undefined {
  const sites = publicTargets(w, zone);
  const stocked = sites.length
    ? stockedStalls(w).filter((s) => s.zone === zone)
    : [];
  const active: Point[] = [];
  for (const p of w.players) {
    if (p.offline) continue;
    if (!p.dead && p.zone === zone) active.push(p);
    for (const r of workCrew(p))
      if (r.hp && r.escort?.zone === zone) active.push(r);
  }
  const food = sites.filter((s) => s.stock.food || s.stock.rawMeat);
  const options = stocked.length
    ? stocked
    : food.length
      ? food
      : active.length
        ? active
        : sites;
  return options.length ? options[seed % options.length] : undefined;
}
