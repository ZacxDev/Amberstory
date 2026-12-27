import { starterPlot } from "./atlas-tools/starter-plot.ts";
import { soilAt, forecastYield, fieldReason } from "./fields.ts";
import { pathCenter, pathId } from "./paths.ts";
import {
  grantWorkerTool,
  grantKit,
  toolType,
  stock,
  validArmory,
} from "./armory.ts";
import { withTools } from "./tool-fixture.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  world,
  dist,
  command,
  tick,
  site,
  restoreWorld,
  resources,
  type World,
} from "./world.ts";
import {
  ensureResidents,
  tickResidents,
  loseResident,
  skillLevel,
  homeOptions,
  recommendations,
  setTarget,
  prioritiesOf,
  setPriorities,
  availableWorker,
  farmCapacity,
  assignWorker,
  workRate,
  moveHome,
  nextSettler,
  rescueMoss,
} from "./residents.ts";

function camp(tools = true) {
  const w = world(),
    p = w.players[0];
  withTools(p);
  p.tutorial.legacy = true;
  w.t = 100;
  p.buildings.push(site("tent", 0, -90));
  Object.assign(p, { x: 344, y: 180, arrival: 80, food: 3 });
  command(w, p, { op: "welcome" });
  // Production and scheduling tests begin with a settled resident.
  run(w, 300, () => !p.residents[0].escort);
  assert.equal(p.residents[0].escort, undefined);
  if (tools)
    for (const id of ["axe", "pickaxe", "hammer"] as const)
      grantWorkerTool(p, id);
  p.storage.food = 0; // Isolate worker production from Fern’s welcome supplies.
  return { w, p, r: p.residents[0] };
}
function run(w: World, ticks: number, until = () => false) {
  while (ticks-- > 0 && !until()) {
    w.t++;
    tickResidents(w, w.players[0]);
  }
}

test("idle worker walks to a shared deposit, strikes it and hauls home exactly one yield", () => {
  const { w, p, r } = camp();
  assert.equal(r.name, "Fern");
  assert.equal(r.status, "Idle");
  assert.equal(r.bed, true);
  command(w, p, { op: "job", key: "wood" });
  run(w, 1);
  assert.ok(r.walk > 0);
  const n = w.nodes[r.node];
  assert.equal(n.kind, "tree");
  run(w, 300, () => n.hits > 0);
  assert.equal(n.hits, 1);
  assert.equal(p.storage.wood, 0);
  run(w, 200, () => !!r.cargo);
  assert.equal(n.hits, resources.tree.hits);
  assert.ok(n.ready > w.t);
  assert.equal(w.drops.length, 0);
  assert.equal(p.storage.wood, 0);
  assert.equal(r.cargo?.amount, 6);
  assert.equal(p.xp, 8 + 25 + 10);
  const w2 = restoreWorld(JSON.parse(JSON.stringify(w)));
  const p2 = w2.players[0];
  command(w2, p2, { op: "job", key: "idle" });
  run(w2, 400);
  assert.equal(p2.storage.wood, 6);
  assert.equal(p2.residents[0].status, "Idle");
});
test("a player can finish a worker's node without creating duplicate cargo", () => {
  const { w, p, r } = camp();
  command(w, p, { op: "job", key: "stone" });
  run(w, 1);
  const n = w.nodes[r.node];
  run(w, 500, () => n.hits === resources.rock.hits - 1);
  Object.assign(p, { x: n.x, y: n.y });
  command(w, p, { op: "use" });
  run(w, 1);
  assert.equal(w.drops.filter((d) => d.kind === "stone").length, 1);
  assert.ok(n.ready);
  assert.equal(r.cargo, undefined);
  assert.equal(p.storage.stone, 0);
});
test("beds limit invitations, workers accept independent tasks and equipment usage consumes stock", () => {
  const { w, p, r } = camp();
  p.gold = 15;
  p.storage.food = 10;
  p.arrival = w.t;
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 1);
  assert.equal(p.gold, 15);
  p.buildings.push(
    site("tent", -220, 90),
    site("rack", 40, 120),
    site("bench", 110, -75),
  );
  p.arrival = w.t;
  command(w, p, { op: "welcome" });
  const q = p.residents[1];
  run(w, 300, () => !q.escort);
  assert.equal(p.workers, 2);
  assert.equal(p.gold, 0);
  command(w, p, { op: "job", key: "plank", i: r.id });
  command(w, p, { op: "job", key: "leather", i: q.id });
  command(w, p, { op: "job", key: "toString", i: q.id });
  assert.equal(r.job, "plank");
  assert.equal(q.job, "leather");
  p.storage.wood = 4;
  p.storage.hide = 1;
  run(w, 400);
  assert.equal(p.storage.plank, 2);
  assert.equal(p.storage.leather, 1);
  assert.equal(p.storage.wood + p.storage.hide, 0);
});
test("workers return to rest, resume next morning, and leave a vacancy after a casualty", () => {
  const { w, p, r } = camp();
  w.t = 24001;
  command(w, p, { op: "job", key: "food" });
  run(w, 300);
  assert.equal(r.status, "Resting");
  assert.equal(p.storage.food, 0);
  w.t = 35999;
  run(w, 400);
  assert.ok(p.storage.food > 0);
  assert.equal(loseResident(p, r, w.t), "Fern");
  assert.equal(p.workers, 0);
  assert.equal(p.job, "");
  assert.ok(p.arrival > w.t);
  assert.equal(p.residents.length, 0);
});
// Plant a real outdoor plot. The ripest cell is ready now and the other
// crops need no work until tomorrow unless this test asks for a whole harvest.
function planted(w: World, size = 4, ripe = 1) {
  const p = w.players[0],
    ids = Object.keys(p.fields.tiles).length ? Object.keys(p.fields.tiles).map(Number) : starterPlot(w, p);
  for (let y = -9; y <= 9 && ids.length < size; y++)
    for (let x = -10; x <= 10 && ids.length < size; x++) {
      const id = pathId(x * 32, y * 24);
      if (!ids.includes(id) && !fieldReason(w, p, id)) ids.push(id);
    }
  assert.equal(ids.length, size);
  p.fields.established = true;
  return ids.map(
    (id, i) =>
      (p.fields.tiles[id] = {
        ...soilAt(w, p, id),
        tilled: true,
        crop: "barley" as const,
        sown: 0,
        ripe: i < ripe ? w.t : w.t + 36000,
      }),
  );
}

