// How a rival leader runs a settlement: who works, who stands guard, what gets
// repaired, bought and built next. Everything goes through the commands a player
// uses and is paid for from the town's own pack, stores and purse.
import {
  command,
  dist,
  interactionReach,
  isBuildable,
  hostActive,
  maxHP,
  type Kind,
  type Player,
  type Point,
  type Site,
  type World,
} from "./world.ts";
import { stock, stockItemKey, stockLocked, weaponType } from "./armory.ts";
import { componentHeld, holdComponent, requiresHold } from "./active-craft.ts";
import { housing, homeCapacity, unlock, upgradeReason } from "./construction.ts";
import { awaitingPickup, atStation } from "./craft-site.ts";
import { stackKey, stationAddress } from "./exchanges.ts";
import { shopCost } from "./gear.ts";
import { atHome, available, owned } from "./inventory.ts";
import { dayTicks, daylightTicks } from "./clock.ts";
import { acrossGate } from "./night.ts";
import { repairCost, rebuildCost } from "./night-damage.ts";
import { assignWorker } from "./residents.ts";
import { hostSpot } from "./rooms.ts";
import { season } from "./seasons.ts";
import { enemiesFor } from "./rescue.ts";
import { toolError } from "./tools.ts";

export type Need = "food" | "wood" | "stone" | "fiber";
const patrolled = (p: Player) => p.questHistory.patrol !== undefined;
export type Plan = {
  choose: (action: string, reason: string, resource?: Need) => void;
  go: (key: string, at: Point) => void;
};
const spareSpears = 1;
const spearWorn = 12;

// A rival grows by holding its ground: one more household for every raid it
// has beaten, and better buildings as it proves it can keep them.
export const wantedPeople = (p: Player) => Math.min(11, 5 + p.defenses);
const wantedTier = (p: Player) => Math.min(3, 1 + Math.floor(p.defenses / 3));
const wantedWall = wantedTier;
const wallDamage = (p: Player) => p.wall * 90 - p.wallHP;
export const wallNeedsMending = (p: Player) => p.wall > 0 && wallDamage(p) >= 40;

export const canHouseAnother = (p: Player) => p.residents.length < housing(p);
export const wantsRecruit = (p: Player) =>
  p.workers > 0 && p.workers < housing(p) && canHouseAnother(p) &&
  p.residents.length < wantedPeople(p);

// Nobody new is taken in on winter stores.
const growing = (w: World) => season(w) === "Spring" || season(w) === "Summer";
// Cellar stone is set aside before the gate is patched.
const savingForCellar = (w: World, p: Player) =>
  !p.pantry.cellar && (season(w) === "Summer" || season(w) === "Autumn");

// Everyone on call who has nothing that still works to fight with.
export function unarmed(p: Player) {
  const crew = p.residents.filter(
    (r) => !r.escort && !r.assignment && !r.companion && (r.job === "guard" || r.militia),
  );
  return crew.filter((r) => !weaponType(r)).length;
}
const spears = (p: Player) =>
  p.armory.filter((a) => a.id === "woodenSpear" && a.hp > spearWorn && !a.locked).length;
export const spearsWanted = (p: Player) =>
  Math.max(0, unarmed(p) + spareSpears - spears(p) - p.orders.length);

// Upkeep the town can already see coming, on top of its normal reserves.
export function upkeep(p: Player, w?: World) {
  const lacking = patrolled(p) ? Math.min(4, spearsWanted(p)) : 0;
  const wall = p.wall > 0 && p.wall < wantedWall(p) && !p.projects.length ? p.wall + 1 : 0;
  const rebuild = p.rubble.length ? rebuildCost(p.rubble[0]) : { wood: 0, stone: 0 };
  return {
    food: wantsRecruit(p) && (!w || growing(w)) ? 10 : 0,
    wood: 2 * lacking + 12 * wall + rebuild.wood,
    stone: (wallNeedsMending(p) ? 5 : 0) + 6 * wall + rebuild.stone,
    fiber: 2 * lacking,
  };
}

