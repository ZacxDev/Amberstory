import { dayTicks, hourTicks, seasonDays } from "./clock.ts";
import { available, spend } from "./inventory.ts";
import { coversNode } from "./footprints.ts";
import { emit } from "./feedback.ts";
import {
  dryGround,
  emptyFences,
  fenceBlocked,
  fenceEnds,
  fenceIds,
  fenceWaypoint,
  firstFence,
  enclosed,
  type Fence,
} from "./fence-grid.ts";
import { pathCenter, pathId } from "./paths.ts";
import { onLand } from "./terrain.ts";
import { waypoint } from "./resident-routing.ts";
import { season } from "./seasons.ts";
import {
  dist,
  interactionReach,
  note,
  type World,
  type Player,
  type Command,
  type Point,
  type Mob,
} from "./world.ts";
import type { Soil } from "./field-types.ts";
import type { Boar } from "./wildlife.ts";
import type { Prey } from "./prey.ts";
export {
  emptyFences,
  fenceEnds,
  fenceEdge,
  fenceLine,
  nearestEdge,
  enclosed,
  type Fence,
} from "./fence-grid.ts";

const strength = 20,
  maximum = 1024;
const actions = ["place", "gate", "toggle", "remove", "repair"] as const;
type Action = (typeof actions)[number];
function validEdge(id: number) {
  return (
    Number.isSafeInteger(id) &&
    id >= 0 &&
    id < 128 * 192 &&
    fenceEnds(id).every(dryGround)
  );
}
function midpoint(id: number) {
  const [a, b] = fenceEnds(id);
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
}
export function restoreFences(p: Player) {
  if (p.fences === undefined) p.fences = emptyFences();
  if (
    !p.fences ||
    typeof p.fences !== "object" ||
    Array.isArray(p.fences) ||
    Object.keys(p.fences).length > maximum
  )
    throw Error("Invalid fence map");
  for (const [key, s] of Object.entries(p.fences)) {
    if (
      String(Number(key)) !== key ||
      !validEdge(Number(key)) ||
      !s ||
      Array.isArray(s) ||
      Object.keys(s).some(
        (k) => !["hp", "gate", "open", "passing"].includes(k),
      ) ||
      !Number.isSafeInteger(s.hp) ||
      s.hp < 0 ||
      s.hp > strength ||
      (s.gate !== undefined && s.gate !== true) ||
      (s.open !== undefined && (s.open !== true || !s.gate || !s.hp)) ||
      (s.passing !== undefined &&
        (!s.gate ||
          !s.hp ||
          s.open ||
          !Number.isSafeInteger(s.passing) ||
          s.passing < 1 ||
          s.passing > 6))
    )
      throw Error("Invalid fence segment");
  }
  const v = p.fields?.grazer;
  if (
    v !== undefined &&
    (!v ||
      !Number.isSafeInteger(v.day) ||
      v.day < 0 ||
      !["boar", "rabbit"].includes(v.kind) ||
      !Number.isSafeInteger(v.index) ||
      v.index < 0 ||
      !Number.isSafeInteger(v.cell) ||
      (v.cell !== -1 && !dryGround(pathCenter(v.cell))))
  )
    throw Error("Invalid field visitor");
}
const cost = (key: Action) =>
  key === "gate" ? 2 : key === "place" || key === "repair" ? 1 : 0;
