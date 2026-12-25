import { type TerrainState, terrainAt, onLand } from "./terrain.ts";
import { defaultPaths, pathId } from "./paths.ts";
import { region, trails } from "./geography.ts";
import { coversNode } from "./footprints.ts";
import type { Player, World } from "./world.ts";
import { flintReturn } from "./resource-calendar.ts";

type Nodes = World["nodes"];
type Point = { x: number; y: number };

// Try the nearest broad stretch first, then spread the remaining deposits
// across the bend. Never consume the simulation's evolving loot RNG.
const bars = [0, -285, 250, -540, -715];
// The south landing is reserved even before anyone starts the bridge.
const landing = (zone: string, x: number, y: number) =>
  zone === "Crossroads" && Math.abs(x - 45) < 78 && y >= 304;
function bankPoint(
  nodes: Nodes,
  index: number,
  ordinal: number,
  state: TerrainState,
  owner?: Player,
) {
  const n = nodes[index];
  const zone = n.zone;
  const roads = owner?.paths ?? defaultPaths(zone);
  const nearby = nodes.filter((m) => m !== n && m.zone === zone);
  const obstructions = owner
    ? [...owner.buildings, ...owner.projects, ...owner.rubble]
    : [];
  const noise =
    Math.imul(
      (state.seed ^ Math.imul(index + 7, 0x9e3779b1)) >>> 0,
      0x85ebca6b,
    ) >>> 0;
  const start = bars[ordinal % bars.length] + (noise % 83) - 41;
  for (const gap of [50, 32, 21]) {
    for (let i = 0; i < 360; i++) {
      const x = start + (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 9;
      if (x < -880 || x > 475) continue;
      const edge = onLand(x, 565).y;
      for (let j = 0; j < 4; j++) {
        const y = edge - 5 - (((noise >>> 8) + j * 8) % 32);
        const cell = terrainAt(zone, x, y, state);
        if (!cell.walkable || !cell.flint || landing(zone, x, y)) continue;
        if (
          roads[pathId(x, y)] ||
          roads[pathId(x - 18, y)] ||
          roads[pathId(x + 18, y)] ||
          roads[pathId(x, y - 14)] ||
          roads[pathId(x, y + 14)]
        )
          continue;
        if (trails[region(zone)].some((e) => Math.hypot(e.x - x, e.y - y) < 75))
          continue;
        if (nearby.some((m) => Math.abs(m.x - x) < gap && Math.hypot(m.x - x, m.y - y) < gap)) continue;
        if (obstructions.some((b) => coversNode(b, { x, y, kind: n.kind })))
          continue;
        return { x, y };
      }
    }
  }
}

// Run after road clearance, which may otherwise move a nodule inland.
// Leave the first four hand stones in every town within easy reach.
export function placeRiverDeposits(nodes: Nodes, state: TerrainState) {
  const counts = new Map<string, number>();
  nodes.forEach((n, i) => {
    if (n.kind !== "flintStone" && n.kind !== "pebble") return;
    const key = n.zone + n.kind;
    const count = counts.get(key) ?? 0;
    counts.set(key, count + 1);
    if (n.kind === "pebble" && count < 4) return;
    const pt = bankPoint(nodes, i, count, state);
    if (pt) Object.assign(n, pt);
    else if (n.kind === "flintStone")
      throw Error("No clear gravel for " + n.zone);
  });
}

export function migrateRiverDeposits(w: World, layout: Nodes) {
  w.nodes.forEach((n, i) => {
    if (n.kind !== "flintStone" && n.kind !== "pebble") return;
    const base = layout[i];
    if (!base || base.kind !== n.kind || base.zone !== n.zone) return;
    // A cooldown already in the past denotes a nodule taken before flint
    // could return. Start its wait now instead of restoring them all at once.
    if (n.kind === "flintStone" && n.ready && n.ready <= w.t)
      n.ready = flintReturn(w, i);
    const owner = w.players.find((p) => p.name === n.zone);
    const blocked = (p: Point) =>
      !!owner &&
      (owner.paths[pathId(p.x, p.y)] ||
        [...owner.buildings, ...owner.projects, ...owner.rubble].some((b) =>
          coversNode(b, { ...p, kind: n.kind }),
        ));
    if (
      n.kind === "pebble" &&
      !terrainAt(n.zone, base.x, base.y, w.terrain).flint
    )
      return;
    if (
      !landing(n.zone, n.x, n.y) &&
      terrainAt(n.zone, n.x, n.y, w.terrain).flint &&
      (!blocked(n) || n.ready)
    )
      return;
    const to = blocked(base)
      ? bankPoint(w.nodes, i, 0, w.terrain, owner)
      : base;
    if (!to) return;
    for (const player of w.players)
      if (
        player.zone === n.zone &&
        player.focus === n.kind &&
        player.target?.x === n.x &&
        player.target.y === n.y
      )
        Object.assign(player.target, { x: to.x, y: to.y });
    n.x = to.x;
    n.y = to.y;
  });
}