// Keep people at the same work between reviews. Foragers come first, then one
// pair of hands per shortage, and everyone else keeps watch.
export function assignCrew(w: World, p: Player, needs: Need[]) {
  for (const r of p.residents) {
    if (r.escort) continue;
    if (!r.militia && r.job !== "guard" && r.job !== "archer")
      command(w, p, { op: "militia", i: r.id });
    // Somebody must fetch a merchant who falls on the road.
    if (!r.rescue && r.hp) command(w, p, { op: "rescuePriority", key: "on", i: r.id });
  }
  const crew = p.residents.filter(
    (r) => !r.specialty && !r.fallen && !r.escort && !r.assignment && !r.companion,
  );
  if (!crew.length) return;
  const mouths = p.residents.length + 1;
  const foragers =
    season(w) === "Winter" ? 1 : Math.ceil(mouths / 7) + Number(needs[0] === "food");
  const roles: string[] = [];
  // The first patrol teaches the spear patterns. Give it to somebody armed, or
  // to the first settler when a specialist could hand their spear over.
  const lesson = !patrolled(p) &&
    (crew.find((r) => weaponType(r)) ?? (p.residents.some((r) => weaponType(r)) && crew[0]));
  if (lesson) roles.push("guard");
  if (crew.length === 1) roles.push(needs[0] ?? "idle");
  else {
    for (let i = 0; i < Math.min(foragers, crew.length - 1); i++) roles.push("food");
    const left = crew.length - roles.length;
    const gatherers = left > 2 ? Math.min(2, left - 2) : left > 1 ? 1 : 0;
    const short = needs.filter((k) => k !== "food");
    for (let i = 0; i < gatherers; i++) roles.push(short[i] ?? "guard");
    while (roles.length < crew.length) roles.push("guard");
  }
  if (lesson && !lesson.cargo) assignWorker(p, "guard", lesson.id);
  const free = [];
  for (const r of crew) {
    const i = roles.indexOf(r.job);
    if (i >= 0) roles.splice(i, 1);
    else free.push(r);
  }
  for (const r of free) {
    const job = roles.shift()!;
    if (!r.cargo && !r.wounded) assignWorker(p, job, r.id);
  }
}

// The leader fights beside the watch, but not to the death. Whatever is on the
// far side of a standing wall is left to the tower.
export function homeThreat(w: World, p: Player) {
  let best, gap = 420;
  for (const m of w.mobs) {
    if (m.zone !== p.name || m.hp <= 0 || acrossGate(p, p, m)) continue;
    const d = dist(m, p);
    if (d < gap) { best = m; gap = d; }
  }
  return best;
}
export function defendHome(w: World, p: Player, plan: Plan) {
  if (p.zone !== p.name) return false;
  const foe = homeThreat(w, p);
  if (!foe) return false;
  if (p.hp <= 45 || toolError(p, "spear")) {
    if (p.hp <= 60 && available(p, "food") >= 4) command(w, p, { op: "eat" });
    const shelter = p.buildings.find((b) => homeCapacity(b) > 0) ?? p.buildings.find((b) => b.kind === "hall");
    if (p.hp <= 45 && shelter && dist(foe, shelter) > 120) {
      plan.go(shelter.kind, shelter);
      plan.choose("Sheltering", "Wounded in the fighting");
      return true;
    }
  }
  if (p.cool <= w.t)
    plan.go("enemy-" + enemiesFor(w, p).indexOf(foe), foe);
  plan.choose("Defending", "Enemy in town");
  return true;
}

function near(p: Player, at: Point) {
  return dist(p, at) < interactionReach - 6;
}
// One leader, one job at a time: stay with a craft until it is done.
export function keepCrafting(w: World, p: Player, plan: Plan) {
  const job = p.craft;
  if (!job) return false;
  if (requiresHold(job) && !componentHeld(job)) holdComponent(p, true);
  if (job.paused && !/^(Stand idle|Hold)/.test(job.paused)) {
    command(w, p, { op: "cancelCraft" });
    return false;
  }
  plan.choose("Crafting", "Spears for the watch");
  return true;
}