test("Pip carries the harvest from a planted plot without a shed, then takes fallback work", () => {
  const { w, p } = camp();
  const [tile] = planted(w),
    expected = forecastYield(tile);
  p.recruits.push("farm");
  command(w, p, { op: "assign", key: "farm" });
  const pip = p.residents.find((r) => r.specialty === "farm")!;
  assert.equal(pip.bed, false);
  Object.assign(pip, pathCenter(tile.id));
  run(w, 150, () => !!pip.cargo);
  assert.equal(pip.status, "Hauling");
  assert.equal(pip.cargo?.amount, expected);
  assert.equal(p.fields.harvested.barley, expected);
  assert.equal(tile.crop, undefined);
  assert.equal(p.storage.food, 0);
  run(w, 450, () => p.farmDelivery);
  assert.ok(p.farmDelivery);
  assert.equal(p.storage.food, expected);
  p.fields.seeds.barley = 0;
  run(w, 2);
  assert.equal(pip.status, "Field ready");
  p.fields.fallback = "food";
  run(w, 2);
  assert.equal(pip.job, "food");
  assert.ok(p.specialists.includes("farm"));
  loseResident(p, pip, w.t);
  assert.equal(p.specialists.length, 0);
});

test("legacy assignments migrate into distinct residents and restoration is idempotent", () => {
  const { w, p } = camp();
  p.workers = 2;
  p.job = "stone";
  p.recruits = ["tower"];
  const old = JSON.parse(JSON.stringify(w));
  delete old.players[0].residents;
  delete old.players[0].nextResident;
  const copy = restoreWorld(restoreWorld(old));
  const q = copy.players[0];
  assert.deepEqual(
    q.residents.map((r) => r.job),
    ["stone", "idle", "idle"],
  );
  assert.equal(q.residents[2].specialty, "tower");
  assert.equal(new Set(q.residents.map((r) => r.id)).size, 3);
  ensureResidents(q);
  assert.equal(q.residents.length, 3);
});
test("a builder walks to an unfinished worksite, delivers stored timber and completes it", () => {
  const { w, p, r } = camp();
  p.projects.push({
    x: -100,
    y: 0,
    stage: 0,
    uid: p.nextSite++,
    progress: 0,
    kind: "crate",
    paid: {},
  });
  p.storage.wood = 6;
  command(w, p, { op: "job", key: "build" });
  run(w, 1);
  assert.equal(p.storage.wood, 6);
  assert.ok(r.moving);
  run(w, 300, () => p.projects.length === 0);
  assert.equal(p.storage.wood, 0);
  assert.equal(p.projects.length, 0);
  assert.equal(p.buildings.at(-1)?.kind, "crate");
});

test("Fern skirts the cottage going to the tree and hauling back to the tent", () => {
  const { w, p, r } = camp();
  p.buildings = [site("tent", -180, 0), site("house", 0, 0)];
  Object.assign(r, { x: -180, y: 0 });
  const tree = w.nodes.find((n) => n.zone === p.name && n.kind === "tree")!;
  Object.assign(tree, { x: 180, y: 0 });
  w.nodes = [tree];
  command(w, p, { op: "job", key: "wood" });

  let closest = Infinity;
  for (let tick = 1; tick <= 300 && !p.storage.wood; tick++) {
    const { x, y } = r;
    run(w, 1);
    closest = Math.min(closest, dist(r, p.buildings[1]));
    assert.ok(dist(r, { x, y }) <= 4.601);
    if (tick === 80) {
      assert.ok(closest >= 50, "closest approach: " + closest);
      assert.equal(r.status, "Chopping");
    }
  }
  assert.ok(closest >= 50, "closest approach on return: " + closest);
  assert.equal(p.storage.wood, 6);
  assert.ok(dist(r, p.buildings[0]) <= 53);
});

test("a new worksite diverts a haul in progress and remains solid after reload", () => {
  const { w, p, r } = camp();
  p.buildings = [site("tent", -300, 0), site("house", 120, 0)];
  Object.assign(r, { x: 300, y: 0, cargo: { kind: "wood", amount: 6 } });
  run(w, 15);
  p.projects.push({
    x: -40,
    y: 0,
    stage: 0,
    uid: p.nextSite++,
    progress: 0,
    kind: "bench",
    paid: {},
  });
  for (let tick = 0; tick < 70; tick++) {
    run(w, 1);
    assert.ok(dist(r, p.buildings[1]) >= 50);
    assert.ok(dist(r, p.projects[0]) >= 50);
  }
  assert.equal(p.storage.wood, 0);
  const restored = restoreWorld(JSON.parse(JSON.stringify(w)));
  const player = restored.players[0];
  for (let tick = 0; tick < 200 && !player.storage.wood; tick++) {
    run(restored, 1);
    assert.ok(dist(player.residents[0], player.projects[0]) >= 50);
  }
  assert.equal(player.storage.wood, 6);
});

test("a rest spot covered by another building falls back to a spot beside the bed", () => {
  const { w, p, r } = camp();
  w.t = 24001;
  p.buildings.push(site("house", 59, 10));
  run(w, 300);
  assert.equal(r.status, "Resting");
  assert.ok(p.buildings.every((b) => dist(r, b) >= 50));
});

test("a worker hauls only the yield left after a player's early drop", (t) => {
  const { w, p, r } = camp();
  command(w, p, { op: "job", key: "wood" });
  run(w, 300, () => w.nodes[r.node]?.hits === 1);
  const n = w.nodes[r.node];
  Object.assign(p, { x: n.x, y: n.y });
  t.mock.method(Math, "random", () => 0.01);
  command(w, p, { op: "use" });
  assert.equal(w.drops[0].amount, 2);
  run(w, 300, () => !!r.cargo);
  assert.equal(r.cargo?.amount, 4);
  assert.equal(w.drops.length, 1);
});