export function fenceReason(w: World, p: Player, key: Action, id: number) {
  if (p.zone !== p.name || p.dead || p.offline)
    return "Build outside in your own town";
  if (!validEdge(id)) return "Choose dry land";
  const prior = p.fences[id],
    at = midpoint(id);
  if (key === "place") {
    if (prior) return "Fence already here";
    if (fenceIds(p).length >= maximum) return "Fence limit reached";
    if (
      [...p.buildings, ...p.projects, ...p.rubble].some((b) =>
        coversNode(b, { ...at, kind: "fence" }),
      )
    )
      return "Keep structures clear";
    if (
      w.nodes.some(
        (n) =>
          n.zone === p.name &&
          !n.ready &&
          ["tree", "rock", "ore"].includes(n.kind) &&
          dist(n, at) < 17,
      )
    )
      return "Clear the tree or rock first";
  } else {
    if (!prior) return "Select an existing fence";
    if (key === "repair" && prior.hp === strength) return "Fence is intact";
    if (key === "gate" && (prior.gate || prior.hp < strength))
      return "Convert an intact panel into a gate";
    if (key === "toggle") {
      if (!prior.gate || !prior.hp) return "Select a working gate";
      if (dist(p, at) > interactionReach) return "Move closer to the gate";
    }
  }
  if (available(p, "wood") < cost(key)) return "Need " + cost(key) + " wood";
  return "";
}
export function fenceCommand(w: World, p: Player, c: Command) {
  if (c.op !== "fence") return false;
  const key = actions.find((k) => k === c.key),
    ids = c.cells;
  const fail = (s: string) => {
    note(w, p, s);
    return true;
  };
  if (
    !key ||
    !Array.isArray(ids) ||
    !ids.length ||
    ids.length > 64 ||
    new Set(ids).size !== ids.length ||
    ((key === "toggle" || key === "gate") && ids.length !== 1)
  )
    return fail("Choose a fence segment or run");
  if (key === "place" && fenceIds(p).length + ids.length > maximum)
    return fail("Fence limit reached");
  for (const id of ids) {
    const why = fenceReason(w, p, key, id);
    if (why) return fail(why);
  }
  const wood = ids.length * cost(key);
  if (wood && !spend(p, { wood })) return fail("Need " + wood + " wood");
  const next = { ...p.fences };
  for (const id of ids) {
    const prior = next[id];
    if (key === "remove") delete next[id];
    else if (key === "toggle")
      next[id] = {
        hp: prior.hp,
        gate: true,
        ...(prior.open ? {} : { open: true }),
      };
    else
      next[id] = {
        hp: strength,
        ...(key === "gate" || prior?.gate ? { gate: true as const } : {}),
      };
  }
  p.fences = next;
  const result =
    key === "toggle"
      ? next[ids[0]].open
        ? "Gate open"
        : "Gate closed"
      : key === "gate"
        ? "Gate built"
        : (key === "place"
            ? "Placed"
            : key === "remove"
              ? "Removed"
              : "Repaired") +
          " " +
          ids.length +
          " fence " +
          (ids.length === 1 ? "panel" : "panels");
  note(w, p, result);
  return true;
}

function attackFence(w: World, p: Player, m: Mob, id: number) {
  const s = p.fences[id];
  if (!s?.hp || s.open || m.cd > w.t) return;
  m.cd = w.t + 24;
  if (s.hp === strength)
    note(
      w,
      p,
      s.gate
        ? "Raiders are forcing a field gate"
        : "Raiders are breaking a fence",
    );
  const damage = Math.min(s.hp, s.gate ? 5 : 2);
  s.hp -= damage;
  emit(w, { type: "hurt", zone: p.name, ...midpoint(id), damage });
  if (s.hp === 0) {
    delete s.passing;
    p.fences = { ...p.fences };
    note(
      w,
      p,
      s.gate
        ? "Raiders forced a field gate · Repair with 1 wood"
        : "Fence breached · Repair with 1 wood",
    );
  }
}
function vulnerable(w: World, t: Soil) {
  return (
    t.crop !== undefined &&
    t.sown !== undefined &&
    t.ripe !== undefined &&
    w.t >= t.sown + (t.ripe - t.sown) / 2
  );
}
function closestCrop(w: World, p: Player, a: Point, animals = false) {
  let best: Soil | undefined,
    distance = Infinity;
  for (const t of Object.values(p.fields.tiles)) {
    if (!vulnerable(w, t) || (animals && enclosed(p, t.id))) continue;
    const d = dist(a, pathCenter(t.id));
    if (d < distance) {
      best = t;
      distance = d;
    }
  }
  return best;
}
function losePlant(
  w: World,
  p: Player,
  t: Soil,
  loss: "stolen" | "damaged" | "eaten",
) {
  if (!t.crop) return;
  const crop = t.crop;
  delete t.crop;
  delete t.sown;
  delete t.ripe;
  t.debris = true;
  t.tilled = false;
  t.weeds = false;
  p.fields[loss]++;
  note(
    w,
    p,
    (loss === "stolen"
      ? "Raiders stole "
      : loss === "damaged"
        ? "Raiders trampled "
        : "Wildlife ate ") +
      crop +
      " · " +
      (t.name || "Plot") +
      " needs clearing",
  );
}

