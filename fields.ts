import {
  type FarmState,
  type Planting,
  type Crop,
  type Work,
  type Soil,
} from "./field-types.ts";
import { pathCenter, pathId } from "./paths.ts";
import { dayTicks, seasonDays, rates } from "./clock.ts";
import { terrainAt } from "./terrain.ts";
import { coversNode } from "./footprints.ts";
import { fenceBlocked, fenceWaypoint, fieldReachable } from "./fence-grid.ts";
import { spend, roomFor } from "./inventory.ts";
import { trackFood } from "./needs.ts";
import { working } from "./activity.ts";
import { labelFood } from "./pantry.ts";
import { completeQuest } from "./quest-rewards.ts";
import { note, dist, type Player, type World, type Command } from "./world.ts";
import type { Resident } from "./residents.ts";
const crops: Crop[] = ["barley", "peas", "flax"];
const plans: Planting[] = [...crops, "fallow"];
const fallback = ["idle", "food", "wood", "stone", "fiber"];
const cleanName = /^[\p{L}\p{N} '’-]{1,24}$/u;
const count = () => ({ barley: 0, peas: 0, flax: 0 });
export function emptyFields(): FarmState {
  return {
    established: false,
    fallback: "idle",
    tiles: {},
    seeds: { barley: 6, peas: 6, flax: 6 },
    hoe: 0,
    compost: 0,
    queue: [],
    progress: 0,
    harvested: count(),
    stolen: 0,
    eaten: 0,
    damaged: 0,
    labor: 0,
  };
}
const seasonNumber = (w: World) =>
  Math.floor((w.t - w.spring) / (dayTicks * seasonDays));
export const fieldCapacity = (p: Player) =>
  24 +
  p.buildings.reduce(
    (sum, b) => sum + (b.kind === "farm" ? 24 * b.level : 0),
    0,
  );
export function soilAt(w: World, p: Player, id: number): Soil {
  if (p.fields.tiles[id]) return p.fields.tiles[id];
  const { x, y } = pathCenter(id),
    land = terrainAt(p.name, x, y, w.terrain);
  const fertility = Math.round(
    52 +
      land.moisture * 0.26 +
      10 * Math.sin(x / 121 + w.terrain.seed) +
      9 * Math.cos(y / 111),
  );
  return {
    id,
    name: "",
    plan: ["barley"],
    history: [],
    fertility,
    tilled: false,
    treated: false,
    debris: false,
    weeds: false,
    ...p.fields.savedSoil?.[id],
  };
}
function validCell(id: number) {
  if (!Number.isSafeInteger(id) || id <= 0 || id >= 128 * 96) return false;
  const { x, y } = pathCenter(id);
  return Math.abs(x) <= 915 && Math.abs(y) <= 550 && pathId(x, y) === id;
}
export function fieldReason(w: World, p: Player, id: number) {
  if (!validCell(id)) return "Outside the valley";
  if (p.fields.tiles[id]) return "";
  const q = pathCenter(id),
    ground = terrainAt(p.name, q.x, q.y, w.terrain);
  if (!ground.walkable || ground.slope > 0.19 || ground.surface === "gravel")
    return "Choose level, dry soil";
  if (p.paths[id]) return "Leave the path clear";
  if (
    [...p.buildings, ...p.projects, ...p.rubble].some((b) =>
      coversNode(b, { ...q, kind: "crop" }),
    )
  )
    return "A structure occupies this soil";
  if (
    w.nodes.some(
      (n) =>
        n.zone === p.name &&
        !n.ready &&
        dist(n, q) < (n.kind === "tree" || n.kind === "rock" ? 34 : 17),
    )
  )
    return "Clear the resource first";
  if (
    (Math.abs(q.x - 465) < 44 && Math.abs(q.y - 166) < 40) ||
    (Math.abs(q.x - 740) < 44 && Math.abs(q.y - 335) < 40)
  )
    return "Keep the trail open";
  return "";
}
export function cropFor(w: World, tile: Soil): Planting {
  const s = seasonNumber(w);
  return s % 4 === 3
    ? "fallow"
    : tile.plan[(s - Math.floor(s / 4)) % tile.plan.length];
}
export function growth(w: World, t: Soil) {
  if (!t.crop || t.sown === undefined || t.ripe === undefined) return 0;
  return Math.min(1, Math.max(0, (w.t - t.sown) / (t.ripe - t.sown)));
}
export function forecastYield(tile: Soil) {
  const repeated = tile.history.at(-1) === (tile.crop ?? tile.plan[0]);
  return Math.max(
    1,
    2 +
      Math.floor(tile.fertility / 25) -
      (repeated ? 1 : 0) -
      (tile.weeds ? 1 : 0),
  );
}
export function workDue(w: World, p: Player, t: Soil): Work | undefined {
  if (seasonNumber(w) % 4 === 3) return;
  if (t.debris) return "clear";
  if (t.crop) return w.t >= t.ripe! ? "harvest" : t.weeds ? "weed" : undefined;
  const crop = cropFor(w, t);
  if (crop === "fallow" || !p.fields.seeds[crop]) return;
  if (
    (seasonNumber(w) + 1) % 4 === 3 &&
    w.t + growTicks(p, crop) >
      w.spring + (seasonNumber(w) + 1) * seasonDays * dayTicks
  )
    return;
  return t.tilled ? "sow" : "till";
}
function growTicks(p: Player, crop: Crop) {
  return !p.farmDelivery && !p.fields.harvested[crop]
    ? 1200
    : crop === "peas"
      ? dayTicks * 0.8
      : crop === "flax"
        ? dayTicks * 1.2
        : dayTicks;
}
function tally(p: Player) {
  return Object.values(p.fields.tiles).filter((t) => t.crop).length;
}
function finish(w: World, p: Player, t: Soil, task: Work, r?: Resident) {
  const f = p.fields;
  if (task === "clear") t.debris = false;
  if (task === "weed") t.weeds = false;
  if (task === "compost") {
    if (!f.compost || t.treated) return;
    f.compost--;
    t.treated = true;
    t.fertility = Math.min(100, t.fertility + 18);
  }
  if (task === "till") {
    if (!r || r.kit.tool?.id !== "hoe" || !r.kit.tool.hp) {
      if (!f.hoe) return;
      f.hoe--;
    }
    t.tilled = true;
  }
  if (task === "sow") {
    const k = cropFor(w, t);
    if (k === "fallow" || !f.seeds[k] || t.crop || !t.tilled) return;
    f.seeds[k]--;
    t.crop = k;
    t.sown = w.t;
    t.ripe = w.t + growTicks(p, k);
    if (!f.established && tally(p) >= 4) {
      f.established = true;
      completeQuest(w, p, "farm");
      note(w, p, "Farm established · Meet Pip at King’s Crossing");
    }
  }
  if (task === "harvest" && t.crop && w.t >= t.ripe!) {
    const k = t.crop,
      n = forecastYield(t),
      kind = k === "flax" ? "fiber" : "food";
    if (r) {
      if (r.cargo) return;
      r.cargo = {
        amount: n,
        kind,
        farmLevel: 1,
        ...(k === "peas" ? { peas: true as const } : {}),
      };
      r.harvestedFarm = true;
    } else {
      if (roomFor(p, kind) < n) return;
      if (kind === "food") {
        labelFood(p, w.t, "pack", k === "peas" ? "peas" : "grain", n);
        trackFood(p, n);
      }
      p[kind] += n;
    }
    f.harvested[k] += n;
    if (f.seeds[k] < fieldCapacity(p)) f.seeds[k]++;
    const last = t.history.at(-1);
    t.fertility = Math.max(
      0,
      Math.min(
        100,
        t.fertility +
          (k === "peas" ? 3 : k === "flax" ? -5 : -7) +
          (last === k ? -8 : last ? 4 : 0),
      ),
    );
    t.history = [...t.history.slice(-5), k];
    t.tilled = false;
    t.treated = false;
    t.weeds = false;
    delete t.crop;
    delete t.ripe;
    delete t.sown;
  }
}
export function cancelFields(p: Player) {
  const f = p.fields;
  if (f.queue.length) p.target = null;
  f.queue = [];
  f.progress = 0;
  delete f.work;
  delete f.mixing;
  delete f.operator;
}
export function fieldCommand(w: World, p: Player, c: Command) {
  const key = c.key ?? "",
    f = p.fields;
  if (typeof key !== "string") return;
  const say = (s: string) => note(w, p, s);
  if (key === "cancel") {
    cancelFields(p);
    return say("Stopped fieldwork");
  }
  if (p.zone !== p.name || p.dead) return say("Return to your home clearing");
  if (key === "hoe") {
    if (f.hoe) return say("Your hand hoe still has uses");
    if (!p.buildings.some((b) => b.kind === "bench"))
      return say("Build a Trestle Bench first");
    if (!spend(p, { wood: 2, flake: 2, plantCord: 1 }))
      return say("Need 2 wood, 2 flakes and 1 plant cord");
    f.hoe = 120;
    return say("Hand hoe ready · 120 uses");
  }
  if (key === "mix") {
    if (!spend(p, { fiber: 2 })) return say("Store 2 fiber for compost");
    f.compost++;
    return say("Mixed compost");
  }
  if (key.startsWith("seed:")) {
    const k = key.slice(5) as Crop;
    if (!crops.includes(k) || f.seeds[k] + 4 > fieldCapacity(p))
      return say("Seed storage full or unknown crop");
    if (p.gold < 2) return say("Need 2 gold");
    p.gold -= 2;
    f.seeds[k] += 4;
    return say("Bought 4 " + k + " seeds");
  }
  if (key.startsWith("pip:")) {
    const job = key.slice(4) as FarmState["fallback"];
    if (!fallback.includes(job)) return;
    f.fallback = job;
    return say("Pip’s fallback · " + job);
  }
  if (
    !Array.isArray(c.cells) ||
    !c.cells.length ||
    c.cells.length > 100 ||
    !c.cells.every(validCell)
  )
    return say("Select 1–100 soil cells");
  const ids = [...new Set(c.cells)];
  if (key.startsWith("plan:")) {
    const plan = key.slice(5).split(",") as Planting[];
    if (
      !plan.length ||
      plan.length > 3 ||
      !plan.every((k) => plans.includes(k))
    )
      return say("Choose up to three crops");
    const valid = ids.filter((id) => !fieldReason(w, p, id));
    if (!valid.length) return say(fieldReason(w, p, ids[0]));
    if (
      valid.filter((id) => !f.tiles[id]).length + Object.keys(f.tiles).length >
      400
    )
      return say("At most 400 cultivated cells");
    for (const id of valid) {
      const t = (f.tiles[id] ??= soilAt(w, p, id));
      t.plan = plan.slice();
    }
    if (
      f.established &&
      (p.recruits.includes("farm") || p.specialists.includes("farm"))
    )
      completeQuest(w, p, "produce");
    return say(
      "Planned " +
        valid.length +
        " cells" +
        (valid.length < ids.length ? " · Skipped blocked cells" : ""),
    );
  }
  const tiles = ids.map((id) => f.tiles[id]).filter(Boolean);
  if (!tiles.length) return say("Set a planting plan first");
  if (key.startsWith("name:")) {
    const name = key.slice(5).trim();
    if (!cleanName.test(name))
      return say("Use up to 24 letters, numbers or spaces");
    for (const t of tiles) t.name = name;
    return say("Named " + tiles.length + " cells");
  }
  if (key === "remove") {
    for (const t of tiles)
      if (!t.crop) {
        f.savedSoil ??= {};
        f.savedSoil[t.id] = {
          fertility: t.fertility,
          history: t.history,
          treated: t.treated,
        };
        delete f.tiles[t.id];
      }
    return say("Released empty cells · Soil history kept");
  }
  if (key !== "work" && key !== "compost") return;
  cancelFields(p);
  f.operator = p.controlledCharacterId;
  f.mixing = key === "compost";
  f.queue = tiles
    .filter((t) =>
      f.mixing ? !t.treated && t.fertility < 100 : !!workDue(w, p, t),
    )
    .map((t) => t.id);
  if (!f.queue.length)
    return say("Nothing due · Check the season, plan and seeds");
  p.focus = "";
  p.harvest = -1;
  p.target = null;
  return say(f.queue.length + " cells queued");
}

export function tickFieldwork(w: World, p: Player) {
  const f = p.fields;
  if (!f.queue.length) return;
  const stop = (text: string) => {
    cancelFields(p);
    note(w, p, text);
  };
  if (
    p.dead ||
    p.zone !== p.name ||
    p.sleepUntil ||
    p.cart.hitched ||
    p.controlledCharacterId !== f.operator
  )
    return stop("Fieldwork paused");
  const t = f.tiles[f.queue[0]];
  const task =
    t &&
    (f.mixing
      ? !t.treated && t.fertility < 100
        ? "compost"
        : undefined
      : workDue(w, p, t));
  if (!task) {
    f.queue.shift();
    f.progress = 0;
    delete f.work;
    return;
  }
  if (task === "compost" && !f.compost) return stop("Out of compost");
  if (task === "till" && !f.hoe)
    return stop("Craft a hand hoe at the Trestle Bench");
  if (
    task === "harvest" &&
    roomFor(p, t.crop === "flax" ? "fiber" : "food") < forecastYield(t)
  )
    return stop("Make room in your pack");
  const target = pathCenter(t.id);
  if (dist(p, target) > 28 || fenceBlocked(p, p, target)) {
    const next = fenceWaypoint(p, p, target, "player");
    if (!next) return stop("Open a gate to reach this soil");
    p.target = { ...next };
    p.focus = "";
    return;
  }
  p.target = null;
  if (f.work !== task) {
    f.progress = 0;
    f.work = task;
  }
  if (p.cool > w.t || p.motion.rollUntil > w.t || p.motion.jumpUntil > w.t)
    return;
  p.action = "gather";
  p.anim = w.t + 4;
  f.labor++;
  working(p, w.t, task === "till" ? "Building" : "Gathering");
  f.progress +=
    rates(p).work / (task === "till" ? 24 : task === "harvest" ? 18 : 12);
  if (f.progress < 1) return;
  finish(w, p, t, task);
  f.progress = 0;
  delete f.work;
  // One visit clears, tills and plants. Leave a harvested tile for the next order.
  if (f.mixing || task === "harvest" || !workDue(w, p, t)) f.queue.shift();
  if (!f.queue.length) {
    cancelFields(p);
    note(w, p, "Fieldwork complete");
  }
}

// Only old worlds and furnished scenarios receive a planted plot. A newly
// constructed shed never grants crops. Keep the original structure and bins.
export function seedLegacyFarm(w: World, p: Player) {
  const f = p.fields;
  if (Object.keys(f.tiles).length) return;
  for (const b of p.buildings.filter((b) => b.kind === "farm")) {
    f.established = true;
    f.hoe = 120;
    if (b.placed && !b.placed.some((x) => x.index === 2)) continue;
    const count = Math.min(400 - Object.keys(f.tiles).length, 8 + b.level * 3);
    let placed = 0;
    for (let ring = 1; ring < 22 && placed < count; ring++)
      for (let j = -ring; j <= ring && placed < count; j++)
        for (let i = -ring; i <= ring && placed < count; i++) {
          if (Math.max(Math.abs(i), Math.abs(j)) !== ring) continue;
          const id = pathId(b.x + i * 32, b.y + j * 24);
          if (f.tiles[id] || fieldReason(w, p, id)) continue;
          const t = (f.tiles[id] = soilAt(w, p, id));
          t.name = "Homestead";
          t.tilled = true;
          if (seasonNumber(w) % 4 !== 3) {
            t.crop = "barley";
            t.sown = w.t;
            t.ripe = w.t + 100 + placed * 850;
          }
          placed++;
        }
  }
}
function safe(n: number) {
  return Number.isSafeInteger(n) && n >= 0;
}
export function restoreFields(w: World, p: Player) {
  if (p.fields === undefined) {
    p.fields = emptyFields();
    seedLegacyFarm(w, p);
    return;
  }
  const f = p.fields;
  const soilOK = (t: Pick<Soil, "fertility" | "history" | "treated">) =>
    t &&
    safe(t.fertility) &&
    t.fertility <= 100 &&
    Array.isArray(t.history) &&
    t.history.length <= 6 &&
    t.history.every((c) => crops.includes(c)) &&
    typeof t.treated === "boolean";
  if (
    !f ||
    typeof f !== "object" ||
    typeof f.tiles !== "object" ||
    typeof f.established !== "boolean" ||
    !fallback.includes(f.fallback) ||
    !f.tiles ||
    Array.isArray(f.tiles) ||
    Object.keys(f.tiles).length > 400 ||
    !f.seeds ||
    !f.harvested ||
    ![
      f.fallbackTicks ?? 0,
      f.scraps ?? 0,
      f.hoe,
      f.compost,
      f.eaten,
      f.damaged,
      f.stolen,
      f.labor,
      ...crops.flatMap((k) => [f.seeds[k], f.harvested[k]]),
    ].every(safe) ||
    f.hoe > 120 ||
    !Array.isArray(f.queue) ||
    new Set(f.queue).size !== f.queue.length ||
    f.queue.length > 100 ||
    !f.queue.every(validCell) ||
    !Number.isFinite(f.progress) ||
    f.progress < 0 ||
    f.progress >= 1 ||
    (f.work !== undefined &&
      !["till", "clear", "weed", "sow", "harvest", "compost"].includes(
        f.work,
      )) ||
    (f.mixing !== undefined && typeof f.mixing !== "boolean") ||
    (f.operator !== undefined && !safe(f.operator))
  )
    throw Error("Invalid field orders");
  for (const [key, t] of Object.entries(f.tiles)) {
    if (
      !soilOK(t) ||
      (t.lastSeason !== undefined && !safe(t.lastSeason)) ||
      !validCell(t.id) ||
      String(t.id) !== key ||
      typeof t.name !== "string" ||
      (t.name && !cleanName.test(t.name)) ||
      !Array.isArray(t.plan) ||
      !t.plan.length ||
      t.plan.length > 3 ||
      !t.plan.every((k) => plans.includes(k)) ||
      ![t.tilled, t.debris, t.weeds].every((x) => typeof x === "boolean") ||
      (t.crop !== undefined
        ? !crops.includes(t.crop) ||
          !safe(t.sown!) ||
          t.sown! > w.t ||
          !safe(t.ripe!) ||
          t.ripe! <= t.sown!
        : t.sown !== undefined || t.ripe !== undefined)
    )
      throw Error("Invalid field tile");
  }
  for (const [key, t] of Object.entries(f.savedSoil ?? {}))
    if (
      !validCell(+key) ||
      String(+key) !== key ||
      !soilOK(t) ||
      Object.keys(t).some(
        (k) => !["fertility", "history", "treated"].includes(k),
      )
    )
      throw Error("Invalid soil record");
}
export function growFields(w: World, p: Player, lost: number) {
  const f = p.fields;
  if (lost) {
    const n = lost + (f.scraps ?? 0);
    f.scraps = n % 2;
    f.compost += Math.floor(n / 2);
  }
  const boundary = (w.t - w.spring) % (seasonDays * dayTicks) === 0;
  if (!boundary && w.t % 300 !== 0) return;
  for (const t of Object.values(f.tiles)) {
    if (boundary) {
      const previous = cropFor({ ...w, t: w.t - 1 }, t);
      if (previous === "fallow" && !t.crop && seasonNumber(w) % 4 !== 0)
        t.fertility = Math.min(100, t.fertility + 12);
      if (seasonNumber(w) % 4 === 3) {
        if (t.crop) {
          t.debris = true;
          t.weeds = false;
          t.tilled = false;
          delete t.crop;
          delete t.sown;
          delete t.ripe;
        }
      }
    }
    if (t.crop && growth(w, t) >= 0.5 && t.lastSeason !== t.sown) {
      t.lastSeason = t.sown;
      if ((t.id + Math.floor(t.sown! / dayTicks)) % 3 === 0) t.weeds = true;
    }
  }
}

// One reservation per worker. A player order or an interrupted job releases
// the reservation on the next pass. The physical tile is checked on arrival.
const jobs = new WeakMap<
  Player,
  { tick: number; tasks: Map<number, Soil>; claimed: Set<number> }
>();
export function fieldTask(
  w: World,
  p: Player,
  r: Resident,
  reserve = false,
): Soil | undefined {
  if (seasonNumber(w) % 4 === 3) return;
  let cache = jobs.get(p);
  if (!cache || cache.tick !== w.t) {
    cache = { tick: w.t, tasks: new Map(), claimed: new Set(p.fields.queue) };
    jobs.set(p, cache);
  }
  if (cache.tasks.has(r.id)) return cache.tasks.get(r.id);
  let best: Soil | undefined,
    bestScore = Infinity;
  for (const t of Object.values(p.fields.tiles)) {
    if (cache.claimed.has(t.id)) continue;
    const task = workDue(w, p, t);
    if (
      !task ||
      (task === "till" &&
        !p.fields.hoe &&
        !(r.kit.tool?.id === "hoe" && r.kit.tool.hp))
    )
      continue;
    const at = pathCenter(t.id),
      score =
        (task === "harvest" ? 0 : task === "weed" ? 2000 : 4000) +
        dist(r, at) -
        (r.fieldCell === t.id ? 1000 : 0);
    if (score >= bestScore || !fieldReachable(p, r, at)) continue;
    best = t;
    bestScore = score;
  }
  if (best && reserve) {
    cache.tasks.set(r.id, best);
    cache.claimed.add(best.id);
  }
  return best;
}
export function tendField(
  w: World,
  p: Player,
  r: Resident,
  t: Soil,
  approach: (
    p: Player,
    r: Resident,
    at: { x: number; y: number },
    stop: number,
  ) => boolean,
  rate: number,
) {
  const task = workDue(w, p, t);
  if (!task) return false;
  if (r.fieldCell !== t.id || r.fieldTask !== task) {
    r.progress = 0;
    r.fieldCell = t.id;
    r.fieldTask = task;
  }
  if (!approach(p, r, pathCenter(t.id), 39)) {
    r.status = "To farm";
    return false;
  }
  r.status = "Farming";
  p.fields.labor++;
  working(r, w.t, task === "till" ? "Building" : "Gathering");
  r.progress += rate;
  if (r.progress < fieldWorkTicks(task)) return false;
  r.progress = 0;
  delete r.fieldTask;
  finish(w, p, t, task, r);
  if (r.cargo) {
    r.status = "Hauling";
    delete r.fieldCell;
  }
  return true;
}

export const fieldWorkTicks = (task: Work) =>
  task === "till" ? 48 : task === "harvest" ? 40 : 24;