test("automatic homes honor actual bed capacity, preserve room IDs and swap only compatible residents", () => {
  const { w, p, r } = camp();
  const cottage = {
    ...site("house", -150, 10),
    uid: 7,
    placed: [{ index: 0, x: 80, y: 60, flip: false }],
  };
  p.buildings.push(cottage);
  p.workers = 2;
  ensureResidents(p);
  const tent = r.home;
  const reed = p.residents[1];
  assert.equal(reed.home, 7);
  assert.ok(tent > 0);
  assert.equal(p.buildings[0].uid, undefined);
  assert.ok(moveHome(p, r.id, 7));
  assert.equal(reed.home, tent);
  const restored = restoreWorld(JSON.parse(JSON.stringify(w))).players[0];
  assert.deepEqual(
    restored.residents.map((a) => a.home),
    [7, tent],
  );
  cottage.level = 2;
  p.recruits = ["forge", "market"];
  ensureResidents(p);
  const ember = p.residents.find((a) => a.specialty === "forge")!;
  const saffron = p.residents.find((a) => a.specialty === "market")!;
  assert.equal(ember.home, 0);
  assert.equal(saffron.home, 7);
  assert.equal(homeOptions(p).find((h) => h.uid === 7)?.free, 1);
  cottage.placed.push({ index: 1, x: -80, y: 60, flip: false });
  ensureResidents(p);
  assert.equal(ember.home, 7);
  assert.equal(moveHome(p, ember.id, tent), false);
  assert.equal(moveHome(p, saffron.id, tent), false);
  assert.equal(ember.home, 7);
  p.buildings.shift();
  cottage.level = 3;
  ensureResidents(p);
  assert.equal(reed.home, 7);
  assert.equal(homeOptions(p)[0].free, 2);
});

test("housing shortages warn, slow work, recover and eventually trigger departures", () => {
  const { w, p, r } = camp();
  // Observe the actual swing delay at several levels of stress.
  const tree = w.nodes.find((n) => n.zone === p.name && n.kind === "tree")!;
  Object.assign(r, { x: tree.x, y: tree.y });
  command(w, p, { op: "job", key: "wood" });
  const meal = () => {
    p.nextMeal = w.t + 1;
    r.cool = 0;
    run(w, 1);
    return r.cool - w.t;
  };
  const tent = p.buildings.pop()!;
  assert.equal(meal(), 10);
  assert.equal(r.stress, 20);
  assert.equal(r.need, "shelter");
  assert.match(p.notice, /shelter/);
  assert.equal(meal(), 11);
  assert.equal(r.stress, 40);
  p.buildings.push(tent);
  assert.equal(meal(), 10);
  assert.equal(r.stress, 0);
  assert.equal(r.need, "");
  assert.equal(p.storage.food, 0);
  assert.equal(p.nextMeal - w.t, 36000);
  p.buildings.pop();
  for (let i = 0; i < 4; i++) meal();
  assert.equal(p.workers, 1);
  meal();
  assert.equal(p.workers, 0);
  assert.equal(p.arrival, w.t + 300);
  assert.match(p.departure, /Fern left/);
  assert.equal(p.residents.length, 0);
});

test("breaches are remembered across reload, guarded raids and disconnected ticks don't count", () => {
  const { w, p } = camp();
  p.storage.food = 8;
  p.underAttack = true;
  p.wallHP = 10;
  run(w, 1);
  assert.equal(p.exposed, false);
  p.wallHP = 0;
  const due = p.nextMeal;
  tickResidents(w, p, false);
  assert.equal(p.nextMeal, due + 1);
  assert.equal(p.exposed, false);
  run(w, 1);
  assert.equal(p.exposed, true);
  const copy = restoreWorld(JSON.parse(JSON.stringify(w))),
    town = copy.players[0];
  town.underAttack = false;
  town.nextMeal = copy.t + 1;
  run(copy, 1);
  assert.equal(town.residents[0].need, "safety");
  assert.equal(town.exposed, false);
  town.buildings.push(site("tower", -150, 50));
  town.underAttack = true;
  town.nextMeal = copy.t + 1;
  run(copy, 1);
  assert.equal(town.residents[0].stress, 0);
  town.buildings = [];
  town.underAttack = false;
  town.nextMeal = copy.t + 1;
  run(copy, 1);
  assert.equal(town.residents[0].need, "shelter");
  loseResident(town, town.residents[0], copy.t);
  town.exposed = true;
  run(copy, 1);
  assert.equal(town.nextMeal, 0);
  assert.equal(town.exposed, false);
});

test("one-time headcounts use idle residents, never reshuffle on low food, and scale to hundreds", () => {
  const { w, p, r } = camp();
  p.workers = 200;
  p.specialists = ["farm"];
  for (let i = 0; i < 9; i++)
    p.buildings.push({
      ...site("house", (i % 3) * 160 - 320, Math.floor(i / 3) * 145 - 170),
      uid: i + 2,
      level: 3,
      placed: Array.from({ length: 4 }, (_, i) => ({
        index: 0,
        x: i * 166 - 360,
        y: 65,
        flip: false,
      })),
    });
  p.buildings.push({ ...site("farm", 160, 0), uid: 11, level: 3 });
  p.nextSite = 12;
  const crops = planted(w, 12, 12);
  ensureResidents(p);
  assert.equal(p.residents.filter((a) => a.bed).length, 201);
  assert.equal(new Set(p.residents.map((a) => a.name)).size, 201);
  assignWorker(p, "wood", r.id);
  p.storage.food = 500;
  assert.ok(setTarget(p, "farm", 3));
  p.residents
    .filter((a) => !a.specialty && a.job === "farm")
    .forEach((a, i) => Object.assign(a, pathCenter(crops[i].id)));
  assert.ok(setTarget(p, "food", 47));
  const count = (job: string) =>
    p.residents.filter((a) => a.job === job).length;
  assert.equal(
    p.residents.filter((a) => !a.specialty && a.job === "farm").length,
    3,
  );
  assert.equal(count("food"), 47);
  assert.equal(r.job, "wood");
  p.storage.food = 0;
  run(w, 100);
  assert.equal(count("food"), 47);
  assert.equal(r.job, "wood");
  p.workers++;
  ensureResidents(p);
  assert.equal(p.residents.at(-1)?.job, "idle");
  assert.equal(setTarget(p, "food", 200), false);
  assert.equal(count("food"), 47);
  assert.ok(setTarget(p, "food", 16));
  assert.equal(count("food"), 16);
  assert.equal(
    p.residents.filter((a) => !a.specialty && a.job === "farm").length,
    3,
  );
  assert.deepEqual(p.jobTargets, {});
  run(w, 400);
  assert.ok(p.storage.food > 0);
  assert.equal(
    p.residents.filter((a) => !a.specialty && !!a.skills.farm).length,
    3,
  );
  assert.ok(p.residents.some((a) => skillLevel(a) > 1));
  const jobs = p.residents.map((a) => a.job);
  command(w, p, { op: "policy", key: "balanced" });
  run(w, 100);
  assert.deepEqual(
    p.residents.map((a) => a.job),
    jobs,
  );
});

