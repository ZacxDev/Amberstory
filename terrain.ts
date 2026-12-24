import { region, regions, names, type Region } from "./geography.ts";

// Control points in world coordinates, shared by the terrain baker and placement.
export const riverStart = [-1070, 90] as const;
export const riverBends = [
  [-590, 110, -767, 374, -415, 428],
  [-80, 465, 280, 540, 910, 790],
] as const;
export const bankWidth = 167;
export const bounds = { west: -925, east: 925, north: -575, south: 565 };
const bank = [{ x: Number(riverStart[0]), y: Number(riverStart[1]) }];
for (const [ax, ay, bx, by, x, y] of riverBends) {
  const start = bank.at(-1)!;
  for (let i = 1; i <= 128; i++) {
    const t = i / 128,
      r = 1 - t;
    bank.push({
      x:
        r ** 3 * start.x + 3 * r * r * t * ax + 3 * r * t * t * bx + t ** 3 * x,
      y:
        r ** 3 * start.y + 3 * r * r * t * ay + 3 * r * t * t * by + t ** 3 * y,
    });
  }
}
// Limit foot positions to the settlement side. Inflate the bank for roots and shadows.
function shoreline(x: number, margin: number) {
  let limit = bounds.south;
  const radius = bankWidth / 2 + margin;
  for (const pt of bank) {
    const dx = x - pt.x;
    if (Math.abs(dx) < radius)
      limit = Math.min(limit, pt.y - Math.sqrt(radius * radius - dx * dx));
  }
  return Math.floor(limit);
}
const walkLine = Array.from({ length: bounds.east - bounds.west + 1 }, (_, i) =>
  shoreline(i + bounds.west, 4),
);
export function onLand(x: number, y: number) {
  x = Math.max(bounds.west, Math.min(bounds.east, x));
  return {
    x,
    y: Math.max(
      bounds.north,
      Math.min(y, walkLine[Math.round(x) - bounds.west]),
    ),
  };
}
export function dryRoots(x: number, y: number, h: number) {
  return y <= shoreline(x, h * 0.22 + 6);
}
export function treeDepth(y: number) {
  return y - 7;
}

export const riverCourse: readonly { x: number; y: number }[] = bank;
export const terrainWidth = 16,
  terrainHeight = 12;
const stride = 256,
  rows = 160;
export function terrainCell(x: number, y: number) {
  const col = Math.floor(x / terrainWidth) + stride / 2;
  const row = Math.floor(y / terrainHeight) + rows / 2;
  return col >= 0 && col < stride && row >= 0 && row < rows
    ? row * stride + col
    : -1;
}
export function terrainCenter(id: number) {
  return {
    x: ((id % stride) - stride / 2 + 0.5) * terrainWidth,
    y: (Math.floor(id / stride) - rows / 2 + 0.5) * terrainHeight,
  };
}

