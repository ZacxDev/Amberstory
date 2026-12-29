import { rackRails } from "./tanning.ts";
import { residentWork } from "./tactics.ts";
import { treeWork } from "./tree-work.ts";
import {mayGather} from "./rivals.ts";
import {fieldTask,tendField} from "./fields.ts";
import {fenceBlocked,residentFenceStep} from "./fence-grid.ts";
import { season } from "./seasons.ts";
import { labelFood, type Diet, type Batch } from "./pantry.ts";
import {civilianDuty} from "./civilian.ts";
import { returningContact } from "./civilian-state.ts";
import { contactId } from "./social-identity.ts";
import {arrowKeys} from "./workshop-parts.ts";
import {tickRegionalStaff} from "./regional-staff.ts";
import { inheritParts } from "./axe-model.ts";
import { gems } from "./gear.ts";
import { supplyTrip, fetchSupply } from "./craft-supply.ts";
import { founderField } from "./founder.ts";
import { rescueDuty } from "./rescue-control.ts";
import { defaultPaths, pathBonus } from "./paths.ts";
import { pollinationBonus } from "./colonies.ts";
import { cuttingRate, plankYield, woodworkingBench } from "./woodworking.ts";
import { worksName } from "./works.ts";
import {flintAssigned, flintWorkplace} from "./mining.ts";
import {orderCost, industrySite, industryWork, workIndustry, residentOrder, residentCraft, needsCraftHammer, industryRecipes} from "./industry.ts";
import {lampDestination,lampWork,refill,lampPlans,nightFuel} from "./lighting.ts";
import {rates,timeAt} from "./clock.ts";
import {maturityTicks} from "./resource-calendar.ts";
import { tickCompanion, type Companion, type FieldJob } from "./party.ts";
import { walkHome } from "./escort.ts";
import { recoverItems } from "./storage.ts";
import { awardTown } from "./town.ts";
import {
  containers,
  containerRoom,
  storageSite,
  storageRoom,
  syncStorage,
} from "./storage.ts";
import { jobUnlocked } from "./unlocks.ts";
import {
  dayTicks,
  hungerOffset,
  hungry,
  tickResidentNeeds,
  trackFood,
  foodForecast,
} from "./needs.ts";
import { militaryDuty, nearbyVisitor, fletch } from "./military.ts";
import {
  kitState,
  preparePriorityKit,
  returnPriorityTool,
  type KitItem,
  grantKit,
  stock,
  issueReason,
  kitSlot,
  weaponType,
  grantBow,
  grantWorkerTool,
  kitStats,
  activeTool,
  toolType,
  personalHammer,
  readyHammer, readyAxe,
  hammerProblem,
  releaseKit,
  issueKits,
  wearKit,
} from "./armory.ts";
import { completeQuest } from "./quest-rewards.ts";
import { workerTool } from "./tools.ts";
import { craftTicks, farmSite } from "./production.ts";
import {
  dist,
  covered,
  resources,
  swingTicks,
  note,
  type Site,
  type Player,
  type Point,
  type World,
} from "./world.ts";
import {
  homeCapacity,
  playerHome,
  structureUid,
  supplied,
  needed,
  hasFurniture,
  constructionWork,
  artisanWork,
} from "./construction.ts";
import { materials, type Material } from "./inventory.ts";
import { specialists, stations } from "./rooms.ts";
import { onLand } from "./terrain.ts";
import { besideWaypoint, openSide, waypoint } from "./resident-routing.ts";
import { emit } from "./feedback.ts";

import { repairTarget, repairCost, mend } from "./night-damage.ts";

export const workerJobs = {
  idle: "Idle",
  wood: "Wood",
  stone: "Stone",
  food: "Forager",
  fiber: "Fiber",
  farm: "Farmer",
  guard: "Spearman",
  archer: "Archer",
  fletcher: "Fletcher",
  build: "Build",
  repair: "Repair",
  craft: "Crafting",
  lamp:"Lamplighter",
  plank: "Planks",
  leather: "Tan hides",
};
export type Job = keyof typeof workerJobs;
type Gather = "wood" | "stone" | "food" | "fiber";
export type Resident = Point &
  ReturnType<typeof kitState> & {
    fieldCell?:number;fieldTask?:import("./field-types.ts").Work;
    personId?: string;
    immigrantId?:string;
    starvingTicks?:number;
    leavingFor?:number;
    controlled?: boolean;
    assignment?: import("./regional-staff.ts").Assignment;
    fallen?: boolean;
    rescue?: boolean;
    rescueBusy?: boolean;
    body?: import("./character-control.ts").Body;
    personal?: (import("./inventory.ts").Stack | null)[];
    escort?: import("./escort.ts").Escort;
    hunger: number;
    hungerTicks: number;
    rest: number;
    stamina?:number; staminaAt?:number;
    exertion?: number;
    foodSkills?: import("./food-skills.ts").FoodSkills;
    diet?: Diet;
    packedMeals?: Batch[];
    packedMeat?: Batch[];
    militia: boolean;
    wounded: boolean;
    aidedUntil?: number;
    quiver: number;
    militaryCooldown: number;
    lastStrike?: number;
    id: number;
    hp: number;
    name: string;
    specialty: string;
    sprite: string;
    job: Job;
    priorities?: Job[];
    fieldJobs?: FieldJob[];
    companion?: Companion;
    priorityTool?: KitItem;
    handoffSite?: number;
    deliveryBlocked?: boolean;
    status: string;
    bed: boolean;
    home: number;
    trait: string;
    preferred: Job;
    skills: Record<string, number>;
    need: string;
    stress: number;
    effort: number;
    node: number;
    search?: { site: number; effort: number };
    wildFood?: { day: number; amount: number };
    harvestedFarm?: boolean;
    lastSearch?: number;
    cargo?: {
      kind: Gather;
      amount: number;
      foraged?: boolean;
      harvest?: "mushroom"|"herb";
      farmLevel?: number;
      peas?:true;
    };
    cool: number;
    progress: number;
    walk: number;
    moving: boolean;
    dx: number;
    dy: number;
  };
const gate = { x: 344, y: 180 };
const names = [
  "Fern",
  "Reed",
  "Moss",
  "Ivy",
  "Briar",
  "Clover",
  "Hazel",
  "Juniper",
  "Ash",
  "Willow",
];
const preferences = [
  "food",
  "wood",
  "stone",
  "build",
  "wood",
  "food",
  "stone",
  "farm",
  "archer",
  "guard",
  "fletcher",
  "fiber",
] as const;
const traits = ["Quick learner", "Fleet-footed", "Diligent"] as const;

export function profile(id: number, specialty: string) {
  const preferred: Job =
    specialty === "farm" ? "farm" : preferences[id % preferences.length];
  return {
    ...kitState(),
    hunger: 100,
    hungerTicks: hungerOffset(id),
    rest: 100,
    militia: false,
    wounded: false,
    quiver: 0,
    militaryCooldown: 0,
    trait: traits[id % traits.length],
    preferred,
    skills: {} as Record<string, number>,
    home: 0,
    need: "",
    stress: 0,
    effort: 0,
  };
}

export function skillLevel(r: Resident, skill = r.specialty || r.job) {
  return Math.min(5, 1 + Math.floor((r.skills[skill] ?? 0) / 600));
}
export function learn(r: Resident, skill = r.specialty || r.job) {
  const preferred = skill === r.preferred;
  const xp = (preferred ? 2 : 1) * (r.trait === "Quick learner" ? 2 : 1);
  r.skills[skill] = Math.min(2400, (r.skills[skill] ?? 0) + xp);
}

export function workRate(r: Resident, skill = r.specialty || r.job) {
  const penalty =
    r.stress >= 80 ? 0.6 : r.stress >= 60 ? 0.75 : r.stress >= 40 ? 0.9 : 1;
  return (
    penalty * rates(r).work *
    kitStats(r).work *
    (1 + 0.05 * (skillLevel(r, skill) - 1) + (r.trait === "Diligent" ? 0.1 : 0))
  );
}

