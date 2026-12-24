import { homeCapacity } from "./construction.ts";
import type { World } from "./world.ts";

// Settlement follows the home zone, regardless of where its owner is visiting.
// Don't remove living animals or change their indices in saved targets.
export function isSettled(w: World, zone: string) {
  if (w.habitats?.posts[zone]?.stage === 3) return true;
  const town = w.players.find((p) => p.name === zone);
  return (
    !!town &&
    town.residents.some((r) => !r.escort) &&
    town.buildings.some((b) => homeCapacity(b) > 0)
  );
}
