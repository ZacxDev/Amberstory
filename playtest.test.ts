import test from "node:test";
import { continueHarvest } from "./tool-fixture.ts";
import assert from "node:assert/strict";
import { command, tick, world } from "./world.ts";
import { objective } from "./journal.ts";
import { readFileSync } from "node:fs";
import { drain } from "./feedback.ts";
import { gearReason } from "./gear.ts";
import { spawnTestChest, openTreasure } from "./treasure.ts";
import { gearStation, stationSite } from "./stations.ts";
import { tickIndustry, industryRecipes } from "./industry.ts";
import { invitation, visitor } from "./recruitment.ts";
import {
  encodeRun,
  scenarioGroups,
  exercise,
  decodeRun,
  milestones,
  preset,
  scenarios,
  type Scenario,
} from "./playtest.ts";

test("all playtest presets restart reproducibly and round-trip without campaign migration", () => {
  // Assert the HUD the player sees. Sandbox guides may take precedence over
  // the story. A cart fixture must never ask the player to build a farm.
  const goals: Partial<Record<Scenario, string>> = {
    splitting: "First planks",
    "bronze-saw": "A bronze saw",
    sawmill: "Saw planks",
    "copper-bank": "A glint of copper",
    alloying: "Pale seams",
    smelting: "First pour",
    bronzework: "Stronger together",
    forge: "An upgrade with Ember",
    jeweler: "Set your first gem",
    depleted: "Give Fern a job",
    reeds: "Gather basket materials",
    weaving: "Weave a gathering basket",
    storehouse: "Build a storehouse",
    forage: "Give Fern a job",
    reed: "Welcome Reed",
    archery: "String your bow",
    breach: "Defend your town",
    military: "Defend your town",
    explore: "Explore the Maplewilds",
    "quest-reward": "Welcome Fern",
    combo: "Chop your first tree",
    "before-fern": "Finish the hide tent",
    recruitment: "Welcome Fern",
    fresh: "Gather your bearings",
    riverbank: "Gather your bearings",
    "flint-trail": "Gather your bearings",
    craft: "Craft your axe",
    "flint-axe": "Knap a flake",
    "spear-resin": "Gather for your spear",
    build: "Build a tanning rack",
  };
  for (const key of Object.keys(scenarios) as Scenario[]) {
    const run = preset(key);
    const w = run.world;
    const displayed = exercise(run) ?? objective(w.players[0], w.t, w.drops, w);
    assert.equal(displayed.title, goals[key] ?? scenarios[key][0], key);
    assert.ok(displayed.tip, key);
    if (key === "large") assert.equal(w.players[0].residents.length, 200);
    assert.equal(JSON.stringify(run), JSON.stringify(preset(key)));
    for (let i = 0; i < 15; i++) tick(w);
    const saved = encodeRun(run),
      restored = decodeRun(saved);
    assert.equal(encodeRun(restored), saved);
    tick(w);
    tick(restored.world);
    assert.equal(JSON.stringify(restored), JSON.stringify(run));
  }
});
test("Before Fern needs one blow and 80 ticks, then a spare bedroll and a real food gift", () => {
  const run = preset("before-fern"),
    w = run.world,
    p = w.players[0];
  assert.equal(milestones(w)["Last tent strike"], true);
  assert.equal(p.arrival, 0);
  assert.equal(p.food + p.storage.food, 0);
  const hp = p.toolCondition.hammer!.hp;
  command(w, p, { op: "use" });
  assert.equal(p.toolCondition.hammer!.hp, hp - 1);
  assert.equal(p.projects.length, 0);
  assert.ok(milestones(w)["Tent complete"]);
  for (let i = 0; i < 79; i++) tick(w);
  assert.equal(visitor(p, w.t), undefined);
  tick(w);
  assert.ok(milestones(w)["Fern at the gate"]);
  assert.equal(objective(p, w.t).reward, "bedroll");
  assert.deepEqual(objective(p, w.t).gather, ["wood", "fiber"]);
  p.food = 3;
  Object.assign(p, { x: 340, y: 180 });
  command(w, p, { op: "welcome" });
  assert.equal(p.food, 3);
  assert.equal(p.workers, 0);
});
test("playtest drops resume from the stored random state, independently of audio randomness", (t) => {
  const run = preset("build"),
    w = run.world,
    p = w.players[0];
  const n = w.nodes.find((n) => n.zone === p.name && n.kind === "rock")!;
  Object.assign(p, { x: n.x, y: n.y });
  command(w, p, { op: "go", key: n.kind, x: n.x, y: n.y });
  t.mock.method(Math, "random", () => {
    throw Error("unseeded roll");
  });
  for (let i = 0; i < 14; i++) {
    continueHarvest(w, p);
    tick(w);
  }
  assert.notEqual(w.seed, 5174);
  const restored = decodeRun(JSON.stringify(run));
  for (let i = 0; i < 120; i++) {
    continueHarvest(w, p);
    continueHarvest(restored.world, restored.world.players[0]);
    tick(w);
    tick(restored.world);
  }
  assert.deepEqual(w.drops, restored.world.drops);
  assert.equal(w.seed, restored.world.seed);
  assert.ok(w.drops.length);
});
test("reject campaigns, invalid versions, forged inventory and malformed playtest files", () => {
  assert.throws(() => decodeRun(JSON.stringify(world())));
  const run = preset("craft");
  assert.throws(() => decodeRun(JSON.stringify({ ...run, version: 0 })));
  assert.throws(() =>
    decodeRun(JSON.stringify({ ...run, scenario: "unknown" })),
  );
  const copy = JSON.parse(JSON.stringify(run));
  copy.world.players[0].wood = 900;
  assert.throws(() => decodeRun(JSON.stringify(copy)));
  run.world.players[0].notice = "Needs bench & wood";
  assert.equal(
    decodeRun(encodeRun(run)).world.players[0].notice,
    "Needs bench & wood",
  );
  run.world.players[0].notice = "<b>test</b>";
  assert.throws(() => decodeRun(JSON.stringify(run)));
});

