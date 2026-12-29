import { defend, dodge } from "./tactics.ts";
import { monsterLevel } from "./night.ts";
import { beasts } from "./field-data.ts";
import { bonuses, randomLoot } from "./gear.ts";
import { direction } from "./movement.ts";
import { onLand } from "./terrain.ts";
import { emit } from "./feedback.ts";
import {
  dist,
  hurtPlayer,
  type Point,
  type Player,
  type Mob,
  type World,
} from "./world.ts";
import type { Boar } from "./wildlife.ts";

// Nameplates follow successful hits, independently of aggro or loot credit.
// Store absolute ticks on the enemy so each player has their own expiry.
export function revealEnemy(enemy: Mob | Boar, p: Player, tick: number, resident?: number) {
  if (resident !== undefined && !p.residents.some(r => r.id === resident && r.companion)) return;
  (enemy.visibleUntil ??= {})[p.id] = tick + 8 * 20;
}

export function showEnemyHealth(enemy: Mob | Boar, p: Player, tick: number) {
  return enemy.hp > 0 && (enemy.visibleUntil?.[p.id] ?? 0) > tick;
}

export function enemyLevel(zone: string, kind: string) {
  if (zone === "Willowfen") return kind === "cap" ? 6 : 4;
  if (zone === "Ridge") return kind === "wolf" ? 10 : 9;
  if (zone === "Deepwood") return kind === "wolf" ? 9 : 7;
  if (zone === "Outskirts") return kind === "boar" ? 2 : 3;
  return 1;
}

// All times are simulation ticks. Targets are fixed at wind-up, never homing.
const attacks = {
  Roots: {
    windup: 24,
    travel: 0,
    radius: 74,
    damage: 7,
    push: 0,
    recovery: 34,
  },
  Sweep: {
    windup: 19,
    travel: 0,
    radius: 127,
    damage: 8,
    push: 52,
    recovery: 42,
  },
  Spark: {
    windup: 14,
    travel: 0,
    radius: 49,
    damage: 6,
    push: 10,
    recovery: 26,
  },
  Pounce: {
    windup: 8,
    travel: 5,
    radius: 52,
    damage: 7,
    push: 28,
    recovery: 22,
  },
  Slam: {
    windup: 13,
    travel: 9,
    radius: 76,
    damage: 10,
    push: 57,
    recovery: 28,
  },
  Spores: {
    windup: 21,
    travel: 0,
    radius: 66,
    damage: 6,
    push: 13,
    recovery: 27,
  },
  Charge: {
    windup: 8,
    travel: 6,
    radius: 48,
    damage: 6,
    push: 46,
    recovery: 24,
  },
  "Tusk sweep": { windup: 14, travel: 0, radius: 95, damage: 8, push: 37, recovery: 27 },
  Bash: { windup: 9, travel: 3, radius: 54, damage: 8, push: 36, recovery: 20 },
  Arrow: { windup: 18, travel: 0, radius: 34, damage: 6, push: 6, recovery: 44 },
};
export function startShot(w: World, m: Mob, hero: Player) {
  m.threat = {
    origin: { x: m.x, y: m.y }, move: "Arrow", x: hero.x, y: hero.y,
    target: hero.id, at: w.t + attacks.Arrow.windup,
  };
}
export type Threat = Point & {
  origin: Point;
  move: keyof typeof attacks;
  at: number;
  target: number;
};
export function warning(threat: Threat, t: number) {
  const spec = attacks[threat.move];
  const left = threat.at - t;
  return {
    radius: spec.radius,
    progress: Math.max(0, Math.min(1, 1 - left / (spec.windup + spec.travel))),
    lift:
      threat.move === "Slam" && left < spec.travel
        ? Math.sin((Math.PI * left) / spec.travel) * 52
        : 0,
  };
}
export function pushAway(from: Point, target: Point, force: number) {
  const d = direction(target.x - from.x, target.y - from.y);
  Object.assign(target, onLand(target.x + force * d.x, target.y + force * d.y));
}
function approach(a: Point, b: Point, speed: number) {
  const fraction = Math.min(1, speed / (dist(a, b) || 1));
  Object.assign(
    a,
    onLand(a.x + (b.x - a.x) * fraction, a.y + (b.y - a.y) * fraction),
  );
}
export type EscortTarget = Point & {
  id: number;
  hit: (damage: number) => void;
};
function contact(
  w: World,
  source: Point,
  hero: Player | EscortTarget,
  damage: number,
  force: number,
  level: number,
  owner?: number,
  melee = true,
) {
  if ("hit" in hero) return hero.hit(damage + level - 1);
  if (hero.dead || hero.invulnerable > w.t) return;
  const { knockbackResist: resist, parry } = bonuses(hero);
  if (melee && parry && !hero.cart?.hitched) {
    // Project into the same aspect-corrected plane as movement. Check the
    // incoming direction before a charge crosses or overlaps the target.
    const dx = source.x - hero.x,
      dy = (source.y - hero.y) * 1.45;
    const length = Math.hypot(dx, dy),
      facing = hero.motion.dir;
    if (
      length &&
      dx * facing.x + dy * facing.y * 1.45 >= length * 0.5 &&
      randomLoot(hero) * 100 < parry
    ) {
      emit(w, {
        type: "parry",
        zone: hero.zone,
        x: hero.x,
        y: hero.y,
        player: hero.id,
        ...(owner === undefined ? {} : { owner }),
      });
      return;
    }
  }
  const loss = hurtPlayer(hero, damage + level - 1);
  emit(w, {
    type: "hurt",
    zone: hero.zone,
    x: hero.x,
    y: hero.y,
    damage: loss,
    player: hero.id,
    ...(owner === undefined ? {} : { owner }),
  });
  if (!hero.dead) pushAway(source, hero, force * (1 - resist / 100));
}

