import { catalog, isTool, slots, type Slot } from "./equipment.ts";
import { emit } from "./feedback.ts";
import {
  compatibleMod,
  equipReason,
  improvementRecipes,
  stationReason,
  validGear,
} from "./gear.ts";
import { firstFree, isMaterial, space, type Stack } from "./inventory.ts";
import { completeQuest } from "./quest-rewards.ts";
import {
  canService,
  isStation,
  serviceCap,
  serviceFor,
  serviceNames,
  stationSite,
  type GearStation,
} from "./stations.ts";
import { validCondition } from "./tools.ts";
import {
  note,
  type Site,
  type Player,
  type World,
  type Command,
} from "./world.ts";

function source(p: Player, c: Command): Stack | undefined {
  const i = c.i ?? -1;
  if (i >= 0) return p.bag[i] ?? undefined;
  if (i !== -1) return;
  for (const slot of slots) {
    const id = p.equipped[slot],
      gear = p.wornGear[slot];
    if (id && (gear?.uid ?? id) === c.key)
      return {
        id,
        amount: 1,
        gear,
        tool: isTool(id) ? p.toolCondition[id] : undefined,
      };
  }
}

// Repair and upgrade follow serviceFor. A workshop can still perform other
// operations such as taking a gem out during salvage or fitting an empty socket.
function fits(stack: Stack, kind: GearStation) {
  const g = stack.gear;
  if (!g) return kind === "bench" && isTool(stack.id);
  if (canService(g, kind)) return true;
  if (g.material) return false;
  if (kind === "bench") return true;
  if (kind === "jeweler") return g.sockets.includes(null);
  return (
    g.mods.length > 0 &&
    improvementRecipes.some(
      (r) => r.station === kind && compatibleMod(g, r.stat),
    )
  );
}

export function validWorkItem(site: Site): boolean {
  const item = site.workItem;
  if (item === undefined) return site.workOrigin === undefined;
  if (
    !item ||
    item.amount !== 1 ||
    !isStation(site.kind) ||
    isMaterial(item.id) ||
    !Object.hasOwn(catalog, item.id)
  )
    return false;
  if (
    site.workOrigin !== undefined &&
    site.workOrigin !== catalog[item.id].slot
  )
    return false;
  if (isTool(item.id)) {
    if (!validCondition(item.id, item.tool, !!item.gear)) return false;
  } else if (item.tool !== undefined) return false;
  if (
    item.gear !== undefined &&
    (!validGear(item.gear) ||
      item.id !== item.gear.id ||
      item.gear.level > serviceCap(site.kind, site.level))
  )
    return false;
  return fits(item, site.kind);
}

function canReturn(p: Player, b: Site, item: Stack) {
  return (
    !!b.workOrigin &&
    !p.equipped[b.workOrigin] &&
    (!item.gear || !equipReason(p, item.gear))
  );
}

export function workSlotReason(p: Player, c: Command): string {
  if (p.dead) return "Respawn first";
  const site = stationSite(p);
  if (!site || !isStation(site.kind) || (site.uid ?? 0) !== (c.x ?? 0))
    return "Visit this workstation";
  if (c.op === "takeWork" || c.op === "equipWork") {
    const item = site.workItem;
    if (!item || (item.gear?.uid ?? item.id) !== c.key)
      return "Select the work item again";
    if (c.op === "equipWork" && canReturn(p, site, item)) return "";
    return space(p) ? "" : "Free a pack slot";
  }
  if (c.op !== "putWork") return "Unknown work slot action";
  if (site.workItem) return "Take the current item first";
  if (!Number.isInteger(c.i ?? -1)) return "Select the item again";
  const item = source(p, c);
  if (!item || item.amount !== 1 || (item.gear?.uid ?? item.id) !== c.key)
    return "Select the item again";
  if (!fits(item, site.kind)) {
    if (!item.gear && !isTool(item.id))
      return "Choose a tool or serviceable gear";
    return (
      "Visit the " + serviceNames[item.gear ? serviceFor(item.gear) : "bench"]
    );
  }
  if (!item.gear) return "";
  return stationReason(p, site.kind, item.gear.level);
}

export function clearWorkSlot(site: Site) {
  delete site.workItem;
  delete site.workOrigin;
}

export function workSlotCommand(w: World, p: Player, c: Command) {
  const reason = workSlotReason(p, c);
  if (reason) return note(w, p, reason);
  const site = stationSite(p)!;
  const put = c.op === "putWork";
  const stack = put ? source(p, c)! : site.workItem!;
  const id = stack.id;
  if (isMaterial(id)) return;
  const slot: Slot = catalog[id].slot;
  if (put) {
    site.workItem = stack;
    if ((c.i ?? -1) >= 0) {
      p.bag[c.i!] = null;
      return;
    }
    site.workOrigin = slot;
    delete p.equipped[slot];
    delete p.wornGear[slot];
    if (isTool(id)) delete p.toolCondition[id];
    if (p.meleeSlot === slot) p.meleeSlot = "spear";
  } else {
    if (c.op !== "equipWork" || !canReturn(p, site, stack)) {
      p.bag[firstFree(p)] = stack;
      clearWorkSlot(site);
      return;
    }
    p.equipped[slot] = id;
    if (slot === "spear" || slot === "ranged") {
      p.preferredDrop = 0;
      p.weaponMode = "auto";
      p.readyThrow = p.readyMelee = null;
    }
    if (stack.gear) p.wornGear[slot] = stack.gear;
    if (isTool(id)) {
      p.toolCondition[id] = stack.tool!;
      completeQuest(w, p, `equip_${id}`);
    }
    if (id === "bow") completeQuest(w, p, "equip_bow");
    clearWorkSlot(site);
  }
  emit(w, {
    type: "equip",
    item: id,
    removing: put,
    owner: p.id,
    zone: p.zone,
    x: p.x,
    y: p.y,
  });
}
