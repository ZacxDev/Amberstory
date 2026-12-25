import {cutPath} from "./path-build.ts";
import { working } from "./activity.ts";
import { awardStation, stationStep } from "./station-xp.ts";
import { atStation } from "./craft-site.ts";
import { stationAddress } from "./exchanges.ts";
import { plankYield, woodworkingBench } from "./woodworking.ts";
import {isWorks,works,foundryCost} from "./works.ts";
import {rates} from "./clock.ts";
import { isStation } from "./stations.ts";
import { overlaps } from "./footprints.ts";
import { arrangeTent, tentFits } from "./tent.ts";
import { awardTown, townLevel } from "./town.ts";
import { storageRoom } from "./storage.ts";
import { completeQuest, buildQuests } from "./quest-rewards.ts";
import { emit } from "./feedback.ts";
import { craftTicks } from "./production.ts";
import { bonuses } from "./gear.ts";
import { builderFactor } from "./armory.ts";
import type { Resident } from "./residents.ts";
import { hammerFactor, toolError, wearTool } from "./tools.ts";
import { openRack, tendRack, rackTicks } from "./tanning.ts";
import {
  dist,
  note,
  site,
  plans,
  levels,
  isBuildable,
  type Player,
  type World,
  type Command,
  type Site,
  type Kind,
  type Point,
} from "./world.ts";
import {
  materials,
  deposit,
  spend,
  available,
  atHome,
  roomFor,
  space,
  maxStack,
  type Material,
} from "./inventory.ts";
import { furnishings } from "./rooms.ts";
export type Furniture = Point & { index: number; flip: boolean };
export type Cost = Partial<Record<Material, number>>;
export type Project = Point & {
  kind: Kind;
  uid: number;
  stage: number;
  progress: number;
  paid: Cost;
  scaled?: true;
  upgrade?: number;
  fromLevel?: number;
  flip?: boolean;
};
export function settlement() {
  return {
    projects: [] as Project[],
    nextSite: 1,
    activeRack: 0,
    roomId: 0,
    production: { leather: 0, plank: 0 },
  };
}
// Preserve the separate housing address of legacy rooms with loot at room ID 0.
export const structureUid = (b: Site & { homeUid?: number }) =>
  b.homeUid ?? b.uid ?? 0;
