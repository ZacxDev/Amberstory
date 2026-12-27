// Numeric observations only. A playtest series is separate from the world,
// checkpoints, and any generated or published Atlas file.
import { dayTicks, hungry } from "./clock.ts";
import { foodForecast } from "./needs.ts";
import { nightRisk } from "./night-risk.ts";
import { playerProgress } from "./progression.ts";
import { townLevel } from "./town.ts";
import type { World } from "./world.ts";

export const historyKey = "amberstory.playtest.history.1";
const limit = 1200;
export function sample(w: World, raids: number, shortage: number) {
  const p = w.players[0],
    crew = p.residents,
    food = foodForecast(p);
  return {
    tick: w.t,
    season: 1 + (Math.floor((w.t - w.spring) / dayTicks / 7) % 4),
    heated: p.hearths?.heated.length ?? 0,
    firewood: p.hearths?.burnt ?? 0,
    food: p.storage.food,
    spoiled: p.pantry.spoiled ?? 0,
    preserved: [...p.pantry.shelf, ...p.pantry.pack].reduce(
      (n, b) => n + (b.food === "smoked" || b.food === "dried" ? b.count : 0),
      0,
    ),
    held: p.pending.food,
    carried: p.food,
    production: food.production,
    demand: food.daily,
    net: food.net,
    residents: crew.length,
    leaving: crew.filter((r) => r.leavingFor !== undefined).length,
    emigrated: p.civilian.emigrated ?? 0,
    lostOnTrail: p.civilian.diedTravelling ?? 0,
    able: crew.filter((r) => r.hp > 0 && !r.wounded && !r.fallen).length,
    hungry: crew.filter((r) => r.hunger <= hungry).length,
    shortage,
    fallen: crew.filter((r) => r.fallen).length,
    wounded: crew.filter((r) => r.wounded).length,
    needs: crew.filter((r) => !r.bed || r.need).length,
    militia: crew.filter((r) => r.militia).length,
    threats: w.mobs.filter((m) => m.zone === p.name && m.hp > 0).length,
    buildings: p.buildings.length,
    rubble: p.rubble.length,
    wall: p.wallHP,
    health: p.health,
    danger: nightRisk(w, p).score,
    raids,
    victories: p.defenses,
    wood: p.storage.wood,
    stone: p.storage.stone,
    gold: p.gold,
    quests: Object.keys(p.questHistory).length,
    level: playerProgress(p.xp).level,
    townLevel: townLevel(p),
    hp: p.hp,
    hunger: p.hunger,
    gluttony: p.foodSkills?.gluttony ?? 0,
    fasting: p.foodSkills?.fasting ?? 0,
    fastMinutes: Math.floor((p.foodSkills?.consecutive ?? 0) / 25),
    rest: Math.round(p.rest),
  };
}
type Frame = ReturnType<typeof sample>;
export type History = {
  scenario: string;
  seed: number;
  stride: number;
  frames: Frame[];
};
export function timeline(w: World, scenario: string, previous?: History) {
  const seed = w.terrain.seed;
  const data: History = previous ?? {
    scenario,
    seed,
    stride: dayTicks / 120,
    frames: [],
  };
  const frames = data.frames;
  let raids = frames.at(-1)?.raids ?? 0,
    shortage = frames.at(-1)?.shortage ?? 0;
  let fighting = previous ? w.players[0].underAttack : false;
  let last = w.t;
  if (!previous) frames.push(sample(w, raids, shortage));
  function observe() {
    if (w.t <= last) return;
    last = w.t;
    const p = w.players[0];
    if (p.underAttack && !fighting) raids++;
    fighting = p.underAttack;
    if (p.residents.some((r) => r.hunger <= hungry)) shortage++;
    if (w.t - frames.at(-1)!.tick >= data.stride) {
      if (frames.length >= limit) {
        frames.splice(
          0,
          frames.length,
          ...frames.filter((_, i) => i % 2 === 0),
        );
        data.stride *= 2;
      }
      frames.push(sample(w, raids, shortage));
    }
  }
  return {
    observe,
    read(): History {
      const history = frames.slice();
      if (history.at(-1)?.tick === w.t) history.pop();
      history.push(sample(w, raids, shortage));
      return { ...data, frames: history };
    },
  };
}

export function localHistory(w: World, scenario: string) {
  let previous: History | undefined;
  try {
    const keys = Object.keys(sample(w, 0, 0));
    const v = JSON.parse(localStorage.getItem(historyKey) ?? "null");
    if (Array.isArray(v?.frames))
      for (const f of v.frames) {
        f.leaving ??= 0;
        f.emigrated ??= 0;
        f.lostOnTrail ??= 0;
        f.gluttony ??= 0;
        f.fasting ??= 0;
        f.fastMinutes ??= 0;
        f.season ??= 1;
        f.heated ??= 0;
        f.firewood ??= 0;
        f.spoiled ??= 0;
        f.preserved ??= 0;
      }
    if (
      v?.scenario === scenario &&
      v.seed === w.terrain.seed &&
      Array.isArray(v.frames) &&
      v.frames.length <= limit + 1 &&
      v.frames.at(-1)?.tick === w.t &&
      Number.isSafeInteger(v.stride) &&
      v.stride >= dayTicks / 120 &&
      v.frames.every(
        (row: Frame, i: number) =>
          Number.isSafeInteger(row.tick) &&
          (!i || row.tick > v.frames[i - 1].tick) &&
          Object.keys(row).length === keys.length &&
          keys.every((k) => Number.isFinite(row[k as keyof Frame])),
      )
    )
      previous = v;
  } catch {}
  const recorder = timeline(w, scenario, previous);
  return {
    observe: recorder.observe,
    save() {
      try {
        localStorage.setItem(historyKey, JSON.stringify(recorder.read()));
      } catch {
        clearHistory();
      }
    },
  };
}
export function clearHistory() {
  try {
    localStorage.removeItem(historyKey);
  } catch {}
}
