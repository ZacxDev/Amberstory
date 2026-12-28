import type { World, Point, Drop, Resource } from "./world.ts";

type HarvestTiming = {
  node?: number;
  drop?: number;
  swing?: { player:number; start:number; end:number; direction:number };
};
export type Impact = Point & { zone: string; owner?: number } & (
    | HarvestTiming & {
        type: "harvest";
        source: Resource;
        final: boolean;
      }
    | { type: "build"; uid: number; final: boolean }
    | {
        type: "craft";
        item: import("./craft-site.ts").CraftItem;
        station?: number;
        player: number;
        final: boolean;
        weaving?: boolean;
      }
    | { type: "equip"; item: import("./equipment.ts").Item; removing: boolean }
    | { type: "arrow"; to: Point }
    | { type: "latch"; player: number }
    | { type: "treasure"; player: number }
    | HarvestTiming & { type: "pickup"; source: Drop["source"] | "honeycomb"; player: number }
    | {
        type: "combat";
        source: string;
        final: boolean;
        damage: number;
        player: number;
        tower?: boolean;
        resident?: number;
      }
    | { type: "parry"; player: number }
    | { type: "hurt"; damage: number; player?: number; resident?: number }
    | { type: "roll" | "jump" }
    | { type: "wildlife"; source: "rabbit" | "deer" | "boar" }
  );

// Keep transient events out of saves and initial room snapshots.
const queues = new WeakMap<World, Impact[]>();
export function emit(w: World, impact: Impact) {
  // Automated gathering across the valley must not evict local effects from
  // the 64-entry queue. Nearby players still see the full strike and pickup.
  const gatherer = impact.type==="pickup" ? impact.player :
    impact.type==="harvest" ? impact.swing?.player : undefined;
  if(gatherer!==undefined && w.players[gatherer]?.bot &&
      !w.players.some(p=>!p.bot&&!p.offline&&p.zone===impact.zone))return;
  let queue = queues.get(w);
  if (!queue) queues.set(w, (queue = []));
  if (queue.length === 64) queue.shift();
  queue.push(impact);
}
export function drain(w: World) {
  const events = queues.get(w) ?? [];
  queues.delete(w);
  return events;
}
