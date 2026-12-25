import { withTools } from "./tool-fixture.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { migrateQuests, prize } from "./quest-rewards.ts";
import { canMeet } from "./recruitment.ts";
import { ensureResidents } from "./residents.ts";
import { objective, questTargets } from "./journal.ts";
import { rollGear } from "./gear.ts";
import { world, command, site, tick, type Drop } from "./world.ts";

test("clearing checklist tracks harvesting separately from pickups and caps each count", () => {
  const w = world(),
    p = w.players[0];
  withTools(p);
  p.cleared = { tree: 1, rock: 1 };
  const quest = () => objective(p, w.t);
  assert.equal(quest().hint, undefined);
  assert.deepEqual(
    quest().steps.map((s) => s.total),
    [2, 1, 6, 2],
  );
  p.cleared.tree = 3;
  p.cleared.rock = 1;
  p.wood = 6;
  assert.deepEqual(
    quest().steps.map((s) => s.current),
    [2, 1, 6, 0],
  );
  p.storage.wood = 6;
  p.storage.stone = 6;
  assert.equal(quest().title, "Build a tanning rack");
  assert.equal(quest().hint, undefined);
});

test("a hunt hint ends when hides drop locally, then tanning and tent hints take over", () => {
  const w = world(),
    p = w.players[0];
  withTools(p);
  p.buildings.push(site("rack", 0, -90));
  p.wood = 6;
  const hide: Drop = {
    id: 1,
    zone: "Outskirts",
    x: 0,
    y: 0,
    kind: "hide",
    source: "hide",
    amount: 2,
  };
  const quest = () => objective(p, w.t, w.drops);
  w.drops.push(hide);
  assert.equal(quest().hint, "hunt");
  hide.zone = p.zone;
  assert.equal(quest().title, "Collect the hides");
  assert.equal(quest().hint, undefined);
  w.drops.pop();
  p.hide = p.leather = 1;
  assert.equal(quest().hint, "rack");
  assert.deepEqual(quest().steps, [
    { label: "Tan leather", current: 1, total: 2 },
  ]);
  p.hide = 0;
  p.leather = 2;
  assert.equal(quest().hint, undefined);
  p.projects.push({
    uid: 5,
    kind: "tent",
    stage: 1,
    progress: 0,
    paid: { leather: 1 },
    x: 0,
    y: 0,
  });
  p.leather = 1;
  assert.equal(quest().hint, "work-5");
  assert.equal(quest().steps[0].current, 1);
  Object.assign(p.projects[0], { paid: { leather: 2 }, progress: 80 });
  assert.equal(quest().steps[1].current, 50);
});

test("the forge marker stays hidden until the iron is ready, even when other tasks are available", () => {
  const w = world(),
    p = w.players[0];
  p.buildings.push(site("rack", 0, 80), site("forge", 200, 0));
  p.specialists.push("forge");
  p.quest = 1;
  p.ore = 2;
  assert.equal(objective(p, w.t).title, "Gather ironstone");
  assert.equal(objective(p, w.t).hint, undefined);
  p.storage.ore = 2;
  assert.equal(objective(p, w.t).title, "Iron from the fire");
  const tip = (want: RegExp, hint?: string) => {
    assert.match(objective(p, w.t).tip, want);
    assert.equal(objective(p, w.t).hint, hint, String(want));
  };
  tip(/Build a smelting furnace/);
  assert.equal(objective(p, w.t).plan, "furnace");
  const furnace = { ...site("furnace", -200, 0), uid: 90 };
  p.buildings.push(furnace);
  tip(/Tier 2 for bronze/, "furnace");
  furnace.level = 2;
  tip(/Cast bronze from 9 copper/, "furnace");
  furnace.finished = [{ id: "bronze", amount: 10 }];
  tip(/Collect the bronze/, "furnace");
  furnace.finished = undefined;
  p.storage.bronze = 3;
  tip(/raise the furnace to a Bloomery/, "furnace");
  // Away from home the supplies in town still count.
  p.zone = "Deepwood";
  tip(/raise the furnace to a Bloomery/, "furnace");
  assert.equal(objective(p, w.t).action, "home");
  p.zone = p.name;
  p.projects = [{ uid: 91, kind: "furnace", x: -200, y: 0, scaled: true, upgrade: 90, fromLevel: 2, stage: 0, paid: { wood: 4, stone: 6, bronze: 3 }, progress: 0 }];
  p.storage.bronze = 0;
  tip(/Hammer the site/, "work-91");
  p.projects = [];
  furnace.level = 3;
  tip(/Build a charcoal kiln/);
  assert.equal(objective(p, w.t).plan, "kiln");
  const kiln = { ...site("kiln", 200, 200), uid: 92 };
  p.buildings.push(kiln);
  tip(/Burn wood into charcoal/, "kiln");
  kiln.finished = [{ id: "charcoal", amount: 2 }];
  tip(/Collect the charcoal/, "kiln");
  kiln.finished = undefined;
  p.storage.charcoal = 2;
  tip(/Smelt 2 ironstone and 1 charcoal/, "furnace");
  // A waiting order must not hide what is missing.
  furnace.industry = { queue: [{ key: "ironBloom", mode: "quantity", count: 2, delegate: false, elapsed: 0 }],
    heat: 0, fuel: "wood", autoFuel: false, reserve: 0, paused: false, manual: true };
  p.ore = 1;
  p.storage.ore = 0;
  p.questHistory.ore = 1;
  withTools(p);
  tip(/Mine the rusty ironstone/);
  assert.deepEqual(objective(p, w.t).gather, ["ore"]);
  furnace.industry.queue[0].elapsed = 5;
  tip(/Keep the Bloomery lit/, "furnace");
  furnace.industry = undefined;
  // Iron made before Ember asked counts.
  delete p.questHistory.ore;
  p.ore = 0;
  p.storage.ironBloom = 2;
  tip(/Hammer an iron bloom/, "forge");
  p.storage.ironBloom = 0;
  p.questHistory.ore = 1;
  p.ironBar = 1;
  assert.notEqual(objective(p, w.t).title, "Return to the forge");
  p.storage.ironBar = 1;
  assert.equal(objective(p, w.t).title, "Return to the forge");
  assert.equal(objective(p, w.t).hint, "forge");
  p.quest = 2;
  assert.equal(objective(p, w.t).hint, undefined);
});

