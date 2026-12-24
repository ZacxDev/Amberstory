import { defenseStats, defenseWeapon } from "./armory.ts";
import { escortId } from "./escort.ts";
import { dens } from "./field-data.ts";
import { residentStrike } from "./military.ts";
import { acrossGate } from "./night.ts";
import { leadership } from "./party.ts";
import { homeRange } from "./regional.ts";
import { approach, type Resident } from "./residents.ts";
import type { Boar } from "./wildlife.ts";
import { dist, type Mob, type Player, type World } from "./world.ts";

// No reward on approach, a miss, each hit, or a retreat. The killing blow
// can come from any contributor; each participating leader earns XP once.
export function awardDefense(w: World, enemy: Mob | Boar) {
  if (enemy.hp > 0 || !enemy.partyHits) return;
  const rank =
    "den" in enemy && enemy.den !== undefined
      ? dens[enemy.den]?.rank
      : undefined;
  for (const id of new Set(enemy.partyHits)) {
    const leader = w.players[id];
    if (
      leader &&
      !leader.bot &&
      !leader.offline &&
      !leader.dead &&
      leader.zone === enemy.zone
    )
      leadership(leader, rank === "guardian" ? 12 : rank === "elite" ? 6 : 3);
  }
  delete enemy.partyHits;
}

export function fieldWeapon(r: Resident) {
  if (!r.fieldJobs?.includes("defend")) return;
  return defenseWeapon(r);
}

// Match actual detection and committed targets. No passive wildlife,
// defensive bees, or creatures currently winding up against another party.
function danger(w: World, p: Player, r: Resident) {
  let threat: Mob | Boar | undefined;
  let nearest = Infinity;
  for (const m of w.mobs) {
    if (m.zone !== p.zone || !m.hp || m.returning) continue;
    if (m.zone === p.name && acrossGate(p, r, m)) continue;
    const leaderGap = dist(m, p),
      gap = dist(m, r);
    if (leaderGap > 340 && gap > 210) continue;
    const victim = m.threat?.target;
    if (victim !== undefined) {
      if (
        victim !== p.id &&
        !p.residents.some(
          (a) =>
            a.companion &&
            a.escort?.zone === p.zone &&
            escortId(p, a) === victim,
        )
      )
        continue;
    } else if (
      !m.contributors?.includes(p.id) &&
      Math.min(gap, leaderGap) >= homeRange(m, w.t)
    )
      continue;
    const d = Math.min(gap, leaderGap);
    if (d < nearest) {
      nearest = d;
      threat = m;
    }
  }
  for (const b of w.boars) {
    if (b.zone !== p.zone || !b.hp || b.target !== p.id) continue;
    const d = Math.min(dist(p, b), dist(r, b));
    if (d < nearest && d < 320) {
      nearest = d;
      threat = b;
    }
  }
  return threat;
}

export function defendCompanion(w: World, p: Player, r: Resident): boolean {
  if (
    p.dead ||
    p.offline ||
    !r.hp ||
    r.escort?.zone !== p.zone ||
    r.companion?.mode !== "follow"
  )
    return false;
  const target = danger(w, p, r);
  if (!target) return false;
  const weapon = fieldWeapon(r);
  const gap = dist(r, target);
  const stats = weapon && defenseStats(r, weapon);
  // Don't pursue a distant foe because the player ran past it. Fall back
  // on the leader until the threat clears or enters interception range.
  if (
    !weapon ||
    !stats ||
    dist(p, r) > 280 ||
    (dist(p, target) > 245 && gap > stats.range)
  ) {
    approach(p, r, p, 44);
    r.status = "Regrouping";
    return true;
  }
  if (gap > stats.range) {
    approach(p, r, target, stats.range - 10);
    r.status = weapon.ranged ? "Taking position" : "Intercepting";
    return true;
  }
  return residentStrike(
    w,
    p,
    r,
    target,
    weapon.backup,
    weapon.ranged,
    stats,
    weapon.unarmed,
  );
}
