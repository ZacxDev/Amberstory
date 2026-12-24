import {isHaftWeapon} from "./weapons.ts";
import {
  dist,
  hostActive,
  interactionReach,
  note,
  type Player,
  type World,
} from "./world.ts";
import { isTool } from "./equipment.ts";
import { works } from "./works.ts";
import { firstFree, space } from "./inventory.ts";
import { type Gear, rollGear } from "./gear.ts";
import { gearStack } from "./treasure.ts";
import { completeQuest } from "./quest-rewards.ts";

export type GearStation =
  "bench" | "forge" | "jeweler" | "haft" | "leatherworks";

export const serviceNames: Record<GearStation, string> = {
  bench: "Carpenter’s Bench",
  haft: works.haft[0],
  leatherworks: works.leatherworks[0],
  forge: "Ember’s forge",
  jeweler: "Jeweler",
};
export function serviceName(station: GearStation, tier?: number) {
  if (tier && (station === "haft" || station === "leatherworks"))
    return works[station][tier - 1] ?? serviceNames[station];
  return serviceNames[station];
}
export function isStation(kind: string): kind is GearStation {
  return Object.hasOwn(serviceNames, kind);
}
export function serviceCap(kind: GearStation, level: number) {
  if (kind === "haft" || kind === "leatherworks")
    return [1, 2, 3][level - 1] ?? 0;
  return (kind === "bench" ? [6, 12, 100] : [10, 16, 100])[level - 1] ?? 0;
}
export function requiredTier(kind: GearStation, level: number) {
  return [1, 2, 3].find((tier) => serviceCap(kind, tier) >= level);
}
// An empty socket is potential. Once a gem is set, the jeweler protects it.
export function serviceFor(g: Gear): GearStation {
  if (
    g.unique ||
    g.sockets.some(Boolean) ||
    ["sprout", "flower", "feather", "wardenPin"].includes(g.id)
  )
    return "jeweler";
  if (g.material) return isTool(g.id) || isHaftWeapon(g.id) ? "haft" : "leatherworks";
  if (["axe", "pickaxe", "hammer"].includes(g.id) || g.level <= 6)
    return "bench";
  return "forge";
}
export function canService(g: Gear, station: GearStation) {
  const home = serviceFor(g);
  return (
    home === station ||
    (home === "bench" &&
      station === "forge" &&
      !["axe", "pickaxe", "hammer"].includes(g.id))
  );
}
export function gearStation(p: Player): GearStation | undefined {
  const b = stationSite(p);
  return b && isStation(b.kind) ? b.kind : undefined;
}
export function stationSite(p: Player) {
  if (p.dead) return;
  if (p.zone === p.name + "/forge" && hostActive(p, "forge"))
    return p.buildings.find(
      (b) => b.kind === "forge" && (!p.roomId || b.uid === p.roomId),
    );
  if (p.zone !== p.name) return;
  const near = p.buildings.filter(
    (b) =>
      isStation(b.kind) && b.kind !== "forge" && dist(p, b) < interactionReach,
  );
  const selected = near.find((b) => b.uid === p.activeWorkshop);
  return selected ?? near.sort((a, b) => dist(a, p) - dist(b, p))[0];
}

export function practiceUnlocked(p: Player) {
  const q = p.questHistory;
  return (
    "patrol" in q &&
    (!p.campaign ||
      "firstGear" in q ||
      "rescue" in q ||
      "practice" in q ||
      "repair" in q)
  );
}
export function needsPractice(p: Player) {
  return (
    !Object.hasOwn(p.questHistory, "practice") &&
    !Object.hasOwn(p.questHistory, "salvage") &&
    practiceUnlocked(p) &&
    gearStation(p) === "bench"
  );
}
export function practice(w: World, p: Player) {
  if (!needsPractice(p))
    return note(
      w,
      p,
      "Visit the Carpenter’s Bench after crafting your first gear",
    );
  if (!space(p)) return note(w, p, "Free a slot for the practice spear");
  const spare = gearStack(
    rollGear(p, 1, "uncommon", "Reed’s practice spear", { id: "spear" }),
  );
  spare.gear!.name = spare.gear!.source;
  spare.tool!.hp = 60;
  p.bag[firstFree(p)] = spare;
  completeQuest(w, p, "practice");
  note(w, p, "Reed’s practice spear · Make a binding to repair it");
}
