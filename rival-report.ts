import {effortReport} from "./tactics.ts";
import { handoffReport } from "./handoff-metrics.ts";
// Only local solo diagnostics use these projections. Never send a Player,
// World, resident, private room identifier or raw command to the recorder.
import {
  forestReserve,
  rivalEvents,
  rivalGoals,
  rivalIntent,
} from "./rivals.ts";
import { owned } from "./inventory.ts";
import { timeAt } from "./clock.ts";
import type { Player, World } from "./world.ts";

export function rivalStock(p: Player) {
  return {
    food: owned(p, "food"),
    wood: owned(p, "wood"),
    stone: owned(p, "stone"),
    fiber: owned(p, "fiber"),
  };
}
function actor(p: Player) {
  return {
    id: p.id,
    zone: p.zone,
    x: Math.round(p.x),
    y: Math.round(p.y),
    hp: p.hp,
    hunger: Math.round(p.hunger),
    rest: Math.round(p.rest),
    stamina: Math.round(p.stamina),
    effort: effortReport(p),
    dead: p.dead,
  };
}
export function gameReport(
  w: World,
  p: Player,
  mode: "playtest" | "campaign",
  speed = 1,
  paused = false,
) {
  const time = timeAt(w.t);
  return {
    mode,
    speed,
    paused,
    day: time.day,
    hour: time.hour,
    minute: time.minute,
    hero: actor(p),
    handoffs: handoffReport(p),
    forest: forestReserve(w),
    rivals: w.players
      .filter((a) => a.bot)
      .map((a) => ({
        ...actor(a),
        stock: rivalStock(a),
        goals: rivalGoals(a, w),
        intent: rivalIntent(a),
        workers: a.workers,
        underAttack: !!a.underAttack,
        hungryResidents: a.residents.filter((r) => r.hunger <= 25).length,
        carriedFood: a.food,
        storedFood: a.storage.food,
        people: a.residents.length,
        projects: a.projects.length,
        tools: {
          axe: a.toolCondition.axe?.hp ?? 0,
          pickaxe: a.toolCondition.pickaxe?.hp ?? 0,
          hammer: a.toolCondition.hammer?.hp ?? 0,
          spear: a.toolCondition.spear?.hp ?? 0,
        },
        target: a.target
          ? [Math.round(a.target.x), Math.round(a.target.y)]
          : null,
        node: a.harvest,
        logging: a.skills.logging,
        events: rivalEvents(a)
          .slice(-4)
          .map((e) => [e.tick, e.event, e.from, e.to, e.distance]),
      })),
  };
}