test("Fern learns preferred work faster and keeps separate job levels after reload", () => {
  const { w, p, r } = camp();
  assert.equal(r.trait, "Quick learner");
  assert.equal(r.preferred, "food");
  const food = w.nodes.find((n) => n.zone === p.zone && n.kind === "herb")!;
  Object.assign(r, { x: food.x, y: food.y });
  command(w, p, { op: "job", key: "food" });
  r.skills.food = 596;
  run(w, 1);
  assert.equal(r.skills.food, 600);
  assert.equal(skillLevel(r), 2);
  run(w, 200, () => !r.cargo);
  command(w, p, { op: "job", key: "wood" });
  const tree = w.nodes.find((n) => n.zone === p.zone && n.kind === "tree")!;
  Object.assign(r, { x: tree.x, y: tree.y });
  run(w, 1);
  assert.equal(r.skills.wood, 2);
  assert.equal(skillLevel(r), 1);
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w)));
  const owner = loaded.players[0];
  command(loaded, owner, { op: "job", key: "food" });
  assert.equal(skillLevel(owner.residents[0]), 2);
  assert.equal(owner.residents[0].skills.wood, 2);
});

test("farm and foraging roles use separate skills and cultivated area limits work without Pip", () => {
  const { w, p, r } = camp();
  p.workers = 4;
  ensureResidents(p);
  assert.equal(farmCapacity(p), 0);
  assert.equal(assignWorker(p, "farm", r.id), undefined);
  const [tile] = planted(w),
    expected = forecastYield(tile);
  assert.equal(farmCapacity(p), 1);
  assert.ok(assignWorker(p, "farm", r.id));
  assert.equal(assignWorker(p, "farm", p.residents[1].id), undefined);
  Object.assign(r, pathCenter(tile.id));
  r.skills.food = 1800;
  run(w, 500, () => p.storage.food > 0);
  assert.equal(p.storage.food, expected);
  assert.equal(p.fields.harvested.barley, expected);
  assert.ok(r.skills.farm > 0);
  assert.equal(r.skills.food, 1800);
  assert.equal(p.farmDelivery, false);
  assert.equal(p.specialists.length, 0);
  const experience = r.skills.farm;
  for (const job of ["guard", "archer", "fletcher", "food", "farm"]) {
    assert.ok(assignWorker(p, job, r.id));
    assert.equal(r.skills.farm, experience);
    assert.equal(r.skills.food, 1800);
  }
  planted(w, 12);
  assert.equal(farmCapacity(p), 3);
  assert.ok(setTarget(p, "farm", 3));
  assert.equal(setTarget(p, "farm", 4), false);
  assert.equal(p.residents.filter((a) => a.job === "farm").length, 3);
  assert.equal(setTarget(p, "guard", 2), false);
  assert.ok(setTarget(p, "guard", 1));
  assert.equal(p.residents.filter((a) => a.job === "guard").length, 1);
  assert.equal(setTarget(p, "guard", -1), false);
  assert.equal(setTarget(p, "toString", 1), false);
  assert.equal(setTarget(p, "guard", 1.5), false);
  assert.ok(setTarget(p, "guard", 0));
  assert.equal(p.jobTargets.guard, undefined);
});

test("foragers reject distant patches and avoid crossing a hostile path", () => {
  const { w, p, r } = camp();
  const wild = w.nodes.find((a) => a.kind === "mushroom" && a.zone === p.name)!;
  Object.assign(wild, { x: 510, y: 0 });
  w.nodes = [wild];
  Object.assign(r, { x: 0, y: 0 });
  assignWorker(p, "food", r.id);
  run(w, 5);
  assert.equal(r.node, -1);
  wild.x = 300;
  const foe = w.mobs[0];
  Object.assign(foe, { zone: p.name, x: 150, y: 0 });
  run(w, 65);
  assert.equal(r.node, -1);
  foe.zone = "Deepwood";
  run(w, 65);
  assert.equal(r.node, 0);
  const boar = w.boars[0];
  Object.assign(boar, { x: wild.x, y: wild.y, target: 0 });
  run(w, 1);
  assert.equal(r.node, -1);
  assert.equal(wild.hits, 0);
});

test("independent role skills stay separate through retraining and migration", () => {
  const { w, p, r } = camp();
  for (const job of ["food", "farm", "archer", "guard", "fletcher"] as const)
    r.skills[job] = 600;
  const save = JSON.parse(JSON.stringify(w));
  const old = save.players[0].residents[0];
  old.stress = 80;
  old.need = "food";
  for (const key of [
    "hunger",
    "hungerTicks",
    "kit",
    "kitLocks",
    "quiver",
    "militia",
    "militaryCooldown",
    "wounded",
  ])
    delete old[key];
  const loaded = restoreWorld(save).players[0].residents[0];
  assert.deepEqual(loaded.skills, r.skills);
  assert.equal(loaded.stress, 0);
  assert.equal(loaded.hunger, 100);
  assert.equal(loaded.quiver, 0);
  assert.equal(loaded.militaryCooldown, 0);
  assert.equal(loaded.wounded, false);
  assert.equal(loaded.militia, false);
  const speed = workRate(loaded);
  loaded.hunger = 0;
  assert.equal(workRate(loaded), speed / 2);
});

test("baskets improve each wild harvest, wear once per hit and stop helping when broken", () => {
  const { w, p, r } = camp();
  p.autoIssue = false;
  assignWorker(p, "food", r.id);
  const herb = w.nodes.find((n) => n.kind === "herb" && n.zone === p.name)!;
  Object.assign(r, { x: herb.x, y: herb.y });
  r.kit.tool = { id: "basket", uid: "k-0-1", hp: 1, locked: false };
  assert.equal(workRate(r), 1.25);
  run(w, 1);
  assert.deepEqual(r.cargo, { kind: "food", amount: 4, foraged: true, harvest:"herb" });
  assert.equal(r.kit.tool.hp, 0);
  assert.equal(workRate(r), 1);
  assert.equal(herb.hits, 1);
});

test("switching from archery returns unused arrows once and does not strip a pending haul", () => {
  const { p, r } = camp();
  assignWorker(p, "archer", r.id);
  r.quiver = 19;
  r.cargo = { kind: "food", amount: 3 };
  p.arrows = 30;
  assignWorker(p, "food", r.id);
  assignWorker(p, "guard", r.id);
  assert.equal(r.quiver, 0);
  assert.equal(p.arrows, 49);
  assert.deepEqual(r.cargo, { kind: "food", amount: 3 });
  assignWorker(p, "archer", r.id);
  r.quiver = 12;
  loseResident(p, r, 400);
  assert.equal(p.arrows, 61);
});