// Old saves used room 0 for buildings without a UID. Give those shelters
// their own durable address without changing how old room loot is found.
type Shelter = Site & { homeUid?: number };
const address = (b: Shelter) => structureUid(b) || undefined;
// Assign by household order, including residents who are still on duty.
// Their outdoor routing coordinates must remain intact for the morning shift.
export function restingPlaces(owner: Player, site: Site) {
  const uid = address(site);
  const capacity = homeCapacity(site);
  if (!uid || !capacity) return [];
  const beds = site.placed
    ? site.placed.filter((f) => f.index === 0)
    : [stations[0]];
  if (!beds.length) return [];
  const household = owner.residents.filter((r) => r.home === uid);
  const reserved = Number(site === playerHome(owner));
  return household.flatMap((resident, i) => {
    const slot = i + reserved;
    if (slot >= capacity || resident.escort || resident.status !== "Resting")
      return [];
    const bed = beds[slot % beds.length];
    // Upgraded cottages provide several sleeping places per furnished bed.
    const count = Math.ceil(
      (household.length + reserved - (slot % beds.length)) / beds.length,
    );
    const index = Math.floor(slot / beds.length);
    const columns = Math.min(count, 3);
    const rows = Math.ceil(count / columns);
    const height =
      site.kind === "tent" ? 76 : count === 1 ? 110 : rows === 1 ? 82 : 61;
    const x = bed.x + ((index % columns) - (columns - 1) / 2) * 46;
    const y =
      bed.y +
      (site.kind === "tent"
        ? 13
        : rows === 1
          ? count === 1
            ? -13
            : -31
          : -10 - (1 - Math.floor(index / columns)) * 57);
    return [{ resident, x, y, height, bedY: bed.y }];
  });
}

function shelters(p: Player, assign = false) {
  let next = p.nextSite;
  const homes = [];
  const reserved = playerHome(p);
  for (const b of p.buildings as Shelter[]) {
    const beds = homeCapacity(b);
    if (!beds) continue;
    const player = b === reserved;
    const capacity = beds - Number(player);
    let uid = address(b);
    if (!uid) {
      next = Math.max(
        next,
        ...p.buildings.map((s) => (address(s) ?? 0) + 1),
        ...p.projects.map((s) => s.uid + 1),
      );
      uid = next++;
      if (assign) {
        b.homeUid = uid;
        p.nextSite = next;
      }
    }
    const cottage = b.kind === "house";
    const hearth =
      cottage && (!b.placed || b.placed.some((f) => f.index === 1));
    homes.push({
      uid,
      level: b.level,
      player,
      label: (cottage ? "Cottage" : "Tent") + " #" + uid,
      free: capacity,
      capacity,
      cottage,
      hearth,
    });
  }
  // Keep scarce furnished homes available for future specialists.
  return homes.sort(
    (a, b) =>
      Number(a.cottage) - Number(b.cottage) ||
      Number(a.hearth) - Number(b.hearth),
  );
}
type Home = ReturnType<typeof shelters>[number];
export function supportsHome(
  specialty: string,
  home: Pick<Home, "hearth" | "cottage">,
) {
  return specialty === "forge"
    ? home.hearth
    : specialty === "market"
      ? home.cottage
      : true;
}
export function homeOptions(p: Player) {
  const homes = shelters(p);
  const byUid = new Map(homes.map((h) => [h.uid, h]));
  for (const r of p.residents) {
    const home = byUid.get(r.home);
    if (home && home.free > 0) home.free--;
  }
  return homes;
}
function houseResidents(p: Player) {
  const homes = shelters(p, true);
  const byUid = new Map(homes.map((h) => [h.uid, h]));
  for (const r of p.residents) {
    const current = byUid.get(r.home);
    if (current && current.free > 0 && supportsHome(r.specialty, current))
      current.free--;
    else r.home = 0;
    r.bed = !!r.home;
  }
  for (const r of p.residents
    .filter((r) => !r.bed)
    .sort((a, b) => priority(b) - priority(a))) {
    const home = homes.find((h) => h.free > 0 && supportsHome(r.specialty, h));
    if (!home) continue;
    r.home = home.uid;
    r.bed = true;
    home.free--;
  }
}
function priority(r: Resident) {
  return r.specialty === "forge"
    ? 3
    : r.specialty === "market"
      ? 2
      : r.specialty
        ? 0
        : 1;
}
export function exchange(p: Player, r: Resident, home: Home) {
  const old = p.buildings.find((b) => address(b) === r.home);
  if (!old) return;
  const cottage = old.kind === "house";
  const hearth =
    cottage && (!old.placed || old.placed.some((f) => f.index === 1));
  return p.residents.find(
    (other) =>
      other.home === home.uid &&
      supportsHome(other.specialty, { cottage, hearth }),
  );
}
export function canMoveHome(p: Player, r: Resident, home: Home) {
  return (
    home.uid !== r.home &&
    supportsHome(r.specialty, home) &&
    (home.free > 0 || !!exchange(p, r, home))
  );
}
export function moveHome(p: Player, id: number, uid: number) {
  ensureResidents(p);
  const r = p.residents.find((r) => r.id === id);
  const home = homeOptions(p).find((h) => h.uid === uid);
  if (!r || !home || !canMoveHome(p, r, home)) return false;
  if (!home.free) exchange(p, r, home)!.home = r.home;
  r.home = uid;
  r.bed = true;
  return true;
}

// The gate lineup is independent of the specialist roster. Recruiting Pip
// while a settler is visiting must not change the visitor's portrait or job.
const surnames = [
  "Alder",
  "Brooks",
  "Carver",
  "Dale",
  "Ellis",
  "Field",
  "Green",
  "Hill",
  "Lake",
  "Marsh",
  "Oak",
  "Pike",
  "Quill",
  "Rivers",
  "Stone",
  "Thorne",
  "Vale",
  "West",
  "Wood",
  "Yarrow",
  "Birch",
  "Frost",
  "Hale",
  "North",
];
export function nextSettler(p: Player) {
  const taken = new Set(p.residents.map((r) => r.name));
  for (const lost of p.civilian?.lost ?? []) taken.add(lost.name);
  for (let index = 0; ; index++) {
    const first = names[index % names.length];
    if (index === 1 && p.tutorial.guardId >= 0) continue;
    if (first === "Moss") continue; // Reserved for the rescue encounter.
    const family = Math.floor(index / names.length) - 1;
    const name =
      family < 0
        ? first
        : first +
          " " +
          surnames[family % surnames.length] +
          (family >= surnames.length
            ? " " + (1 + Math.floor(family / surnames.length))
            : "");
    if (taken.has(name)) continue;
    const { trait, preferred } = profile(index, "");
    return {
      name,
      sprite: index === 0 ? "npc5" : "npc" + (6 + (index % 4)),
      trait,
      preferred,
    };
  }
}

export function shift(t: number, bed: boolean) {
  const elapsed = t % dayTicks;
  if(elapsed>=(bed?21000:19500))return "Rest";
  if(elapsed>=9000&&elapsed<10500)return "Lunch";
  return elapsed<9000?"Morning":"Afternoon";
}

