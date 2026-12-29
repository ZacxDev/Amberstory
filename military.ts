import {looseArrow} from "./thrown.ts";
import {arrowKeys,arrowCost} from "./workshop-parts.ts";
import { recordNightWound, recordBreak } from "./night-report.ts";
import { awardStation, stationRate } from "./station-xp.ts";
import { rates } from "./clock.ts";
import { nocturnal, monsterLevel, acrossGate } from "./night.ts";
import { hitBoar, type Boar } from "./wildlife.ts";
import { jobUnlocked } from "./unlocks.ts";
import { arrowTicks } from "./production.ts";
import { completeQuest } from "./quest-rewards.ts";
import {
  defenseWeapon,
  defenseStats,
  armoryCommand,
  armoryState,
  issueKits,
  kitStats,
  restoreArmory,
  weaponType,
  wearKit,
} from "./armory.ts";
import {
  workCrew,
  approach,
  restoreResident,
  learn,
  rest,
  needsRest,
  setTarget,
  applyRecommendation,
  skillLevel,
  workRate,
  type Job,
  type Resident,
} from "./residents.ts";
import {
  note,
  hitMob,
  dist,
  type Player,
  type World,
  type Command,
  type Mob,
} from "./world.ts";
import { emit } from "./feedback.ts";
import { randomLoot } from "./gear.ts";
import { pushAway } from "./combat.ts";
import { awardTown } from "./town.ts";
import { storageRoom, syncStorage } from "./storage.ts";
import { foodState } from "./needs.ts";
import { fallResident } from "./rescue-control.ts";

export const rallyPoints = {
  east: { x: 375, y: 140 },
  north: { x: 300, y: -160 },
  south: { x: 200, y: 235 },
};
export const quiverSize = 30;
export function townState() {
  return {
    ...armoryState(),
    hunger: 100,
    hungerTicks: 0,
    ...foodState(),
    foodReserve: 2,
    jobTargets: {} as Partial<Record<Job, number>>,
    arrows: 0,
    arrowTarget: 100,
    rally: { ...rallyPoints.east },
  };
}
export function restoreTown(p: Player) {
  restoreArmory(p);
  p.hunger ??= 100;
  p.hungerTicks ??= 0;
  p.foodReserve ??= 2;
  p.foodLog ??= foodState().foodLog;
  p.foodLog.spent ??= [];
  p.townXP ??= 0;
  p.policy = "manual";
  p.jobTargets = {};
  p.arrows ??= 0;
  p.arrowTarget ??= 100;
  p.rally ??= { ...rallyPoints.east };
  for (const r of p.residents ?? []) restoreResident(r);
}
export function townCommand(w: World, p: Player, c: Command) {
  const { op, i = -1, key = "" } = c;
  if (armoryCommand(w, p, c)) return true;
  switch (op) {
    case "recommend": {
      const worker = applyRecommendation(p, key);
      if (!worker)
        note(w, p, "That recommendation has changed. Check Workforce again.");
      else {
        if (p.job) completeQuest(w, p, "job");
      }
      break;
    }
    case "target":
      if (!setTarget(p, key, i))
        note(w, p, "Check idle workers and farm places");
      else if (p.job) completeQuest(w, p, "job");
      break;
    case "reserve":
      if (i >= 0 && i <= 10) p.foodReserve = i;
      break;
    case "arrowTarget":
      if (!jobUnlocked(p, "archer") && !jobUnlocked(p, "fletcher")) break;
      if (i >= 0 && i <= 2000 && i % 10 === 0) p.arrowTarget = i;
      break;
    case "rally":
      if (!jobUnlocked(p, "guard")) break;
      if (Object.hasOwn(rallyPoints, key))
        p.rally = { ...rallyPoints[key as keyof typeof rallyPoints] };
      break;
    case "militia": {
      if (!jobUnlocked(p, "guard")) break;
      const r = p.residents.find((r) => r.id === i);
      if (r && r.job !== "guard" && r.job !== "archer") {
        r.militia = !r.militia;
        issueKits(p);
      }
      break;
    }
    default:
      return false;
  }
  return true;
}

// A batch is charged only at completion, after rechecking shared stock.
export function fletch(w: World, p: Player, r: Resident) {
  const bench = p.buildings.find((b) => b.kind === "bench");
  if (p.arrows >= p.arrowTarget) {
    r.status = "Arrows stocked";
    return;
  }
  if (!bench) {
    r.status = "Needs bench";
    return;
  }
  if (storageRoom(p, "arrow") < 10) {
    r.status = "Storage full";
    return;
  }
  if (arrowKeys.some(k=>!p.storage[k])) {
    r.status = "Needs arrow parts";
    return;
  }
  if (!approach(p, r, bench, 55)) {
    r.status = "To workbench";
    return;
  }
  r.status = "Fletching";
  learn(r);
  r.progress += workRate(r) * stationRate(bench);
  if (r.progress < arrowTicks) return;
  awardStation(bench, arrowTicks);
  r.progress = 0;
  for(const k of arrowKeys)p.storage[k]-=arrowCost[k];
  p.arrows += 10;
  syncStorage(p);
  awardTown(p, "fletcher");
  wearKit(r, "tool");
  bench.output = { at: w.t, text: "Stored 10 arrows", item: "arrows" };
}