test("all presets are manual and old checkpoint policies cannot reassign the saved roster", () => {
  for (const scenario of Object.keys(scenarios) as Scenario[]) {
    const p = preset(scenario).world.players[0];
    assert.equal(p.policy, "manual");
    assert.deepEqual(p.jobTargets, {});
  }
  const raw = JSON.parse(encodeRun(preset("town")));
  const old = raw.world.players[0];
  old.policy = "balanced";
  old.jobTargets = { food: 4 };
  const savedJobs = old.residents.map((r: { job: string }) => r.job);
  const loaded = decodeRun(JSON.stringify(raw));
  const p = loaded.world.players[0];
  assert.equal(p.policy, "manual");
  assert.deepEqual(p.jobTargets, {});
  for (let i = 0; i < 110; i++) tick(loaded.world);
  assert.deepEqual(
    p.residents.map((r) => r.job),
    savedJobs,
  );
});

test("the grouped F8 catalog lists each preset once and every link is documented", () => {
  assert.deepEqual(
    Object.values(scenarioGroups).flat().sort(),
    Object.keys(scenarios).sort(),
  );
  const section = readFileSync("DESIGN.md", "utf8")
    .split("## Playtest mode")[1]
    .split("In an active playtest")[0];
  const documented = [...section.matchAll(/`([a-z0-9-]+)`/g)].map((m) => m[1]);
  assert.deepEqual(documented.sort(), Object.keys(scenarios).sort());
});
test("equipment fixtures start with the intended station, usable gear and actual parts", () => {
  for (const [key, station, op, x] of [
    ["gear", "bench", "repairGear", 0],
    ["forge", "forge", "upgradeGear", 0],
    ["jeweler", "jeweler", "socketGear", 3],
  ] as const) {
    const run = preset(key),
      p = run.world.players[0];
    assert.equal(gearStation(p), station);
    const g = p.bag[0]!.gear!;
    const action = { op, i: 0, key: g.uid, x };
    assert.equal(gearReason(p, action), "");
    const site=stationSite(p)!;
    command(run.world,p,{op:"putWork",i:0,key:g.uid,x:site.uid});
    command(run.world, p, {...action,i:-2});
    command(run.world,p,{op:"takeWork",key:g.uid,x:site.uid});
    if (key === "gear") assert.equal(p.bag[0]?.tool?.hp, 80);
    if (key === "forge") assert.equal(g.upgrade, 1);
    if (key === "jeweler") assert.equal(g.sockets[0], "amber");
    decodeRun(encodeRun(run));
  }
  for (const key of [
    "town",
    "large",
    "cart",
    "supply",
    "military",
    "raid",
    "storage",
    "forge",
    "sets",
    "gear",
  ] as const) {
    const p = preset(key).world.players[0];
    assert.ok("patrol" in p.questHistory && "salvage" in p.questHistory, key);
  }
});
test("the parry demonstration is paused until the first tick and repeats on reload", () => {
  const initial = preset("parry");
  for (const run of [initial, decodeRun(encodeRun(initial))]) {
    assert.ok(run.paused);
    assert.equal(exercise(run)?.title, "Spear parry");
    tick(run.world);
    assert.ok(drain(run.world).some((e) => e.type === "parry"));
    assert.equal(run.world.players[0].hp, 100);
  }
});
test("Ivy can start fletching immediately and a loaded chest has one owner", () => {
  const w = preset("fletcher").world,
    p = w.players[0];
  const i = p.tutorial.fletcherId;
  assert.equal(p.residents.find((r) => r.id === i)?.name, "Ivy");
  command(w, p, { op: "job", key: "fletcher", i });
  tick(w);
  assert.equal(milestones(w)["Fletcher trained"], true);
  const loaded = preset("loaded-cart");
  const restored = decodeRun(encodeRun(loaded)).world;
  assert.equal(restored.players[0].cart.cargo?.key, "cache-trail");
  assert.ok(!restored.chests.some((c) => c.key === "cache-trail"));
  assert.equal(milestones(restored)["Chest loaded"], true);
});
test("F8 spawns persistent slotted treasure and never overwrites an existing find", () => {
  const run = preset("loot"),
    w = run.world,
    p = w.players[0];
  spawnTestChest(w);
  const chest = w.chests.find((c) => c.key === "cache-test")!;
  assert.equal(chest.slots.length, 12);
  openTreasure(w, p, chest.key);
  assert.equal(p.openChest, chest.key);
  assert.equal(w.drops.length, 0);
  command(w, p, { op: "takeLoot", key: chest.key, i: 2 });
  const copy = decodeRun(encodeRun(run));
  spawnTestChest(copy.world);
  assert.deepEqual(copy.world.chests, w.chests);
  assert.equal(copy.world.players[0].skills.looting, 10);
  const campaign = world();
  const before = structuredClone(campaign.chests);
  spawnTestChest(campaign);
  assert.deepEqual(campaign.chests, before);
});