test("a learned recipe without a working physical tool never authorizes resident labor", () => {
  for (const [job, id] of [
    ["wood", "axe"],
    ["stone", "pickaxe"],
    ["build", "hammer"],
  ] as const) {
    const { w, p, r } = camp(false);
    assert.ok(p.crafted[id]);
    p.projects.push({
      uid: p.nextSite++,
      kind: "crate",
      x: 260,
      y: 180,
      stage: 0,
      paid: { wood: 6 },
      progress: 0,
    });
    assignWorker(p, job, r.id);
    run(w, 40);
    assert.equal(r.status, "Needs " + id);
    assert.equal(p.projects[0].progress, 0);
    assert.equal(r.node, -1);
    assert.ok(!r.skills[job]);
    const item = grantWorkerTool(p, id);
    assert.equal(toolType(r), id);
    item.tool!.hp = 1;
    run(w, 500, () => !item.tool!.hp);
    assert.equal(item.tool!.hp, 0);
    const before =
      w.nodes.reduce((sum, n) => sum + n.hits, 0) + p.projects[0].progress;
    assert.ok(before > 0);
    run(w, 30);
    assert.equal(r.status, "Needs " + id);
    assert.equal(
      w.nodes.reduce((sum, n) => sum + n.hits, 0) + p.projects[0].progress,
      before,
    );
    assert.equal(p.toolCondition[id]!.hp > 0, true);
  }
});
test("fiber cutters bring real grass home by hand or with one extra fiber per sickle cut", () => {
  for (const equipped of [false, true]) {
    const { w, p, r } = camp(false);
    const patch = w.nodes.find((n) => n.zone === p.name && n.kind === "grass")!;
    Object.assign(patch, { x: 125, y: 10 });
    w.nodes = [patch];
    assignWorker(p, "fiber", r.id);
    const sickle = equipped ? grantKit(p, "sickle") : null;
    run(w, 260, () => !!r.cargo);
    assert.equal(p.storage.fiber, 0);
    assert.equal(r.cargo?.amount, equipped ? 2 : 1);
    if (sickle) assert.equal(sickle.hp, 89);
    assert.equal(patch.hits, 1);
    assert.ok(patch.ready > w.t);
    assert.equal(w.drops.length, 0);
    assert.ok(r.skills.fiber > 0);
    assignWorker(p, "idle", r.id);
    run(w, 300);
    assert.equal(p.storage.fiber, equipped ? 2 : 1);
    assert.equal(p.storage.food, 0);
  }
});
test("wild food delivery grants one basket and cannot be triggered by a crop or a job selection", () => {
  const { w, p, r } = camp(false);
  p.tutorial.legacy = false;
  Object.assign(r, { x: 0, y: -55, cargo: { kind: "food", amount: 2 } });
  run(w, 1);
  assert.equal(p.storage.food, 2);
  assert.equal(p.questHistory.forage, undefined);
  assert.ok(assignWorker(p, "food", r.id));
  run(w, 300, () => !!r.cargo);
  assert.ok(r.cargo?.foraged);
  assert.equal(p.questHistory.forage, undefined);
  assert.equal(stock(p).length, 0);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  const q = saved.players[0],
    fern = q.residents[0];
  run(saved, 300, () => !fern.cargo);
  assert.equal(q.questHistory.forage, saved.t);
  assert.equal(toolType(fern), "basket");
  const serial = q.armorySerial;
  run(saved, 500);
  assert.equal(q.armorySerial, serial);
  assert.ok(validArmory(q));
});
test("Moss cannot arrive by gate and rescue grants just one working archer kit", () => {
  const { p } = camp(false);
  p.workers = 2;
  p.buildings.push(site("house", -210, -80));
  ensureResidents(p);
  assert.notEqual(nextSettler(p).name, "Moss");
  const before = { ...p.storage };
  const moss = rescueMoss(p)!;
  assert.ok(moss);
  assert.equal(moss.name, "Moss");
  assert.equal(moss.job, "archer");
  assert.equal(moss.id, p.tutorial.mossId);
  assert.equal(moss.quiver, 20);
  assert.equal(moss.kit.weapon?.id, "bow");
  assert.equal(moss.kitLocks.weapon, true);
  assert.equal(p.workers, 3);
  assert.ok(moss.bed);
  assert.deepEqual(p.storage, before);
  assert.ok(validArmory(p));
  assert.equal(rescueMoss(p), undefined);
  assert.equal(p.workers, 3);
});

test("assignments and recommendations respect tutorial gates, even with a stocked armory", () => {
  const { p, r } = camp();
  p.tutorial.legacy = false;
  p.workers = 5;
  p.buildings.push(site("farm", 150, 25), site("bench", -200, 60));
  ensureResidents(p);
  for (const job of ["archer", "fletcher", "guard", "farm"]) {
    assert.equal(assignWorker(p, job, r.id), undefined);
    assert.equal(setTarget(p, job, 1), false);
  }
  assert.deepEqual(
    recommendations(p).map((o) => o.job),
    ["food"],
  );
  assert.ok(p.residents.every((a) => a.job === "idle"));
});

test("recommendations are read-only, choose a qualified idle worker and reject stale clicks", () => {
  const { w, p, r } = camp();
  p.workers = 4;
  ensureResidents(p);
  const [, reed, ivy, clover] = p.residents;
  assignWorker(p, "wood", r.id);
  reed.skills.food = 1800;
  ivy.wounded = true;
  clover.cargo = { kind: "food", amount: 2 };
  const before = JSON.stringify(p);
  const choice = recommendations(p).find((o) => o.job === "food")!;
  assert.match(choice.title, /Reed/);
  assert.equal(JSON.stringify(p), before);
  assignWorker(p, "stone", reed.id);
  ivy.wounded = false;
  command(w, p, { op: "recommend", key: choice.key });
  assert.equal(ivy.job, "idle");
  assert.equal(reed.job, "stone");
  const offer = recommendations(p).find((o) => o.job === "food")!;
  command(w, p, { op: "recommend", key: offer.key });
  command(w, p, { op: "recommend", key: offer.key });
  assert.equal(ivy.job, "food");
  assert.equal(r.job, "wood");
  assert.equal(clover.job, "idle");
  assert.deepEqual(clover.cargo, { kind: "food", amount: 2 });
  assert.deepEqual(recommendations(p), []);
});

