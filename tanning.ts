import { recordCraft } from "./rival-activity.ts";
import { stationTicks } from "./station-xp.ts";
import { awardTown } from "./town.ts";
import { storageRoom, syncStorage } from "./storage.ts";
import { completeQuest } from "./quest-rewards.ts";
import { dist, note, type Player, type Site, type World } from "./world.ts";
import { available, spend, roomFor, subtract } from "./inventory.ts";

export const crossbarCost = { plank: 2, plantCord: 2 };
export const crossbarRefund = {
  plank: Math.floor(crossbarCost.plank / 2),
  plantCord: Math.floor(crossbarCost.plantCord / 2),
};
export const rackRails = (b: Site) =>
  b.crossbar ? (["batch", "secondBatch"] as const) : (["batch"] as const);
export const openRail = (b: Site) =>
  b.kind === "rack" && rackRails(b).some((k) => !b[k]);
export const validRack = (b: Site) => {
  if (b.crossbar !== undefined && (b.crossbar !== true || b.kind !== "rack"))
    return false;
  if (b.secondBatch !== undefined && !b.crossbar) return false;
  return rackRails(b).every((k) => {
    const load = b[k];
    return (
      load === undefined ||
      (b.kind === "rack" &&
        !!load &&
        Number.isSafeInteger(load.ready) &&
        load.ready >= 0 &&
        typeof load.worker === "boolean" &&
        (load.sinew === undefined || (load.sinew === true && !load.worker)))
    );
  });
};
export function crossbarReason(p: Player) {
  if (!roomFor(p, "rackCrossbar")) return "Make room in your pack first";
  for (const [key, n] of Object.entries(crossbarCost))
    if (available(p, key as keyof typeof crossbarCost) < n)
      return "Need 2 planks and 2 plant cords";
  return "";
}
export const tanTicks = 15 * 20;
export const dryTicks = 60 * 20;
export type Batch = { ready: number; worker: boolean; sinew?: true };
export const rackTicks = (batch: Batch) => (batch.sinew ? dryTicks : tanTicks);

// A lost rack gives back what hangs on it, finished or not.
export function returnBatch(p: Player, b: Site, t: number) {
  for (const k of rackRails(b)) {
    const batch = b[k];
    if (!batch) continue;
    const ready = t >= batch.ready;
    p.storage[
      batch.sinew
        ? ready
          ? "driedSinew"
          : "rawSinew"
        : ready
          ? "leather"
          : "hide"
    ]++;
    delete b[k];
  }
}

// A finished batch occupies its own rail until collected.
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
  rail = 0,
) {
  const rack = nearbyRack(p, uid);
  if (!rack || p.activeRack !== uid) return;
  if (action === "craftCrossbar") {
    const reason = crossbarReason(p);
    if (reason) return note(w, p, reason);
    if (!spend(p, crossbarCost)) return;
    p.rackCrossbar++;
    recordCraft(p);
    return note(w, p, "Rack crossbar added to your pack");
  }
  if (action === "installCrossbar") {
    if (rack.crossbar || !p.rackCrossbar) return;
    p.rackCrossbar--;
    rack.crossbar = true;
    return note(w, p, "Crossbar installed · Two curing slots");
  }
  if (action === "removeCrossbar") {
    if (!rack.crossbar) return;
    if (rack.batch || rack.secondBatch)
      return note(w, p, "Empty both curing slots first");
    delete rack.crossbar;
    p.storage.plank += crossbarRefund.plank;
    p.storage.plantCord += crossbarRefund.plantCord;
    syncStorage(p);
    return note(
      w,
      p,
      "Crossbar dismantled · 1 plank and 1 plant cord returned to storage",
    );
  }
  if (rail !== 0 && (rail !== 1 || !rack.crossbar)) return;
  const k = rail === 1 ? "secondBatch" : "batch";
  const batch = rack[k];
  if (action === "load" || action === "dry") {
    const dry = action === "dry";
    if (batch) return note(w, p, "Rack occupied");
    if (
      !Number.isInteger(slot) ||
      p.bag[slot]?.id !== (dry ? "rawSinew" : "hide")
    )
      return note(
        w,
        p,
        dry
          ? "Choose raw sinew from your pack"
          : "Choose a hide from your pack",
      );
    subtract(p, slot, 1);
    rack[k] = {
      ready: w.t + stationTicks(rack, dry ? dryTicks : tanTicks),
      worker: false,
      ...(dry ? { sinew: true as const } : {}),
    };
    return;
  }
  if (action === "collect" && batch && !batch.worker && w.t >= batch.ready) {
    const id = batch.sinew ? "driedSinew" : "leather";
    if (!roomFor(p, id)) return note(w, p, "Make room in your pack first");
    delete rack[k];
    p[id]++;
    if (!batch.sinew && p.leather + p.storage.leather >= 2)
      completeQuest(w, p, "leather");
    p.xp++;
  }
}

export function tendRack(w: World, p: Player, point: { x: number; y: number }) {
  const slots = p.buildings
    .filter((b) => b.kind === "rack")
    .flatMap((rack) => rackRails(rack).map((k) => ({ rack, k })));
  const slot =
    slots.find(({ rack, k }) => rack[k]?.worker && rack[k]!.ready <= w.t) ??
    (p.storage.hide ? slots.find(({ rack, k }) => !rack[k]) : undefined) ??
    slots.find(({ rack, k }) => rack[k]?.worker);
  if (!slot || dist(point, slot.rack) >= 85) return slot?.rack;
  const { rack, k } = slot;
  const batch = rack[k];
  if (batch?.worker && batch.ready <= w.t) {
    if (!storageRoom(p, "leather")) return rack;
    p.storage.leather++;
    syncStorage(p);
    awardTown(p, "leather");
    if (p.leather + p.storage.leather >= 2) completeQuest(w, p, "leather");
    rack.output = { at: w.t, text: "Stored 1 leather" };
    delete rack[k];
  }
  if (!rack[k] && p.storage.hide > 0) {
    p.storage.hide--;
    rack[k] = { ready: w.t + stationTicks(rack, tanTicks), worker: true };
  }
  return rack;
}