test("the east gate countdown accounts for longer replacement arrivals", () => {
  const w = world(),
    p = w.players[0];
  p.buildings.push(site("tent", 0, -90));
  p.arrival = w.t + 300;
  assert.match(objective(p, w.t).tip, /15s/);
  assert.equal(objective(p, w.t).steps[0].current, 0);
  assert.match(objective(p, p.arrival - 1).tip, /1s/);
  assert.equal(objective(p, p.arrival).title, "Welcome Fern");
});

test("quest markers follow the closest available resource, then the bundle and plan", () => {
  const w = world(),
    p = w.players[0];
  withTools(p);
  p.cleared = { tree: 1, rock: 1 };
  const targets = () => questTargets(w, p, objective(p, w.t, w.drops).gather);
  const find = (name: string) =>
    [...targets()].find(([, label]) => label === name)?.[0];
  assert.equal(targets().size, 2);
  assert.equal(find("Chop tree")?.x, -177);
  assert.equal(find("Mine stone")?.x, 170);
  const first = w.nodes.find((n) => n === find("Chop tree"))!;
  first.ready = 500;
  assert.notEqual(find("Chop tree"), first);
  const bundle: Drop = {
    x: first.x,
    y: first.y,
    zone: p.zone,
    kind: "wood",
    source: "tree",
    amount: 6,
    id: 23,
  };
  w.drops.push(bundle);
  assert.equal(find("Pick up wood"), bundle);
  assert.equal(find("Chop tree"), undefined);
  w.drops.length = 0;
  p.cleared.tree = 2;
  p.wood = 12;
  assert.deepEqual([...targets().values()], ["Mine stone"]);
  p.stone = 6;
  assert.equal(targets().size, 0);
  assert.equal(objective(p, w.t).plan, "rack");
});

test("Fern's job hint starts at welcome and clears when she has a job", () => {
  const w = world(),
    p = w.players[0];
  p.buildings.push(site("tent", 0, -90));
  Object.assign(p, { x: 344, y: 180, arrival: 80 });
  w.t = 100;
  const current = () => objective(p, w.t);
  assert.equal(current().title, "Welcome Fern");
  assert.deepEqual(
    current().steps.map((s) => s.picture),
    ["bedroll", "mushroom", undefined],
  );
  assert.notEqual(current().hint, "assign-job");
  assert.deepEqual(current().gather, ["food"]);
  assert.deepEqual(
    current().steps.map(({ current, total }) => [current, total]),
    [
      [1, 1],
      [0, 3],
      [0, 1],
    ],
  );
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 0);
  p.food = 1;
  p.storage.food = 2;
  assert.deepEqual(current().gather, []);
  assert.equal(current().hint, "settler");
  command(w, p, { op: "welcome" });
  assert.equal(p.food + p.storage.food, 5);
  assert.equal(current().title, "Give Fern a job");
  assert.equal(current().hint, "assign-job");
  assert.equal(current().action, "town");
  command(w, p, { op: "job", key: "idle" });
  assert.equal(current().hint, "assign-job");
  command(w, p, { op: "job", key: "food" });
  assert.equal(current().title, "First food delivery");
  for (let n = 0; n < 900 && !("forage" in p.questHistory); n++) tick(w);
  assert.equal(current().title, "Explore the Maplewilds");
  assert.equal(current().reward, "explore");
  assert.equal(prize("explore").xp, 25);
  assert.equal(current().action, "map");
  assert.equal(current().hint, "Outskirts");
  p.zone = "Outskirts";
  assert.equal(current().hint, "meetreed");
  assert.deepEqual(
    current().steps.map((s) => s.current),
    [1, 0],
  );
  const before = p.xp;
  Object.assign(p, { x: -170, y: -80 });
  command(w, p, { op: "use" });
  assert.equal(p.questHistory.explore, w.t);
  assert.equal(p.xp, before + 25 + 2);
  tick(w);
  command(w, p, { op: "use" });
  assert.equal(p.xp, before + 27);
  assert.equal(current().action, "home");
  p.zone = p.name;
  p.leather = 2;
  assert.equal(current().title, "Gather for a hide tent");
  assert.equal(current().reward, "secondHome");
});