test("a build suggestion requires a working unlocked hammer and a supplied or deliverable project", () => {
  const { w, p, r } = camp(false);
  p.projects.push({
    uid: 2,
    kind: "crate",
    x: 70,
    y: 55,
    progress: 0,
    paid: {},
    stage: 0,
  });
  const build = () => recommendations(p).find((o) => o.job === "build");
  assert.equal(build(), undefined);
  p.storage.wood = 6;
  assert.equal(build(), undefined);
  const item = grantWorkerTool(p, "hammer");
  item.tool!.hp = 0;
  assert.equal(build(), undefined);
  item.tool!.hp = 5;
  const key = build()!.key;
  item.stockLocked = true;
  command(w, p, { op: "recommend", key });
  assert.equal(r.job, "idle");
  item.stockLocked = false;
  p.autoIssue = false;
  assert.equal(build(), undefined);
  p.autoIssue = true;
  command(w, p, { op: "recommend", key });
  assert.equal(r.job, "build");
  assert.equal(toolType(r), "hammer");
  assert.equal(p.gearChest.length, 0);
});

test("old policies and targets migrate to manual without changing jobs or pinned equipment", () => {
  const { w, p, r } = camp(false);
  p.workers = 2;
  ensureResidents(p);
  assignWorker(p, "food", r.id);
  grantKit(p, "basket");
  r.kitLocks.tool = true;
  const raw = JSON.parse(JSON.stringify(w));
  Object.assign(raw.players[0], { policy: "food", jobTargets: { farm: 2 } });
  raw.players[0].residents[0].pinned = true;
  const copy = restoreWorld(raw),
    town = copy.players[0];
  assert.equal(town.policy, "manual");
  assert.deepEqual(town.jobTargets, {});
  assert.equal(town.residents[0].kitLocks.tool, true);
  assert.equal(town.residents[0].kit.tool?.id, "basket");
  assert.ok(!("pinned" in town.residents[0]));
  run(copy, 300);
  assert.deepEqual(
    town.residents.map((a) => a.job),
    ["food", "idle"],
  );
});

test("losing a workplace pauses production but keeps the manually chosen job", () => {
  const { w, p, r } = camp(false);
  p.tutorial.legacy = false;
  p.questHistory.patrol = w.t;
  const bench = site("bench", 100, -100);
  p.buildings.push(bench);
  assignWorker(p, "fiber", r.id);
  p.buildings.pop();
  run(w, 110);
  assert.equal(r.status, "Needs workplace");
  assert.equal(r.job, "fiber");
  p.buildings.push(bench);
  run(w, 450, () => !!p.storage.fiber);
  assert.ok(p.storage.fiber > 0);
  assert.equal(r.job, "fiber");
});

test("separate recommendations can be accepted independently and never take a pinned tool", () => {
  const { w, p } = camp();
  p.workers = 5;
  p.buildings.push(site("farm", 210, 100), site("bench", 0, -220));
  ensureResidents(p);
  const offers = recommendations(p);
  assert.equal(offers.length, 3);
  assert.equal(new Set(offers.map((o) => o.key.split("-")[1])).size, 3);
  for (const option of offers) {
    command(w, p, { op: "recommend", key: option.key });
    const id = Number(option.key.split("-")[1]);
    assert.equal(p.residents.find((r) => r.id === id)?.job, option.job);
  }
  const assigned = p.residents.find((r) => r.job === "wood")!;
  assigned.kitLocks.tool = true;
  const axe = assigned.kit.tool;
  assignWorker(p, "idle", assigned.id);
  p.storage.wood = 40;
  p.storage.plank = 4;
  assert.ok(!recommendations(p).some((o) => o.key.endsWith("-" + assigned.id)));
  assert.equal(assigned.kit.tool, axe);
  assert.equal(assigned.kitLocks.tool, true);
});

test("depleted food starts an actual search, survives reload, and feeds a campaign without a free basket", () => {
  const { w, p, r } = camp(false);
  p.campaign = true;
  p.tutorial.legacy = false;
  p.buildings.push({ ...site("crate", 165, -40), uid: 5 });
  for (const n of w.nodes)
    if (n.zone === p.name && (n.kind === "mushroom" || n.kind === "herb")) {
      n.ready = w.t + 5000;
      n.hits = resources[n.kind].hits;
    }
  const nodes = JSON.stringify(w.nodes);
  const before = r.walk;
  assignWorker(p, "food", r.id);
  run(w, 1);
  assert.ok(r.walk > before);
  assert.ok(r.search);
  assert.equal(r.node, -1);
  assert.equal(p.storage.food, 0);
  run(w, 200, () => r.status === "Foraging");
  assert.equal(r.status, "Foraging");
  assert.equal(p.questHistory.forage, undefined);
  assert.equal(r.cargo, undefined);
  const searched = r.search.site;
  const copy = restoreWorld(JSON.parse(JSON.stringify(w))),
    town = copy.players[0],
    fern = town.residents[0];
  assert.equal(fern.search?.site, searched);
  run(copy, 115);
  assert.equal(fern.cargo, undefined);
  run(copy, 15, () => !!fern.cargo);
  assert.deepEqual(fern.cargo, { kind: "food", amount: 1, foraged: true });
  assert.equal(town.storage.food, 0);
  assert.equal(town.questHistory.forage, undefined);
  run(copy, 300, () => !fern.cargo);
  assert.equal(town.storage.food, 1);
  assert.equal(town.questHistory.forage, copy.t);
  assert.equal(fern.kit.tool, undefined);
  assert.equal(town.armory.length, 0);
  assert.equal(JSON.stringify(copy.nodes), nodes);
  run(copy, 10, () => !!fern.search);
  assert.ok(fern.search);
  assert.notEqual(fern.search.site, searched);
  assert.equal(copy.drops.length, 0);
});

test("working baskets double the small search load and wear only on completion", () => {
  const { w, p, r } = camp(false);
  w.nodes = [];
  assignWorker(p, "food", r.id);
  const basket = grantKit(p, "basket");
  basket.hp = 1;
  run(w, 150, () => r.status === "Foraging");
  assert.equal(basket.hp, 1);
  run(w, 100, () => !!r.cargo);
  assert.equal(r.cargo?.amount, 2);
  assert.equal(basket.hp, 0);
  run(w, 300, () => !r.cargo);
  assert.equal(p.storage.food, 2);
  assert.equal(toolType(r), undefined);
  run(w, 400, () => !!r.cargo);
  assert.equal(r.cargo?.amount, 1);
});