function armTown(w: World, p: Player, plan: Plan) {
  // Founding spears are locked to whoever was home. Free them for the guards.
  for (const r of p.residents)
    if (!r.escort && !r.assignment && r.kitLocks.weapon)
      command(w, p, { op: "lockKit", key: "weapon", i: r.id });
  // Hand in a nearly spent spear while the town is quiet and mend it before
  // the next issue of equipment.
  const holder = p.residents.find(
    ({ escort, kit: { weapon } }) =>
      !escort && weapon && "uid" in weapon && weapon.id === "woodenSpear" && weapon.hp <= spearWorn,
  );
  if (p.storage.wood && p.storage.fiber) {
    if (holder) command(w, p, { op: "returnKit", key: "weapon", i: holder.id });
    const worn = stock(p).find(
      ({ item }) => "uid" in item && item.id === "woodenSpear" && item.hp <= spearWorn && !stockLocked(item),
    );
    if (worn) command(w, p, { op: "repairKit", key: stockItemKey(worn.item) });
    if (holder?.kitLocks.weapon) command(w, p, { op: "lockKit", key: "weapon", i: holder.id });
    if (worn) {
      plan.choose("Repairing", "Worn spears");
      return true;
    }
  }
  if (!spearsWanted(p)) return false;
  if (p.storage.spearShaft && p.storage.plantCord) {
    command(w, p, { op: "kitCraft", key: "woodenSpear" });
    plan.choose("Crafting", "Spears for the watch");
    return true;
  }
  if (!patrolled(p)) return false;
  const tray = awaitingPickup(p, "spearShaft");
  const bench = tray ?? p.buildings.find((b) => b.kind === "bench");
  if (!bench) return false;
  if (!owned(p, "spearShaft")) {
    if (!tray && available(p, "wood") < 2) return false;
    if (!atStation(p, bench)) plan.go("", { x: bench.x, y: bench.y + 45 });
    else if (tray) {
      const i = tray.finished!.findIndex((s) => s?.id === "spearShaft");
      command(w, p, { op: "collectCraft", key: stackKey(tray.finished![i]!), i, x: -1, y: stationAddress(p, tray) });
    } else command(w, p, { op: "craftPart", key: "spearShaft" });
  } else if (!owned(p, "plantCord")) {
    if (available(p, "fiber") < 2) return false;
    command(w, p, { op: "makeComponent", key: "plantCord", i: 1 });
  } else return false;
  plan.choose("Crafting", "Spears for the watch");
  return true;
}

// Close the gate first, then roofs, then rubble.
function restoreTown(w: World, p: Player, plan: Plan) {
  const ruinedHome = p.rubble.some((b) => b.kind === "house");
  if (wallNeedsMending(p) && available(p, "stone") >= 5 && !ruinedHome && !savingForCellar(w, p)) {
    command(w, p, { op: "mend" });
    plan.choose("Repairing", "Damaged wall", "stone");
    return true;
  }
  // Keep a day of heating wood back in winter.
  const heating = season(w) === "Winter" ? p.buildings.filter((b) => homeCapacity(b) > 0).length : 0;
  if (p.health <= maxHP(p) - 50 && available(p, "wood") >= 20 + heating) {
    command(w, p, { op: "repair" });
    plan.choose("Repairing", "Town damage", "wood");
    return true;
  }
  if (toolError(p, "hammer")) return false;
  const importance = (b: Site) => (homeCapacity(b) ? 0 : b.kind === "tower" ? 1 : b.kind === "market" ? 2 : 3);
  const hurt = p.buildings
    .filter((b) => (b.raidDamage ?? 0) >= 10 && available(p, "wood") >= repairCost(b).wood)
    .sort((a, b) => importance(a) - importance(b))[0];
  const ruin = p.rubble
    .filter((b) => available(p, "wood") >= rebuildCost(b).wood && available(p, "stone") >= rebuildCost(b).stone)
    .sort((a, b) => importance(a) - importance(b))[0];
  const at = ruin && (!hurt || importance(ruin) < importance(hurt)) ? ruin : hurt;
  if (!at) return false;
  if (!near(p, at)) plan.go("", { x: at.x, y: at.y + 40 });
  else if (at === ruin) command(w, p, { op: "rebuildSite", key: at.kind, i: p.rubble.indexOf(at) });
  else command(w, p, { op: "repairSite", key: at.kind, i: p.buildings.indexOf(at) });
  plan.choose("Repairing", (at === ruin ? "Rebuilding the " : "Damaged ") + at.kind);
  return true;
}