export function createResident(p: Player, specialty = "", job: Job = "idle") {
  const spec = specialists.find((n) => n.kind === specialty);
  const identity = spec
    ? { name: spec.name, sprite: spec.sprite }
    : nextSettler(p);
  const id = p.nextResident++;
  const r: Resident = {
    // Space out arrivals when an existing campaign restores a whole roster.
    ...onLand(gate.x - 48 * (id % 3), gate.y + 38 * (id % 2)),
    id,
    hp: 100,
    specialty,
    job,
    ...profile(id, specialty),
    ...identity,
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
  p.residents.push(r);
  return r;
}

export function rescueMoss(p: Player) {
  if (p.tutorial.mossId !== -1 || p.residents.some((r) => r.name === "Moss"))
    return;
  const r = createResident(p, "", "archer");
  p.workers++;
  p.tutorial.mossId = r.id;
  const contact=p.civilian?.contacts.moss;
  r.personId=contactId(p,"moss");
  r.name = contact?.name ?? "Moss";
  if (contact) {
    r.hp=contact.hp;
    delete p.civilian.contacts.moss;
  }
  r.sprite = "npc8";
  r.preferred = "archer";
  r.quiver = 20;
  grantBow(p, r);
  houseResidents(p);
  updateJob(p);
  return r;
}
// Checkpoint migrations must not issue kits, reorder jobs or reset a route.
export function restoreResident(r: Resident) {
  // Legacy job pins are obsolete. Equipment locks are independent.
  delete (r as Resident & { pinned?: boolean }).pinned;
  if (r.wildFood && (!Number.isSafeInteger(r.wildFood.day) || r.wildFood.day < 0 ||
    !Number.isSafeInteger(r.wildFood.amount) || r.wildFood.amount < 0 || r.wildFood.amount > 10))
    delete r.wildFood;
  if (r.harvestedFarm !== true) delete r.harvestedFarm;
  if (
    r.search &&
    (r.job !== "food" ||
      r.cargo ||
      !searchSites[r.search.site] ||
      !Number.isFinite(r.search.effort) ||
      r.search.effort < 0 ||
      r.search.effort >= searchTicks)
  )
    delete r.search;
  if (r.lastSearch !== undefined && !searchSites[r.lastSearch])
    delete r.lastSearch;
  if (r.skills === undefined) Object.assign(r, profile(r.id, r.specialty));
  r.kit ??= {};
  r.kitLocks ??= {};
  r.hunger ??= 100;
  r.hungerTicks ??= hungerOffset(r.id);
  r.rest ??= 100;
  r.militia ??= false;
  r.wounded ??= false;
  r.quiver ??= 0;
  r.militaryCooldown ??= 0;
  // Hunger is tracked independently from shelter and safety now.
  if (r.need?.includes("food")) {
    r.need = r.need
      .split(" · ")
      .filter((n) => n !== "food")
      .join(" · ");
    if (!r.need) r.stress = 0;
  }
  if (r.specialty === "farm") r.preferred = "farm";
}

export function ensureResidents(p: Player) {
  p.residents ??= [];
  p.foodReserve ??= 2;
  p.nextResident ??= 0;
  for (const r of p.residents) {
    p.nextResident = Math.max(p.nextResident, r.id + 1);
    restoreResident(r);
  }
  const previous = p.residents.length;
  let count = p.residents.filter((r) => !r.specialty).length;
  while (count < p.workers) {
    createResident(p, "", count === 0 ? p.job || "idle" : "idle");
    count++;
  }
  for (const k of [...p.specialists, ...p.recruits]) {
    if (!p.residents.some((r) => r.specialty === k)) createResident(p, k);
  }
  houseResidents(p);
  if (p.bot && !previous && p.residents.length) {
    grantWorkerTool(p, "axe");
    grantWorkerTool(p, "pickaxe");
  }
}

export function prioritiesOf(r: Resident): Job[] {
  return r.priorities?.slice() ?? (r.job === "idle" ? [] : [r.job]);
}

// Someone who will finish a site without the player's own hammer.
export const hasBuilder = (p: Player) =>
  p.residents.some((r) => prioritiesOf(r).includes("build"));

function updateJob(p: Player) {
  const worker = p.residents.find((r) => !r.specialty);
  const primary = worker && prioritiesOf(worker)[0];
  p.job = primary && primary !== "idle" ? primary : "";
}

function unload(p: Player, r: Resident) {
  if (!r.quiver) return;
  p.arrows += r.quiver;
  r.quiver = 0;
  // A returned quiver cannot evict an existing stack. Excess waits for space.
  syncStorage(p);
}
function changeJob(p: Player, r: Resident, job: Job) {
  if (
    r.priorityTool &&
    (!r.priorities || (job === "craft" ? !["hammer","axe"].includes(r.priorityTool.id) : r.priorityTool.id !== workerTool(job,p)))
  )
    returnPriorityTool(p, r);
  if (r.job === job) return;
  if (r.job === "archer") unload(p, r);
  r.job = job;
  delete r.search;
  r.node = -1;
  r.cool = 0;
  r.progress = 0;
  r.effort = 0;
  if (!r.escort)
    r.status = r.cargo ? "Hauling" : job === "idle" ? "Idle" : "Assigned";
}

function workingFarm(b: Site) {
  return (
    b.kind === "farm" && (!b.placed || b.placed.some((f) => f.index === 2))
  );
}
export function farmCapacity(p: Player) {
  if(p.fields?.established)return Math.max(1,Math.ceil(Object.keys(p.fields.tiles).length/4));
  return p.buildings.reduce(
    (sum, b) => sum + (workingFarm(b) ? b.level : 0),
    0,
  );
}
export function assignWorker(p: Player, key: string, id: number) {
  if (!Object.hasOwn(workerJobs, key) || !jobUnlocked(p, key)) return;
  const r = p.residents.find((r) => !r.controlled && !r.fallen && !r.specialty && (id === -1 || r.id === id));
  if (!r || r.companion) return;
  if (
    key === "farm" &&
    r.job !== "farm" &&
    p.residents.filter((a) => a.job === "farm").length >= farmCapacity(p)
  )
    return;
  delete r.handoffSite;
  delete r.priorities;
  changeJob(p, r, key as Job);
  updateJob(p);
  issueKits(p);
  return r;
}

export function setPriorities(p: Player, id: number, jobs: string[]): boolean {
  if (
    !Array.isArray(jobs) ||
    jobs.length >= Object.keys(workerJobs).length ||
    jobs.length !== new Set(jobs).size ||
    jobs.some(
      (job) =>
        typeof job !== "string" ||
        job === "idle" ||
        !Object.hasOwn(workerJobs, job) ||
        !jobUnlocked(p, job),
    )
  )
    return false;
  const r = p.residents.find((r) => r.id === id && !r.specialty);
  if (!r || r.companion || r.controlled || r.fallen) return false;
  if (jobs.length < 2) return !!assignWorker(p, jobs[0] ?? "idle", id);
  if (jobs[0] !== "build") delete r.handoffSite;
  r.priorities = jobs.slice() as Job[];
  if (r.cargo || r.wounded) {
    if (!r.priorities.includes(r.job)) changeJob(p, r, "idle");
  } else {
    const open =
      farmCapacity(p) -
      p.residents.filter((a) => a !== r && a.job === "farm").length;
    selectPriority(p, r, open);
  }
  updateJob(p);
  issueKits(p);
  return true;
}

export function availableWorker(r: Resident) {
  return (
    !r.specialty &&
    !r.controlled && !r.fallen &&
    !r.escort &&
    !r.priorities &&
    r.job === "idle" &&
    !r.cargo &&
    !r.wounded &&
    !r.militia
  );
}

function aptitude(r: Resident, job: Job) {
  const named = r.preferred === job ? 1 : 0;
  return 2 * skillLevel(r, job) + named;
}

// An explicit headcount is a single edit. Do not retain a target or
// transfer workers from unrelated jobs to meet it.
export function setTarget(p: Player, key: string, n: number): boolean {
  if (
    !Object.hasOwn(workerJobs, key) ||
    key === "idle" ||
    !Number.isSafeInteger(n) ||
    n < 0 ||
    n > p.workers
  )
    return false;
  const job = key as Job;
  const assigned = p.residents.filter((r) => !r.specialty && r.job === job);
  const delta = n - assigned.length;
  if (!delta) return true;
  if (
    delta > 0 &&
    (!jobUnlocked(p, job) || (job === "farm" && n > farmCapacity(p)))
  )
    return false;
  const choices =
    delta > 0
      ? p.residents.filter(availableWorker)
      : assigned.filter((r) => !r.priorities && !r.companion && !r.controlled && !r.fallen);
  if (choices.length < Math.abs(delta)) return false;
  choices.sort((a, b) =>
    delta > 0
      ? aptitude(b, job) - aptitude(a, job) || a.id - b.id
      : aptitude(a, job) - aptitude(b, job) || b.id - a.id,
  );
  for (const r of choices.slice(0, Math.abs(delta)))
    changeJob(p, r, delta > 0 ? job : "idle");
  updateJob(p);
  issueKits(p);
  return true;
}

export type Recommendation = {
  key: string;
  title: string;
  job: Job;
  detail: string;
};

// Read-only: the panel and simulation independently evaluate the same offers.
// The key names the proposed worker so a stale click cannot move a substitute.
export function recommendations(p: Player): Recommendation[] {
  const idle = p.residents.filter(availableWorker);
  if (!idle.length || p.bot || p.dead) return [];
  const offers: Recommendation[] = [];
  const supplies = p.autoIssue ? stock(p) : [];
  const proposed = new Set<number>();
  const count = (job: Job) =>
    p.residents.filter((r) => !r.specialty && r.job === job).length;
  function suggest(job: Job, detail: string, id?: number) {
    if (
      offers.length >= 3 ||
      !jobUnlocked(p, job) ||
      offers.some((o) => o.job === job)
    )
      return;
    const tool = workerTool(job, p);
    const armed = job === "guard" || job === "archer";
    let best: Resident | undefined;
    for (const r of idle) {
      if (id !== undefined && r.id !== id) continue;
      const candidate = { ...r, job };
      const equipped = armed ? weaponType(candidate) : toolType(candidate);
      if (r.kitLocks.weapon && r.kit.weapon && !weaponType(candidate)) continue;
      if (r.kitLocks.tool && r.kit.tool && !toolType(candidate)) continue;
      if (
        (tool || armed) &&
        !equipped &&
        !supplies.some(
          ({ item }) =>
            kitSlot(item, candidate) === (armed ? "weapon" : "tool") &&
            !issueReason(candidate, item),
        )
      )
        continue;
      // Prefer independent actions. A lone eligible settler can still be
      // offered for more than one role, giving small camps a choice.
      if (
        !best ||
        (proposed.has(r.id) !== proposed.has(best.id)
          ? !proposed.has(r.id)
          : aptitude(r, job) > aptitude(best, job))
      )
        best = r;
    }
    if (!best) return;
    proposed.add(best.id);
    offers.push({
      key: job + "-" + best.id,
      job,
      title: best.name + " · " + workerJobs[job],
      detail,
    });
  }
  const { tutorial, questHistory: q, storage: s } = p;
  const bench = p.buildings.some((b) => b.kind === "bench");
  if (!tutorial.legacy) {
    if (!("forage" in q))
      suggest("food", "Collect wild food for the first delivery.");
    if (!("patrol" in q))
      suggest("guard", "Start the first armed patrol.", tutorial.guardId);
    if (!("fletcher" in q) && bench)
      suggest(
        "fletcher",
        "Train the town’s first fletcher.",
        tutorial.fletcherId,
      );
  }
  const forecast = foodForecast(p);
  if (forecast.low || forecast.hungry || s.food < forecast.daily) {
    const why = s.food + " meals stored for " + forecast.daily + " meals per day.";
    if (count("farm") < farmCapacity(p))
      suggest("farm", why + " A farm has an open place.");
    if (!count("food")) suggest("food", why + " Gather wild food.");
  }
  if ((p.underAttack || p.raidAt) && !count("guard"))
    suggest("guard", "Defend the town against the raid.");
  if ((p.underAttack || p.raidAt) && !count("archer") && p.arrows)
    suggest("archer", "Cover the gate with ranged attacks.");
  if (
    !count("build") &&
    p.projects.some(
      (j) => supplied(j) || materials.some((k) => needed(j, k) > 0 && s[k] > 0),
    )
  )
    suggest("build", "A worksite has supplies ready.");
  if (bench && p.arrows < p.arrowTarget && count("archer")) {
    if (!s.fiber && !count("fiber"))
      suggest("fiber", "Gather grass for arrow production.");
    if (!s.wood && !count("wood"))
      suggest("wood", "Supply the workbench with timber for arrows.");
    if (arrowKeys.every(k=>s[k]>0) && !count("fletcher"))
      suggest("fletcher", "Restock arrows for the archers.");
  }
  if (!count("wood") && s.wood < 6)
    suggest("wood", "Gather wood for construction.");
  if (!count("stone") && s.stone < 4)
    suggest("stone", "Mine stone for construction.");
  if (!count("fiber") && s.fiber < 3)
    suggest("fiber", "Collect fiber for crafting.");
  if (!count("plank") && bench && s.wood >= 4 && s.plank < 4)
    suggest("plank", "Turn stored timber into planks.");
  if (!count("leather") && s.hide && p.buildings.some((b) => b.kind === "rack"))
    suggest("leather", "Tan stored hides into leather.");
  return offers;
}

export function applyRecommendation(p: Player, key: string) {
  const option = recommendations(p).find((o) => o.key === key);
  if (!option) return;
  return assignWorker(p, option.job, Number(option.key.split("-")[1]));
}

export function unassignExpert(p: Player, key: string) {
  const i = p.specialists.indexOf(key);
  if (i < 0) return;
  p.specialists.splice(i, 1);
  p.recruits.push(key);
  const r = p.residents.find((r) => r.specialty === key);
  if (r) {
    r.progress = 0;
    r.status = "Idle";
  }
}
export function loseResident(p: Player, r: Resident, t: number) {
  const i = p.residents.indexOf(r);
  if (i < 0) return;
  unload(p, r);
  releaseKit(p, r);
  recoverItems(p, r.personal);
  // Someone the player has led leaves everything earned while leading.
  if (r.body) {
    recoverItems(p, [...r.body.reserve, ...Object.values(r.body.gear)]);
    p.gold += r.body.gold;
    for (const gem of gems) p.gems[gem] += r.body.gems[gem];
    inheritParts(p, r.body);
  }
  p.residents.splice(i, 1);
  if (p.civilian?.fern===r.id)delete p.civilian.fern;
  if (r.personId && r.leavingFor===undefined) {
    const key=r.personId.split(":")[2];
    const base=specialists.find(n=>n.kind===key) ?? (key==="settler"?gate:key==="reed"?{x:-170,y:-80}:undefined);
    if (base && (key!=="settler" || !p.civilian.contacts.settler))
      returningContact(p,r,key,base);
  }
  if (r.specialty) {
    p.specialists = p.specialists.filter((k) => k !== r.specialty);
    p.recruits = p.recruits.filter((k) => k !== r.specialty);
    if (r.specialty === "farm") p.farmDelivery = false;
  } else {
    p.workers = Math.max(0, p.workers - 1);
    updateJob(p);
    if (!p.workers) p.arrival = t + 300;
  }
  return r.name;
}

export function approach(p: Player, r: Resident, target: Point, stop: number) {
  const arrived = dist(r, target) <= stop && ((r.escort?.zone??p.name)!==p.name||!fenceBlocked(p,r,target,true));
  const zone = r.escort?.zone ?? p.name;
  const wilderness = zone !== p.name;
  const map = wilderness ? defaultPaths(zone) : p.paths;
  // A visitor or a casualty can end up against a building, where no route
  // ends. Anyone who can act from a few steps away stops on clear ground.
  const goal = arrived
    ? target
    : waypoint(p, r, target, map, stop, wilderness, zone) ??
      (stop > 20 && !wilderness
        ? besideWaypoint(p, r, target, stop - 2, openSide(p, target), map)
        : undefined);
  if (!goal) return false;
  const d = dist(r, goal);
  if (d > 1) {
    r.dx = goal.x - r.x;
    r.dy = goal.y - r.y;
  }
  if (arrived) return true;
  if (!d) return false;
  const step = Math.min(
    (r.companion ? (r.companion.mode==="return" ? 6 : dist(r,p)>150 ? 13 : 8) : wilderness ? 2.5 : r.cargo ? 3.6 : 4.6) *
      (r.trait === "Fleet-footed" ? 1.1 : 1) *
      (1 + kitStats(r).speed / 100) *
      rates(r).move * pathBonus(map, r, false, zone, p.terrain),
    goal === target ? d - stop + 0.5 : d,
  );
  const next = onLand(
    r.x + ((goal.x - r.x) * step) / d,
    r.y + ((goal.y - r.y) * step) / d,
  );
  if(!wilderness&&!residentFenceStep(p,r,next))return false;
  r.walk += dist(r, next);
  r.moving = true;
  Object.assign(r, next);
  return false;
}

const center = { x: 0, y: 0 };
export const forageRadius = 500;
export function safeRoute(w: World, p: Player, r: Resident, n: Point, fromStation=false) {
  if (!fromStation && dist(center, n) > forageRadius) return false;
  const dx = n.x - r.x,
    dy = (n.y - r.y) * 1.45;
  const length = dx * dx + dy * dy || 1;
  const close = (threat: Point) => {
    const k = Math.max(
      0,
      Math.min(
        1,
        ((threat.x - r.x) * dx + (threat.y - r.y) * 1.45 * dy) / length,
      ),
    );
    return dist(threat, { x: r.x + k * dx, y: r.y + (k * dy) / 1.45 }) < 135;
  };
  return (
    !w.mobs.some((m) => m.zone === p.name && close(m)) &&
    !w.boars.some(
      (b) => b.zone === p.name && b.target >= 0 && b.hp > 0 && close(b),
    )
  );
}
// These are places to look, not resource nodes. Never reset a depleted
// deposit or create a second copy of its yield.
const searchSites = Array.from({ length: 121 }, (_, i) => ({
  x: ((i % 11) - 5) * 82,
  y: (Math.floor(i / 11) - 5) * 56,
})).filter(
  (a) =>
    Math.hypot(a.x, a.y * 1.45) < forageRadius && onLand(a.x, a.y).y === a.y,
);
const searchTicks = 120;

// A worker exhausts a day's gathering grounds, including fallback searches.
// Count at pickup so splitting a delivery or changing jobs cannot reset it.
function remainingFood(w: World, r: Resident) {
  const used = r.wildFood?.day === Math.floor(w.t / dayTicks) ? r.wildFood.amount : 0;
  return (season(w)==="Winter"?(toolType(r)==="basket"?2:1):toolType(r) === "basket" ? 10 : 8) - used;
}
function gatheredFood(w: World, r: Resident, amount: number) {
  const day = Math.floor(w.t / dayTicks);
  if (r.wildFood?.day !== day) r.wildFood = {day, amount: 0};
  r.wildFood.amount += amount;
}
// Reserve separate negative keys alongside the nonnegative deposit indices.
const searchKey = (i: number) => -2 - i;

// A forager looks over a hundred spots at a time. Only a few of the world's
// deposits are near town, and a deposit never changes zone.
const deposits = new WeakMap<World["nodes"], { total: number; zones: Map<string, World["nodes"]> }>();
function nodesIn(w: World, zone: string) {
  let known = deposits.get(w.nodes);
  if (known?.total !== w.nodes.length)
    deposits.set(w.nodes, (known = { total: w.nodes.length, zones: new Map() }));
  let local = known.zones.get(zone);
  if (!local) known.zones.set(zone, (local = w.nodes.filter((n) => n.zone === zone)));
  return local;
}
function emptyGround(w: World, p: Player, spot: Point) {
  return (
    !p.buildings.some((b) => dist(b, spot) < 85) &&
    !p.projects.some((j) => dist(j, spot) < 85) &&
    !nodesIn(w, p.name).some((n) => Math.abs(n.x - spot.x) < 48 && dist(n, spot) < 48)
  );
}
function openGround(w: World, p: Player, r: Resident, spot: Point) {
  return safeRoute(w, p, r, spot) && emptyGround(w, p, spot);
}
function searchGround(w: World, p: Player, r: Resident, reserved: Set<number>) {
  if (!r.search) {
    const start = r.lastSearch === undefined ? r.id * 17 : r.lastSearch + 29;
    let best = -1;
    let shortest = Infinity;
    for (let i = 0; i < searchSites.length; i++) {
      const site = (start + i) % searchSites.length;
      if (site === r.lastSearch || reserved.has(searchKey(site))) continue;
      const spot = searchSites[site];
      const d = dist(r, spot);
      if (d < 100 || d >= shortest || !openGround(w, p, r, spot)) continue;
      best = site;
      shortest = d;
      if (d < 300) break;
    }
    if (best < 0) {
      r.status = "Seeking safe ground";
      r.cool = w.t + 20;
      return;
    }
    r.search = { site: best, effort: 0 };
    reserved.add(searchKey(best));
  }
  const area = r.search;
  const spot = searchSites[area.site];
  r.status = "Finding food";
  if (!spot || !openGround(w, p, r, spot)) {
    delete r.search;
    return;
  }
  if (!approach(p, r, spot, 12)) {
    if (!r.moving) {
      r.lastSearch = area.site;
      delete r.search;
    }
    return;
  }
  r.status = "Foraging";
  learn(r);
  area.effort += workRate(r);
  if (area.effort < searchTicks) return;
  r.lastSearch = area.site;
  delete r.search;
  r.cargo = {
    kind: "food",
    amount: Math.min(remainingFood(w,r), toolType(r) === "basket" ? 2 : 1),
    foraged: true,
  };
  gatheredFood(w,r,r.cargo.amount);
  wearKit(r, "tool");
  r.status = "Hauling";
}

function gatherable(
  w: World,
  p: Player,
  r: Resident,
  kind: Gather,
  n: World["nodes"][number],
) {
  return (
    !n.ready &&
    n.zone === p.name &&
    (kind === "wood"
      ? n.kind === "tree"
      : kind === "stone"
        ? n.kind === "rock"
        : kind === "fiber"
          ? n.kind === "grass"
          : n.kind === "mushroom" || n.kind === "herb") &&
    !covered(w, n) &&
    (kind !== "food" || remainingFood(w,r) >=
      (n.kind === "herb" ? 3 + pollinationBonus(w,n.zone,n.kind,n) : 6)
        - (n.loose?.amount ?? 0) + Number(toolType(r) === "basket")) &&
    ((kind !== "fiber" && kind !== "food") || safeRoute(w, p, r, n))
  );
}
// Before a world tick, the assignment command can check equipment, supplies
// and buildings. Resolve actual safe, unclaimed patches in the tick itself.
// Upgrades occupy the same footprint as the old structure; route to its
// edge rather than treating the old building as a second blocking site.
function workDestination(p: Player, point: Point): Point {
  return "upgrade" in point && point.upgrade
    ? (p.buildings.find((b) => b.uid === point.upgrade) ?? point)
    : point;
}

function builderProject(p: Player, r: Resident) {
  const reachable = (project: Player["projects"][number]) => {
    if (r.handoffSite !== undefined && project.uid !== r.handoffSite)
      return false;
    const target = workDestination(p, project);
    return (
      dist(r, target) < 85 ||
      (dist(onLand(target.x, target.y), target) < 85 &&
        !!waypoint(p, r, target, p.paths, 53))
    );
  };
  return (
    p.projects.find((j) => supplied(j) && reachable(j)) ??
    p.projects.find(
      (j) =>
        materials.some((k) => needed(j, k) > 0 && p.storage[k] > 0) &&
        reachable(j),
    )
  );
}
// A direct gift can start one ready project during rest. Stock loans do not
// wake the crew and a second project must wait for the next normal shift.
export function hammerHandoff(w: World, p: Player, r: Resident, item: KitItem) {
  const receipt = r.name + " received a hammer";
  const problem = hammerProblem(r, item);
  if (problem) return receipt + " · " + problem;
  if (prioritiesOf(r)[0] !== "build")
    return receipt + " · Put Build first in Activities";
  if (!jobUnlocked(p, "build")) return receipt + " · Build is not unlocked yet";
  if (r.wounded || p.underAttack)
    return receipt + " · Waiting for safety and recovery";
  const project = builderProject(p, r);
  if (!project)
    return (
      receipt +
      (p.projects.length
        ? " · Deliver supplies to a reachable site"
        : " · Place a building plan")
    );
  if (shift(w.t, r.bed) === "Rest") r.handoffSite = project.uid;
  return (
    receipt +
    " · " +
    (!r.cargo
      ? "Heading to the worksite"
      : storageSite(p, r.cargo.kind)
        ? "Finishing the delivery before building"
        : "Storage full · Keeping the load and starting construction")
  );
}

// Prefer a batch that is already under way. A worker without a hammer
// can still weave, twist bindings or stitch hide while another job waits.
function craftWork(p: Player, r: Resident, w?: World, reserved?:Set<number>) {
  const t=w?.t??0;
  let best: Site | undefined;
  let distance = Infinity;
  for (const b of p.buildings) {
    const recipe = residentOrder(p, b, t);
    if (!recipe || (needsCraftHammer(recipe) && !readyHammer(p,r))) continue;
    if(recipe.id==="plank" && !b.bronzeSaw && !readyAxe(p,r))continue;
    const d = dist(r,b);
    if (d > 65 && !waypoint(p,r,b,p.paths,60)) continue;
    const order=b.industry!.queue[0];
    if(w && !supplyTrip(w,p,b,r,order,orderCost(p,order.key),reserved)) continue;
    const rank = d + (order.load ? -3000 : order.elapsed ? 0 : 3000);
    if (rank < distance) { best = b; distance = rank; }
  }
  return best;
}

function hasWork(
  p: Player,
  r: Resident,
  job: Job,
  freeFarms: number,
  w?: World,
  reserved?: Set<number>,
  rooms?: Map<Material, number>,
) {
  if (!jobUnlocked(p, job)) return false;
  const tool = workerTool(job, p);
  if (
    tool &&
    !(tool === "hammer" && personalHammer(r)) &&
    !r.body?.gear?.[tool] &&
    r.kit.tool?.id !== tool &&
    r.priorityTool?.id !== tool &&
    (!p.autoIssue || !p.gearChest.some((item) => item.id === tool))
  )
    return false;
  // Share read-only capacity estimates for this tick. Actual deliveries
  // always recheck live stock, including work finished earlier this tick.
  const room = (k: Material) => {
    const cached = rooms?.get(k);
    if (cached !== undefined) return cached;
    const space = storageRoom(p, k);
    rooms?.set(k, space);
    return space;
  };
  if (job === "guard" || job === "archer") return true;
  if (p.underAttack && !r.militia) return false;
  if (
    w &&
    (shift(w.t,r.bed)==="Rest"||shift(w.t,r.bed)==="Lunch") &&
    !(job==="lamp"&&timeAt(w.t).hour>=18&&timeAt(w.t).hour<22)&&
    !(job === "build" && r.handoffSite !== undefined) &&
    !(
      job === "food" &&
      p.campaign &&
      !p.tutorial.legacy &&
      !("forage" in p.questHistory)
    )
  )
    return false;
  switch (job) {
    case "repair": return !!repairTarget(p,r);
    case "build": {
      return !!builderProject(p, r) || !!repairTarget(p,r);
    }
    case "craft":return !!craftWork(p,r,w,reserved);
    case "lamp":return !!lampWork(p,r,w?.t??0);
    case "plank": {
      const bench = woodworkingBench(p);
      return !!bench && p.storage.wood >= 4 && room("plank") >= plankYield(bench);
    }
    case "leather":
      return p.buildings.some(
        (b) =>
          b.kind === "rack" &&
          rackRails(b).some(k=>{
            const batch=b[k];
            return !batch ? p.storage.hide > 0 :
              batch.worker && (!w||batch.ready<=w.t) && room("leather")>0;
          }),
      );
    case "fletcher":
      return (
        p.arrows < p.arrowTarget &&
        arrowKeys.every(k=>p.storage[k]>0) &&
        p.buildings.some((b) => b.kind === "bench") &&
        room("arrow") >= 10
      );
    case "farm":
      return freeFarms > 0 && (!w||!!fieldTask(w,p,r)) && (room("food") > 0||room("fiber")>0);
    case "idle":
      return false;
    default:
      if (!p.buildings.length || room(job) <= 0) return false;
      if (w && job === "food" && remainingFood(w,r) <= 0) return false;
      if (!w) return true;
      if (
        r.node >= 0 &&
        w.nodes[r.node] &&
        gatherable(w, p, r, job, w.nodes[r.node])
      )
        return true;
      if (
        job === "food" &&
        r.search &&
        openGround(w, p, r, searchSites[r.search.site])
      )
        return true;
      if (
        w.nodes.some(
          (n, i) =>
            n.zone === p.name &&
            gatherable(w, p, r, job, n) &&
            !reserved?.has(i),
        )
      )
        return true;
      return (
        job === "food" &&
        searchSites.some(
          (spot, i) =>
            i !== r.lastSearch &&
            !reserved?.has(searchKey(i)) &&
            dist(r, spot) >= 100 &&
            openGround(w, p, r, spot),
        )
      );
  }
}

function selectPriority(
  p: Player,
  r: Resident,
  freeFarms: number,
  w?: World,
  reserved?: Set<number>,
  rooms?: Map<Material, number>,
) {
  // A nearby breach wakes the watch even with empty hands. Keep queued
  // work, carried supplies and the player's priority list intact.
  const watch = w && (p.underAttack || nearbyVisitor(w,p,r))
    ? r.priorities!.find(job => (job === "guard" || job === "archer") && jobUnlocked(p,job))
    : undefined;
  if (watch) preparePriorityKit(p,r,watch);
  const next = watch ??
    r.priorities!.find(
      (job) =>
        (!r.cargo ||
          job === "build" ||
          job === "craft" ||
          job === "plank" ||
          job === "leather" ||
          job === "fletcher") &&
        hasWork(p, r, job, freeFarms, w, reserved, rooms) &&
        preparePriorityKit(p, r, job),
    ) ?? "idle";
  if (next === r.job) return false;
  if (r.node >= 0) reserved?.delete(r.node);
  if (r.search) reserved?.delete(searchKey(r.search.site));
  changeJob(p, r, next);
  return true;
}

function gather(
  w: World,
  p: Player,
  r: Resident,
  kind: Gather,
  reserved: Set<number>,
) {
  if (kind === "food" && remainingFood(w,r) <= 0) {
    r.status = "Foraged for today";
    r.node = -1;
    delete r.search;
    return;
  }
  // Prefer real patches, rechecking every second during a ground search.
  if (kind === "food" && r.search && (w.t + r.id) % 20 !== 0)
    return searchGround(w, p, r, reserved);
  const eligible = (n: World["nodes"][number]) => gatherable(w, p, r, kind, n);
  if (!w.nodes[r.node] || !eligible(w.nodes[r.node])) {
    r.node = -1;
    if (w.t < r.cool) return;
    let nearest = Infinity;
    for (let i = 0; i < w.nodes.length; i++) {
      const n = w.nodes[i];
      if (!eligible(n)) continue;
      const d = dist(n, r);
      if (d >= nearest || reserved.has(i)) continue;
      nearest = d;
      r.node = i;
    }
    if (r.node < 0) {
      if (kind === "food") return searchGround(w, p, r, reserved);
      r.status = "No " + kind + " nearby";
      r.cool = w.t + 60;
      return;
    }
  }
  delete r.search;
  reserved.add(r.node);
  const n = w.nodes[r.node];
  if (!approach(p, r, n, 52)) {
    r.status =
      kind === "wood"
        ? "Finding timber"
        : kind === "stone"
          ? "Finding stone"
          : kind === "fiber"
            ? "Finding grass"
            : "Finding food";
    return;
  }
  r.status =
    kind === "wood"
      ? "Chopping"
      : kind === "stone"
        ? "Mining"
        : kind === "fiber"
          ? "Cutting fiber"
          : "Foraging";
  learn(r);
  if (w.t < r.cool) return;
  const axe = n.kind === "tree" ? activeTool(r) : undefined;
  const effort = n.kind === "tree" ? treeWork(r.node,n.zone,n.hits+1,axe && "amount" in axe ? axe : undefined) : undefined;
  if(p.bot && !mayGather(w,p,n)){r.node=-1;r.status="Reserves protected";r.cool=w.t+80;return;}
  if((kind==="wood"||kind==="stone")&&!residentWork(r,w.t,(kind==="wood"?5:6)*(effort?.time??1),.1*(effort?.time??1))) {r.status="Catching breath";return;}
  r.cool = w.t + Math.round(swingTicks * (effort?.time ?? 1) / workRate(r));
  const spec = resources[n.kind];
  const basket = kind === "food" && toolType(r) === "basket";
  const sickle = kind === "fiber" && toolType(r) === "sickle";
  wearKit(r, "tool");
  if (effort?.wear === 2 && activeTool(r) === axe) wearKit(r, "tool");
  const final = ++n.hits === spec.hits;
  if (w.players.some((a) => !a.bot && a.zone === p.name))
    emit(w, {
      type: "harvest",
      node: r.node,
      x: n.x,
      y: n.y,
      zone: n.zone,
      source: n.kind,
      final,
    });
  if (!final) return;
  // One shared node, one yield. The worker carries the last hit's bundle.
  n.ready = w.t + maturityTicks(n);
  r.node = -1;
  r.cargo = {
    kind,
    amount:
      kind === "fiber"
        ? 1 + Number(sickle)
        : (n.kind === "herb" ? 3 + pollinationBonus(w,n.zone,n.kind,n) : 6) - (n.loose?.amount ?? 0) + Number(basket),
    ...(kind === "food" ? { foraged: true, ...(n.kind==="herb"?{harvest:"herb" as const}:{}) } : {}),
  };
  if (kind === "food") gatheredFood(w,r,r.cargo.amount);
  r.status = "Hauling";
}
function storage(p: Player) {
  return (
    p.buildings.find((b) => b.kind === "crate") ??
    p.buildings.find((b) => b.kind === "tent" || b.kind === "house") ??
    p.buildings[0]
  );
}
export function needsRest(r: Resident) {
  return r.rest < 30 || (r.rest < 55 && (r.status === "Resting" || r.status === "Going home"));
}
export function rest(p: Player, r: Resident, sleep: boolean) {
  const base =
    p.buildings.find((b) => address(b) === r.home) ?? storage(p) ?? gate;
  const angle = 0.8 + r.id * 2.4;
  let point = onLand(
    base.x + 85 * Math.cos(angle),
    base.y + 66 + 48 * Math.sin(angle),
  );
  const crowded = (site: Point) => dist(site, point) < 55;
  if (p.buildings.some(crowded) || p.projects.some(crowded)) {
    // A neighboring building can occupy the usual resting spot.
    point = onLand(base.x, base.y + 40);
  }
  if (!approach(p, r, point, 4)) r.status = sleep ? "Going home" : "Idle";
  else {
    r.status = sleep ? "Resting" : "Idle";
    r.dx = 0;
    r.dy = 1;
  }
}
function expert(w: World, p: Player, r: Resident) {
  if (r.specialty === "flint") {
    if (!flintAssigned(p, r)) return rest(p, r, false);
    const station = industrySite(p, r);
    if (!station) {
      r.status = "Waiting for work";
      for (const b of p.buildings) {
        if (!b.industry?.queue[0]?.delegate) continue;
        const reason = industryWork(p, b);
        if (
          ["Paused", "Batch in progress", "Stock target met", "Assigned to crafting"].includes(reason)
        )
          continue;
        r.status =
          reason === "Free town storage space" ? "Needs storage space" : reason;
        break;
      }
      return;
    }
    if (!approach(p, r, station, 58)) {
      r.status = "To " + worksName(station);
      return;
    }
    if (workIndustry(w, p, station, r)) {
      learn(r);
      r.status = "Metalworking";
    } else r.status = industryWork(p, station) || "Waiting for work";
    return;
  }
  const matches = p.buildings.filter((b) => b.kind === r.specialty);
  const site =
    r.specialty === "farm" ? (farmSite(p) ?? matches[0]) : matches[0];
  if (!site || !p.specialists.includes(r.specialty)) {
    rest(p, r, false);
    return;
  }
  if (!approach(p, r, site, 53)) {
    r.status = "To " + r.specialty;
    return;
  }
  if (r.specialty === "market") {
    r.status = "Trading";
    learn(r);
    if ((r.progress += workRate(r)) >= craftTicks) {
      p.gold += site.level * 2;
      awardTown(p, "trade");
      site.output = { at: w.t, text: "+" + site.level * 2 + " gold" };
      r.progress = 0;
    }
  } else {
    r.status = r.specialty === "tower" ? "On watch" : "Smithing";
    learn(r);
  }
}

function dailyNeeds(w: World, p: Player) {
  if (!p.nextMeal) p.nextMeal = w.t + dayTicks;
  if (
    p.underAttack &&
    !p.wallHP &&
    !p.buildings.some((b) => b.kind === "tower")
  )
    p.exposed = true;
  if (w.t < p.nextMeal) return;
  p.nextMeal = w.t + dayTicks;
  const exposed = p.exposed;
  p.exposed = false;
  const shortages = new Set<string>();
  const leaving: Resident[] = [];
  for (const r of p.residents) {
    if (r.escort || r.controlled || r.fallen) continue;
    const missing: string[] = [];
    if (!r.bed && !p.rubble?.some(b => homeCapacity(b)>0)) missing.push("shelter");
    if (exposed) missing.push("safety");
    r.need = missing.join(" · ");
    if (!r.need) {
      r.stress = Math.max(0, r.stress - 40);
      continue;
    }
    for (const need of missing) shortages.add(need);
    r.stress = Math.min(100, r.stress + 20);
    if (r.stress === 100 && r.hunger>0) leaving.push(r);
  }
  if (leaving.length) {
    for (const r of leaving) {
      if (r.cargo) {
        // Pack any overflow into the town's pending stock. A departure
        // cannot destroy an in-flight load or count as a completed task.
        p.storage[r.cargo.kind] += r.cargo.amount;
        syncStorage(p);
      }
      loseResident(p, r, w.t);
    }
    p.departure =
      (leaving.length === 1 ? leaving[0].name : leaving.length + " residents") +
      " left · Needed " +
      [...shortages].join(", ");
    note(w, p, p.departure);
    houseResidents(p);
  } else if (shortages.size) {
    note(w, p, "Residents need " + [...shortages].join(", ") + " · Open Town");
  }
}

// Only this list participates in background work and combat. The founder's
// bed is already reserved and they never occupy a recruit or specialist slot.
export function workCrew(p: Player): Resident[] {
  if (p.controlledCharacterId == null) return p.residents;
  const crew = p.residents.filter(r => !r.controlled && r.id !== p.controlledCharacterId);
  if (p.founder) crew.push(p.founder);
  return crew;
}

export function tickResidents(w: World, p: Player, online = true) {
  if (!p.workers && !p.specialists.length && !p.recruits.length) {
    p.nextMeal = 0;
    p.exposed = false;
    return;
  }
  if (!p.bot && !online) {
    if (p.nextMeal) p.nextMeal++;
    return;
  }
  if (
    w.t % 20 === 0 ||
    w.t === p.nextMeal ||
    p.residents.length !== p.workers + p.specialists.length + p.recruits.length
  )
    ensureResidents(p);
  dailyNeeds(w, p);
  const crew = workCrew(p);
  if (p.founder && p.controlledCharacterId != null) {
    const home = playerHome(p);
    p.founder.bed = !!home;
    p.founder.home = home ? address(home) ?? 0 : 0;
  }
  const reserved = new Set(
    crew.map((r) => (r.search ? searchKey(r.search.site) : r.node)),
  );
  // Check occupied ground once for a large pool of foragers, leaving
  // each worker to check the safety of their own approach.
  if (p.residents.filter((r) => r.priorities?.includes("food")).length > 8) {
    searchSites.forEach((point, i) => {
      if (!emptyGround(w, p, point)) reserved.add(searchKey(i));
    });
  }
  for (const k of [...p.specialists]) {
    if (!(k === "flint" ? flintWorkplace(p) : k==="farm"&&p.fields.established||p.buildings.some((b) => b.kind === k))) unassignExpert(p, k);
  }
  // Single-role farmers keep their places even if a list owner comes first.
  const maySwitch = (r: Resident) =>
    !!r.priorities && !r.cargo && !r.wounded && !(p.underAttack && r.militia);
  let freeFarms =
    farmCapacity(p) -
    crew.filter((r) => !r.escort && r.job === "farm" && !maySwitch(r))
      .length;
  let changed = false;
  const rooms = new Map<Material, number>();
  let newlyHungry = 0;
  for (const r of crew) {
    r.moving = false;
    if (r.fallen) continue;
    if(r.leavingFor!==undefined)continue;
    if(civilianDuty(w,p,r))continue;
    if(r.assignment){tickRegionalStaff(w,p,r);continue;}
    if (r.rescue && r.hp && rescueDuty(w, p, r)) {
      r.rescueBusy = true;
      continue;
    }
    if (r.rescueBusy) delete r.rescueBusy;
    if (r === p.founder && founderField(w, p, r)) continue;
    if (r.companion) {
      tickCompanion(w,p,r);
      if(r.hp && r.status==="Resting" && r.hunger>hungry && p.sleepUntil && w.t%300===0)r.hp=Math.min(100,r.hp+1);
      continue;
    }
    if (r.escort) {
      walkHome(p,r,w);
      continue;
    }
    if (
      r.handoffSite !== undefined &&
      (shift(w.t, r.bed) !== "Rest" ||
        prioritiesOf(r)[0] !== "build" ||
        !personalHammer(r) ||
        r.wounded ||
        p.underAttack ||
        !jobUnlocked(p, "build") ||
        !builderProject(p, r))
    )
      delete r.handoffSite;
    // A full bin blocks delivery, not work that consumes stock. Never gather
    // a second load over the first one. Keep the warning alongside the job.
    const destination = r.cargo ? storageSite(p, r.cargo.kind) : undefined;
    const blocked = !!r.cargo && !destination;
    if (blocked) r.deliveryBlocked = true;
    else delete r.deliveryBlocked;
    const canDefer = blocked && !p.underAttack && !r.wounded;
    if (maySwitch(r) || (r.priorities && (canDefer ||
        (!r.wounded && (p.underAttack || nearbyVisitor(w,p,r)))))) {
      if (selectPriority(p, r, freeFarms, w, reserved, rooms)) changed = true;
      if (r.job === "farm") freeFarms--;
    }
    if (militaryDuty(w, p, r)) continue;
    // Preserve held cargo and unfinished work. Finish a delivery before
    // resting unless the destination is full. Emergency duty takes priority.
    if ((!r.cargo || blocked) && !p.underAttack && needsRest(r)) {
      r.node = -1;
      delete r.search;
      rest(p, r, true);
      continue;
    }
    const buildingWithLoad =
      canDefer &&
      r.job === "build" &&
      hasWork(p, r, "build", freeFarms, w) &&
      toolType(r) === "hammer";
    const craftingWithLoad =
      canDefer &&
      r.priorities &&
      (r.job === "craft" || r.job === "plank" || r.job === "leather" || r.job === "fletcher");
    if (r.cargo && !buildingWithLoad && !craftingWithLoad) {
      const cargo = r.cargo;
      const base = destination;
      if (!base) {
        if (shift(w.t, r.bed) === "Rest") rest(p, r, true);
        else r.status = "Needs storage space";
        continue;
      }
      r.status = "Hauling";
      if (approach(p, r, base, 53)) {
        // Stop at this building. A partial load travels to the next one.
        const room = p.campaign
          ? containers(p).reduce(
              (total, c) =>
                total + (c.uid === base.uid ? containerRoom(c, cargo.kind) : 0),
              0,
            )
          : Infinity;
        const delivered = Math.min(room, cargo.amount);
        if (!delivered) {
          r.status = "Needs storage space";
          continue;
        }
        if(cargo.kind==="food")labelFood(p,w.t,"shelf",cargo.peas?"peas":cargo.farmLevel?"grain":cargo.harvest??"mushroom",delivered);
        p.storage[cargo.kind] += delivered;
        cargo.amount -= delivered;
        if (cargo.kind === "food") trackFood(p, delivered);
        syncStorage(p);
        if (cargo.amount > 0) {
          r.status = "Needs storage space";
          continue;
        }
        // The harvest, not the worker's current job, determines the award.
        const task = cargo.farmLevel
          ? (r.specialty === "farm" ? "pip" : "farm") + cargo.farmLevel
          : cargo.kind;
        awardTown(p, task);
        if (
          !p.bot &&
          !p.tutorial.legacy &&
          !r.specialty &&
          cargo.kind === "food" &&
          cargo.foraged &&
          !Object.hasOwn(p.questHistory, "forage")
        ) {
          completeQuest(w, p, "forage");
          if (!p.campaign) grantKit(p, "basket");
        }
        if (cargo.farmLevel&&p.specialists.includes("farm")) {
          p.farmDelivery = true;
          completeQuest(w, p, "harvest");
          const farm = farmSite(p);
          if (farm)
            farm.output = {
              at: w.t,
              item:cargo.kind==="fiber"?"fiber":"food",text:"Stored "+delivered+" "+cargo.kind,
            };
        }
        delete r.cargo;
        r.status = "Delivered";
      }
      continue;
    }
    // Finish the introductory trip even when Fern arrives at dusk. After
    // delivery the normal household rest schedule resumes immediately.
    const firstTrip =
      p.campaign &&
      !p.tutorial.legacy &&
      !r.specialty &&
      r.job === "food" &&
      !Object.hasOwn(p.questHistory, "forage");
    if(!firstTrip&&shift(w.t,r.bed)==="Lunch"){
      r.status="Eating";continue;
    }
    if (
      !firstTrip &&
      !(r.job==="lamp"&&timeAt(w.t).hour>=18&&timeAt(w.t).hour<22)&&
      !(r.job === "build" && r.handoffSite !== undefined) &&
      shift(w.t, r.bed) === "Rest"
    ) {
      delete r.search;
      r.node = -1;
      rest(p, r, true);
      continue;
    }
    const pip=r.specialty==="farm"&&p.specialists.includes("farm");
    if(pip||r.job==="farm"){
      const tile=fieldTask(w,p,r,true);
      if(tile){
        if(pip&&r.job!=="farm")changeJob(p,r,"farm");
        if(tendField(w,p,r,tile,approach,workRate(r,"farm"))){learn(r,"farm");wearKit(r,"tool");}
        continue;
      }
      delete r.fieldCell;delete r.fieldTask;
      if(!pip||p.fields.fallback==="idle"){
        r.status=season(w)==="Winter"?"Waiting for spring":"Field ready";
        continue;
      }
      changeJob(p,r,p.fields.fallback);
    }
    if(r.specialty&&!pip){expert(w,p,r);continue;}
    if((pip||r.priorities?.includes("farm"))&&r.job!=="idle"&&r.job!=="farm")p.fields.fallbackTicks=(p.fields.fallbackTicks??0)+1;
    // Losing access to a workplace pauses the job. Rebuilding resumes it.
    if (!jobUnlocked(p, r.job)) {
      r.status = "Needs workplace";
      continue;
    }
    if (r.job === "craft") {
      const bench = craftWork(p,r,w,reserved);
      if (!bench) {
        r.status = p.buildings.some(b => {
          const recipe = residentOrder(p,b,w.t);
          return recipe && needsCraftHammer(recipe) && !readyHammer(p,r);
        }) ? "Needs hammer" : "Waiting for work";
        continue;
      }
      const recipe = industryRecipes[bench.industry!.queue[0].key];
      if (recipe.id==="plank" && !bench.bronzeSaw && !preparePriorityKit(p,r,"plank","axe")) {
        r.status="Needs axe";
        continue;
      }
      if (needsCraftHammer(recipe) && !preparePriorityKit(p,r,"craft","hammer")) {
        r.status = "Needs hammer";
        continue;
      }
      const order=bench.industry!.queue[0];
      const source=supplyTrip(w,p,bench,r,order,orderCost(p,order.key),reserved);
      if(!source || !fetchSupply(w,p,r,order,source))continue;
      r.status="Delivering materials";
      if (approach(p,r,bench,60) && residentCraft(w,p,bench,r)) {
        learn(r);
        r.status="Crafting";
      }
      continue;
    }
    if (r.job === "lamp") {
      const fixture=lampWork(p,r,w.t);
      if(!fixture){
        r.status=p.lighting.fixtures.some(f=>!f.zone&&lampPlans[f.kind].fuel&&f.fuel<nightFuel)?"Needs light fuel":"Lighting ready";
        continue;
      }
      const goal=lampDestination(p,fixture);
      r.status="To lantern";
      if(approach(p,r,goal,goal===fixture?46:65)){
        r.status="Tending lights";
        r.progress+=workRate(r);
        if(r.progress>=20){
          r.progress=0;
          if(refill(p,fixture,true))learn(r);
        }
      }
      continue;
    }
    if (r.job === "fletcher") {
      fletch(w, p, r);
      continue;
    }
    if (r.job === "guard" || r.job === "archer") continue;
    if (r.job === "idle") {
      if(r===p.founder && !r.priorities?.length){r.status="Waiting";continue;}
      rest(p, r, false);
      if (r.priorities) r.status = "Waiting for work";
      continue;
    }
    const neededTool = workerTool(r.job, p);
    if (neededTool && toolType(r) !== neededTool) {
      r.node = -1;
      r.status = "Needs " + neededTool;
      continue;
    }
    if (
      r.job === "wood" ||
      r.job === "stone" ||
      r.job === "food" ||
      r.job === "fiber"
    ) {
      gather(w, p, r, r.job, reserved);
      continue;
    }
    if (r.job === "repair" ||
        (r.job === "build" && p.buildings.some(b=>b.raidDamage) && !builderProject(p,r))) {
      const target = repairTarget(p,r);
      if (!target) {
        r.status = p.buildings.some(b=>b.raidDamage) ? "Needs stored wood" : "Waiting for repairs";
        continue;
      }
      r.status = "To repairs";
      if (!approach(p,r,target,62)) continue;
      r.status = "Repairing";
      r.progress += workRate(r);
      if (r.progress >= 40) {
        p.storage.wood -= repairCost(target).wood;
        r.progress = 0;
        mend(w,p,target);
        wearKit(r,"tool");
        learn(r);
      }
      continue;
    }
    if(r.job==="farm")continue;
    r.effort += workRate(r);
    if (r.effort < 1) continue;
    let point: Point | undefined;
    const splitting = r.job === "plank" && neededTool === "axe";
    const axe = splitting ? activeTool(r) : undefined;
    const rate = axe && "amount" in axe ? cuttingRate(axe.gear?.material, axe.tool) : 1;
    while (r.effort >= 1) {
      r.effort--;
      const plank = p.storage.plank;
      point =
        r.job === "build"
          ? constructionWork(w, p, r, builderProject(p, r))
          : artisanWork(w, p, r, r.job, rate);
      if (splitting && p.storage.plank > plank) {
        wearKit(r, "tool");
        if (!toolType(r)) break;
      }
    }
    if (!point) {
      r.status =
        r.job === "build"
          ? "Needs project"
          : r.job === "plank"
            ? "Needs bench & wood"
            : "Needs rack & hides";
      continue;
    }
    if (dist(r, point) < 85) {
      learn(r);
      if (r.job === "build" && (w.t + r.id) % 10 === 0) wearKit(r, "tool");
    }
    r.status = approach(p, r, workDestination(p, point), 62)
      ? r.job === "build"
        ? "Building"
        : r.job === "plank"
          ? splitting ? "Splitting" : "Sawing"
          : "Tanning"
      : "To work";
  }
  for(const r of crew){
    if (r.leavingFor!==undefined || r.fallen || (r.escort && !r.hp)) continue;
    const fed=r.hunger>hungry;
    tickResidentNeeds(p,r,w.t);
    if(fed&&r.hunger<=hungry)newlyHungry++;
  }
  if (changed) issueKits(p);
  if (newlyHungry)
    note(
      w,
      p,
      newlyHungry === 1
        ? "A resident needs food · Restock town storage"
        : newlyHungry + " residents need food · Restock town storage",
    );
}
