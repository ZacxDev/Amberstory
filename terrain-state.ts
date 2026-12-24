import { createTerrain, validTerrain, type TerrainState } from "./terrain.ts";
import type { Player, World } from "./world.ts";

// A single snapshot owns the geography. Player-only operations (building,
// movement, worker orders) need to query the very same instance.
export function linkTerrain(players: Player[], terrain: TerrainState) {
  for (const player of players) {
    if (
      player.terrain === terrain &&
      !Object.prototype.propertyIsEnumerable.call(player, "terrain")
    )
      continue;
    Object.defineProperty(player, "terrain", {
      value: terrain,
      configurable: true,
      enumerable: false,
    });
  }
}

export function restoreTerrain(w: World) {
  // Legacy campaigns predate terrain and don't always have a simulation seed.
  // Give them a stable layout even when the same backup is imported twice.
  if (w.terrain === undefined) w.terrain = createTerrain(w.seed ?? 5174);
  if (!validTerrain(w.terrain)) throw Error("Invalid terrain state");
  linkTerrain(w.players, w.terrain);
}
