import { isComponent } from "./axe-model.ts";
import type { Stack } from "./inventory.ts";
import { isPart } from "./gear.ts";
import { partStation } from "./workshop-parts.ts";
import { isTool } from "./equipment.ts";
import { dist, interactionReach, type Player, type Site } from "./world.ts";

export type CraftItem = NonNullable<Player["craft"]>["id"] | "wheel" | "cart";

// Remember the actual site through interruptions. Older checkpoints have no
// site ID, so use the selected or closest matching workshop in that case.
export function craftSite(p: Player, id: CraftItem, uid?: number) {
  if (isTool(id) || isComponent(id) || id === "food" || id === "huntingKnife") return;
  const kind =
    id === "basket"
      ? "weaver"
      : id === "wheel" || id === "cart"
        ? "wagonshop"
        : isPart(id)
          ? partStation(id)
          : id === "plank" || id === "arrow" || id === "bow"
            ? "bench"
            : "forge";
  const sites = p.buildings.filter((b) => b.kind === kind);
  const saved = sites.find((b) => uid && b.uid === uid);
  if (saved) return saved;
  if (kind === "forge" && !p.roomId) return sites[0];
  const selected = sites.find((b) =>
    kind === "forge"
      ? b.uid === p.roomId
      : b.uid === p.activeWorkshop && dist(p, b) < interactionReach,
  );
  return selected ?? sites.sort((a, b) => dist(p, a) - dist(p, b))[0];
}

// A hand craft owns no materials, so losing its workshop only ends the job.
// Someone who is not being led can have an unfinished craft there too.
export function dropStationCraft(p: Player, uid?: number) {
  if (!uid) return;
  if (p.craft?.station === uid) p.craft = null;
  for (const r of p.founder ? [p.founder, ...p.residents] : p.residents)
    if (r.body?.craft?.station === uid) r.body.craft = null;
}

export const outputSlots = 6;
export function atStation(p: Player, b: Site) {
  if (p.dead) return false;
  if (b.kind === "forge")
    return (
      p.zone === p.name + "/forge" &&
      (p.roomId
        ? b.uid === p.roomId
        : p.buildings.find((a) => a.kind === "forge") === b)
    );
  return p.zone === p.name && dist(p, b) < interactionReach;
}

export function outputSite(p: Player, id: CraftItem) {
  const uid =
    id === "cart" || id === "wheel"
      ? p.cart.station
      : p.craft?.id === id
        ? p.craft.station
        : undefined;
  return craftSite(p, id, uid);
}

export function outputReason(p: Player, id: CraftItem) {
  const site = outputSite(p, id);
  if (!site) return "Visit the workstation";
  if (id !== "arrow" && id !== "bow" && !atStation(p, site))
    return "Return to this workstation";
  return site.finished?.filter(Boolean).length === outputSlots
    ? "Collect finished items to free a workstation slot"
    : "";
}

// A completed batch occupies one slot until explicitly collected.
export function finishAt(p: Player, id: CraftItem, stack: Stack) {
  const b = outputSite(p, id)!;
  const slots = (b.finished ??= Array(outputSlots).fill(null));
  const i = slots.indexOf(null);
  if (i < 0) throw Error("Station output full");
  slots[i] = stack;
}

export function awaitingPickup(p: Player, id: Stack["id"]) {
  return p.buildings.find((b) => b.finished?.some((s) => s?.id === id));
}
