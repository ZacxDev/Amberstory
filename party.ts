import type { Material } from "./inventory.ts";
import { isMaterial } from "./inventory.ts";
import { approach, type Resident } from "./residents.ts";
import { dist, note, type Command, type Player, type World } from "./world.ts";
import { onLand } from "./terrain.ts";
import { regions } from "./geography.ts";
import { skillProgress } from "./progression.ts";
import {
  issueKits,
  outfitCompanion,
  weaponType,
  returnPriorityTool,
} from "./armory.ts";
import { guardHome, nearbyVisitor } from "./military.ts";
import { walkHome } from "./escort.ts";
import { defendCompanion, fieldWeapon } from "./companion-combat.ts";
import {
  gatherWithCompanion,
  resourceBlocker,
  unloadCompanion,
} from "./companion-gather.ts";
import { gatheringQuests } from "./quest-rewards.ts";

export const fieldLabels = {
  defend: "Defend",
  copperOre: "Mine copper",
  tinOre: "Mine tin",
  ore: "Mine ore",
  stone: "Gather stone",
  wood: "Gather wood",
  food: "Forage",
  fiber: "Gather fiber",
  collect: "Collect supplies",
};
export type FieldJob = keyof typeof fieldLabels;
export const fieldJobs = Object.keys(fieldLabels) as FieldJob[];
export type Companion = {
  mode: "follow" | "hold" | "regroup" | "return";
  node?: number;
  drop?: number;
  gathered?: Partial<Record<Material, number>>;
  catchingUp?: boolean;
  resting?: boolean;
};
export const party = (p: Player) => p.residents.filter((r) => r.companion);
export function companionSlots(p: Player) {
  // The settlement retains the founder's party capacity through a handoff.
  const trained = p.controlledCharacterId == null ? undefined : p.founder?.skills.leadership;
  const level = skillProgress(trained ?? p.skills.leadership).level;
  return 1 + Number(level >= 3) + Number(level >= 8);
}
export function leadership(p: Player, amount: number) {
  p.skills.leadership += amount;
}
export function joinReason(p: Player, r: Resident) {
  if (r.controlled) return "Currently under your control";
  if (r.companion) return "Already in your party";
  if (r.escort) return "Wait for arrival";
  if (p.zone !== p.name) return "Meet outdoors in your town";
  if (r.wounded || !r.hp) return "Wait for recovery";
  if (party(p).length >= companionSlots(p)) return "Party full";
  return "";
}
export function fieldBlocker(p: Player, r: Resident, job: FieldJob) {
  if (!r.companion && !r.escort && p.zone === p.name) {
    // Show exactly what would be available on departure without issuing it.
    const preview = {
      ...r,
      kit: { ...r.kit },
      companion: { mode: "follow" as const },
      escort: { zone: p.name, protectedUntil: 0 },
    };
    outfitCompanion(
      { ...p, gearChest: [...p.gearChest], armory: [...p.armory] },
      preview,
    );
    r = preview;
  }
  if (job === "defend")
    return fieldWeapon(r)
      ? ""
      : weaponType(r) && !r.quiver
        ? "Needs arrows"
        : "Needs weapon";
  return resourceBlocker(p, r, job);
}
function validJobs(keys: string[]): keys is FieldJob[] {
  return (
    Array.isArray(keys) &&
    keys.length <= fieldJobs.length &&
    new Set(keys).size === keys.length &&
    keys.every((k) => typeof k === "string" && Object.hasOwn(fieldLabels, k))
  );
}
export function validParty(w: World, p: Player) {
  if (
    !Number.isSafeInteger(p.skills.leadership) ||
    p.skills.leadership < 0 ||
    party(p).length > companionSlots(p)
  )
    return false;
  return p.residents.every((r) => {
    if (r.fieldJobs !== undefined && !validJobs(r.fieldJobs)) return false;
    const c = r.companion;
    if (c === undefined) return true;
    return (
      !!c &&
      !!r.escort &&
      !p.bot &&
      !r.wounded &&
      ["follow", "hold", "regroup", "return"].includes(c.mode) &&
      (c.resting === undefined || typeof c.resting === "boolean") &&
      (c.catchingUp === undefined || typeof c.catchingUp === "boolean") &&
      (c.node === undefined ||
        (Number.isSafeInteger(c.node) &&
          c.node >= 0 &&
          c.node < w.nodes.length)) &&
      (c.drop === undefined || (Number.isSafeInteger(c.drop) && c.drop >= 0)) &&
      (c.gathered === undefined ||
        (!!c.gathered &&
          typeof c.gathered === "object" &&
          !Array.isArray(c.gathered) &&
          Object.entries(c.gathered).every(
            ([id, n]) =>
              isMaterial(id) &&
              Number.isSafeInteger(n) &&
              n > 0 &&
              n <=
                (r.personal ?? []).reduce(
                  (a, s) => a + (s?.id === id ? s.amount : 0),
                  0,
                ),
          )))
    );
  });
}
function stopTask(c: Companion) {
  delete c.node;
  delete c.drop;
}
export function partyCommand(w: World, p: Player, cmd: Command) {
  const { op, key = "", i = -1 } = cmd;
  if (!["partyJoin", "partyJobs", "partyOrder"].includes(op)) return false;
  if (p.dead || p.offline || p.bot) return true;
  const r = p.residents.find((r) => r.id === i);
  if (r?.controlled) return true;
  if (op === "partyJobs") {
    const keys = key ? key.split(",") : [];
    if (!r || !validJobs(keys) || r.companion?.mode === "return") return true;
    r.fieldJobs = keys;
    if (r.companion) {
      stopTask(r.companion);
      outfitCompanion(p, r);
    }
  } else if (op === "partyJoin") {
    if (!r) return true;
    const why = joinReason(p, r);
    if (why) {
      note(w, p, why);
      return true;
    }
    r.companion = { mode: "follow" };
    r.escort = { zone: p.name, protectedUntil: 0 };
    delete r.search;
    delete r.handoffSite;
    r.node = -1;
    outfitCompanion(p, r);
    r.status = "Following";
    note(w, p, r.name + " joined your party");
  } else {
    if (!["regroup", "resume", "home", "hold"].includes(key)) return true;
    for (const member of party(p)) {
      if (i !== -1 && member !== r) continue;
      const c = member.companion!;
      if (member.controlled || !member.hp || c.mode === "return") continue;
      stopTask(c);
      delete c.catchingUp;
      c.mode =
        key === "home"
          ? "return"
          : key === "regroup"
            ? "regroup"
            : key === "hold"
              ? "hold"
              : "follow";
    }
  }
  return true;
}
function unload(p: Player, r: Resident, w: World) {
  const c = r.companion!;
  if (!c.gathered || !Object.keys(c.gathered).length) return;
  unloadCompanion(p, r);
  gatheringQuests(w, p);
}
function stepHome(w: World, p: Player, r: Resident) {
  walkHome(p, r);
  if (r.escort) return;
  unload(p, r, w);
  if (r.job !== "archer" && r.quiver) {
    p.arrows += r.quiver;
    r.quiver = 0;
  }
  returnPriorityTool(p, r);
  delete r.companion;
  r.status = r.cargo ? "Hauling" : "Idle";
  issueKits(p);
  note(
    w,
    p,
    r.name +
      " returned to town" +
      (r.personal?.some(Boolean) ? " · Check inventory" : ""),
  );
}
function outdoors(p: Player) {
  return (
    p.zone === p.name ||
    regions.some((zone) => zone !== "town" && zone === p.zone)
  );
}