function spot(w: World, p: Player, kind: Kind): Point | undefined {
  const near = kind === "tower" ? { x: 400, y: 40 } : { x: 0, y: 60 };
  let best: Point | undefined;
  for (let x = -450; x <= 450; x += 30)
    for (let y = -210; y <= 210; y += 30)
      if ((!best || dist({ x, y }, near) < dist(best, near)) && isBuildable(w, p, { x, y }, kind))
        best = { x, y };
  return best;
}
function build(w: World, p: Player, kind: Kind) {
  if (unlock(p, kind)) return false;
  const at = spot(w, p, kind);
  if (!at) return false;
  command(w, p, { op: "build", key: kind, ...at });
  return p.projects.length > 0;
}
// A bench before spears, beds before recruits, towers before comforts.
export function nextProject(w: World, p: Player) {
  if (p.projects.length) return false;
  const raise = (kind: string, tier: number) => {
    const i = p.buildings.findIndex((b) => b.kind === kind && b.level < tier && !upgradeReason(p, b));
    if (i >= 0) command(w, p, { op: "upgrade", i });
    return p.projects.length > 0;
  };
  if (housing(p) < p.residents.length && raise("house", 3)) return true;
  if (!p.buildings.some((b) => b.kind === "bench") && !p.rubble.some((b) => b.kind === "bench"))
    return build(w, p, "bench");
  if (!canHouseAnother(p) && p.residents.length < wantedPeople(p) && raise("house", 3)) return true;
  const tier = wantedTier(p);
  if (raise("tower", tier)) return true;
  const towers = p.buildings.filter((b) => b.kind === "tower").length +
    p.rubble.filter((b) => b.kind === "tower").length;
  if (towers < Math.min(2, tier) && build(w, p, "tower")) return true;
  return ["hall", "market", "house", "forge", "farm"].some((k) => raise(k, tier));
}

// Daytime work in town, most urgent first. True once the leader is occupied.
export function runTown(w: World, p: Player, plan: Plan) {
  if (keepCrafting(w, p, plan)) return true;
  if (restoreTown(w, p, plan)) return true;
  if (
    growing(w) && wantsRecruit(p) && !p.underAttack && p.gold >= 15 && p.hunger > 25 &&
    p.storage.food >= Math.max(12, 2 * (p.residents.length + 1)) + 10
  ) {
    command(w, p, { op: "hire" });
    plan.choose("Recruiting", "Room and food for another resident");
    return true;
  }
  if (armTown(w, p, plan)) return true;
  const n = p.wall + 1;
  if (
    p.wall && p.wall < wantedWall(p) && !p.projects.length &&
    available(p, "stone") >= 6 * n + 7 && available(p, "wood") >= 12 * n + 10
  ) {
    command(w, p, { op: "wall" });
    plan.choose("Building", "Stronger wall");
    return true;
  }
  return false;
}

// A merchant can fall on the road where nobody at home dares to go. The leader
// sets out rested and fed, in daylight and between raids, with a meal to give.
export function fallenAbroad(w: World, p: Player) {
  const t = w.t % dayTicks;
  if (p.raidAt || p.underAttack || p.nextRaid - w.t < 4000 && p.nextRaid || t < 1500 || t > daylightTicks - 8000 || p.food < 1)
    return;
  if (atHome(p) && (p.hp < 90 || p.rest < 50 || p.hunger < 50)) return;
  return p.residents.find((r) => !r.hp && r.escort && r.escort.zone !== p.name && !r.escort.zone.includes("/"));
}

// Saffron imports ten of a staple at a time for the same price a player pays.
// Buy only what the land and the crew did not provide.
export function shop(w: World, p: Player, plan: Plan, needs: Need[]) {
  const inside = p.zone === p.name + "/market";
  if (!inside && p.zone !== p.name) return false;
  const market = p.buildings.find((b) => b.kind === "market");
  if (!market || !hostActive(p, "market")) return false;
  const k = needs.find((k) => k !== "fiber");
  if (!k || p.gold < shopCost(p, 10) + 15) return false;
  if (!inside) plan.go("market", market);
  else if (dist(p, hostSpot) >= 100) plan.go("", hostSpot);
  else command(w, p, { op: "buy", key: k });
  plan.choose("Trading", "Buying from the market", k);
  return true;
}