test("workshop presets resume in-progress cutting, accept partial tray pickups and reject invented stations", () => {
  for (const id of ["splitting", "bronze-saw", "sawmill"] as const) {
    const run = preset(id),
      w = run.world,
      p = w.players[0];
    const bench = p.buildings.find((b) => b.kind === "bench")!;
    if (id === "bronze-saw") {
      command(w, p, { op: "installSaw" });
      assert.equal(milestones(w)["Bronze saw"], true);
      tick(w);
    }
    const count = id === "splitting" ? 2 : 4;
    assert.equal(!!bench.bronzeSaw, count === 4);
    command(w, p, { op: "saw" });
    command(w, p, { op: "craftHeld", i: 1 });
    tick(w);
    assert.equal(p.craft?.id, "plank");
    const forged = JSON.parse(encodeRun(run));
    forged.world.players[0].craft.station = 12345;
    assert.throws(() => decodeRun(JSON.stringify(forged)));
    const resumed = decodeRun(encodeRun(run));
  command(resumed.world, resumed.world.players[0], { op: "craftHeld", i: 1 });
    for (let i = 0; i < 90; i++) tick(resumed.world);
    assert.ok(milestones(resumed.world)["First planks"]);
    assert.equal(exercise(resumed)?.title, "Collect your planks");
    const b = resumed.world.players[0].buildings.find(
      (s) => s.uid === bench.uid,
    )!;
    const output = b.finished!.find((s) => s?.id === "plank")!;
    assert.equal(output.amount, count);
    output.amount--;
    decodeRun(encodeRun(resumed));
    output.amount = count + 1;
    assert.throws(() => decodeRun(encodeRun(resumed)));
    b.bronzeSaw = 1 as unknown as boolean;
    output.amount = 1;
    assert.throws(() => decodeRun(encodeRun(resumed)));
  }
});