// The resident remains the only owner of kit, condition, job progress,
// personal inventory and bed. The escort holds their actual map location.
export function tickCompanion(w: World, p: Player, r: Resident) {
  if (r.controlled) return;
  const c = r.companion!,
    trip = r.escort!;
  r.moving = false;
  if (r.body && trip.zone !== p.name && !regions.some(k=>k!=="town" && k===trip.zone)) {
    r.status = r.hp ? "Waiting indoors" : "Needs revival";
    return;
  }
  if (!r.hp) {
    stopTask(c);
    r.status = "Needs revival";
    return;
  }
  if (c.mode === "return") {
    stepHome(w, p, r);
    return;
  }
  if (c.mode === "hold") {
    stopTask(c);
    r.status =
      p.sleepUntil && trip.zone === p.name && !nearbyVisitor(w,p,r) ? "Resting" : "Holding position";
    return;
  }
  if (p.dead || !outdoors(p)) {
    stopTask(c);
    if (guardHome(w,p,r)) return;
    r.status = trip.zone === p.name && nearbyVisitor(w,p,r) ? "Sheltering" :
      p.sleepUntil && trip.zone === p.name ? "Resting" : "Waiting";
    return;
  }
  if (trip.zone !== p.zone) {
    stopTask(c);
    trip.zone = p.zone;
    Object.assign(r, onLand(p.x, p.y));
    delete c.catchingUp;
    if (p.zone === p.name) {
      unload(p, r, w);
      outfitCompanion(p, r);
    }
  }
  const gap = dist(r, p);
  if (r.rest < 15) c.resting = true;
  if (r.rest >= 50) delete c.resting;
  if (gap > 400) c.catchingUp = true;
  if (gap < 110) delete c.catchingUp;
  if (c.mode === "follow" && !c.catchingUp) {
    if (defendCompanion(w, p, r)) {
      stopTask(c);
      return;
    }
    if (!c.resting && gatherWithCompanion(w, p, r)) return;
  }
  stopTask(c);
  const team = party(p),
    i = team.indexOf(r),
    angle = i * 2.4 + 0.7;
  const radius = r.fieldJobs?.includes("defend") ? 54 : 78;
  const point = onLand(
    p.x + Math.cos(angle) * radius,
    p.y + (Math.sin(angle) * radius) / 1.45,
  );
  const arrived = approach(p, r, point, 21);
  r.status =
    arrived && c.resting
      ? "Resting"
      : c.mode === "regroup"
        ? arrived
          ? "Standing by"
          : "Regrouping"
        : c.catchingUp
          ? "Regrouping"
          : "Following";
}
