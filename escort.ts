import { fieldWeapon } from "./companion-combat.ts";
import { kitStats, wearKit } from "./armory.ts";
import { homeRange } from "./regional.ts";
import { nextExit, region, regions } from "./geography.ts";
import { aggression, nocturnal, acrossGate } from "./night.ts";
import { recordNightWound } from "./night-report.ts";
import { emit } from "./feedback.ts";
import { structureUid } from "./construction.ts";
import { approach, type Resident } from "./residents.ts";
import { onLand } from "./terrain.ts";
import { fight, type EscortTarget } from "./combat.ts";
import {
  dist,
  exits,
  interactionReach,
  names,
  note,
  type Mob,
  type Player,
  type Point,
  type World,
} from "./world.ts";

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
  return (
    !!trip &&
    (trip.zone === p.name ||
      regions.some((key) => key === trip.zone && key !== "town")) &&
    Number.isSafeInteger(trip.protectedUntil) &&
    trip.protectedUntil >= 0 &&
    trip.protectedUntil <= tick + 60 &&
    Number.isInteger(r.hp) &&
    r.hp >= 0 &&
    r.hp <= 100 &&
    Number.isFinite(r.x) &&
    Number.isFinite(r.y) &&
    r.x === onLand(r.x, r.y).x &&
    r.y === onLand(r.x, r.y).y
  );
}

// Wilderness paths share the same exits as players. Keep the eastern
// branch on the dirt track through the Outskirts before heading west.
export function walkHome(p: Player, r: Resident) {
  const trip = r.escort!;
  r.status = r.hp ? "Walking home" : "Needs revival";
  if (!r.hp) return;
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
  const next = nextExit(trip.zone, p.name)!;
  const trail = exits[trip.zone].find((d) => d.kind === next)!;
  const goal = outskirts && r.x > 4 ? { x: 0, y: 0 } : trail;
  if (!approach(p, r, goal, 1) || goal !== trail) return;
  const arrival = exits[region(next)].find((d) => d.kind === trip.zone)!;
  trip.zone = next === "Home" ? p.name : next;
  r.x = arrival.x;
  r.y = arrival.y;
}

export function reviveEscort(w: World, p: Player, id: number) {
  const r = p.residents.find((a) => a.id === id);
  if (
    !r?.escort ||
    r.hp ||
    p.dead ||
    r.escort.zone !== p.zone ||
    dist(p, r) >= interactionReach
  )
    return;
  if (p.food < revivalFood)
    return note(
      w,
      p,
      "Bring " + revivalFood + " food in your pack to revive " + r.name,
    );
  p.food -= revivalFood;
  r.hp = 50;
  r.escort.protectedUntil = w.t + 60;
  r.status = r.companion?.mode === "follow" ? "Following" : "Walking home";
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
  for (const r of p.residents) {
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
    if (owner.offline || owner.bot || (connected && !connected.has(owner.id)))
      continue;
    for (const r of owner.residents) {
      if (
        (interceptor && interceptor !== r) ||
        !r.escort ||
        r.escort.zone !== m.zone ||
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
          const armor = r.companion ? kitStats(r).armor : 0;
          const loss = Math.min(r.hp, Math.max(1, damage - armor));
          if (r.companion) wearKit(r, "armor");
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
            r.status = "Needs revival";
            r.moving = false;
            note(
              w,
              owner,
              r.name + " fell in " + m.zone + " · Bring 1 food to revive",
            );
          }
        },
      };
    }
  }
  if (!target) return false;
  fight(w, m, target);
  return true;
}