test("wagon playtest tracks wheel assembly, pickup and loaded chest independently of farm quests", () => {
  const run = preset("cart"),
    w = run.world,
    p = w.players[0];
  assert.match(exercise(run)!.tip, /Make two wheels/);
  command(w, p, { op: "craftWheel" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 85; i++) tick(w);
  assert.match(exercise(run)!.tip, /Collect the finished wheels/);
  const loaded = preset("loaded-cart");
  assert.match(exercise(loaded)!.tip, /back to your clearing/);
  loaded.world.players[0].zone = loaded.world.players[0].name;
  assert.match(exercise(loaded)!.tip, /Place the chest/);
});

test("ore bank provides a working pickaxe, an available vein and Flint’s complete invitation", () => {
  const run = preset("copper-bank"),
    w = run.world,
    p = w.players[0];
  const vein = w.nodes.find((n) => n.kind === "copperOre" && n.x === -414)!;
  assert.equal(vein.zone, p.zone);
  command(w, p, { op: "go", key: vein.kind, x: vein.x, y: vein.y });
  for (let i = 0; i < 60 && !vein.hits; i++) tick(w);
  assert.ok(vein.hits);
  assert.equal(invitation(p, w.t, "flint").reason, "");
});

test("furnace presets can start the advertised order and retain their workshop milestones", () => {
  for (const [id, key, label] of [
    ["smelting", "copper", "First copper"],
    ["alloying", "tin", "First tin"],
    ["bronzework", "bronze", "First bronze"],
  ] as const) {
    const run = preset(id),
      w = run.world,
      p = w.players[0];
    const b = p.buildings.find((b) => b.kind === "furnace")!;
    const y = b.uid,
      delegate = key === "bronze";
    assert.equal(milestones(w)[label], false);
    command(w, p, { op: "industryAuto", key: "charcoal", x: 1, y });
    command(w, p, { op: "industryQueue", key, x: Number(delegate), y });
    command(w, p, { op: "craftHeld", i: 1 });
    // Let Flint actually reach the furnace, then fast-forward the passive bake.
    for (let i = 0; i < 180 && !b.industry?.queue[0]?.elapsed; i++) tick(w);
    assert.ok(b.industry?.queue[0]?.elapsed);
    for (let i = 0; i < industryRecipes[key].ticks; i++) {
      w.t++;
      tickIndustry(w, p);
    }
    assert.equal(milestones(decodeRun(encodeRun(run)).world)[label], true);
    if (delegate) assert.equal(p.storage.bronze, 10);
    else assert.equal(b.finished?.[0]?.id, key);
  }
});

test("HUD rapid gains award all four pickups once and survive a mid-stream checkpoint", () => {
  const run = preset("xp-stream");
  const take = ({world:w}: typeof run) => command(w, w.players[0], {op:"pickup"});
  take(run);
  const saved = decodeRun(encodeRun(run));
  for (let i = 0; i < 4; i++) take(saved);
  const p = saved.world.players[0];
  assert.equal(saved.world.drops.length, 0);
  assert.deepEqual([p.wood, p.xp, p.skills.logging, p.skills.carrying], [24, 52, 50, 62]);
});