// Angles in the same aspect-correct plane as the collision tests.
function inFront(threat: Threat, target: Point) {
  const { origin } = threat;
  const facing = direction(threat.x - origin.x, threat.y - origin.y);
  const towards = direction(target.x - origin.x, target.y - origin.y);
  return facing.x * towards.x + (facing.y * 1.45) * (towards.y * 1.45);
}

export function guardingRaider(m: Mob, tick: number) {
  return m.kind === "npc3" && m.threat?.move === "Bash" &&
    m.threat.at - tick >= attacks.Bash.travel;
}

export function raiderDamage(w: World, m: Mob, attacker: Player, damage: number) {
  if (damage <= 0 || !guardingRaider(m, w.t) || !m.threat || inFront(m.threat, attacker) < 0.5) return damage;
  return Math.max(1, Math.round(damage * 0.35));
}

// The target can avoid the first burst and still walk back into the spores.
// Keep the cloud in the world snapshot; it never follows or retargets players.
export function sporeRadius() { return attacks.Spores.radius; }
const cloudDuration = 25;
export function tickSporeClouds(w: World, m: Mob) {
  const cloud = m.sporeCloud;
  if (!cloud) return;
  if (w.t >= cloud.until) {
    delete m.sporeCloud;
    return;
  }
  if (w.t < cloud.next) return;
  cloud.next = w.t + 10;
  const p = w.players.find(a => a.id === cloud.target);
  if (!p || p.offline || p.dead || p.zone !== m.zone ||
      dist(p, cloud) > attacks.Spores.radius || p.invulnerable > w.t ||
      p.motion.rollUntil > w.t) return;
  const damage = hurtPlayer(p, 2);
  emit(w, { type: "hurt", x: p.x, y: p.y, zone: p.zone, player: p.id, damage });
}

export function restoreEncounters(w: World) {
  for (const m of w.mobs) {
    const cloud = m.sporeCloud;
    if (!cloud) continue;
    if (![cloud.x, cloud.y].every(Number.isFinite) ||
        !Number.isSafeInteger(cloud.next) || !Number.isSafeInteger(cloud.until) ||
        cloud.next < 0 || cloud.until < 0 || cloud.until > w.t + cloudDuration ||
        cloud.next > cloud.until + 10 || !Number.isSafeInteger(cloud.target))
      throw Error("Invalid spore cloud");
  }
  for (const boar of w.boars) {
    if (boar.stunnedUntil !== undefined &&
        (!Number.isSafeInteger(boar.stunnedUntil) || boar.stunnedUntil < 0 ||
         boar.stunnedUntil > w.t + 44)) throw Error("Invalid boar stun");
  }
}

