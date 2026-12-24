// Each wilderness map has one abandoned tent. Its room is shared, while
// individual drops retain their own visibility and pickup rules.
import { discover } from "./chests.ts";
import { enemyLevel } from "./combat.ts";
import { emit } from "./feedback.ts";
import { randomLoot } from "./gear.ts";
import { direction } from "./movement.ts";
import { tent, tentPoint } from "./tent.ts";
import { onLand } from "./terrain.ts";
import { dropFind, treasures } from "./treasure.ts";
import { toolError, wearTool } from "./tools.ts";
import {
  dist,
  interactionReach,
  mob,
  note,
  swingTicks,
  travel,
  type Player,
  type Point,
  type World,
} from "./world.ts";
import { workCrew } from "./residents.ts";

export const axeHits = 3;
export type Camp = {
  hits: number;
  encounter?: "empty" | "loot" | "monsters";
};
const wilderness = [
  "Outskirts",
  "Deepwood",
  "Willowfen",
  "Ridge",
  "Crossroads",
];
export function campRoom(zone: string) {
  return wilderness.some((z) => zone === z + "/tent");
}

export function restoreCamps(w: World) {
  w.camps ??= {};
  // Older saves recorded only the timer for an already searched camp.
  // Never grant the same visit's supplies or XP again.
  for (const [zone, key] of [
    ["Outskirts", "cache-road"],
    ["Deepwood", "cache-wood"],
    ["Crossroads", "cache-wagon"],
  ]) {
    if (w.players.some((p) => p.opened[key]))
      w.camps[zone] ??= { hits: 0, encounter: "empty" };
  }
}

export function validCamps(w: World) {
  if (!w.camps || Array.isArray(w.camps) || typeof w.camps !== "object")
    return false;
  for (const [zone, state] of Object.entries(w.camps)) {
    if (
      !wilderness.includes(zone) ||
      !state ||
      !Number.isSafeInteger(state.hits) ||
      state.hits < 0 ||
      state.hits > axeHits ||
      (state.encounter === undefined
        ? state.hits === axeHits
        : !["empty", "loot", "monsters"].includes(state.encounter))
    )
      return false;
  }
  for (const a of [...w.players, ...w.drops, ...w.mobs]) {
    if (!campRoom(a.zone)) continue;
    const state = w.camps[a.zone.split("/")[0]];
    if (!state?.encounter || state.hits === axeHits) return false;
  }
  return true;
}

function reveal(w: World, p: Player, camp: Camp) {
  if (camp.encounter) return;
  const roll = randomLoot(p);
  const zone = p.zone + "/tent";
  camp.encounter = roll < 0.5 ? "loot" : roll < 0.75 ? "empty" : "monsters";
  if (camp.encounter === "loot") {
    dropFind(w, p, { x: 0, y: 65 }, "camp", "Abandoned tent", zone);
  } else {
    discover(p, 5);
    if (camp.encounter === "monsters") {
      const kind = ["Deepwood", "Ridge"].includes(p.zone) ? "wolf" : "slime";
      const guard = mob(zone, kind, -88, 48, enemyLevel(p.zone, kind));
      guard.cd = w.t + 22;
      w.mobs.push(guard);
    }
  }
}

export function enterCamp(w: World, p: Player, at: Point) {
  if (p.cart.hitched) return note(w, p, "Unhitch the cart before going inside");
  const camp = (w.camps[p.zone] ??= { hits: 0 });
  if (camp.hits >= axeHits) return;
  reveal(w, p, camp);
  p.entrance = onLand(at.x, at.y + 38);
  travel(p, p.zone + "/tent", 0, tent.entry);
}

export function dismantleReason(w: World, p: Player) {
  if (p.cart.hitched) return "Unhitch the cart to use your axe";
  if (w.players.some((a) => a.zone === p.zone + "/tent" || workCrew(a).some(r=>r.escort?.zone===p.zone+"/tent")))
    return "Someone is inside the tent";
  return toolError(p, "axe");
}

export function dismantleCamp(w: World, p: Player, key: string) {
  if (
    p.dead ||
    w.t < p.cool ||
    p.motion.rollUntil > w.t ||
    p.motion.jumpUntil > w.t
  )
    return;
  const spot = treasures(p, w).find((s) => s.kind === "camp" && s.key === key);
  if (!spot || dist(spot, p) >= interactionReach) return;
  const room = p.zone + "/tent";
  const error = dismantleReason(w, p);
  if (error) return note(w, p, error);
  const camp = (w.camps[p.zone] ??= { hits: 0 });
  p.motion.dir = direction(spot.x - p.x, spot.y - p.y);
  p.action = "axe";
  p.anim = w.t + swingTicks;
  p.cool = p.anim;
  wearTool(w, p, "axe");
  const final = ++camp.hits === axeHits;
  emit(w, {
    type: "harvest",
    zone: p.zone,
    source: "tree",
    x: spot.x,
    y: spot.y,
    final,
  });
  if (!final) return;
  reveal(w, p, camp);
  // Move the surviving entities, including any hand-dropped items, rather
  // than regenerating contents. Never change a drop's owner or unique ID.
  for (const d of w.drops) {
    if (d.zone !== room) continue;
    d.zone = p.zone;
    Object.assign(d, onLand(spot.x + d.x, spot.y + (d.y - 65) * 0.6));
  }
  for (const m of w.mobs) {
    if (m.zone !== room) continue;
    m.zone = p.zone;
    delete m.threat;
    Object.assign(m, onLand(spot.x, spot.y - 18));
    m.cd = w.t + 12;
  }
  for (const [offset, kind, amount] of [
    [-34, "wood", 3],
    [34, "leather", 1],
  ] as const) {
    w.drops.push({
      ...onLand(spot.x + offset, spot.y + 65),
      zone: p.zone,
      id: w.nextDrop++,
      owner: p.id,
      kind,
      source: kind === "wood" ? "tree" : "leather",
      amount,
    });
  }
}

// Combat impulses use outdoor coordinates. Keep both fighters on the
// painted floor and leave the flap available for an intentional retreat.
export function containCampFight(w: World) {
  for (const m of w.mobs)
    if (campRoom(m.zone)) Object.assign(m, tentPoint(m.x, Math.min(m.y, 138)));
  for (const p of w.players)
    if (campRoom(p.zone)) Object.assign(p, tentPoint(p.x, p.y));
}
