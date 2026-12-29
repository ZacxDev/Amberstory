import {effortReport,startEffort} from "./tactics.ts";
import { handoffMetrics, trackHandoffs } from "./handoff-metrics.ts";
import {
  forestReserve,
  rivalEvents,
  rivalGoals,
  rivalIntent,
} from "./rivals.ts";
import { preservedMeals, winterPlan } from "./seasons.ts";
import { activity, trackActivity } from "./rival-activity.ts";
import { materials } from "./inventory.ts";
import { playerProgress, skillNames, skillProgress } from "./progression.ts";
import { townLevel } from "./town.ts";
import { equippedGearLevels } from "./gear.ts";
import { rivalStock } from "./rival-report.ts";
import type { World, Player } from "./world.ts";

export const rivalKey = "amberstory.playtest.rivals.1";
function supplies(p: Player) {
  const stock: Record<string, number> = { ...rivalStock(p), gold: p.gold };
  // The core wood and stone totals already include branches and pebbles.
  for (const k of materials) {
    if (k in stock || k === "branch" || k === "pebble") continue;
    const count = p[k] + p.storage[k];
    if (count > 0) stock[k] = count;
  }
  return stock;
}
function sample(w: World) {
  return {
    tick: w.t,
    forest: forestReserve(w),
    towns: w.players.map((p) => ({
      stock: supplies(p),
      activity: activity(p),
      handoffs: handoffMetrics(p),
      level: playerProgress(p.xp).level,
      townLevel: townLevel(p),
      skills: skillNames.map((k) => skillProgress(p.skills[k], k).level),
      gear: equippedGearLevels(p),
      structures: p.buildings.reduce((sum, b) => sum + b.level, 0),
      goals: p.bot ? rivalGoals(p, w) : null,
      hp: p.hp,
      hunger: Math.round(p.hunger),
      rest: Math.round(p.rest),
      stamina:Math.round(p.stamina),
      effort:effortReport(p),
      hungry: p.residents.filter((r) => r.hunger <= 25).length,
      people: p.residents.length,
      fallen: p.residents.filter((r) => !r.hp || r.fallen).length,
      buildings: p.buildings.length,
      projects: p.projects.length,
      preserved: preservedMeals(p),
      target: winterPlan(w, p).meals,
      spoiled: p.pantry.spoiled ?? 0,
      cellar: Number(!!p.pantry.cellar),
      heated: p.hearths?.heated.length ?? 0,
      left: p.civilian.emigrated ?? 0,
      lost: p.civilian.diedTravelling ?? 0,
      tools: (["axe", "pickaxe", "hammer", "spear"] as const).map(
        (k) => p.toolCondition[k]?.hp ?? 0,
      ),
    })),
  };
}
type Point = [tick: number, zone: string, x: number, y: number];
type Entry = [tick: number, id: number, kind: string, detail: string];
type RecordData = {
  scenario: string;
  seed: number;
  stride: number;
  frames: ReturnType<typeof sample>[];
  paths: Point[][];
  events: Entry[];
};
function restore(w: World, scenario: string) {
  try {
    const v: RecordData = JSON.parse(localStorage.getItem(rivalKey) ?? "null");
    if (
      v?.scenario === scenario &&
      v.seed === w.terrain.seed &&
      v.frames.at(-1)?.tick === w.t &&
      Array.isArray(v.frames.at(-1)?.towns) &&
      Number.isSafeInteger(v.stride) &&
      v.stride >= 600 &&
      Array.isArray(v.frames) &&
      v.frames.length <= 242 &&
      Array.isArray(v.paths) &&
      v.paths.length === w.players.length &&
      v.paths.every(
        (p) => Array.isArray(p) && p.length <= 1001 && p.every(Array.isArray),
      ) &&
      Array.isArray(v.events) &&
      v.events.length <= 801 &&
      v.events.every(Array.isArray)
    )
      return v;
  } catch {}
}
// Log only changes. Preserve the last stationary point before a move so that
// playback never spreads a short walk over hours spent waiting at home.
export function rivalHistory(w: World, scenario: string, local = false) {
  const data: RecordData = (local && restore(w, scenario)) || {
    scenario,
    seed: w.terrain.seed,
    stride: 600,
    frames: [],
    paths: w.players.map(() => []),
    events: [],
  };
  for (const p of w.players)
    trackActivity(p, data.frames.at(-1)?.towns[p.id]?.activity);
  for(const p of w.players) trackHandoffs(p,data.frames.at(-1)?.towns[p.id]?.handoffs);
  for(const p of w.players)startEffort(p,data.frames.at(-1)?.towns[p.id]?.effort);
  const seen = new WeakSet<object>();
  const lastIntent = new Map<Player, unknown>();
  function observe() {
    let harvested = false;
    const last = data.frames.at(-1);
    if (!last || w.t - last.tick >= data.stride) {
      if (local && data.frames.length >= 240) {
        data.frames = data.frames.filter((_, i) => i % 2 === 0);
        data.stride *= 2;
      }
      data.frames.push(sample(w));
    }
    for (const p of w.players) {
      const path = data.paths[p.id] ?? (data.paths[p.id] = []);
      const prev = path.at(-1);
      const intent = rivalIntent(p);
      const changed = intent && lastIntent.get(p) !== intent;
      if (changed) {
        lastIntent.set(p, intent);
        data.events.push([
          w.t,
          p.id,
          "decision",
          [intent.action, intent.resource, intent.reason, intent.destination]
            .filter(Boolean)
            .join(" · "),
        ]);
      }
      let eventTime = false;
      if (p.bot)
        for (const item of rivalEvents(p)) {
          if (seen.has(item)) continue;
          seen.add(item);
          if (item.tick < data.frames[0].tick) continue;
          eventTime = true;
          if (item.event === "harvest") harvested = true;
          data.events.push([
            item.tick,
            p.id,
            item.event,
            item.from +
              " → " +
              item.to +
              (item.distance ? " · " + item.distance + " units" : ""),
          ]);
        }
      if (prev && !eventTime && !changed && w.t % 20 && prev[1] === p.zone)
        continue;
      const point: Point = [w.t, p.zone, Math.round(p.x), Math.round(p.y)];
      if (prev && prev.slice(1).every((n, i) => n === point[i + 1])) {
        const before = path.at(-2);
        if (before && before.slice(1).every((n, i) => n === point[i + 1]))
          path.pop();
      }
      path.push(point);
      if (local && path.length > 1000) path.splice(0, 100);
    }
    // Capture the exact stock and forest change when a leader finishes a node.
    if (
      harvested &&
      data.frames.at(-1)?.tick !== w.t &&
      (!local || data.frames.length < 240)
    )
      data.frames.push(sample(w));
    if (local && data.events.length > 800) data.events.splice(0, 100);
  }
  observe();
  return {
    observe,
    read() {
      const frames =
        data.frames.at(-1)?.tick === w.t
          ? data.frames
          : [...data.frames, sample(w)];
      return {
        ...data,
        frames,
        events: [...data.events].sort((a, b) => a[0] - b[0]),
      };
    },
  };
}