export function setupRoom(p: Player, b: Site) {
  if (b.kind !== "tent" && b.kind !== "storehouse") return;
  if (!b.uid) {
    const address = structureUid(b);
    b.uid =
      address ||
      Math.max(
        p.nextSite,
        ...p.buildings.map((site) => structureUid(site) + 1),
        ...p.projects.map((job) => job.uid + 1),
      );
  }
  p.nextSite = Math.max(p.nextSite, b.uid + 1);
  if (b.placed) {
    if (b.kind === "tent") arrangeTent(b);
    return;
  }
  b.placed =
    b.kind === "tent"
      ? [
          { x: -144, y: 72, index: 0, flip: false },
          { x: 144, y: 72, index: 1, flip: false },
        ]
      : [{ x: -288, y: 48, index: 0, flip: false }];
}
// Upgraded cottages add shared bunks to each placed bed.
export function homeCapacity(b: Site) {
  if (b.kind === "tent")
    return b.placed
      ? Math.min(2, b.placed.filter((f) => f.index === 0).length)
      : 1;
  if (b.kind !== "house") return 0;
  const beds = b.placed ? b.placed.filter((f) => f.index === 0).length : 2;
  return beds * ([0, 1, 3, 6][b.level] ?? 1);
}
export function playerHome(p: Player) {
  return p.campaign ? p.buildings.find((b) => homeCapacity(b) > 0) : undefined;
}
// Resident housing excludes the player's own bed.
export function housing(p: Player) {
  const physical = p.buildings.reduce((sum, b) => sum + homeCapacity(b), 0);
  return Math.max(0, physical - Number(!!p.campaign));
}
export function hasFurniture(p: Player, kind: string, index: number) {
  return p.buildings.some(
    (b) =>
      b.kind === kind && (!b.placed || b.placed.some((f) => f.index === index)),
  );
}
export function constructionWork(
  w: World,
  p: Player,
  point: Resident,
  project: Project | undefined,
) {
  const power = builderFactor(point);
  if (!power || point.job !== "build") return;
  if (project && dist(project, point) < 85) {
    if (!supplied(project)) deliver(p, project, true);
    if (supplied(project)) {
      working(point,w.t,"Building");
      advance(w, p, project, 2 * power);
    }
  }
  return project;
}
export const recipes = {
  leather: { station: "rack", input: "hide", cost: 1, yield: 1 },
  plank: { station: "bench", input: "wood", cost: 4, yield: 2 },
} as const;
export function artisanWork(
  w: World,
  p: Player,
  point: Point,
  recipe: keyof typeof recipes,
  rate = 1,
) {
  if (recipe === "leather") return tendRack(w, p, point);
  const r = recipes[recipe],
    station = woodworkingBench(p);
  if (!station || p.storage[r.input] < r.cost) return;
  const amount = plankYield(station);
  if (storageRoom(p, recipe) < amount) return;
  if (dist(point, station) >= 85) return station;
  working(point,w.t,station.bronzeSaw?"Crafting":"Chopping");
  p.production[recipe] += stationStep(station, p.production[recipe], rate);
  if (p.production[recipe] >= craftTicks) {
    awardStation(station, craftTicks);
    p.production[recipe] = 0;
    p.storage[r.input] -= r.cost;
    p.storage[recipe] += amount;
    completeQuest(w, p, "firstPlanks");
    awardTown(p, "plank");
    station.output = { at: w.t, text: "Stored " + amount + " planks" };
  }
  return station;
}
type Stage = { name: string; cost: Cost };
export function stages(k: Kind,fromLevel=0): Stage[] {
  if(isWorks(k))return [{name:fromLevel?"Fit hearth":"Assemble",cost:foundryCost(k,fromLevel)}];
  const [, wood, stone] = plans[k];
  if (k === "jeweler")
    return [{ name: "Assemble", cost: { wood, stone, ironBar: 1 } }];
  if (k === "wagonshop")
    return [{ name: "Assemble", cost: { wood, stone, plank: 4 } }];
  if (k === "weaver") return [{ name: "Assemble", cost: { wood, fiber: 2 } }];
  if (k === "rack" || k === "bench" || k === "crate")
    return [{ name: "Assemble", cost: { wood, stone } }];
  if (k === "tent")
    return [
      { name: "Poles", cost: { wood } },
      { name: "Cover", cost: { leather: 2 } },
    ];
  return [
    { name: "Foundation", cost: { stone } },
    { name: "Frame", cost: { wood } },
    {
      name: "Roof",
      cost: {
        plank: k === "house" ? 4 : k === "farm" || k === "storehouse" ? 6 : 8,
      },
    },
  ];
}
export function price(k: Kind) {
  const cost: Cost = {};
  for (const stage of stages(k))
    for (const m of materials)
      if (stage.cost[m]) cost[m] = (cost[m] ?? 0) + stage.cost[m]!;
  return cost;
}
export const describe = (cost: Cost) =>
  materials
    .filter((k) => cost[k])
    .map((k) => cost[k] + " " + k)
    .join(" · ");
// Workers and neighbours check their sites on every tick, so keep each stage's
// price and the few materials in it instead of listing them all again.
type StageNeeds = { cost: Cost; keys: Material[] };
const stageNeeds = new Map<Kind, StageNeeds[][]>();
function stageNeed(j: Project) {
  const level = j.fromLevel ?? 0;
  let known = stageNeeds.get(j.kind);
  if (!known) stageNeeds.set(j.kind, (known = []));
  return (known[level] ??= stages(j.kind, level).map(({ cost }) => ({
    cost,
    keys: materials.filter((k) => cost[k]),
  })))[j.stage];
}
export const needed = (j: Project, k: Material) =>
  (stageNeed(j).cost[k] ?? 0) - (j.paid[k] ?? 0);
export const supplied = (j: Project) =>
  stageNeed(j).keys.every((k) => needed(j, k) <= 0);
export const remaining = (j: Project) =>
  materials
    .filter((k) => needed(j, k) > 0)
    .map((k) => needed(j, k) + " " + k)
    .join(" · ");
// Contact, rebound, lift and downswing. The next contact is ten ticks later.
const hammerFrames = [4, 4, 5, 6, 7, 0, 0, 1, 2, 3];
export const hammerTicks = hammerFrames.length;
export const hammerPhase = (elapsed: number) =>
  hammerFrames[Math.max(0, elapsed) % hammerTicks];