export function deployed(p: Player, r: Resident, nightAlarm = false) {
  return (
    !r.wounded &&
    !r.escort &&
    (r.job === "guard" ||
      r.job === "archer" ||
      (r.militia && (nightAlarm || (p.underAttack && p.wallHP <= 0))))
  );
}
export function homeDefender(p: Player, r: Resident) {
  return deployed(p,r,true) || (!!r.hp && r.escort?.zone === p.name &&
    r.companion?.mode === "follow" && !!r.fieldJobs?.includes("defend"));
}

export function backupInUse(r: Resident) {
  return defenseWeapon(r).backup;
}
// Sleeping and sheltering are activities, not invulnerability. Keep the
// emergency local so a visitor across the gate doesn't freeze the whole town.
export function nearbyVisitor(w: World, p: Player, r: Resident) {
  return w.mobs.some(m => m.hp > 0 && m.zone === p.name && nocturnal(m) &&
    dist(m,r) < 220 && !acrossGate(p,m,r));
}

// A companion left outside when the leader enters a room or falls can
// still defend that town. Hold and Regroup remain explicit orders.
export function guardHome(w: World, p: Player, r: Resident) {
  if (r.escort?.zone !== p.name || !r.hp || p.offline ||
      r.companion?.mode !== "follow" || !r.fieldJobs?.includes("defend")) return false;
  const target = closest(r, w.mobs.filter(m => nocturnal(m) &&
    m.hp > 0 && !acrossGate(p,m,r)), p.name);
  return target ? fightAtHome(w,p,r,target) : false;
}

function retreat(p: Player, r: Resident, status: string) {
  r.node = -1;
  rest(p, r, true);
  r.status = status;
}
function patrol(w: World, p: Player, r: Resident) {
  const alarm = !!p.raidAt || p.underAttack;
  const angle = r.id * 2.4 + (alarm ? 0 : Math.floor(w.t / 110) * 1.8);
  const back = r.job === "archer" ? 90 : 0;
  const post = {
    x: p.rally.x - back + Math.cos(angle) * (alarm ? 32 : 96),
    y: p.rally.y + Math.sin(angle) * (alarm ? 32 : 76),
  };
  const arrived = approach(p, r, post, 20);
  if (
    arrived &&
    !alarm &&
    r.id === p.tutorial.guardId &&
    r.job === "guard" &&
    weaponType(r) &&
    !p.tutorial.legacy
  )
    completeQuest(w, p, "patrol");
  // A rival earns the bench patterns with the same first armed patrol. It has
  // no quest book, so there is no reward beyond the lesson.
  if (p.bot && arrived && !alarm && r.job === "guard" && weaponType(r))
    p.questHistory.patrol ??= w.t;
  r.status = alarm ? "Rallying" : r.moving ? "Patrolling" : "On watch";
  if (!alarm && w.t % 20 === 0) learn(r);
}
function closest(r: Resident, enemies: Mob[], zone: string) {
  let best: Mob | undefined;
  for (const m of enemies)
    if (m.zone === zone && (!best || dist(r, m) < dist(r, best))) best = m;
  return best;
}

// A guard who can see a local fight closes to their own weapon range.
// Only defend the town owner. Other visitors and passive prey cannot draw aggro.
export const assistRange = 320;
function assistTarget(
  w: World,
  p: Player,
  r: Resident,
): Mob | Boar | undefined {
  if (p.dead || p.zone !== p.name || p.raidAt || dist(r, p) > assistRange)
    return;
  let closestEnemy: Mob | Boar | undefined;
  let range = assistRange;
  for (const m of w.mobs) {
    if (
      m.zone !== p.name ||
      m.hp <= 0 ||
      !(m.threat?.target === p.id || m.contributors?.includes(p.id))
    )
      continue;
    const d = dist(r, m);
    if (d <= range) {
      closestEnemy = m;
      range = d;
    }
  }
  for (const b of w.boars) {
    if (b.zone !== p.name || b.hp <= 0 || b.target !== p.id) continue;
    const d = dist(r, b);
    if (d <= range) {
      closestEnemy = b;
      range = d;
    }
  }
  return closestEnemy;
}

