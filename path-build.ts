import { cobbleGate, met } from "./unlock-rules.ts";
import {
  defaultPaths,
  pathsFor,
  pathId,
  pathCenter,
  pathWidth,
  pathHeight,
  surfaces,
  type PathMap,
  type PathUndo,
} from "./paths.ts";
import { isRegion, protectedSpace } from "./public-works.ts";
import { bounds, onLand } from "./terrain.ts";
import { coversNode } from "./footprints.ts";
import { patches } from "./field-data.ts";
import { roomFor } from "./inventory.ts";
import { maturityTicks } from "./resource-calendar.ts";
import {
  note,
  type World,
  type Player,
  type Point,
  type Command,
} from "./world.ts";

export type Brush = "dirt" | "cobble" | "erase";
export const cobbleUnlocked = (p: Player) =>
  met(p, cobbleGate.need);
const price = surfaces.cobble.stone;
const legalId = (id: number) =>
  Number.isSafeInteger(id) && id >= 0 && id < 128 * 96;
function dryCell(id: number) {
  if (!legalId(id)) return false;
  const { x, y } = pathCenter(id);
  if (
    x < bounds.west ||
    x > bounds.east ||
    y < bounds.north ||
    y > bounds.south
  )
    return false;
  return [-1, 0, 1].every(
    (i) =>
      onLand(x + (i * pathWidth) / 2, y + pathHeight / 2).y >=
      y + pathHeight / 2,
  );
}
const fixed = new Set(
  Object.values(patches)
    .filter(([zone]) => zone === "town")
    .map(([, x, y]) => pathId(x, y)),
);
type Footprint = Parameters<typeof coversNode>[0];
const beneath = (site: Footprint, point: Point) =>
  coversNode(site, { ...point, kind: "path" });
function obstacle(w: World, p: Player, id: number) {
  if(p.zone===p.name&&p.fields.tiles[id])return "Remove the empty field tile first";
  if (!dryCell(id)) return "Choose dry ground inside your town";
  const point = pathCenter(id);
  if (
    w.publicWorks?.sites.some(
      (s) =>
        s.zone === p.zone &&
        Math.abs(s.x - point.x) < (s.kind === "lamp" ? 25 : 68) &&
        Math.abs(s.y - 12 - point.y) < 46,
    )
  )
    return "Keep structures clear";
  if (isRegion(p.zone)) {
    if (protectedSpace(p.zone, point, 30) && !defaultPaths(p.zone)[id])
      return "Leave the landmark clear";
    if (
      w.nodes.some(
        (n) => n.zone === p.zone && !n.ready && pathId(n.x, n.y) === id,
      )
    )
      return "Harvest this resource first";
    if (w.chests.some((c) => c.zone === p.zone && pathId(c.x, c.y) === id))
      return "Keep chests clear";
    return "";
  }
  if (fixed.has(id)) return "Keep the hive and flax clear";
  if (
    p.buildings.some((b) => beneath(b, point)) ||
    p.rubble.some((b) => beneath(b, point)) ||
    p.projects.some((j) => beneath(j, point))
  )
    return "A structure is in the way";
  const n = w.nodes.find(
    (n) =>
      n.zone === p.name &&
      !n.ready &&
      pathId(n.x, n.y) === id &&
      ["tree", "rock", "ore", "copperOre", "tinOre", "flintStone"].includes(
        n.kind,
      ),
  );
  if (n?.kind === "flintStone") return "Gather the flint first";
  if (n)
    return n.kind === "tree" ? "Chop the tree first" : "Mine the deposit first";
  return "";
}
function validStroke(ids: number[]) {
  return (
    Array.isArray(ids) &&
    ids.length > 0 &&
    ids.length <= 128 &&
    ids.every(legalId) &&
    new Set(ids).size === ids.length
  );
}

export function previewPath(w: World, p: Player, brush: Brush, ids: number[]) {
  const result = {
    cost: 0,
    refund: 0,
    reason: "",
    changes: [] as number[],
    blocked: [] as number[],
  };
  const regional = isRegion(p.zone);
  if ((!regional && p.zone !== p.name) || p.dead || p.offline)
    result.reason = "Build outdoors in your settlement or a shared region";
  else if (regional && brush === "erase")
    result.reason = "Shared roads cannot be removed";
  else if (!validStroke(ids)) result.reason = "Choose up to 128 tiles";
  else if (brush === "cobble" && !cobbleUnlocked(p))
    result.reason = "Build a Trestle Bench first";
  if (result.reason) return result;
  let blocked = "";
  const map = pathsFor(w, p.zone);
  for (const id of ids) {
    const was = map[id];
    if (
      regional &&
      (was === "boardwalk" || (brush === "dirt" && was === "cobble"))
    ) {
      result.blocked.push(id);
      blocked ||= "Existing roads cannot be downgraded";
      continue;
    }
    if (was === (brush === "erase" ? undefined : brush)) continue;
    const why = obstacle(w, p, id);
    if (why) {
      blocked ||= why;
      result.blocked.push(id);
      continue;
    }
    if (brush === "cobble") result.cost += price;
    if (was === "cobble") result.refund += price;
    result.changes.push(id);
  }
  if (!result.changes.length) result.reason = blocked;
  const funds = p.stone + (regional ? 0 : p.storage.stone);
  if (result.cost > funds)
    result.reason =
      "Need " + result.cost + " stone · " + (result.cost - funds) + " missing";
  return result;
}

