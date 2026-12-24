import { fight } from "./combat.ts";
import { emit } from "./feedback.ts";
import { rescueVictory } from "./tutorial.ts";
import { rescueUnlocked } from "./unlocks.ts";
import { dist, mob, note, type Mob, type Player, type World } from "./world.ts";

export const mossSpot = { x: -330, y: -140 };
export const mossSprite = "npc8";
export function rescueState() {
  return {
    phase: "waiting" as "waiting" | "fighting" | "saved",
    enemies: [] as Mob[],
    shotAt: -1,
  };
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
    encounter.enemies.push(
      mob("Outskirts", "wolf", -222, -156, 2),
      mob("Outskirts", "slime", -450, -130, 2),
    );
    encounter.shotAt = -1;
    note(w, p, "Moss is covering you · Defeat the wolf and slime");
  }
  if (p.dead || p.zone !== "Outskirts" || dist(p, mossSpot) > 385) {
    p.rescue = rescueState();
    if (!p.dead && p.zone === "Outskirts")
      note(w, p, "Regroup near Moss to try again");
    return;
  }
  if (!encounter.enemies.length) {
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
    fight(w, enemy, p, p.id);
    if (p.dead) {
      p.rescue = rescueState();
      return;
    }
  }
}

export function validRescue(p: Player) {
  const state = p.rescue;
  if (
    !state ||
    !["waiting", "fighting", "saved"].includes(state.phase) ||
    !Number.isSafeInteger(state.shotAt) ||
    state.shotAt < -1 ||
    !Array.isArray(state.enemies) ||
    state.enemies.length > 2 ||
    (state.phase !== "fighting" && state.enemies.length)
  )
    return false;
  const seen = new Set<string>();
  for (const m of state.enemies) {
    if (
      !m ||
      !["wolf", "slime"].includes(m.kind) ||
      seen.has(m.kind) ||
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
    seen.add(m.kind);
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
