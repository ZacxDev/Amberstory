import { defendCompanion } from "./companion-combat.ts";
import { gatherWithCompanion, unloadCompanion } from "./companion-gather.ts";
import { walkHome } from "./escort.ts";
import { regions } from "./geography.ts";
import { fieldJobs, type FieldJob } from "./party.ts";
import { profile, workerJobs, type Job, type Resident } from "./residents.ts";
import { jobUnlocked } from "./unlocks.ts";
import type { Player, World } from "./world.ts";

export function makeFounder(p: Player): Resident {
  const id = 1000000;
  return {
    ...profile(id, ""),
    id,
    name: "Founder",
    sprite: "hero0",
    specialty: "",
    trait: "",
    preferred: "idle",
    x: p.x,
    y: p.y,
    hp: p.hp,
    hunger: p.hunger,
    rest: p.rest,
    job: "idle",
    priorities: [],
    fieldJobs: [],
    status: "Idle",
    bed: false,
    node: -1,
    cool: 0,
    progress: 0,
    walk: 0,
    moving: false,
    dx: 0,
    dy: 1,
  };
}

// Validate the complete list before changing an order. Unlike town headcounts,
// a founder order never assigns a different worker or changes staffing totals.
export function founderOrders(p: Player, field: boolean, key: string) {
  if (p.bot || typeof key !== "string" || key.length > 256) return false;
  const jobs = key ? key.split(",") : [];
  if (new Set(jobs).size !== jobs.length) return false;
  if (field) {
    if (!jobs.every((k): k is FieldJob => fieldJobs.some((j) => j === k)))
      return false;
    const r = (p.founder ??= makeFounder(p));
    r.fieldJobs = jobs;
    if (r.companion) {
      delete r.companion.node;
      delete r.companion.drop;
    }
  } else {
    if (
      !jobs.every(
        (k): k is Job =>
          k !== "idle" && Object.hasOwn(workerJobs, k) && jobUnlocked(p, k),
      )
    )
      return false;
    const r = (p.founder ??= makeFounder(p));
    r.priorities = jobs;
  }
  return true;
}

// Field work uses the founder's own location as the search origin. Calling
// tickCompanion directly would teleport them to the newly selected resident.
export function founderField(w: World, p: Player, r: Resident) {
  if (!r.escort || r.escort.zone === p.name) {
    if (r.companion) unloadCompanion(p, r);
    delete r.companion;
    delete r.escort;
    return false;
  }
  const zone = r.escort.zone;
  if (!regions.some((k) => k !== "town" && k === zone)) {
    r.status = "Waiting indoors";
    return true;
  }
  // An unassigned founder stays where the player left them. An existing
  // field trip still finishes its return leg when orders are cleared.
  if(!r.fieldJobs?.length&&!r.companion){
    r.status="Waiting";
    return true;
  }
  r.companion ??= { mode: "follow" };
  if (r.fieldJobs?.length && r.rest >= 15 && r.hunger > 10) {
    // Preserve references to shared town state while keeping leadership and
    // occupational training on the character who performed the work.
    r.skills.leadership ??= 0;
    const origin: Player = Object.assign(Object.create(p), {
      zone,
      x: r.x,
      y: r.y,
      skills: r.skills,
      dead: false,
    });
    if (r.fieldJobs.includes("defend") && defendCompanion(w, origin, r))
      return true;
    if (gatherWithCompanion(w, origin, r)) return true;
  }
  walkHome(p,r,w);
  return true;
}