function moveToward(a: Point, to: Point, speed: number) {
  const f = Math.min(1, speed / (dist(a, to) || 1));
  return onLand(a.x + f * (to.x - a.x), a.y + f * (to.y - a.y));
}

// Existing guard interception, hero combat and town walls all take priority.
// A raider can spoil one plant before returning to its usual assault.
export function raidCrops(w: World, p: Player, m: Mob) {
  if (
    !p.underAttack ||
    (p.wallHP && m.role !== "pillager") ||
    !m.hp ||
    m.zone !== p.name ||
    m.route === undefined ||
    m.pillaged ||
    p.offline ||
    season(w) === "Winter"
  )
    return false;
  const t = closestCrop(w, p, m);
  if (!t) return false;
  const target = pathCenter(t.id);
  if (dist(m, target) < 11 && !fenceBlocked(p, m, target)) {
    if (m.cd <= w.t) {
      losePlant(w, p, t, t.ripe! <= w.t ? "stolen" : "damaged");
      m.pillaged = true;
      m.cd = w.t + 24;
    }
    return true;
  }
  const step = fenceWaypoint(p, m, target, "raider");
  if (!step) return false;
  const next = moveToward(m, step, 3);
  const blocked = firstFence(p, m, next);
  if (blocked === undefined) Object.assign(m, next);
  else attackFence(w, p, m, blocked);
  return true;
}