const stageFactor: Partial<Record<Kind, number>> = {
  haft: 1.4, leatherworks: 1.4, furnace: 3, kiln: 2,
  house: 1.5,
  farm: 2,
  storehouse: 3,
  wagonshop: 3,
  forge: 4,
  jeweler: 4,
  market: 3,
  tower: 4,
  hall: 5,
};
export const stagePoints = (k: Kind) =>
  (stages(k).length === 1 ? 100 : 160) * (stageFactor[k] ?? 1);
// Keep the original deadlines on sites already in a campaign or checkpoint.
export const duration = (j: Project) =>
  j.scaled ? stagePoints(j.kind)*(j.fromLevel?3*(j.kind==="furnace"?1:j.fromLevel):1) : stages(j.kind,j.fromLevel).length === 1 ? 100 : 160;
export const hammerPoints = (p: Player) =>
  Math.round(
    (10 + bonuses(p).buildSpeed / 10) *Math.min(1,rates(p).work)*
      hammerFactor(p.wornGear.hammer, p.toolCondition.hammer) *
      10,
  ) / 10;
export const progress = (j: Project) =>
  stages(j.kind,j.fromLevel)[j.stage].name +
  " · " +
  (supplied(j)
    ? Math.floor((100 * j.progress) / duration(j)) + "%"
    : remaining(j));