test("specialist guidance requires a spare home and places Ember's hearth beside the free bed", () => {
  const w = world(),
    p = w.players[0];
  withTools(p);
  Object.assign(p.questHistory, {
    forage: 1,
    explore: 2,
    patrol: 3,
    fletcher: 4,
  });
  Object.assign(p, { workers: 1, job: "food", food: 6, leather: 2, plank: 4 });
  p.buildings.push(site("tent", 0, 0), site("bench", 100, 100));
  const bed = { x: -185, y: 130, index: 0, flip: false },
    hearth = { ...bed, x: 35, index: 1 };
  const cottage = { ...site("house", -120, 100), uid: 3, placed: [bed] };
  p.buildings.push(cottage);
  ensureResidents(p);
  const current = () => objective(p, w.t);
  p.buildings.push(site("farm", 200, -50));
  assert.equal(current().title, "Recruit Pip");
  p.zone = "Crossroads";
  assert.equal(current().hint, "meetfarm");
  p.zone = p.name;
  p.specialists.push("farm");
  p.farmDelivery = true;
  ensureResidents(p);
  assert.equal(current().title, "Make a bed");
  p.buildings.push({ ...site("house", 250, 150), uid: 4, placed: [hearth] });
  cottage.placed.push({ ...bed, x: 200 });
  assert.equal(current().title, "Furnish a hearth");
  assert.deepEqual(current().gather.sort(), ["stone", "wood"]);
  cottage.placed.push(hearth);
  p.food = 0;
  p.storage.food = 6;
  assert.equal(current().title, "Pack food for Ember");
  p.food = 6;
  p.zone = "Outskirts";
  assert.equal(current().hint, "meetforge");
});

test("an older journal records an existing Pip meeting without a second payout", () => {
  const p = world().players[0];
  p.tutorial.legacy = true;
  p.questHistory.job = 7;
  p.discoveries.push("Outskirts.meetfarm");
  migrateQuests(p);
  assert.deepEqual(p.questHistory, { job: 7, explore: -1 });
  assert.equal(p.xp, 0);
  p.questHistory.explore = 44;
  migrateQuests(p);
  assert.equal(p.questHistory.explore, 44);
});
test("specialists appear after town milestones and known contacts stay discoverable", () => {
  const p = world().players[0];
  assert.equal(canMeet(p, "farm"), false);
  p.questHistory.patrol = 1;
  assert.equal(canMeet(p, "farm"), true);
  for (const kind of ["forge", "market", "tower"])
    assert.equal(canMeet(p, kind), false);
  p.recruits.push("farm");
  p.workers = 2;
  ensureResidents(p);
  assert.equal(canMeet(p, "forge"), true);
  assert.equal(canMeet(p, "market"), true);
  p.wallHP = 80;
  assert.equal(canMeet(p, "tower"), true);
  p.wallHP = 0;
  p.discoveries.push("Deepwood.meettower");
  assert.equal(canMeet(p, "tower"), true);
});
test("quest targets exclude personal drops belonging to another player", () => {
  const w = world(),
    p = w.players[0];
  withTools(p);
  const hidden: Drop = {
    zone: p.zone,
    kind: "wood",
    source: "tree",
    x: p.x,
    y: p.y,
    id: 100,
    amount: 1,
    owner: 1,
  };
  w.drops.push(hidden);
  assert.ok(!questTargets(w, p, ["wood"]).has(hidden));
  hidden.owner = p.id;
  assert.equal(questTargets(w, p, ["wood"]).get(hidden), "Pick up wood");
});

test("a level-locked axe in the pack never replaces the starter crafting objective", () => {
  const p = world().players[0];
  const axe = rollGear(p, 10, "rare", "chest", { id: "axe" });
  p.bag.push({
    id: "axe",
    amount: 1,
    gear: axe,
    tool: { hp: 100, reinforced: false },
  });
  assert.equal(objective(p, 0).title, "Gather your bearings");
  p.wood = p.axeHead = p.plantCord = 1;
  assert.equal(objective(p, 0).title, "Craft your axe");
  p.bag.push({ id: "axe", amount: 1, tool: { hp: 100, reinforced: false } });
  assert.equal(objective(p, 0).title, "Equip your axe");
});