// Guards stay on watch through normal shifts. A breach temporarily overrides
// civilian jobs without changing assignments, in-flight cargo or production.
export function militaryDuty(w: World, p: Player, r: Resident): boolean {
  const danger = nearbyVisitor(w,p,r);
  if (!r.hp && !p.bot) return true;
  if (r.wounded) {
    if (danger) {
      if (r.hp) retreat(p, r, "Sheltering");
      else r.status = "Wounded";
      return true;
    }
    r.node = -1;
    rest(p, r, true);
    const home = r.status === "Resting";
    r.status = home ? "Recovering" : "Wounded";
    if (home && w.t % 20 === 0) {
      // Allow a downed resident to start eating again, even on an empty stomach.
      r.hp = Math.min(100, r.hp + (r.hunger > 0 ? 4 : 1));
      if (r.hp >= 100) r.wounded = false;
    }
    return true;
  }
  // A reachable night intruder calls up the militia without changing their
  // assigned jobs or sacrificing cargo. Daytime raids retain the breach rule.
  if (r.militia && r.job !== "guard" && r.job !== "archer") {
    const threat = closest(r,w.mobs.filter(m => m.hp > 0 && m.zone === p.name && nocturnal(m) &&
      !acrossGate(p,m,r)),p.name);
    if (threat && (!p.underAttack || p.wallHP > 0))
      return fightAtHome(w,p,r,threat);
  }
  if (!danger && !p.underAttack && r.hp < 100 && w.t % 40 === 0 && r.hunger > 0) r.hp++;
  if (
    r.militia &&
    r.job !== "guard" &&
    r.job !== "archer" &&
    p.underAttack &&
    p.wallHP > 0 &&
    weaponType(r)
  )
    return false;
  if (!deployed(p, r)) {
    // A fall can leave civilians sheltering with no defender. An idle
    // survivor can fend off a night visitor already within striking range.
    // Do not pursue, reassign them, or interrupt a delivery.
    if (
      danger && r.job === "idle" && !r.cargo && !p.underAttack &&
      workCrew(p).some(member => member.fallen && !member.escort)
    ) {
      const threat = closest(r, w.mobs.filter(m =>
        m.hp > 0 && nocturnal(m) && !acrossGate(p, m, r) && dist(r, m) <= 56
      ), p.name);
      if (threat) return fightAtHome(w, p, r, threat);
    }
    if (p.underAttack || danger) {
      retreat(p, r, "Sheltering");
      return true;
    }
    return false;
  }
  if (r.job === "archer" && weaponType(r) && !p.underAttack) {
    const take = Math.min(quiverSize - r.quiver, p.arrows);
    p.arrows -= take;
    r.quiver += take;
  }
  if (r.cargo && !p.underAttack && !p.raidAt && !danger) return false;
  // A quiet watch permits a break. The next alarm or local threat wakes the guard.
  if (!p.underAttack && !p.raidAt && needsRest(r) &&
      !w.mobs.some(m=>m.hp>0 && m.zone===p.name) && !assistTarget(w,p,r)) {
    rest(p,r,true);
    return true;
  }
  const visitor = closest(r, w.mobs.filter(m => nocturnal(m) && m.hp > 0 &&
    !acrossGate(p, m, r)), p.name);
  const target = p.underAttack
    ? closest(r, w.mobs.filter(m => !nocturnal(m)), p.name) ?? visitor
    : visitor ?? (p.raidAt ? undefined : assistTarget(w,p,r));
  if (target) return fightAtHome(w,p,r,target);
  const {unarmed, backup} = defenseWeapon(r);
  if (unarmed) {
    r.status = r.job !== "archer" ? "Needs spear" : weaponType(r) ? "Out of arrows" : "Needs bow";
    return true;
  }
  patrol(w, p, r);
  if (backup) r.status = "Backup spear";
  return true;
}

function fightAtHome(w:World, p:Player, r:Resident, target:Mob|Boar) {
  const choice = defenseWeapon(r);
  const { backup, ranged, unarmed } = choice;
  const stats = defenseStats(r,choice);
  const distance = dist(target, r);
  if (distance > stats.range) {
    approach(p, r, target, stats.range - 10);
    r.status = ranged ? "Taking position" : "Intercepting";
    return true;
  }
  if (ranged && distance < 115) {
    const cover = { x: r.x + (r.x < target.x ? -95 : 95), y: r.y };
    approach(p, r, cover, 5);
  }
  return residentStrike(w, p, r, target, backup, ranged, stats, unarmed);
}

