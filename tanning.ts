import { stationTicks } from "./station-xp.ts";
import { awardTown } from "./town.ts";
import { storageRoom, syncStorage } from "./storage.ts";
import { completeQuest } from "./quest-rewards.ts";
import { dist, note, type Player, type Site, type World } from "./world.ts";
import { roomFor, subtract } from "./inventory.ts";

export const tanTicks = 15 * 20;
export const dryTicks = 60 * 20;
export type Batch = { ready: number; worker: boolean; sinew?: true };
export const rackTicks = (batch: Batch) => (batch.sinew ? dryTicks : tanTicks);

// A lost rack gives back what hangs on it, finished or not.
export function returnBatch(p: Player, b: Site, t: number) {
  if (!b.batch) return;
  const ready = t >= b.batch.ready;
  p.storage[b.batch.sinew ? (ready ? "driedSinew" : "rawSinew") : ready ? "leather" : "hide"]++;
  delete b.batch;
}

// Each physical rack has one slot. A finished batch occupies it until collected.
export function nearbyRack(p: Player, uid: number) {
  return p.zone === p.name && !p.dead
    ? p.buildings.find(
        (b) => b.uid === uid && b.kind === "rack" && dist(p, b) < 113,
      )
    : undefined;
}

export function openRack(p: Player, rack: Site) {
  rack.uid ??= p.nextSite++;
  p.activeRack = rack.uid;
  p.interaction = "tanning";
  p.interacted++;
}

export function useRack(
  w: World,
  p: Player,
  uid: number,
  action: string,
  slot: number,
) {
  const rack = nearbyRack(p, uid);
  if (!rack || p.activeRack !== uid) return;
  if (action === "dry") {
    if (rack.batch) return note(w, p, "Rack occupied");
    if (!Number.isInteger(slot) || p.bag[slot]?.id !== "rawSinew")
      return note(w, p, "Choose raw sinew from your pack");
    subtract(p, slot, 1);
    rack.batch = {
      ready: w.t + stationTicks(rack, dryTicks),
      worker: false,
      sinew: true,
    };
    return;
  }
  if (action === "load") {
    if (rack.batch) return note(w, p, "Rack occupied");
    if (!Number.isInteger(slot) || p.bag[slot]?.id !== "hide")
      return note(w, p, "Choose a hide from your pack");
    subtract(p, slot, 1);
    rack.batch = { ready: w.t + stationTicks(rack, tanTicks), worker: false };
    return;
  }
  if (
    action === "collect" &&
    rack.batch &&
    !rack.batch.worker &&
    w.t >= rack.batch.ready
  ) {
    if (rack.batch.sinew) {
      if (!roomFor(p, "driedSinew"))
        return note(w, p, "Make room in your pack first");
      delete rack.batch;
      p.driedSinew++;
      p.xp++;
      return;
    }
    if (!roomFor(p, "leather"))
      return note(w, p, "Make room in your pack first");
    delete rack.batch;
    p.leather++;
    if (p.leather + p.storage.leather >= 2) completeQuest(w, p, "leather");
    p.xp++;
  }
}

export function tendRack(w: World, p: Player, point: { x: number; y: number }) {
  const racks = p.buildings.filter((b) => b.kind === "rack");
  const rack =
    racks.find((b) => b.batch?.worker && b.batch.ready <= w.t) ??
    (p.storage.hide ? racks.find((b) => !b.batch) : undefined) ??
    racks.find((b) => b.batch?.worker);
  if (!rack || dist(point, rack) >= 85) return rack;
  if (rack.batch?.worker && rack.batch.ready <= w.t) {
    if (!storageRoom(p, "leather")) return rack;
    p.storage.leather++;
    syncStorage(p);
    awardTown(p, "leather");
    if (p.leather + p.storage.leather >= 2) completeQuest(w, p, "leather");
    rack.output = { at: w.t, text: "Stored 1 leather" };
    delete rack.batch;
  }
  if (!rack.batch && p.storage.hide > 0) {
    p.storage.hide--;
    rack.batch = { ready: w.t + stationTicks(rack, tanTicks), worker: true };
  }
  return rack;
}
