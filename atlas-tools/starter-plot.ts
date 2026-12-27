import { fieldReason } from "../fields.ts";
import { pathId } from "../paths.ts";
import type { Player, World } from "../world.ts";

// Select an open 2x2 square using the same placement rules as the field planner.
export function starterPlot(w: World, p: Player) {
  for (let r = 2; r < 18; r++)
    for (let x = -r; x <= r; x++)
      for (let y = -r; y <= r; y++) {
        if (Math.max(Math.abs(x), Math.abs(y)) !== r) continue;
        const id = pathId(x * 32, y * 24),
          ids = [id, id + 1, id + 128, id + 129];
        if (ids.every((i) => !p.fields.tiles[i] && !fieldReason(w, p, i)))
          return ids;
      }
  throw Error("No room for a starter plot");
}