export function unlock(p: Player, k: Kind) {
  if(isWorks(k)){
    if(!levels(p,"bench")||(!p.tutorial.legacy&&!("patrol" in p.questHistory)))return "Complete Reed’s patrol and build a Trestle Bench";
    if(k==="kiln"||k==="furnace")return "firstGear" in p.questHistory || "salvage" in p.questHistory ? "" : "Craft your first tool or armor at a workshop";
    return "";
  }
  if (k === "jeweler")
    return p.questHistory.blade !== undefined
      ? ""
      : "Forge the Ember blade first";
  if (k === "rack") return "";
  if (k === "wagonshop")
    return p.campaign && levels(p, "storehouse")
      ? ""
      : "Complete a storehouse first";
  if (k === "weaver") return p.workers > 0 ? "" : "Welcome Fern first";
  if (k === "crate")
    return p.campaign && townLevel(p) < 2 ? "Reach town level 2" : "";
  if (k === "storehouse" && p.questHistory.fletcher === undefined)
    return "Assign a fletcher first";
  if (k === "tent") return levels(p, "rack") ? "" : "Build a tanning rack";
  if (k === "farm" && "patrol" in p.questHistory) return "";
  if (k === "bench")
    return housing(p) || levels(p, "house") ? "" : "Build a tent";
  return levels(p, "bench") || p.bot ? "" : "Build a workbench";
}
export function upgradeReason(p: Player, b: Site) {
  if (
    b.kind === "tent" ||
    (!Object.hasOwn(furnishings, b.kind) && !isStation(b.kind) && !isWorks(b.kind))
  )
    return "This building cannot be upgraded";
  if (b.level >= (isWorks(b.kind)?works[b.kind].length:3)) return "Maximum level";
  if (b.kind === "storehouse") {
    const required = b.level === 1 ? 4 : 6;
    if (townLevel(p) < required) return "Reach town level " + required;
  }
  return b.uid && p.projects.some((j) => j.upgrade === b.uid)
    ? "Upgrade in progress"
    : "";
}
function deliver(p: Player, j: Project, storedOnly = false) {
  const source = storedOnly ? p.storage : p;
  for (const k of stageNeed(j).keys) {
    const n = Math.min(needed(j, k), source[k]);
    if (n <= 0) continue;
    source[k] -= n;
    j.paid[k] = (j.paid[k] ?? 0) + n;
  }
}
function advance(w: World, p: Player, j: Project, n: number) {
  const before = j.progress;
  j.progress = Math.round((before + n) * 10) / 10;
  const stageDone = j.progress >= duration(j);
  // Players hit once per command. Group continuous worker and bot progress
  // into audible beats instead of playing one per simulation tick.
  if (
    n >= 10 ||
    stageDone ||
    Math.floor(before / 20) !== Math.floor(j.progress / 20)
  )
    emit(w, {
      type: "build",
      zone: p.name,
      uid: j.upgrade ?? j.uid,
      x: j.x,
      y: j.y,
      final: stageDone && j.stage + 1 === stages(j.kind,j.fromLevel).length,
    });
  if (!stageDone) return;
  j.progress = 0;
  j.paid = {};
  if (++j.stage < stages(j.kind,j.fromLevel).length) {
    note(w, p, plans[j.kind][0] + " · Deliver " + remaining(j));
    return;
  }
  p.projects.splice(p.projects.indexOf(j), 1);
  if (j.upgrade) {
    const b = p.buildings.find((b) => b.uid === j.upgrade);
    if (!b) return;
    // A crowded upgrade still adds its capacity. Keep the old exterior size
    // if the taller artwork would cross another building or an open plan.
    const expanded = { ...b, level: b.level + 1, exteriorLevel: undefined };
    const blocked =
      p.buildings.some((other) => other !== b && overlaps(expanded, other)) ||
      p.rubble.some((other) => overlaps(expanded, other)) ||
      p.projects.some((other) => !other.upgrade && overlaps(expanded, other));
    if (blocked) b.exteriorLevel ??= b.level;
    else delete b.exteriorLevel;
    b.level++;
    cutPath(p,b);
    awardTown(p, "upgrade");
  } else {
    const b = site(j.kind, j.x, j.y);
    b.uid = j.uid;
    b.flip = !!j.flip;
    setupRoom(p, b);
    if (Object.hasOwn(furnishings, j.kind)) b.placed ??= [];
    p.buildings.push(b);
    awardTown(
      p,
      j.kind === "storehouse" || j.kind === "forge" ? j.kind : "build",
    );
  }
  if (j.kind === "hall") p.health += 50;
  if (j.kind === "tent" && !p.workers && !p.arrival) p.arrival = w.t + 80;
  if (
    !j.upgrade &&
    j.kind === "tent" &&
    p.buildings.filter((b) => b.kind === "tent").length === 2 &&
    !p.tutorial.legacy
  )
    completeQuest(w, p, "secondHome");
  if (!j.upgrade) completeQuest(w, p, buildQuests[j.kind]);
  p.xp += 8;
  note(w, p, plans[j.kind][0] + " complete");
}
// Refund the current delivery of upgrades to a building that is gone.
export function cancelUpgrades(p: Player, uid: number) {
  for (const j of p.projects.filter((j) => j.upgrade === uid)) {
    for (const k of materials) p.storage[k] += j.paid[k] ?? 0;
    p.projects.splice(p.projects.indexOf(j), 1);
  }
}
export function tickConstruction(w: World, p: Player) {
  // A rack earns XP on its one completion tick, even with a full tray.
  for (const b of p.buildings)
    if (b.kind === "rack" && b.batch?.ready === w.t) awardStation(b, rackTicks(b.batch));
  // An unassigned or lost tanner must not strand a hide in the only slot.
  if (
    !p.residents.some(
      (r) => !r.companion && (r.job === "leather" || r.priorities?.includes("leather")),
    )
  )
    for (const b of p.buildings) if (b.batch?.worker) b.batch.worker = false;
  for (const j of [...p.projects]) {
    if (j.upgrade && !p.buildings.some((b) => b.uid === j.upgrade)) {
      p.projects.splice(p.projects.indexOf(j), 1);
      continue;
    }
    if (p.bot && !supplied(j)) {
      if (needed(j, "plank") > 0 && p.storage.wood >= 4) {
        p.storage.wood -= 4;
        p.storage.plank += 2;
      }
      deliver(p, j, true);
    }
    if (p.bot && supplied(j)) advance(w, p, j, 1);
  }
}
export function plan(
  w: World,
  p: Player,
  key: string,
  i: number,
  x: number,
  y: number,
  upgrade: boolean,
  flip = false,
  inline = false,
) {
  const b = upgrade ? p.buildings[i] : undefined;
  const k = (upgrade ? b?.kind : key) as Kind;
  if (!Object.hasOwn(plans, k) || !atHome(p)) return;
  const lock = unlock(p, k);
  if (!b && lock) return note(w, p, lock);
  if (b) {
    const reason = upgradeReason(p, b);
    if (reason) return note(w, p, reason);
    b.uid ??= p.nextSite++;
    x = b.x;
    y = b.y;
  } else if (
    !isBuildable(w, p, { x, y }, k, flip) ||
    (k === "hall" && (levels(p, k) || p.projects.some((j) => j.kind === k)))
  ) {
    return note(w, p, "Choose clear ground inside your town");
  }
  const j: Project = {
    x,
    y,
    uid: p.nextSite++,
    kind: k,
    stage: 0,
    progress: 0,
    paid: {},
    scaled: true,
    upgrade: b?.uid,
    ...(b&&isWorks(k)?{fromLevel:b.level}:{}),
    flip,
  };
  cutPath(p,j);
  p.projects.push(j);
  if (!inline) note(w, p, plans[k][0] + " · Click the plan to deliver from your pack");
}
// Refund only the current delivery. Earlier stages have already consumed their supplies.
export function abandon(w: World, p: Player, uid: number) {
  const j = p.projects.find((a) => a.uid === uid);
  if (!j || p.zone !== p.name) return;
  refundStage(w, p, j);
}
function refundStage(w: World, p: Player, j: Project) {
  if (!p.buildings.length) {
    const slots = materials.reduce((n, k) => {
      const partialRoom = roomFor(p, k) - space(p) * maxStack(k);
      const leftover = Math.max(0, (j.paid[k] ?? 0) - partialRoom);
      return n + Math.ceil(leftover / maxStack(k));
    }, 0);
    if (slots > space(p))
      return note(w, p, "Make pack space for the returned materials");
  }
  for (const k of materials) {
    const amount = j.paid[k] ?? 0;
    if (p.buildings.length) p.storage[k] += amount;
    else p[k] += amount;
  }
  p.projects.splice(p.projects.indexOf(j), 1);
  note(w, p, "Plan removed · Current delivery returned");
}
export function projectAction(
  w: World,
  p: Player,
  uid: number,
  manual = false,
) {
  const j = p.projects.find((a) => a.uid === uid);
  if (!j || p.zone !== p.name) return;
  if (dist(p, j) >= 113) return note(w, p, "Move closer to the plan");
  workStage(w, p, j, manual);
}
// The menu identifies both the station and the exact project stage. Late
// repeats cannot hit a replacement project or pay the next stage. Only
// this path admits the forge's own interior instead of the outdoor site.
export function stationTierCommand(w: World, p: Player, c: Command) {
  const b = p.buildings.find(s => stationAddress(p, s) === c.i);
  if (!b || (!isStation(b.kind) && !isWorks(b.kind)) ||
      c.key !== b.kind + "-" + b.level || !atStation(p, b)) return;
  const project = () => b.uid && p.projects.find(j => j.upgrade === b.uid && j.kind === b.kind);
  if (c.op === "tierStart") {
    if (project() || upgradeReason(p, b)) return;
    plan(w, p, "", p.buildings.indexOf(b), b.x, b.y, true, !!b.flip, true);
    return;
  }
  const j = project();
  if (!j || j.uid !== c.x || j.stage !== c.y) return;
  if (c.op === "tierCancel") return refundStage(w, p, j);
  if (c.op === "tierDeliver" && !supplied(j)) return workStage(w, p, j, false);
  if (c.op === "tierHammer" && supplied(j)) return workStage(w, p, j, true);
}
function workStage(w: World, p: Player, j: Project, manual: boolean) {
  if (!supplied(j)) {
    deliver(p, j);
    return note(
      w,
      p,
      supplied(j)
        ? "Stage supplied · Hold the site or hammer icon to build"
        : "Still needed · " +
            remaining(j) +
            (materials.some((k) => needed(j, k) > 0 && p.storage[k])
              ? p.campaign
                ? " · Visit a container to take supplies"
                : " · Press I to take supplies from storage"
              : ""),
    );
  }
  if (manual && w.t >= p.cool) {
    const error = toolError(p, "hammer");
    if (error) return note(w, p, error);
    const points = hammerPoints(p);
    wearTool(w, p, "hammer");
    p.motion.dir = { x: Math.sign(j.x - p.x) || 1, y: 0 };
    p.cool = w.t + hammerTicks;
    p.action = "hammer";
    // Input is sampled after painting the cooldown boundary.
    p.anim = p.cool + 1;
    advance(w, p, j, points);
  }
}
export function stationAction(w: World, p: Player, b: Site) {
  if (p.zone !== p.name) return;
  p.motion.dir = { x: Math.sign(b.x - p.x) || 1, y: 0 };
  if (b.kind === "tent" && !p.campaign) {
    p.hp = Math.min(100, p.hp + 20);
    p.cool = w.t + 40;
    return note(w, p, "Rested in the tent");
  }
  if (b.kind === "crate" && !p.campaign) {
    for (const k of materials) deposit(p, k);
    return note(w, p, "Supplies stored");
  }
  if (isWorks(b.kind)) {
    p.activeWorkshop=b.uid??0;
    p.interaction="industry";
    p.interacted++;
    return;
  }
  if (b.kind === "rack") return openRack(p, b);
  if (b.kind === "wagonshop" || b.kind === "weaver")
    p.activeWorkshop = b.uid ?? 0;
  if (b.kind === "wagonshop") {
    p.interaction = "cart";
    p.interacted++;
    return;
  }
  if (b.kind === "weaver") {
    p.interaction = "weaver";
    p.interacted++;
    return;
  }
  if (b.kind !== "bench" && b.kind !== "jeweler") return;
  p.activeWorkshop = b.uid ?? 0;
  p.interaction = "workshop";
  p.interacted++;
}
export function roomSite(w: World, p: Player) {
  const [town, k] = p.zone.split("/");
  return w.players
    .find((a) => a.name === town)
    ?.buildings.find((b) => b.kind === k && (!p.roomId || b.uid === p.roomId));
}
export function furnishReason(p: Player, b: Site, index: number) {
  if (!b.placed || !Number.isInteger(index) || !furnishings[b.kind]?.[index])
    return "Choose furniture for this room";
  if (b.kind === "tent") {
    if (index === 1) return "One pouch per tent";
    if (homeCapacity(b) >= 2) return "Two bedrolls per tent";
  }
  if (b.kind === "storehouse" && index === 1 && townLevel(p) < 3)
    return "Reach town level 3";
  return "";
}
export function furnitureCost(kind: string, index: number): Cost {
  const name = furnishings[kind]?.[index];
  if (name === "Bedroll") return { fiber: 2, wood: 1 };
  if (name === "Pouch") return {};
  if (name === "Shelf") return { plank: 3, wood: 2 };
  if (name === "Storage rack") return { plank: 5, wood: 4 };
  if (name === "Bed") return { plank: 2, leather: 1 };
  if (["Stone anvil", "Hearth", "Furnace"].includes(name))
    return { stone: 6, wood: 2 };
  if (name === "Produce" || name === "Seed sacks") return { wood: 4, food: 2 };
  return { plank: 2, wood: 2 };
}
export function placement(point: Point, free: boolean) {
  return free
    ? point
    : { x: Math.round(point.x / 24) * 24, y: Math.round(point.y / 24) * 24 };
}
export function fits(b: Site, pt: Point, move: number) {
  if (b.kind === "tent") return tentFits(b, pt, move);
  return (
    !!b.placed &&
    Math.abs(pt.x) <= 450 &&
    pt.y >= 30 &&
    pt.y <= 280 &&
    dist(pt, { x: 0, y: 296 }) > 146 &&
    dist(pt, { x: 206, y: 167 }) > 116 &&
    !b.placed.some((a, i) => i !== move && dist(a, pt) < 162)
  );
}
export function furnish(
  w: World,
  p: Player,
  key: string,
  move: number,
  point: Point,
) {
  const b = roomSite(w, p);
  if (!atHome(p) || !b?.placed || !/^([012])-[01]$/.test(key) || move < -1)
    return;
  const index = Number(key[0]),
    flip = key.endsWith("1");
  if (move >= 0 && b.placed[move]?.index !== index) return;
  if (move < 0) {
    const reason = furnishReason(p, b, index);
    if (reason) return note(w, p, reason);
  }
  if (!fits(b, point, move))
    return note(
      w,
      p,
      b.kind === "tent"
        ? "Leave space around the bedding and tent entrance"
        : "Keep space around furniture, the host and the exit",
    );
  const item = { index, flip, x: point.x, y: point.y };
  if (move < 0) {
    if (!spend(p, furnitureCost(b.kind, index)))
      return note(w, p, "Gather the listed materials first");
    b.placed.push(item);
    awardTown(p, "furnish");
    if (b.kind === "tent" && index === 0) completeQuest(w, p, "bedroll");
    if (b.kind === "house" && (index === 0 || index === 1))
      completeQuest(w, p, index === 0 ? "bed" : "hearth");
    if (b.kind === "farm" && index === 2) completeQuest(w, p, "produce");
    p.xp += 2;
    if (index === 0 && b.kind === "house" && !p.workers && !p.arrival)
      p.arrival = w.t + 80;
  } else b.placed[move] = item;
}
