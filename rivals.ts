// Rival leaders use the same movement, use, damage, crafting and inventory
// commands as a player. Planning reads the world, never a future random roll.
import {
  command,
  covered,
  dist,
  doors,
  interactionReach,
  maxHP,
  interactions,
  nearestDrop,
  type Player,
  type World,
} from "./world.ts";
import {
  accessible,
  atHome,
  deposit,
  isMaterial,
  materials,
  owned,
  roomFor,
} from "./inventory.ts";
import { maxUses, requiredTool, toolError, toolLock } from "./tools.ts";
import { assignWorker } from "./residents.ts";
import {
  supplied,
  housing,
  needed,
  projectAction,
  upgradeReason,
  homeCapacity,
} from "./construction.ts";
import { nextExit } from "./geography.ts";
import { daylightTicks, dayTicks, hungry } from "./clock.ts";
import { nearBed, sleepDuration, sleepReason } from "./sleep.ts";
import { rebuildCost, repairCost } from "./night-damage.ts";
import { season, winterPlan } from "./seasons.ts";
import { syncPantry } from "./pantry.ts";
import { syncStorage } from "./storage.ts";

type Need = "food" | "wood" | "stone" | "fiber";
type Node = World["nodes"][number];
type Intent = {
  since: number;
  action: string;
  reason: string;
  resource?: Need;
  destination?: string;
};
type Change = {
  tick: number;
  event: "crossing" | "respawn" | "knockback" | "fall" | "harvest";
  from: string;
  to: string;
  distance: number;
};
type Memory = {
  intent: Intent;
  events: Change[];
  x: number;
  y: number;
  zone: string;
  hp: number;
  dead: boolean;
};
const memory = new WeakMap<Player, Memory>();
export function observeRival(w: World, p: Player) {
  let m = memory.get(p);
  if (!m) {
    m = {
      intent: {
        since: w.t,
        action: "Assessing",
        reason: "Checking town supplies",
      },
      events: [],
      x: p.x,
      y: p.y,
      zone: p.zone,
      hp: p.hp,
      dead: p.dead,
    };
    memory.set(p, m);
  }
  const distance = Math.round(dist(m, p));
  const event =
    m.dead && !p.dead
      ? "respawn"
      : !m.dead && p.dead
        ? "fall"
        : m.zone !== p.zone
          ? "crossing"
          : distance > 15 && p.hp < m.hp
            ? "knockback"
            : undefined;
  if (event) {
    m.events.push({ tick: w.t, event, from: m.zone, to: p.zone, distance });
    if (m.events.length > 6) m.events.shift();
  }
  m.x = p.x;
  m.y = p.y;
  m.zone = p.zone;
  m.hp = p.hp;
  m.dead = p.dead;
  return m;
}
export function rivalHarvest(w: World, p: Player, kind: string) {
  const m = memory.get(p);
  if (!m) return;
  m.events.push({
    tick: w.t,
    event: "harvest",
    from: p.zone,
    to: kind,
    distance: 0,
  });
  if (m.events.length > 6) m.events.shift();
}
export const rivalIntent = (p: Player) => memory.get(p)?.intent;
export const rivalEvents = (p: Player) => memory.get(p)?.events ?? [];
export function rivalKit(p: Player) {
  if (!p.bot || p.rivalEquipped) return;
  // Legacy rivals have implicit tools. Materialize that kit once. Preserve even
  // a completely worn tool and never reissue a dropped or spent tool on load.
  for (const id of ["axe", "pickaxe", "hammer", "spear"] as const) {
    if (p.equipped[id] || p.toolCondition[id]) continue;
    p.equipped[id] = id;
    p.toolCondition[id] = { hp: maxUses(id), reinforced: false };
  }
  p.rivalEquipped = true;
}
export function rivalGoals(p: Player, w?: World) {
  const time = w && season(w);
  const plan =
    w && (time === "Autumn" || time === "Winter") ? winterPlan(w, p) : null;
  const cellar = (time === "Summer" || time === "Autumn") && !p.pantry.cellar;

  const population = p.residents.length + 1;
  const need = (k: Need | "plank") =>
    p.projects.reduce((n, j) => n + Math.max(0, needed(j, k)), 0);
  return {
    food:
      Math.max(
        12,
        plan?.meals ?? 0,
        Math.ceil(population * Math.max(2, p.foodReserve)),
      ) + need("food"),
    wood:
      Math.max(p.id === 1 ? 30 : 24, plan?.wood ?? 0) +
      (cellar ? 10 : 0) +
      need("wood") +
      2 * Math.max(0, need("plank") - p.storage.plank),
    stone: Math.max(p.id === 1 ? 14 : 18, cellar ? 15 : 0) + need("stone"),
    fiber: 4 + need("fiber"),
  };
}
function material(n: Node): Need | undefined {
  switch (n.kind) {
    case "tree":
    case "branch":
      return "wood";
    case "rock":
    case "pebble":
      return "stone";
    case "grass":
      return "fiber";
    case "herb":
    case "mushroom":
      return "food";
  }
}
function reserves(w: World, zone: string, kind: string) {
  let total = 0,
    standing = 0;
  for (const n of w.nodes)
    if (n.zone === zone && n.kind === kind) {
      total++;
      if (!n.ready) standing++;
    }
  const floor =
    zone === "Outskirts" || zone === "Deepwood"
      ? Math.ceil(total * 0.6)
      : Math.floor(total * 0.25);
  return { total, standing, floor };
}
export function forestReserve(w: World) {
  return reserves(w, "Deepwood", "tree");
}
export function mayGather(w: World, p: Player, n: Node) {
  const k = material(n);
  if (!k || n.ready || covered(w, n) || owned(p, k) >= rivalGoals(p, w)[k])
    return false;
  const { standing, floor } = reserves(w, n.zone, n.kind);
  return standing > floor;
}
function findPatch(w: World, p: Player, need: Need, zone: string) {
  const spare = new Map<string, boolean>();
  let best: Node | undefined,
    d = Infinity;
  for (let i = 0; i < w.nodes.length; i++) {
    const n = w.nodes[i];
    if (n.zone !== zone || n.ready || material(n) !== need) continue;
    const id = requiredTool(n.kind);
    if (id && toolError(p, id)) continue;
    if (!spare.has(n.kind)) {
      const count = reserves(w, zone, n.kind);
      spare.set(n.kind, count.standing > count.floor);
    }
    if (!spare.get(n.kind) || covered(w, n)) continue;
    if (
      w.players.some(
        (a) =>
          a !== p &&
          a.zone === zone &&
          (a.harvest === i ||
            (a.target && a.target.x === n.x && a.target.y === n.y)),
      )
    )
      continue;
    if (zone === p.name && p.residents.some((r) => r.node === i)) continue;
    const gap = zone === p.zone ? dist(n, p) : 0;
    if (gap < d) {
      best = n;
      d = gap;
      if (!gap) break;
    }
  }
  return best;
}
function balanceJobs(p: Player, needs: Need[]) {
  const crew = p.residents.filter(
    (r) =>
      !r.specialty && !r.fallen && !r.escort && !r.assignment && !r.companion,
  );
  for (let i = 0; i < crew.length; i++) {
    const r = crew[i],
      job = needs[i] ?? "idle";
    if (!r.cargo && r.job !== job) assignWorker(p, job, r.id);
  }
}
export function rivalPhase(w: World, p: Player) {
  return (w.t + (w.terrain.seed % 997) + 137 * p.id) % 1200;
}
export function tickRival(w: World, p: Player, hostile: boolean) {
  const state = memory.get(p) ?? observeRival(w, p);
  function choose(
    action: string,
    reason: string,
    resource?: Need,
    destination?: string,
  ) {
    const last = state.intent;
    if (
      last.action !== action ||
      last.reason !== reason ||
      last.resource !== resource ||
      last.destination !== destination
    )
      state.intent = { since: w.t, action, reason, resource, destination };
  }
  if (p.dead) {
    choose("Recovering", "Fell in combat");
    return;
  }
  if (p.sleepUntil) {
    choose("Sleeping", "Restoring stamina");
    return;
  }
  const phase = rivalPhase(w, p);
  const outdoors = p.zone === p.name;
  const home = atHome(p);
  const day = w.t % dayTicks;
  const night = day >= daylightTicks;
  const rest =
    night ||
    (p.rest < 30 &&
      day <= daylightTicks - 3000 &&
      p.napDay !== 1 + Math.floor(w.t / dayTicks));
  const busy = p.target || p.harvest >= 0;
  // Everyone reacts to danger on their own short cadence. Longer planning is
  // staggered too, including after loading an existing playtest.
  if (
    phase % 10 !== 0 &&
    w.t !== 1 &&
    !(hostile && home && p.storage.food > 0 && p.food < 15)
  )
    return;
  if (
    accessible(p) &&
    (p.food > (hostile ? 15 : 2) ||
      p.bag.some((s) => s && s.id !== "food" && isMaterial(s.id)))
  ) {
    for (const k of materials) if (k !== "food") deposit(p, k);
    const keep = hostile ? 15 : 2;
    if (p.food > keep) {
      const n = p.food - keep;
      p.food -= n;
      p.storage.food += n;
    }
    syncStorage(p);
    syncPantry(p, w.t);
  }
  if (accessible(p)) {
    const change = Math.min(
      (hostile ? 15 : 2) - p.food,
      p.storage.food,
      roomFor(p, "food"),
    );
    if (change > 0) {
      p.food += change;
      p.storage.food -= change;
      syncPantry(p, w.t);
      syncStorage(p);
    }
  }
  if (p.hp <= 60 && p.food + (accessible(p) ? p.storage.food : 0) >= 4)
    command(w, p, { op: "eat" });
  if (
    !p.roomId &&
    w.mobs.some(
      (m) => m.zone === p.zone && m.hp > 0 && dist(m, p) < interactionReach,
    )
  ) {
    if (p.cool <= w.t) command(w, p, { op: "use" });
    choose("Defending", "Enemy in reach");
    return;
  }
  const drop = nearestDrop(w, p);
  if (
    drop &&
    isMaterial(drop.kind) &&
    roomFor(p, drop.kind) &&
    !("carcass" in drop && drop.carcass)
  ) {
    command(w, p, { op: "pickup", i: drop.id });
    choose("Collecting", "Nearby supplies");
    return;
  }
  if (busy) {
    const node = w.nodes[p.harvest];
    if (node) choose("Gathering", "Below reserve", material(node), p.zone);
    else if (p.target && state.intent.action === "Assessing")
      choose("Travelling", "Continuing a saved route");
    return;
  }
  if (phase % 40 !== 0) {
    // A hammer can strike between planning turns, but only at a supplied site.
    if (outdoors && !rest && p.cool <= w.t && !toolError(p, "hammer")) {
      const site = p.projects.find(
        (j) => supplied(j) && dist(p, j) < interactionReach,
      );
      if (site) {
        projectAction(w, p, site.uid, true);
        choose("Building", "Supplied " + site.kind);
      }
    }
    return;
  }
  function go(key: string, at: { x: number; y: number }) {
    command(w, p, { op: "go", key, x: at.x, y: at.y });
  }
  function walk(to: string, why: string, resource?: Need) {
    const key = nextExit(p.zone, to, w);
    const exit = doors(p, w).find((d) => d.kind === key);
    if (!exit) return choose("Waiting", "No safe route", resource, to);
    go(exit.kind, exit);
    choose("Travelling", why, resource, to);
  }
  if (outdoors && p.food > 0 && !p.underAttack) {
    const fallen = p.residents.find(
      (r) => r.fallen && !r.escort && !r.controlled,
    );
    if (fallen) {
      go("revive-" + fallen.id, fallen);
      return choose("Rescuing", "Bring a meal to a fallen resident", "food");
    }
  }
  const time = season(w);
  const preparing = time === "Autumn" || time === "Summer";
  if (preparing && accessible(p) && !hostile && !p.underAttack) {
    if (!p.pantry.cellar && owned(p, "wood") >= 10 && owned(p, "stone") >= 15) {
      command(w, p, { op: "cookMeal", key: "cellar" });
      if (p.pantry.cellar)
        return choose("Building", "Cellar for winter stores");
    }
    if (
      (time === "Autumn" || p.pantry.cellar) &&
      p.pantry.shelf.some((b) =>
        ["grain", "peas", "mushroom", "herb"].includes(b.food),
      )
    ) {
      command(w, p, { op: "cookMeal", key: "dried" });
      return choose("Preserving", "Drying food for winter", "food");
    }
  }
  if (outdoors && accessible(p) && !hostile && !p.underAttack) {
    // Repair the town before the next breach. Keep a day of heating wood.
    if (
      p.health <= maxHP(p) - 50 &&
      owned(p, "wood") >=
        10 +
          (time === "Winter"
            ? p.buildings.filter((b) => homeCapacity(b) > 0).length
            : 0)
    ) {
      command(w, p, { op: "repair" });
      return choose("Repairing", "Restoring town health");
    }
    // Set aside cellar materials before patching the gate. A broken home
    // still takes priority so the town can sleep and heat it again.
    if (
      p.wall &&
      p.wallHP <= p.wall * 90 - 60 &&
      owned(p, "stone") >= 5 &&
      (!preparing || p.pantry.cellar) &&
      !p.rubble.some((b) => b.kind === "house")
    ) {
      command(w, p, { op: "mend" });
      return choose("Repairing", "Mending the outer wall");
    }
    if (!night && !toolError(p, "hammer") && p.cool <= w.t) {
      for (const kind of ["house", "tower", "hall", "farm"]) {
        const damaged = p.buildings.find(
          (b) => b.kind === kind && b.raidDamage,
        );
        const site = damaged ?? p.rubble.find((b) => b.kind === kind);
        if (!site) continue;
        const cost = damaged ? repairCost(site) : rebuildCost(site);
        if (owned(p, "wood") < cost.wood || owned(p, "stone") < cost.stone)
          continue;
        if (dist(p, site) >= interactionReach) go("", site);
        else
          command(w, p, {
            op: damaged ? "repairSite" : "rebuildSite",
            i: (damaged ? p.buildings : p.rubble).indexOf(site),
            key: kind,
          });
        return choose(
          "Repairing",
          (damaged ? "Mending " : "Rebuilding ") + kind,
        );
      }
    }
  }
  const goals = rivalGoals(p, w);
  const order: Need[] =
    p.id === 1
      ? ["food", "stone", "wood", "fiber"]
      : ["food", "wood", "fiber", "stone"];
  const needs = order
    .filter((k) => owned(p, k) < goals[k])
    .sort((a, b) => owned(p, a) / goals[a] - owned(p, b) / goals[b]);
  if (phase % 200 === 0)
    balanceJobs(
      p,
      p.storage.food < goals.food && needs.includes("food")
        ? [
            ...Array<Need>(
              p.storage.food === 0 || time === "Autumn" || time === "Winter"
                ? Math.max(1, p.workers)
                : 1,
            ).fill("food"),
            ...needs.filter((k) => k !== "food"),
          ]
        : needs,
    );
  if (
    !home &&
    (hostile ||
      p.underAttack ||
      p.hp <= 50 ||
      rest ||
      p.hunger <= hungry ||
      !needs.length)
  )
    return walk(
      p.name,
      hostile || p.underAttack
        ? "Defend town"
        : rest
          ? "Rest at home"
          : p.hp <= 50 || p.hunger <= hungry
            ? "Recover at home"
            : "Reserves met",
    );
  const house = p.buildings.find(
    (b) => b.kind === "house" && homeCapacity(b) > 0,
  );
  if (home && house && rest && !p.underAttack && !p.raidAt) {
    if (outdoors) {
      go("house", house);
      return choose("Returning", "Time to rest", undefined, p.name);
    }
    if (p.zone === p.name + "/house") {
      if (!nearBed(w, p)) {
        const bed = interactions(w, p).find((a) => a.label === "Bed");
        if (bed) {
          go("", bed);
          return choose("Returning", "Walking to bed");
        }
      }
      const mode = night ? "dawn" : "nap";
      if (!sleepReason(w, p, mode)) {
        p.sleepVote = mode;
        p.sleepStarted = w.t;
        p.sleepUntil = w.t + sleepDuration(w, mode);
        if (mode === "nap") p.napDay = 1 + Math.floor(w.t / dayTicks);
        return choose("Sleeping", "Restoring stamina");
      }
      if (night) return choose("Waiting", "Waiting for safe rest");
    }
  }
  if (home && !outdoors) return walk(p.name, "Leaving shelter");
  if (outdoors) {
    for (const id of ["axe", "pickaxe", "hammer", "spear"] as const) {
      if (p.toolCondition[id]?.hp === 0 && !toolLock(p, "repairTool", id)) {
        command(w, p, { op: "repairTool", key: id, i: -1 });
        return choose("Repairing", "Worn " + id);
      }
    }
    if (
      !phase &&
      (time === "Spring" || time === "Summer") &&
      p.storage.food >= goals.food + 10 &&
      p.residents.length < housing(p) &&
      p.gold >= 15
    )
      command(w, p, { op: "hire" });
    if (
      phase % 400 === 0 &&
      !p.projects.length &&
      owned(p, "food") >= goals.food &&
      p.storage.wood >= goals.wood &&
      p.storage.stone >= goals.stone
    ) {
      const houseIndex = p.buildings.findIndex(
        (b) => b.kind === "house" && !upgradeReason(p, b),
      );
      if (housing(p) < p.residents.length && houseIndex >= 0)
        command(w, p, { op: "upgrade", i: houseIndex });
      else if (!p.buildings.some((b) => b.kind === "tower"))
        command(w, p, { op: "build", key: "tower", x: 450, y: 30 });
      else {
        const i = p.buildings.findIndex((b) => !upgradeReason(p, b));
        if (i >= 0) command(w, p, { op: "upgrade", i });
      }
    }
    const site = p.projects.find(supplied);
    if (site && !toolError(p, "hammer")) {
      if (dist(p, site) < interactionReach) projectAction(w, p, site.uid, true);
      else go("work-" + site.uid, site);
      return choose("Building", "Supplied " + site.kind);
    }
  }
  if (!needs.length) return choose("Home", "Reserves met");
  const allowed =
    hostile ||
    p.underAttack ||
    p.hp <= 50 ||
    p.rest < 30 ||
    p.hunger <= hungry ||
    night
      ? [p.name]
      : [p.name, "Outskirts", "Deepwood"];
  for (const k of needs) {
    if (!roomFor(p, k)) continue;
    for (const zone of allowed) {
      const n = findPatch(w, p, k, zone);
      if (!n) continue;
      if (zone !== p.zone) return walk(zone, "Below reserve", k);
      go(n.kind, n);
      return choose("Gathering", "Below reserve", k, zone);
    }
  }
  if (!home) return walk(p.name, "No available supply");
  if (p.toolCondition.hammer?.hp === 0 && p.projects.length)
    return choose("Waiting", "Hammer needs stone and fiber", "stone");
  choose("Waiting", "No harvestable surplus", needs[0]);
}