// Both home guards and traveling defenders spend the same physical gear,
// respect cooldowns and earn the same occupational training.
export function residentStrike(
  w: World, p: Player, r: Resident, target: Mob | Boar,
  backup: boolean, ranged: boolean, stats: ReturnType<typeof kitStats>, unarmed = false,
) {
  const skill = ranged ? "archer" : "guard";
  const level = skillLevel(r, skill);
  r.dx = target.x - r.x;
  r.dy = target.y - r.y;
  r.status = unarmed ? "Fighting unarmed" : ranged ? "Shooting" : backup ? "Backup spear" : "Defending";
  if (w.t < r.militaryCooldown) return true;
  const status = rates(r);
  const rate = workRate(r, skill) / status.work / status.recovery * (1 + stats.attackSpeed / 100);
  r.militaryCooldown = w.t + Math.ceil((ranged ? 25 : 18) / rate);
  r.lastStrike = w.t;
  if (ranged) r.quiver--;
  const hit = !ranged || randomLoot(p) < 0.78 + 0.04 * level;
  if(ranged&&!p.bot)
    looseArrow(w,p,{x:r.x,y:r.y,zone:target.zone},{x:target.x,y:target.y+(hit?0:-42)},hit?target:undefined);
  if (ranged)
    emit(w, {
      type: "arrow",
      zone: target.zone,
      x: r.x,
      y: r.y,
      to: { x: target.x, y: target.y + (hit ? 0 : -42) },
    });
  if (!unarmed) {
    wearKit(r, backup ? "backup" : "weapon");
    if (target.zone === p.name && !weaponType(r,backup)) {
      if (!("anchor" in target) && nocturnal(target)) recordBreak(w,p);
      // A weapon may break between the regular one-second issue passes.
      // Keep the completed strike's stats but prepare a replacement now.
      if (p.autoIssue && !r.kitLocks[backup ? "backup" : "weapon"]) issueKits(p);
    }
  }
  learn(r, skill);
  if (!hit) return true;
  let damage = (stats.damage + level - 1) * status.damage * (unarmed ? 0.2 : 1);
  if (target.kind === "wolf" || target.kind === "boar")
    damage *= 1 + stats.beastDamage / 100;
  if (stats.crit && randomLoot(p) * 100 < stats.crit)
    damage *= 1.5 + stats.critDamage / 100;
  const dealt = Math.max(1, Math.round(damage));
  if (r.companion) {
    target.partyHits ??= [];
    if (!target.partyHits.includes(p.id)) target.partyHits.push(p.id);
  }
  if ("anchor" in target) hitBoar(w, p, target, dealt, r.id);
  else hitMob(w, target, dealt, p, false, r.id);
  if (target.hp <= 0 && !r.companion) awardTown(p, "defense");
  if (!ranged && target.hp > 0)
    pushAway(r, target, 8 * (1 + stats.knockback / 100));
  return true;
}

// A raider can engage the nearest interceptor instead of hitting the wall.
// A distant archer behind an intact wall cannot lure a raider through it.
export function engageGuard(w: World, p: Player, m: Mob) {
  if ((!p.underAttack && !nocturnal(m)) || m.threat) return false;
  let defender: Resident | undefined,
    range = p.wallHP ? 90 : 185;
  for (const r of workCrew(p)) {
    const d = dist(m, r);
    if (
      d > range ||
      (nocturnal(m) && acrossGate(p, m, r)) ||
      !(nocturnal(m) ? homeDefender(p,r) : deployed(p,r)) ||
      !r.hp || (r.aidedUntil ?? 0) > w.t || (r.escort?.protectedUntil ?? 0) > w.t
    )
      continue;
    defender = r;
    range = d;
  }
  if (!defender) return false;
  if (range > 56) {
    if (!nocturnal(m) && p.wallHP && defender.x < 430 && m.x > 430) return false;
    const step = 3 / range;
    m.x += (defender.x - m.x) * step;
    m.y += (defender.y - m.y) * step;
  } else if (w.t >= m.cd) {
    m.cd = w.t + 24;
    hurtDefender(w, p, m, defender, 6, 14);
  }
  return true;
}
export function hurtDefender(w: World, p: Player, m: Mob, defender: Resident, base: number, push = 0) {
  const stats = kitStats(defender);
  const damage = Math.min(
    defender.hp,
    Math.max(1, base + monsterLevel(m, w.t) - stats.armor),
  );
  defender.hp -= damage;
  emit(w, {
    type: "hurt",
    zone: p.name,
    x: defender.x,
    y: defender.y,
    damage,
    resident: defender.id,
  });
  wearKit(defender, "armor");
  if (!defender.hp) {
    if (nocturnal(m)) recordNightWound(w,p,defender);
    fallResident(w, p, defender);
  } else if (push) pushAway(m, defender, push * (1 - stats.knockbackResist / 100));
}