test("workers choose different safe ground and abandon a dangerous search without receiving food", () => {
  const { w, p, r } = camp(false);
  p.workers = 2;
  w.nodes = [];
  ensureResidents(p);
  setTarget(p, "food", 2);
  run(w, 60);
  const second = p.residents[1];
  assert.ok(r.search && second.search);
  assert.notEqual(r.search.site, second.search.site);
  const foe = w.mobs[0];
  Object.assign(foe, { zone: p.name, x: r.x, y: r.y });
  run(w, 20);
  assert.equal(r.search, undefined);
  assert.equal(r.cargo, undefined);
  assert.equal(p.storage.food, 0);
  foe.zone = "Deepwood";
  run(w, 40);
  assert.ok(r.search);
  assignWorker(p, "idle", r.id);
  assert.equal(r.search, undefined);
  assert.equal(r.cargo, undefined);
});

test("a campaign forager finishes the first trip at dusk then rests instead of starting another", () => {
  const { w, p, r } = camp(false);
  p.campaign = true;
  p.tutorial.legacy = false;
  w.t = 24001;
  w.nodes = [];
  p.buildings.push({ ...site("crate", 140, 60), uid: 6 });
  assignWorker(p, "food", r.id);
  run(w, 550, () => p.questHistory.forage !== undefined);
  assert.equal(p.storage.food, 1);
  assert.equal(p.questHistory.forage, w.t);
  assert.ok(w.t < 24600);
  run(w, 260);
  assert.equal(r.status, "Resting");
  assert.equal(p.storage.food, 1);
  assert.equal(r.search, undefined);
});

test("Build preempts Forager for a supply-ready stage and returns the borrowed hammer without losing Fern's basket", () => {
  const { w, p, r } = camp(false);
  assignWorker(p, "food", r.id);
  const basket = grantKit(p, "basket");
  r.kitLocks.tool = true;
  const hammer = grantWorkerTool(p, "hammer");
  command(w, p, { op: "priorities", key: "build,food", i: r.id });
  assert.deepEqual(prioritiesOf(r), ["build", "food"]);
  assert.equal(r.job, "food");
  const j = {
    kind: "crate" as const,
    x: 260,
    y: 165,
    uid: p.nextSite++,
    stage: 0,
    progress: 0,
    paid: {},
  };
  p.projects.push(j);
  run(w, 3);
  assert.equal(r.job, "food", "empty plans have no work");
  p.storage.wood = 6;
  run(w, 1);
  assert.equal(r.job, "build");
  assert.equal(toolType(r), "hammer");
  assert.equal(r.priorityTool, hammer);
  assert.equal(r.kit.tool, basket);
  assert.equal(basket.hp, 100);
  assert.equal(stock(p).length, 0);
  assert.ok(validArmory(p));
  const copy = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = copy.players[0],
    fern = q.residents[0];
  assert.ok(validArmory(q));
  assert.deepEqual(fern.priorityTool, hammer);
  run(copy, 240, () => !q.projects.length);
  assert.equal(q.projects.length, 0);
  run(copy, 1);
  assert.equal(fern.job, "food");
  assert.equal(fern.priorityTool, undefined);
  assert.equal(toolType(fern), "basket");
  assert.equal(fern.kitLocks.tool, true);
  assert.deepEqual(fern.kit.tool, basket);
  assert.equal(stock(q).length, 1);
  assert.equal(stock(q)[0].key, hammer.stockUid);
  assert.ok((q.gearChest[0].tool?.hp ?? 0) < 150);
  assert.ok(validArmory(q));
  assert.deepEqual(prioritiesOf(fern), ["build", "food"]);
});

test("waiting priority lists remain reserved, respect locks and can be cleared or replaced manually", () => {
  const { w, p, r } = camp(false);
  p.recruits.push("farm");
  ensureResidents(p);
  const specialist = p.residents.find((a) => a.specialty)!;
  assert.equal(setPriorities(p, specialist.id, ["food", "build"]), false);
  assert.equal(setPriorities(p, r.id, ["food", "food"]), false);
  assert.equal(setPriorities(p, r.id, ["idle", "food"]), false);
  assert.equal(setPriorities(p, r.id, ["toString", "wood"]), false);
  p.tutorial.legacy = false;
  assert.equal(setPriorities(p, r.id, ["food", "build"]), false);
  assert.deepEqual(prioritiesOf(r), []);
  p.tutorial.legacy = true;
  assert.equal(setPriorities(p, r.id, ["build", "wood", "stone"]), true);
  run(w, 2);
  assert.equal(r.status, "Waiting for work");
  assert.equal(availableWorker(r), false);
  assert.deepEqual(recommendations(p), []);
  assert.equal(setTarget(p, "food", 1), false);
  grantWorkerTool(p, "pickaxe");
  run(w, 1);
  assert.equal(r.job, "stone");
  assert.equal(setTarget(p, "stone", 0), false);
  grantWorkerTool(p, "axe");
  run(w, 1);
  assert.equal(r.job, "wood");
  assert.ok(setPriorities(p, r.id, ["stone", "wood"]));
  assert.equal(r.job, "stone");
  r.skills.wood = 1800;
  assignWorker(p, "build", r.id);
  assert.equal(r.priorities, undefined);
  assert.deepEqual(prioritiesOf(r), ["build"]);
  run(w, 5);
  assert.equal(r.job, "build");
  assert.ok(setPriorities(p, r.id, []));
  assert.deepEqual(prioritiesOf(r), []);
  assert.equal(r.skills.wood, 1800);
  assert.equal(availableWorker(r), true);
});

test("priority workers finish hauling before switching, respect farm places, and leave inactive shifts to the guard", () => {
  const { w, p, r } = camp(false);
  const [tile] = planted(w);
  p.workers = 2;
  ensureResidents(p);
  const second = p.residents[1];
  assignWorker(p, "farm", second.id);
  setPriorities(p, r.id, ["farm", "food"]);
  assert.equal(r.job, "food");
  r.cargo = { kind: "food", amount: 2, foraged: true };
  assignWorker(p, "idle", second.id);
  run(w, 1);
  assert.equal(r.job, "food");
  assert.equal(r.cargo.amount, 2);
  run(w, 300, () => !r.cargo);
  assert.equal(p.storage.food, 2);
  run(w, 1);
  assert.equal(r.job, "farm");
  tile.ripe = w.t + 30000;
  run(w, 1);
  assert.equal(r.job, "food", "no seasonal work, fall through immediately");
  grantKit(p, "woodenSpear");
  setPriorities(p, r.id, ["farm", "guard"]);
  w.t = 24000;
  run(w, 1);
  assert.equal(r.job, "guard");
  assert.ok(["Patrolling", "On watch"].includes(r.status));
  w.t = 36000;
  run(w, 1);
  assert.equal(r.job, "farm");
});

