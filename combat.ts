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
  Bash: { windup: 9, travel: 3, radius: 54, damage: 8, push: 36, recovery: 20 },
};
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
    progress: 1 - left / (spec.windup + spec.travel),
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
    if (left >= 0 && left < spec.travel)
      approach(enemy, threat, Math.min(36, dist(enemy, threat) / (left + 1)));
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
    const ground = ["Spores", "Spark", "Roots"].includes(threat.move);
    const center = ground ? threat : enemy;
    if (hero.id === threat.target && dist(center, hero) <= spec.radius) {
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
        ? "Charge"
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