// A committed charge can travel 36 units per tick. Test the swept segment
// against trunks and solid structures to prevent tunnelling through a tree.
function blockedCharge(w: World, boar: Boar, start: Point) {
  const dx = boar.x - start.x, dy = (boar.y - start.y) * 1.45;
  const length = dx * dx + dy * dy;
  if (length === 0) return false;
  function clips(obstacle: Point, radius: number) {
    const x = obstacle.x - start.x, y = (obstacle.y - start.y) * 1.45;
    const t = (x * dx + y * dy) / length;
    return t > 0 && Math.hypot(x - Math.min(t,1)*dx, y - Math.min(t,1)*dy) < radius;
  }
  return w.nodes.some(n => !n.ready && n.zone === boar.zone &&
      (n.kind === "tree" || n.kind === "rock") && clips(n, 22)) ||
    w.players.find(p => p.name === boar.zone)?.buildings.some(b => !b.hauled && clips(b, 35));
}

function stun(boar: Boar, tick: number, duration: number) {
  boar.stunnedUntil = boar.cd = tick + duration;
  delete boar.threat;
}

export function fight(
  w: World,
  enemy: Mob | Boar,
  hero: Player | EscortTarget,
  owner?: number,
) {
  const range = dist(enemy, hero);
  const hunt = "species" in enemy && enemy.species && !("hit" in hero) &&
    !w.players.some(p=>p.name===enemy.zone) && monsterLevel(enemy,w.t)>enemy.level ? 1.25 : 1;
  const { kind, threat } = enemy;
  const id = "species" in enemy ? enemy.species : undefined;
  if (threat) {
    const spec = attacks[threat.move];
    const left = threat.at - w.t;
    if (left >= 0 && left < spec.travel) {
      const start = { x: enemy.x, y: enemy.y };
      approach(enemy, threat, Math.min(36, dist(enemy, threat) / (left + 1)));
      if (threat.move === "Charge" && enemy.kind === "boar" && "anchor" in enemy &&
          blockedCharge(w, enemy, start)) {
        Object.assign(enemy, start);
        stun(enemy, w.t, 44);
        if (!("hit" in hero) && hero.id === threat.target) dodge(w, hero, enemy);
        return;
      }
    }
    if (left > 0) return;
    delete enemy.threat;
    enemy.cd = w.t + spec.recovery;
    if (
      id === "tusker" &&
      w.nodes.some(
        (n) =>
          n.zone === enemy.zone &&
          n.kind === "tree" &&
          !n.ready &&
          dist(n, enemy) < 80,
      )
    )
      enemy.cd = w.t + 90;
    const shot = threat.move === "Arrow";
    const ground = shot || ["Spores", "Spark", "Roots"].includes(threat.move);
    const sweep = threat.move === "Tusk sweep";
    const center = sweep ? threat.origin : ground ? threat : enemy;
    if (hero.id !== threat.target) return;
    const connects = (target: Point) => dist(center, target) <= spec.radius &&
      (!sweep || inFront(threat, target) >= 0);
    if (!("hit" in hero)) {
      if (threat.move === "Spores" && !("anchor" in enemy))
        enemy.sporeCloud = {x:threat.x, y:threat.y, next:w.t+10, until:w.t+cloudDuration, target:hero.id};
      if (!connects(hero)) {
        const roll = hero.lastRoll;
        if (threat.move === "Charge" && "anchor" in enemy) {
          stun(enemy, w.t, 24);
          dodge(w, hero, enemy);
        } else if (roll && roll.at >= threat.at - spec.windup - spec.travel && connects(roll)) {
          dodge(w, hero, enemy);
        }
        return;
      }
      const heavy = (ground && !shot) || threat.move === "Slam" || threat.move === "Charge" || sweep;
      if (defend(w, hero, enemy, threat.origin, heavy)) return;
    }
    if (connects(hero)) {
      if ("field" in hero && hero.invulnerable <= w.t) {
        const factor = 1 - bonuses(hero).resistance / 100;
        if (id === "sporecap" || id === "direcap")
          hero.field.poison = w.t + Math.round(100 * factor);
        if (
          id === "sapling" ||
          id === "shadowslime" ||
          id === "gloomwisp" ||
          id === "mooncap" ||
          id === "duskmoth" ||
          threat.move === "Roots"
        )
          hero.field.slow =
            w.t + Math.round((id === "mooncap" ? 110 : 60) * factor);
      }
      contact(
        w,
        threat.origin,
        hero,
        spec.damage,
        spec.push,
        monsterLevel(enemy, w.t),
        owner,
        threat.move !== "Slam" && !ground,
      );
    }
    return;
  }

  if (id && id !== "timberwolf" && "species" in enemy) {
    if (w.t < enemy.cd) return;
    const phase = enemy.phase ?? 0;
    const move =
      id === "briarking" && phase % 2 === 1
        ? "Slam"
        : id === "titan" && phase % 2 === 1
          ? "Spark"
          : beasts[id][1];
    const reach =
      move === "Sweep"
        ? 120
        : move === "Bash"
          ? 76
          : move === "Charge"
            ? 195
            : move === "Pounce"
              ? 155
              : move === "Slam"
                ? 168
                : 260;
    if (range > reach) {
      if (id !== "thornvine" && id !== "rootling" && id !== "cluster")
        approach(enemy, hero, hunt * (id === "golem" || id === "titan" ? 2 : 4));
      return;
    }
    enemy.facing = Math.sign(hero.x - enemy.x) || 1;
    enemy.phase = phase + 1;
    const spec = attacks[move];
    enemy.threat = {
      origin: { x: enemy.x, y: enemy.y },
      move,
      x: move === "Sweep" ? enemy.x : hero.x,
      y: move === "Sweep" ? enemy.y : hero.y,
      target: hero.id,
      at: w.t + spec.windup + spec.travel,
    };
    return;
  }
  const wolf = kind === "wolf",
    cap = kind === "cap",
    boar = kind === "boar";
  if (w.t < enemy.cd) {
    // Break contact, then seek a flank or set up a fresh rush.
    if ("anchor" in enemy && (enemy.stunnedUntil ?? 0) > w.t) return;
    if (cap || boar) {
      if (range < (cap ? 155 : 100)) pushAway(hero, enemy, cap ? 2.4 : 3);
    } else if (kind !== "slime") {
      const dir = direction(enemy.x - hero.x, enemy.y - hero.y);
      const side = enemy.cd % 2 ? 1 : -1;
      const radius = wolf ? 95 : 68;
      approach(
        enemy,
        {
          x: hero.x + radius * (dir.x - side * dir.y * 1.45),
          y: hero.y + radius * (dir.y + (side * dir.x) / 1.45),
        },
        wolf ? 5 : 2.5,
      );
    }
    return;
  }
  if (wolf && range <= 52) {
    if ("hit" in hero || !defend(w, hero, enemy, enemy, false))
      contact(w, enemy, hero, 7, 20, monsterLevel(enemy, w.t), owner);
    enemy.cd = w.t + 22;
    return;
  }
  const reach = cap
    ? 205
    : wolf
      ? 150
      : boar
        ? 165
        : kind === "slime"
          ? 174
          : 80;
  if (range > reach) {
    approach(enemy, hero, hunt * (wolf ? 5 : 3.6));
    return;
  }
  const move = cap
    ? "Spores"
    : wolf
      ? "Pounce"
      : boar
        ? (range < 65 ? "Tusk sweep" : "Charge")
        : kind === "slime"
          ? "Slam"
          : "Bash";
  const spec = attacks[move];
  enemy.threat = {
    origin: { x: enemy.x, y: enemy.y },
    move,
    x: hero.x,
    y: hero.y,
    target: hero.id,
    at: w.t + spec.windup + spec.travel,
  };
}