function reimburse(p: Player, amount: number) {
  const carried = Math.min(roomFor(p, "stone"), amount);
  p.stone += carried;
  // syncStorage routes excess refunds through the existing pending supply queue.
  p.storage.stone += amount - carried;
}
function apply(w: World, p: Player, change: PathUndo, undo: boolean) {
  const map = { ...p.paths };
  const prior: PathUndo = { cells: change.cells, before: [] };
  let balance = 0;
  for (const [i, id] of change.cells.entries()) {
    const was = map[id],
      next = change.before[i];
    prior.before.push(was === "cobble" || was === "dirt" ? was : null);
    balance += price * (Number(next === "cobble") - Number(was === "cobble"));
    if (next) map[id] = next;
    else delete map[id];
  }
  if (balance > p.stone + p.storage.stone)
    return note(w, p, "Need " + balance + " stone to undo");
  if (balance > 0) {
    const carried = Math.min(p.stone, balance);
    p.stone -= carried;
    p.storage.stone -= balance - carried;
  } else if (balance < 0) reimburse(p, -balance);
  p.paths = map;
  for (const f of w.habitats.colonies[p.name]?.flowers ?? []) {
    if (map[pathId(f.x, f.y)]) {
      f.stage = "seed";
      f.age = 0;
      f.nectar = 0;
    }
  }
  p.pathUndo = undo ? undefined : prior;
  for (const n of w.nodes) {
    if (
      n.kind === "flintStone" ||
      n.zone !== p.name ||
      n.ready ||
      !map[pathId(n.x, n.y)]
    )
      continue;
    n.ready = w.t + maturityTicks(n);
    n.hits = 0;
  }
  note(
    w,
    p,
    (undo ? "Path edit undone" : "Path updated") +
      (balance ? " · " + (balance < 0 ? "+" : "") + -balance + " stone" : ""),
  );
}
export function pathCommand(w: World, p: Player, c: Command) {
  const regional = isRegion(p.zone);
  if ((!regional && p.zone !== p.name) || p.dead || p.offline) return;
  const brush = c.key;
  if (brush === "undo") {
    if (regional) return note(w, p, "Shared roads cannot be removed");
    const previous = p.pathUndo;
    if (!previous) return;
    for (const [i, id] of previous.cells.entries()) {
      if (previous.before[i] && obstacle(w, p, id))
        return note(w, p, "Clear the old route before undoing");
    }
    return apply(w, p, previous, true);
  }
  if (brush !== "dirt" && brush !== "cobble" && brush !== "erase") return;
  const edit = previewPath(w, p, brush, c.cells ?? []);
  if (edit.reason) return note(w, p, edit.reason);
  if (regional && edit.changes.length && brush !== "erase") {
    const overlay = { ...w.publicWorks.roads[p.zone] };
    for (const id of edit.changes) overlay[id] = brush;
    p.stone -= edit.cost;
    w.publicWorks.roads[p.zone] = overlay;
    return note(w, p, "Shared path · " + edit.changes.length + " tiles");
  }
  if (edit.changes.length)
    apply(
      w,
      p,
      {
        cells: edit.changes,
        before: edit.changes.map(() => (brush === "erase" ? null : brush)),
      },
      false,
    );
}

// Buildings take precedence. Do not disturb an unrelated stroke's undo.
export function cutPath(p: Player, site: Footprint, refund = true) {
  let map: PathMap | undefined;
  let amount = 0;
  for (const key of Object.keys(p.paths)) {
    const id = Number(key);
    if (!beneath(site, pathCenter(id))) continue;
    map ??= { ...p.paths };
    if (map[id] === "cobble") amount += price;
    delete map[id];
  }
  if (map) p.paths = map;
  if (p.pathUndo?.cells.some((id) => beneath(site, pathCenter(id))))
    p.pathUndo = undefined;
  if (amount && refund) reimburse(p, amount);
}
export function validPaths(p: Player) {
  const map = p.paths,
    undo = p.pathUndo;
  if (!map || typeof map !== "object" || Array.isArray(map)) return false;
  const original = defaultPaths("town");
  for (const [k, v] of Object.entries(map)) {
    const id = Number(k);
    if (
      String(id) !== k ||
      !legalId(id) ||
      (v !== "dirt" && v !== "cobble") ||
      ((fixed.has(id) || !dryCell(id)) && original[id] !== v)
    )
      return false;
  }
  if (undo === undefined) return true;
  return (
    !!undo &&
    validStroke(undo.cells) &&
    Array.isArray(undo.before) &&
    undo.before.length === undo.cells.length &&
    undo.cells.every(
      (id, i) =>
        dryCell(id) &&
        !fixed.has(id) &&
        [null, "cobble", "dirt"].includes(undo.before[i]),
    )
  );
}