test("a busy tannery or stocked arrows free a priority worker for other jobs", () => {
  const { w, p, r } = camp(false);
  const rack = {
    ...site("rack", 0, 65),
    batch: { worker: true, ready: w.t + 500 },
  };
  p.buildings.push(rack, site("bench", 160, 0));
  p.storage.wood = 5;
  p.storage.fiber = 1;
  Object.assign(p.storage,{arrowShaft:1,arrowPoint:1,fletching:1,treeResin:1});
  p.arrowTarget = 10;
  p.arrows = 10;
  setPriorities(p, r.id, ["leather", "fletcher", "plank", "food"]);
  run(w, 1);
  assert.equal(r.job, "food", "No axe for splitting");
  grantWorkerTool(p, "axe");
  run(w, 1);
  assert.equal(r.job, "plank");
  p.arrows = 0;
  run(w, 1);
  assert.equal(r.job, "fletcher");
  rack.batch.ready = w.t;
  run(w, 1);
  assert.equal(r.job, "leather");
  p.buildings.splice(p.buildings.indexOf(rack), 1);
  p.storage.wood = 0;
  p.storage.arrowShaft=0;
  run(w, 1);
  assert.equal(r.job, "food");
});

test("an exhausted priority tool returns exactly once, and auto-issue off waits for explicit gear", () => {
  const { w, p, r } = camp(false);
  p.autoIssue = false;
  const tool = grantWorkerTool(p, "axe");
  tool.tool!.hp = 1;
  const n = w.nodes.find((n) => n.zone === p.name && n.kind === "tree")!;
  Object.assign(r, { x: n.x, y: n.y });
  setPriorities(p, r.id, ["wood", "food"]);
  assert.equal(r.job, "food");
  command(w, p, { op: "issue", key: tool.stockUid, i: r.id });
  run(w, 1);
  assert.equal(r.job, "wood");
  assert.equal(tool.tool!.hp, 0);
  run(w, 1);
  assert.equal(r.job, "food");
  assert.equal(r.kit.tool, tool);
  assert.equal(n.hits, 1);
});

test("a priority tanner can leave the rack working and return for one delivery", () => {
  const { w, p, r } = camp(false);
  w.players = [p];
  const rack = site("rack", 170, 75);
  p.buildings.push(rack);
  Object.assign(r, { x: 170, y: 118 });
  p.storage.hide = 1;
  setPriorities(p, r.id, ["leather", "food"]);
  tick(w);
  assert.ok(rack.batch?.worker);
  tick(w);
  assert.equal(r.job, "food");
  const deadline = rack.batch!.ready;
  while (w.t < deadline - 1) tick(w);
  assert.equal(p.storage.leather, 0);
  assert.equal(rack.batch?.worker, true);
  while (w.t < deadline + 600 && !p.storage.leather) tick(w);
  assert.equal(p.storage.leather, 1);
  assert.equal(rack.batch, undefined);
  tick(w);
  assert.equal(r.job, "food");
});

test("a blocked haul is preserved while a listed builder frees space", () => {
  const { w, p, r } = camp(false);
  p.campaign = true;
  p.buildings = [{ ...site("crate", 130, 20), uid: 2 }];
  p.storage.stone = 180;
  p.storage.wood = 6;
  grantWorkerTool(p, "hammer");
  r.cargo = { kind: "food", amount: 2, foraged: true };
  setPriorities(p, r.id, ["build", "food"]);
  run(w, 2);
  assert.equal(r.status, "Needs storage space");
  assert.equal(r.cargo.amount, 2);
  p.projects.push({
    uid: 3,
    kind: "crate",
    x: 320,
    y: 100,
    stage: 0,
    paid: {},
    progress: 0,
  });
  run(w, 150, () => !p.storage.wood);
  assert.equal(r.cargo.amount, 2);
  assert.equal(p.storage.wood, 0);
  assert.equal(p.storage.food, 0);
  run(w, 300, () => !r.cargo);
  assert.equal(p.storage.food, 2);
  assert.equal(p.storage.stone, 180);
  assert.equal(r.cargo, undefined);
  run(w, 300);
  assert.equal(p.projects.length, 0);
});

test("an unreachable worksite yields to a reachable upgrade and an available fallback", () => {
  const { w, p, r } = camp();
  const j = {
    uid: 3,
    kind: "crate" as const,
    x: 1250,
    y: 825,
    stage: 0,
    paid: { wood: 6 },
    progress: 0,
  };
  p.projects.push(j);
  setPriorities(p, r.id, ["build", "food"]);
  run(w, 2);
  assert.equal(r.job, "food");
  assert.equal(j.progress, 0);
  const house = { ...site("house", 90, -60), uid: 4 };
  p.buildings.push(house);
  p.projects = [
    {
      uid: 5,
      kind: "house",
      upgrade: 4,
      x: house.x,
      y: house.y,
      stage: 0,
      paid: { stone: 6 },
      progress: 0,
    },
  ];
  run(w, 1);
  assert.equal(r.job, "build");
  run(w, 250, () => !!p.projects[0].stage);
  assert.equal(p.projects[0].stage, 1);
  run(w, 1);
  assert.equal(r.job, "food");
});

test("plank workers need an axe until a saw is installed and then use that specific bench", () => {
  const { w, p, r } = camp(false);
  const block = site("bench", -160, 0), saw = site("bench", 150, 0);
  p.buildings.push(block, saw);
  p.storage.wood = 8;
  Object.assign(r, { x: block.x, y: 30 });
  command(w, p, { op: "job", key: "plank", i: r.id });
  run(w, 150);
  assert.equal(p.storage.wood, 8);
  assert.equal(p.production.plank, 0);
  saw.bronzeSaw = true;
  run(w, 400, () => p.storage.plank > 0);
  assert.ok(dist(r, saw) < 85);
  assert.equal(p.storage.wood, 4);
  assert.equal(p.storage.plank, 4);
  assert.equal(r.kit.tool, undefined);
  assert.ok("firstPlanks" in p.questHistory);
});
