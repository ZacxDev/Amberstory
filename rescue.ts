import { bounds, onLand } from "./terrain.ts";
import { fight } from "./combat.ts";
import { emit } from "./feedback.ts";
import { rescueVictory } from "./tutorial.ts";
import { rescueUnlocked } from "./unlocks.ts";
import { dist, mob, note, type Mob, type Player, type World } from "./world.ts";

export const mossSpot = { x: -330, y: -140 };
export const mossSprite = "npc8";
const waves = {
  1: [
    ["wolf", bounds.west, -220],
    ["wolf", -45, bounds.north],
  ],
  2: [
    ["wolf", -455, bounds.north],
    ["wolf", bounds.east, -70],
    ["slime", bounds.west, -410],
  ],
} as const;
export const warningTicks = 40,
  regroupTicks = 100,
  staggerTicks = 24;
export function rescueState() {
  return {
    phase: "waiting" as "waiting" | "fighting" | "saved",
    enemies: [] as Mob[],
    shotAt: -1,
    wave: 1 as 1 | 2,
    arrived: 0,
    nextAt: -1,
  };
}

// Existing personal encounters have one wolf and one slime or survivors
// of that pair. Keep their health and telegraphs as the last wave.
export function restoreRescue(p: Player) {
  p.rescue ??= rescueState();
  const state = p.rescue;
  if (
    state.wave === undefined &&
    state.arrived === undefined &&
    state.nextAt === undefined
  ) {
    const active = state.phase === "fighting";
    state.wave = active ? 2 : 1;
    state.arrived = active ? 3 : 0;
    state.nextAt = -1;
  }
}

export function rescueProgress(p: Player) {
  const { wave, arrived, enemies, phase } = p.rescue;
  return phase === "saved"
    ? 5
    : phase === "waiting"
      ? 0
      : (wave === 2 ? 2 : 0) + arrived - enemies.length;
}

// Spawn at a real clearing boundary, never in the river or next to a
// player who reached that edge while the warning was showing.
function arrive(w: World, p: Player) {
  const state = p.rescue;
  const wave = waves[state.wave];
  const [kind, x, y] = wave[state.arrived++];
  let edge = onLand(x, y);
  if (dist(edge, p) < 350)
    edge = onLand(p.x < 0 ? bounds.east : bounds.west, -235);
  const enemy = mob("Outskirts", kind, edge.x, edge.y, 2);
  state.enemies.push(enemy);
  state.nextAt = state.arrived < wave.length ? w.t + staggerTicks : -1;
  return enemy;
}

// Scene hit-testing and server commands must address the same ordered list.
// Private enemies are never inserted in the shared mob or raid collections.
export function enemiesFor(w: World, p: Player) {
  const enemies = w.mobs.filter((m) => m.zone === p.zone);
  if (p.zone === "Outskirts" && p.rescue.phase === "fighting")
    enemies.push(...p.rescue.enemies);
  return enemies;
}

export function mossVisible(p: Player) {
  return (
    !p.bot &&
    p.zone === "Outskirts" &&
    (p.rescue.phase === "fighting" ||
      (p.rescue.phase === "waiting" && rescueUnlocked(p)))
  );
}

export function tickRescue(w: World, p: Player) {
  const encounter = p.rescue;
  if (p.bot || encounter.phase === "saved") return;
  if (encounter.phase === "waiting") {
    if (p.dead || !mossVisible(p) || dist(p, mossSpot) > 118) return;
    encounter.phase = "fighting";
    if (p.target && dist(p.target, mossSpot) < 1) {
      p.target = null;
      p.focus = "";
    }
    encounter.nextAt = w.t + warningTicks;
    note(w, p, "Moss · “Wolves on the trail! I’ll cover you from here.”");
    return;
  }
  if (p.dead || p.zone !== "Outskirts") {
    p.rescue = rescueState();
    return;
  }
  const spawned =
    encounter.nextAt >= 0 && w.t >= encounter.nextAt ? arrive(w, p) : undefined;
  if (!encounter.enemies.length) {
    if (encounter.nextAt >= 0) return;
    if (encounter.wave === 1) {
      encounter.wave = 2;
      encounter.arrived = 0;
      encounter.nextAt = w.t + regroupTicks;
      note(w, p, "Moss · “Catch your breath. Two more wolves and a slime!”");
      return;
    }
    encounter.phase = "saved";
    rescueVictory(w, p);
    return;
  }

  // Moss can soften each target but never land its finishing hit.
  if (encounter.shotAt < 0 || w.t - encounter.shotAt >= 24) {
    const target = encounter.enemies.find(
      (m) => m.hp > 1 && dist(m, mossSpot) < 335,
    );
    if (target) {
      const damage = Math.min(7, target.hp - 1);
      target.hp -= damage;
      encounter.shotAt = w.t;
      const shot = { zone: p.zone, owner: p.id };
      emit(w, {
        ...shot,
        ...mossSpot,
        type: "arrow",
        to: { x: target.x, y: target.y },
      });
      emit(w, {
        ...shot,
        type: "combat",
        x: target.x,
        y: target.y,
        source: target.kind,
        damage,
        player: p.id,
        resident: -1,
        final: false,
      });
    }
  }
  for (const enemy of encounter.enemies) {
    if (enemy === spawned) continue;
    fight(w, enemy, p, p.id);
    if (p.dead) {
      p.rescue = rescueState();
      return;
    }
  }
}

export function validRescue(p: Player, tick?: number) {
  const state = p.rescue;
  if (
    !state ||
    !["waiting", "fighting", "saved"].includes(state.phase) ||
    !Number.isSafeInteger(state.shotAt) ||
    state.shotAt < -1 ||
    !Array.isArray(state.enemies) ||
    (state.wave !== 1 && state.wave !== 2) ||
    !Number.isSafeInteger(state.arrived) ||
    state.arrived < 0 ||
    state.arrived > waves[state.wave].length ||
    !Number.isSafeInteger(state.nextAt) ||
    state.nextAt < -1 ||
    (tick !== undefined &&
      (state.shotAt > tick || state.nextAt > tick + regroupTicks)) ||
    state.enemies.length > state.arrived ||
    (state.phase !== "fighting" &&
      (state.enemies.length || state.nextAt !== -1)) ||
    (state.phase === "fighting" &&
      (state.nextAt === -1) !== (state.arrived === waves[state.wave].length))
  )
    return false;
  const available: string[] = waves[state.wave]
    .slice(0, state.arrived)
    .map(([kind]) => kind);
  for (const m of state.enemies) {
    if (
      !m ||
      !["wolf", "slime"].includes(m.kind) ||
      !available.includes(m.kind) ||
      m.zone !== "Outskirts" ||
      m.level !== 2 ||
      !Number.isFinite(m.x) ||
      !Number.isFinite(m.y) ||
      !Number.isSafeInteger(m.hp) ||
      m.hp < 1 ||
      m.hp > (m.kind === "wolf" ? 59 : 39) ||
      !Number.isSafeInteger(m.cd) ||
      m.cd < 0
    )
      return false;
    available.splice(available.indexOf(m.kind), 1);
    const a = m.threat;
    if (
      a &&
      (a.target !== p.id ||
        a.move !== (m.kind === "wolf" ? "Pounce" : "Slam") ||
        !Number.isSafeInteger(a.at) ||
        ![a.x, a.y, a.origin?.x, a.origin?.y].every(Number.isFinite))
    )
      return false;
  }
  return true;
}