type Visitor = NonNullable<Player["fields"]["grazer"]>;
function guarded(w: World, p: Player, at: Point) {
  return (
    w.players.some(
      (hero) =>
        !hero.offline &&
        !hero.bot &&
        !hero.dead &&
        hero.zone === p.name &&
        dist(hero, at) < 118,
    ) ||
    p.residents.some(
      (r) =>
        r.hp &&
        !r.escort &&
        !r.fallen &&
        !r.wounded &&
        !r.controlled &&
        (r.job === "guard" || r.job === "archer") &&
        dist(r, at) < 180,
    )
  );
}
// Let a single rabbit visit the settlement from the edge of the valley,
// without turning an established town into a renewing hunting ground.
export function fieldVisitor(w: World, p: Player | undefined, a: Prey) {
  if (
    !p ||
    a.kind !== "rabbit" ||
    p.bot ||
    p.offline ||
    season(w) === "Winter" ||
    (w.t - w.spring) % (seasonDays * dayTicks) !== 8 * hourTicks - 1 ||
    !Object.values(p.fields.tiles).some((t) => vulnerable(w, t)) ||
    w.prey.some((other) => other.zone === a.zone && other.hp) ||
    w.boars.some((other) => other.zone === a.zone && other.hp)
  )
    return;
  const edge = { x: -870, y: -260 };
  if (!guarded(w, p, edge) && !enclosed(p, pathId(edge.x, edge.y))) return edge;
}
function visit(w: World, p: Player) {
  if (
    w.t % 200 !== 0 ||
    w.t % dayTicks < 8 * hourTicks ||
    w.t % dayTicks >= 16 * hourTicks ||
    p.bot ||
    p.underAttack ||
    season(w) === "Winter"
  )
    return;
  const day = Math.floor(w.t / dayTicks);
  if (p.fields.grazer?.day === day) return;
  const rabbit = w.prey.findIndex(
    (a) =>
      a.hp && a.kind === "rabbit" && a.zone === p.name && a.fleeUntil <= w.t,
  );
  const boar = w.boars.findIndex(
    (a) => a.hp && a.zone === p.name && a.target < 0,
  );
  const kind: Visitor["kind"] =
    rabbit >= 0 && (day % 2 === 0 || boar < 0) ? "rabbit" : "boar";
  const index = kind === "rabbit" ? rabbit : boar;
  if (index < 0) return;
  const a = kind === "rabbit" ? w.prey[index] : w.boars[index];
  const t = closestCrop(w, p, a, true);
  if (!t || guarded(w, p, pathCenter(t.id))) return;
  p.fields.grazer = { day, kind, index, cell: t.id };
  note(
    w,
    p,
    (kind === "rabbit" ? "Rabbit" : "Boar") +
      " approaching " +
      (t.name || "crops") +
      " · Check the fence",
  );
}
export function grazing(
  w: World,
  p: Player | undefined,
  a: Prey | Boar,
  index: number,
) {
  const v = p?.fields?.grazer;
  if (
    !p ||
    !v ||
    v.cell < 0 ||
    v.day !== Math.floor(w.t / dayTicks) ||
    v.index !== index ||
    v.kind !== a.kind
  )
    return false;
  const t = p.fields.tiles[v.cell],
    target = pathCenter(v.cell);
  if (
    !t ||
    !vulnerable(w, t) ||
    !a.hp ||
    p.underAttack ||
    guarded(w, p, a) ||
    guarded(w, p, target) ||
    season(w) === "Winter" ||
    w.t % dayTicks >= 16 * hourTicks ||
    (a.kind === "boar" ? a.target >= 0 : a.fleeUntil > w.t)
  ) {
    v.cell = -1;
    return false;
  }
  if (dist(a, target) < 9 && !fenceBlocked(p, a, target)) {
    losePlant(w, p, t, "eaten");
    v.cell = -1;
    return true;
  }
  const crossing = fenceWaypoint(p, a, target, "animal");
  const step = crossing === target ? waypoint(p, a, target) : crossing;
  if (!step) {
    v.cell = -1;
    return false;
  }
  const next = moveToward(a, step, a.kind === "boar" ? 1.1 : 2.5);
  if (fenceBlocked(p, a, next)) {
    v.cell = -1;
    return false;
  }
  a.left = next.x < a.x;
  if (a.kind === "boar") a.moving = true;
  else {
    a.goal = null;
    a.stride++;
  }
  Object.assign(a, next);
  return true;
}

type Start = Point & { zone: string };
const positions = new WeakMap<Point, Start>();
export function tickFences(w: World) {
  let active = false;
  for (const p of w.players) {
    if (p.offline) continue;
    visit(w, p);
    const ids = fenceIds(p);
    if (!ids.length) continue;
    active = true;
    for (const id of ids) {
      const s = p.fences[id];
      if (s.passing && !--s.passing) delete s.passing;
    }
  }
  if (!active) return;
  // Keep original positions across roll, steering, pursuit and roaming code.
  for (const actor of [...w.players, ...w.mobs, ...w.boars, ...w.prey]) {
    const p = w.players.find((player) => actor.zone === player.name);
    if (p && !p.offline && fenceIds(p).length)
      positions.set(actor, { zone: actor.zone, x: actor.x, y: actor.y });
  }
}
export function finishFences(w: World) {
  if (!w.players.some((p) => fenceIds(p).length)) return;
  for (const actor of [...w.players, ...w.mobs, ...w.boars, ...w.prey]) {
    const start = positions.get(actor);
    if (!start || start.zone !== actor.zone) continue;
    positions.delete(actor);
    if (start.x === actor.x && start.y === actor.y) continue;
    const p = w.players.find((player) => actor.zone === player.name);
    if (!p || p.offline) continue;
    const barrier = firstFence(p, start, actor);
    if (barrier === undefined) continue;
    actor.x = start.x;
    actor.y = start.y;
    if ("motion" in actor) {
      actor.target = null;
      actor.focus = "";
      actor.harvest = -1;
      if (actor === p) note(w, p, "Fence · Use a gate or go around");
    } else if ("route" in actor && actor.route !== undefined && p.underAttack)
      attackFence(w, p, actor, barrier);
  }
}
