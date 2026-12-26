import { activePost } from "./regional-defense.ts";
import { fieldWeapon } from "./companion-combat.ts";
import { kitStats, wearKit } from "./armory.ts";
import { homeRange } from "./regional.ts";
import { nextExit, region, regions } from "./geography.ts";
import { aggression, nocturnal, acrossGate } from "./night.ts";
import { recordNightWound } from "./night-report.ts";
import { emit } from "./feedback.ts";
import { structureUid } from "./construction.ts";
import { workCrew, approach, type Resident } from "./residents.ts";
import { onLand } from "./terrain.ts";
import { fight, type EscortTarget } from "./combat.ts";
import {
  dist,
  exits,
  names,
  plans,
  type Mob,
  type Player,
  type Point,
  type World,
} from "./world.ts";
import { fallResident, reviveMember } from "./rescue-control.ts";

// The roster entry already owns its bed and all issued items. Its coordinates
// belong to this zone until the recruit reaches their home.
export type Escort = { zone: string; protectedUntil: number };
export const revivalFood = 1;

export function startEscort(r: Resident, zone: string, at: Point) {
  r.escort = { zone, protectedUntil: 0 };
  r.x = at.x;
  r.y = at.y;
  r.status = r.companion?.mode === "follow" ? "Following" : "Walking home";
}

export function validEscort(p: Player, r: Resident, tick: number) {
  const trip = r.escort;
  if (trip === undefined) return true;
  if (!trip || typeof trip.zone !== "string") return false;
  // Formerly controlled characters can be left in an interior or another town.
  // Keep the room identity on their private body until control resumes.
  const [outside, room, ...extra] = trip.zone.split("/");
  const visited = (!!r.body || r.controlled) && !extra.length && (
    (names.includes(outside) && (room === undefined || Object.hasOwn(plans,room))) ||
    (regions.some(z => z!=="town" && z===outside) && room==="tent")
  );
  return (
    !!trip &&
    (visited || trip.zone === p.name ||
      regions.some((key) => key === trip.zone && key !== "town")) &&
    Number.isSafeInteger(trip.protectedUntil) &&
    trip.protectedUntil >= 0 &&
    trip.protectedUntil <= tick + 60 &&
    Number.isInteger(r.hp) &&
    r.hp >= 0 &&
    r.hp <= (r.body||r.controlled?250:100) &&
    Number.isFinite(r.x) &&
    Number.isFinite(r.y) &&
    r.x === onLand(r.x, r.y).x &&
    r.y === onLand(r.x, r.y).y
  );
}

// Wilderness paths share the same exits as players. Keep the eastern
// branch on the dirt track through the Outskirts before heading west.
export function walkHome(p: Player, r: Resident,w?:World) {
  const trip = r.escort!;
  r.status = r.hp ? "Walking home" : "Needs revival";
  if (!r.hp) return;
  if (trip.zone.includes("/") || (names.includes(trip.zone) && trip.zone!==p.name)) {
    r.status="Waiting";
    return;
  }
  if (trip.zone === p.name) {
    const home = p.buildings.find((b) => structureUid(b) === r.home && r.home);
    // A raid may have destroyed their home during transit.
    if (approach(p, r, home ?? { x: 0, y: 0 }, 55)) {
      delete r.escort;
      r.status = "Idle";
    }
    return;
  }
  const outskirts = trip.zone === "Outskirts";
  const next = nextExit(trip.zone, p.name,w)!;
  const trail = exits[trip.zone].find((d) => d.kind === next)!;
  const goal = outskirts && r.x > 4 ? { x: 0, y: 0 } : trail;
  if (!approach(p, r, goal, 1) || goal !== trail) return;
  const arrival = exits[region(next)].find((d) => d.kind === trip.zone)!;
  trip.zone = next === "Home" ? p.name : next;
  r.x = arrival.x;
  r.y = arrival.y;
}

export function reviveEscort(w: World, p: Player, id: number) {
  reviveMember(w,p,id);
}

// Committed attacks store a negative target ID. Player IDs are nonnegative;
// each town owns a separate sequence of stable resident IDs.
export const escortId = (p: Player, r: Resident) =>
  -1 - p.id - r.id * names.length;

// A melee companion standing between the player and an attacker can
// intercept a fresh attack. Never redirect an existing telegraphed hit.
export function interceptCompanion(w: World, m: Mob, p: Player) {
  if (m.threat || p.dead || p.zone !== m.zone) return false;
  let blocker: Resident | undefined;
  let distance = Math.min(126, dist(p, m) + 12);
  for (const r of workCrew(p)) {
    if (
      r.companion?.mode !== "follow" ||
      r.escort?.zone !== p.zone ||
      !r.hp ||
      r.escort.protectedUntil > w.t || (r.aidedUntil ?? 0) > w.t ||
      (m.zone === p.name && acrossGate(p, m, r))
    )
      continue;
    const d = dist(m, r);
    if (d <= distance && fieldWeapon(r)?.ranged === false) {
      distance = d;
      blocker = r;
    }
  }
  return !!blocker && attackEscort(w, m, undefined, blocker);
}

export function attackEscort(
  w: World,
  m: Mob,
  connected?: Set<number>,
  interceptor?: Resident,
) {
  let target: EscortTarget | undefined;
  let nearest = Infinity;
  for (const owner of w.players) {
    if (!owner.offline && !owner.bot && connected && !connected.has(owner.id))
      continue;
    for (const r of workCrew(owner)) {
      if (
        !r.escort ||
        r.escort.zone !== m.zone ||
        (interceptor && interceptor !== r) ||
        (owner.bot && !r.assignment) ||
        (owner.offline && !activePost(w,owner,r)) ||
        !r.hp ||
        w.t < r.escort.protectedUntil ||
        w.t < (r.aidedUntil ?? 0) ||
        (m.zone === owner.name && acrossGate(owner,m,r))
      )
        continue;
      const id = escortId(owner, r);
      const range = dist(m, r);
      const detection = r.companion
        ? homeRange(m, w.t)
        : 240 * aggression(m, w.t);
      if (
        m.threat
          ? m.threat.target !== id
          : range >= Math.min(nearest, detection)
      )
        continue;
      nearest = range;
      target = {
        id,
        x: r.x,
        y: r.y,
        hit(damage) {
          const armor = r.companion || r.assignment ? kitStats(r).armor : 0;
          const loss = Math.min(r.hp, Math.max(1, damage - armor));
          if (r.companion || r.assignment) wearKit(r, "armor");
          r.hp -= loss;
          emit(w, {
            type: "hurt",
            zone: m.zone,
            x: r.x,
            y: r.y,
            damage: loss,
            resident: r.id,
          });
          if (!r.hp) {
            if (nocturnal(m)) recordNightWound(w,owner,r);
            fallResident(w,owner,r);
          }
        },
      };
    }
  }
  if (!target) return false;
  fight(w, m, target);
  return true;
}
