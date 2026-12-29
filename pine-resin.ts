import { treeProfile } from "./tree-work.ts";
import { visiting } from "./multiplayer.ts";
import { dayTicks } from "./clock.ts";
import { working } from "./activity.ts";
import { roomFor } from "./inventory.ts";
import { gatheringQuests } from "./quest-rewards.ts";
import { emit } from "./feedback.ts";
import { toolError, wearTool } from "./tools.ts";
import {
  covered,
  dist,
  interactionReach,
  note,
  type Player,
  type World,
} from "./world.ts";

export type ResinSpot = { elapsed: number; ready: number };
export const loosenTicks = 40,
  gatherTicks = 20,
  resinDays = 7;
export const resinPrompt = "Inspect resin";
// Existing tree IDs never move. A stable subset of the forest grows pine.
export function resinPine(w: World, i: number) {
  return w.nodes[i]?.kind === "tree" && treeProfile(i,w.nodes[i].zone).name === "Pine";
}
export function resinAvailable(w: World, i: number) {
  const n = w.nodes[i];
  return (
    resinPine(w, i) &&
    !n.ready &&
    !covered(w, n) &&
    (w.resin[i]?.ready ?? 0) <= w.t
  );
}
export function currentPine(w: World, p: Player) {
  const i = p.activePine;
  if (i === undefined || p.dead || p.offline || !resinAvailable(w, i)) return;
  const n = w.nodes[i];
  if (n.zone !== p.zone || dist(p, n) >= interactionReach || visiting(w, p))
    return;
  return w.resin[i];
}
export function restoreResin(w: World) {
  w.resin ??= {};
  if (typeof w.resin !== "object" || Array.isArray(w.resin))
    throw Error("Invalid resin sites");
  for (const [key, spot] of Object.entries(w.resin)) {
    const i = Number(key);
    if (
      !Number.isSafeInteger(i) ||
      String(i) !== key ||
      !resinPine(w, i) ||
      !spot ||
      !Number.isInteger(spot.elapsed) ||
      spot.elapsed < 0 ||
      spot.elapsed >= loosenTicks + gatherTicks ||
      !Number.isSafeInteger(spot.ready) ||
      spot.ready < 0 ||
      spot.ready > w.t + resinDays * dayTicks ||
      (spot.ready > 0 && spot.elapsed > 0)
    )
      throw Error("Invalid resin site");
  }
  for (const d of w.drops)
    if (d.kind === "treeResin" && d.source === "sap") d.source = "treeResin";
  for (const p of w.players) closePine(p);
}
export function closePine(p: Player) {
  delete p.activePine;
  delete p.resinStep;
}
export function inspectPine(w: World, p: Player, i: number) {
  if (
    !resinAvailable(w, i) ||
    p.zone !== w.nodes[i].zone ||
    dist(p, w.nodes[i]) >= interactionReach ||
    visiting(w, p)
  )
    return;
  closePine(p);
  const spot = (w.resin[i] ??= { elapsed: 0, ready: 0 });
  spot.ready = 0;
  p.activePine = i;
  p.interaction = "resin";
  p.interacted++;
}
export function resinReason(p: Player, spot: ResinSpot) {
  if (spot.elapsed < loosenTicks) return toolError(p, "axe");
  return roomFor(p, "treeResin") ? "" : "Make room in your pack";
}
export function startResin(w: World, p: Player, i: number, key: string) {
  const spot = currentPine(w, p);
  if (
    !spot ||
    p.activePine !== i ||
    key !== (spot.elapsed < loosenTicks ? "loosen" : "collect")
  )
    return;
  if (w.players.some((a) => a !== p && a.activePine === i && a.resinStep))
    return note(w, p, "This resin is being gathered");
  const why = resinReason(p, spot);
  if (why) return note(w, p, why);
  p.resinStep = key;
}
export function tickResin(w: World, p: Player) {
  if (p.activePine === undefined) return;
  const spot = currentPine(w, p);
  if (!spot || p.target || p.harvest >= 0 || p.sleepUntil || p.dead)
    return closePine(p);
  if (!p.resinStep) return;
  if (resinReason(p, spot)) {
    delete p.resinStep;
    return;
  }
  if (p.anim > w.t || p.cool > w.t) return;
  working(p, w.t, "Gathering");
  p.cool = w.t + 1;
  spot.elapsed++;
  if (spot.elapsed === loosenTicks) {
    delete p.resinStep;
    wearTool(w, p, "axe");
  } else if (spot.elapsed === loosenTicks + gatherTicks) {
    const tree = w.nodes[p.activePine];
    p.treeResin++;
    spot.elapsed = 0;
    spot.ready = w.t + resinDays * dayTicks;
    closePine(p);
    gatheringQuests(w, p);
    emit(w, {
      type: "pickup",
      source: "treeResin",
      x: tree.x,
      y: tree.y,
      zone: tree.zone,
      owner: p.id,
      player: p.id,
    });
    note(w, p, "Collected 1 raw tree resin");
  }
}
