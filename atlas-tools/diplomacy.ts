import { command } from "./route-input.ts";
import { type World } from "../world.ts";

// Two separate outcomes in the same world, using the player's actual stock.
// Re-entering this step cannot spend twice once a relationship is established.
export function exerciseDiplomacy(w: World) {
  const [p, willow, briar] = w.players;
  if (!willow?.bot || !briar?.bot || w.pvp !== undefined)
    throw Error("Expected two solo neighbors");
  if (p.relations[willow.id] <= 0) command(w, p, { op: "gift", i: willow.id });
  if (p.relations[willow.id] <= 0)
    throw Error("Gift to Willowmere failed · " + p.notice);
  if (p.relations[briar.id] >= 0) command(w, p, { op: "attack", i: briar.id });
  if (p.relations[briar.id] >= 0)
    throw Error("Sending guards to Briar Glen failed · " + p.notice);
}