export const terrainSurfaces = {
  grass: { walk: 1, wheels: 1 },
  bank: { walk: 1, wheels: 1 },
  gravel: { walk: 0.95, wheels: 0.85 },
  sand: { walk: 0.85, wheels: 0.6 },
  mud: { walk: 0.7, wheels: 0.4 },
  shallows: { walk: 0, wheels: 0 },
  river: { walk: 0, wheels: 0 },
} as const;
export type TerrainSurface = keyof typeof terrainSurfaces;
type Soil = Exclude<TerrainSurface, "river" | "shallows">;
type TerrainEdit = { surface?: Soil; height?: number };
export type TerrainState = {
  version: 1;
  seed: number;
  edits: Record<string, Record<number, TerrainEdit>>;
};
export function createTerrain(seed: number): TerrainState {
  return { version: 1, seed: seed >>> 0, edits: {} };
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
export function validTerrain(state: unknown): state is TerrainState {
  if (
    !record(state) ||
    Object.keys(state).some((k) => !["seed", "edits", "version"].includes(k)) ||
    state.version !== 1 ||
    typeof state.seed !== "number" ||
    state.seed !== state.seed >>> 0 ||
    !record(state.edits)
  )
    return false;
  for (const [zone, cells] of Object.entries(state.edits)) {
    if (
      (!names.includes(zone) &&
        (!regions.includes(zone as Region) || zone === "town")) ||
      !record(cells)
    )
      return false;
    for (const [key, change] of Object.entries(cells)) {
      const id = Number(key);
      if (
        !Number.isInteger(id) ||
        String(id) !== key ||
        id < 0 ||
        id >= stride * rows ||
        !record(change)
      )
        return false;
      if (change.surface === undefined && change.height === undefined)
        return false;
      if (
        change.surface !== undefined &&
        (typeof change.surface !== "string" ||
          !["grass", "bank", "gravel", "sand", "mud"].includes(change.surface))
      )
        return false;
      if (
        change.height !== undefined &&
        (typeof change.height !== "number" ||
          !Number.isFinite(change.height) ||
          Math.abs(change.height) > 100)
      )
        return false;
      if (Object.keys(change).some((k) => k !== "surface" && k !== "height"))
        return false;
    }
  }
  return true;
}
const base = createTerrain(0);
const channel = bank.slice(1).map((b, i) => {
  const a = bank[i],
    dx = b.x - a.x,
    dy = b.y - a.y;
  const length = Math.hypot(dx, dy);
  return { start: a, flow: { x: dx / length, y: dy / length }, length };
});
type Segment = (typeof channel)[number];
function distance2(s: Segment, x: number, y: number) {
  const px = x - s.start.x,
    py = y - s.start.y;
  const along = Math.max(0, Math.min(s.length, px * s.flow.x + py * s.flow.y));
  return (px - along * s.flow.x) ** 2 + (py - along * s.flow.y) ** 2;
}
function nearest(list: Segment[], x: number, y: number) {
  let closest = list[0],
    d = Infinity;
  for (const s of list) {
    const q = distance2(s, x, y);
    if (q < d) {
      d = q;
      closest = s;
    }
  }
  return { distance: Math.sqrt(d), flow: closest.flow };
}
// The center of a 16 x 12 cell is at most ten units from any point in it.
// A segment more than 20 units farther than the closest at the center
// cannot be closest anywhere in the cell. Keep exact banks at every zoom.
const grid = new Map<number, { distance: number; nearby: Segment[] }>();
function geometry(id: number) {
  let cell = grid.get(id);
  if (!cell) {
    const { x, y } = terrainCenter(id);
    const { distance } = nearest(channel, x, y);
    cell = {
      distance,
      nearby: channel.filter((s) => distance2(s, x, y) <= (distance + 20) ** 2),
    };
    grid.set(id, cell);
  }
  return cell;
}
const margins = ["gravel", "sand", "mud", "gravel", "bank", "sand"] as const;
function substrate(zone: string, id: number, state: TerrainState): Soil {
  const override = state.edits[zone]?.[id]?.surface;
  if (override) return override;
  const d = geometry(id).distance - bankWidth / 2 - 4;
  if (d > 65) return "grass";
  const { x, y } = terrainCenter(id);
  const phase =
    (state.seed % 65521) * 0.017 + regions.indexOf(region(zone)) * 3.83;
  if (d > 36 + 7 * Math.sin(x * 0.023 + phase)) return "bank";
  // One reliable bar at the starting reach. Elsewhere banks vary by region.
  if (x >= -120 && x <= 80) return "gravel";
  const patch = Math.floor(
    (x + 1280 + 14 * Math.sin(0.044 * y + phase) + 61 * Math.sin(phase)) / 112,
  );
  return margins[(patch + 60 + Math.floor(phase)) % margins.length];
}
const flat = { x: 0, y: 0 };
export function terrainAt(
  zone: string,
  x: number,
  y: number,
  state: TerrainState = base,
) {
  const z = region(zone);
  const id = terrainCell(x, y);
  const { distance, flow } = nearest(
    id < 0 ? channel : geometry(id).nearby,
    x,
    y,
  );
  const shoreDistance = distance - bankWidth / 2 - 4;
  const depth = Math.max(0, 1 - distance / 62) * 100;
  const surface: TerrainSurface =
    distance < 45
      ? "river"
      : depth > 0
        ? "shallows"
        : substrate(zone, id, state);
  const walkable =
    x >= bounds.west &&
    x <= bounds.east &&
    y >= bounds.north &&
    y <= walkLine[Math.round(x) - bounds.west] &&
    !depth;
  const phase = (state.seed % 65521) + regions.indexOf(z) * 13;
  // The near bank rises gradually away from the channel. Its normal is
  // (flow.y, -flow.x) in downward-positive screen coordinates.
  const rise = Math.max(0, distance - 62);
  const wave = x / 130 + phase;
  const relief = 1 + 0.14 * Math.sin(wave) * Math.sin(y / 95);
  const falloff = Math.exp(-rise / 375);
  const hill = 24 * (1 - falloff);
  const grade = (24 / 375) * falloff * relief;
  const changes = state.edits[zone];
  const height = changes?.[id]?.height ?? 0;
  const elevation = Math.max(0, hill * relief + height);
  const dx =
    (hill * 0.14 * Math.cos(wave) * Math.sin(y / 95)) / 130 + flow.y * grade;
  const dy =
    (hill * 0.14 * Math.sin(wave) * Math.cos(y / 95)) / 95 - flow.x * grade;
  let slope = rise > 0 ? Math.hypot(dx, dy) : 0;
  if (changes && rise > 0) {
    // Include the steepest adjacent grade at a modified cell boundary.
    for (const sign of [-1, 1]) {
      const across =
        ((changes[id + sign]?.height ?? 0) - height) / terrainWidth;
      const down =
        ((changes[id + stride * sign]?.height ?? 0) - height) / terrainHeight;
      slope = Math.max(
        slope,
        Math.abs(dx + sign * across),
        Math.abs(dy + sign * down),
      );
    }
  }
  const moisture = Math.min(
    100,
    15 + 85 * Math.exp(-rise / 88) + (surface === "mud" ? 18 : 0),
  );
  const buildable = walkable && surface === "grass" && slope < 0.15;
  return {
    surface,
    shoreDistance,
    walkable,
    buildable,
    depth,
    moisture,
    elevation,
    slope,
    flow: depth ? flow : flat,
    flint: surface === "gravel" && walkable,
    walk: walkable ? terrainSurfaces[surface].walk : 0,
    wheels: walkable ? terrainSurfaces[surface].wheels : 0,
  };
}

// Actors are clipped to the authored bank by onLand. Apply the terrain
// speed under their feet without recomputing elevation and depth per tick.
export function groundSpeed(
  zone: string,
  x: number,
  y: number,
  wheels = false,
  state: TerrainState = base,
) {
  if (zone.includes("/")) return 1;
  const id = terrainCell(x, y);
  if (id < 0) return 1;
  // Even at the western bend the authored channel stays below y=90.
  if (!state.edits[zone] && y < -100) return 1;
  const ground = terrainSurfaces[substrate(zone, id, state)];
  return wheels ? ground.wheels : ground.walk;
}
