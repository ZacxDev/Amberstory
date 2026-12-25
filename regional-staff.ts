import {
  dist,
  interactionReach,
  note,
  type World,
  type Player,
  type Command,
} from "./world.ts";
import { approach, type Resident } from "./residents.ts";
import { defenseWeapon } from "./armory.ts";
import { regionalDefense, validStolen } from "./regional-defense.ts";
import { cross } from "./rescue-control.ts";
import { hungry } from "./clock.ts";
import { syncStorage } from "./storage.ts";

export type Assignment = {
  site: number;
  role: "guard" | "merchant";
  arrived: boolean;
  returning?: boolean;
  resting?: boolean;
};
export function staffReason(
  w: World,
  p: Player,
  site: number,
  r: Resident,
  role: Assignment["role"],
) {
  const s = w.publicWorks.sites.find((s) => s.id === site);
  if (!s?.built || !s.hp || s.rubble) return "Finish construction first";
  if (s.zone !== p.name && w.players.some((q) => q.name === s.zone))
    return "Private settlement";
  if (role === "merchant") {
    if (s.owner !== p.id || s.kind !== "stall") return "Choose your own stall";
    if (
      p.residents.some(
        (a) => a.assignment?.site === site && a.assignment.role === role,
      )
    )
      return "Already staffed";
  }
  if (
    r.assignment ||
    r.escort ||
    r.controlled ||
    r.specialty ||
    r.companion ||
    r.fallen ||
    r.wounded ||
    !r.hp ||
    r.cargo ||
    r.handoffSite !== undefined ||
    r.rescueBusy
  )
    return "Unavailable";
  if (role === "guard" && defenseWeapon(r).unarmed)
    return "Issue a weapon and any required ammunition";
  return "";
}
function pack(p: Player, r: Resident) {
  const slots = (r.personal ??= Array(6).fill(null));
  const free = slots.indexOf(null);
  if (free < 0 || slots.some((item) => item?.id === "food") || !p.storage.food)
    return;
  const amount = Math.min(2, p.storage.food);
  p.storage.food -= amount;
  slots[free] = { id: "food", amount };
  syncStorage(p);
}
export function assignRegional(
  w: World,
  p: Player,
  site: number,
  id: number,
  role: Assignment["role"],
): string {
  const r = p.residents.find((a) => a.id === id);
  if (!r) return "Choose a worker";
  const reason = staffReason(w, p, site, r, role);
  if (reason) return reason;
  r.assignment = { site, role, arrived: false };
  r.escort = { zone: p.name, protectedUntil: 0 };
  r.status = "Travelling";
  if (w.publicWorks.sites.find((s) => s.id === site)?.zone !== p.name)
    pack(p, r);
  return "";
}
export function staffCommand(w: World, p: Player, c: Command) {
  if (c.op === "regionalRecall") {
    const a = p.residents.find((r) => r.id === c.i)?.assignment;
    if (a) {
      a.returning = true;
      a.arrived = false;
    }
    return true;
  }
  if (c.op !== "assignRegional") return false;
  const site = w.publicWorks.sites.find((s) => s.id === c.x);
  if (
    site &&
    site.zone === p.zone &&
    dist(site, p) <= interactionReach &&
    (c.key === "guard" || c.key === "merchant")
  ) {
    const reason = assignRegional(w, p, site.id, c.i!, c.key);
    if (reason) note(w, p, reason);
  }
  return true;
}
export function tickRegionalStaff(w: World, p: Player, r: Resident) {
  const a = r.assignment!,
    zone = r.escort!.zone;
  a.arrived = false;
  if (!r.hp) return;
  const s = w.publicWorks.sites.find((s) => s.id === a.site);
  if (
    !s?.built ||
    !s.hp ||
    s.rubble ||
    (a.role === "guard" && defenseWeapon(r).unarmed)
  )
    a.returning = true;
  if (regionalDefense(w, p, r)) return;
  if (
    r.hunger <= hungry &&
    zone !== p.name &&
    !r.personal?.some((item) => item?.id === "food")
  ) {
    const store = w.publicWorks.sites.find(
      (b) =>
        b.zone === zone &&
        b.built &&
        b.kind === "storage" &&
        b.owner === p.id &&
        b.stock.food &&
        dist(r, b) < 360,
    );
    if (store) {
      r.status = "Getting food";
      if (approach(p, r, store, 55)) {
        if (!--store.stock.food!) delete store.stock.food;
        r.hunger = 100;
        r.hungerTicks = 0;
      }
      return;
    }
    a.returning = true;
  }
  if (r.rest < 12) a.resting = true;
  if (a.resting && r.rest >= 80) delete a.resting;
  if (a.resting && !a.returning) {
    const camp = w.publicWorks.sites.find(
      (b) =>
        b.zone === zone && b.built && b.kind === "camp" && dist(r, b) < 480,
    );
    if (camp) {
      r.status = approach(p, r, camp, 55) ? "Resting" : "Heading to camp";
      return;
    }
    a.returning = true;
  }
  const destination = a.returning ? p.name : s!.zone;
  if (zone !== destination) {
    r.status = a.returning ? "Returning home" : "Travelling";
    cross(w, p, r, destination);
    return;
  }
  if (a.returning) {
    if (approach(p, r, { x: 0, y: 0 }, 70)) {
      delete r.assignment;
      delete r.escort;
      r.status = "Idle";
    }
    return;
  }
  a.arrived = approach(p, r, s!, 55);
  r.status = !a.arrived
    ? "Travelling"
    : a.role === "guard"
      ? "Guarding"
      : "Trading";
}
export function restoreStaff(
  w: World,
  valid?: Parameters<typeof validStolen>[1],
) {
  if (!validStolen(w, valid)) throw Error("Invalid stolen stock");
  for (const p of w.players) {
    p.activePublic ??= 0;
    for (const r of p.residents) {
      const a = r.assignment;
      if (a === undefined) continue;
      const s = w.publicWorks.sites.find((site) => site.id === a?.site);
      if (
        !a ||
        !s ||
        !r.escort ||
        r.controlled ||
        r.companion ||
        r.specialty ||
        (a.role !== "guard" &&
          (a.role !== "merchant" || s.kind !== "stall" || s.owner !== p.id)) ||
        typeof a.arrived !== "boolean" ||
        [a.returning, a.resting].some(
          (v) => v !== undefined && typeof v !== "boolean",
        )
      )
        throw Error("Invalid regional assignment");
    }
  }
}
