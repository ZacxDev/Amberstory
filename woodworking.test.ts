import test from "node:test";
import assert from "node:assert/strict";
import { command, tick, site, restoreWorld, type World } from "./world.ts";
import { collect } from "./exchange-fixture.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { craftedGear } from "./gear.ts";
import { craftTicks, workerTool } from "./tools.ts";
import { woodworkingBench } from "./woodworking.ts";

function advance(w: World, count: number) {
  for (let i = 0; i < count; i++) tick(w);
}

test("split timber needs a working axe throughout and spends once at the original bench", () => {
  const run = preset("splitting"),
    w = run.world,
    p = w.players[0];
  const bench = woodworkingBench(p)!;
  const initial = p.wood + p.storage.wood;
  p.toolCondition.axe!.hp = p.toolCondition.axe!.parts!.cord.hp = 0;
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(Boolean(p.craft), false);
  p.toolCondition.axe!.hp = p.toolCondition.axe!.parts!.cord.hp = 1;
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  advance(w, 20);
  p.x += 200;
  p.buildings.push({ ...site("bench", p.x, p.y), uid: p.nextSite++ });
  advance(w, 90);
  assert.equal(p.craft?.elapsed, 20);
  assert.equal(p.wood + p.storage.wood, initial);
  p.x -= 200;
  bench.finished = Array.from({ length: 6 }, () => ({
    id: "binding",
    amount: 1,
  }));
  advance(w, 90);
  assert.equal(p.craft?.elapsed, 20);
  assert.equal(p.toolCondition.axe!.hp, 1);
  bench.finished[3] = null;
  advance(w, craftTicks - 20);
  assert.equal(p.toolCondition.axe!.hp, 0);
  assert.equal(p.wood + p.storage.wood, initial - 4);
  assert.equal(p.plank, 0);
  assert.deepEqual(bench.finished[3], { id: "plank", amount: 2 });
  assert.ok("firstPlanks" in p.questHistory);
  const saved = decodeRun(encodeRun(run)).world;
  collect(saved, "plank");
  assert.equal(saved.players[0].plank, 2);
});

test("copper axes split the same batch twice as quickly", () => {
  const w = preset("splitting").world,
    p = w.players[0];
  p.wornGear.axe = craftedGear(p, "axe", "copper");
  p.toolCondition.axe = {hp:100,reinforced:false};
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  advance(w, craftTicks / 2 - 1);
  assert.equal(p.craft?.elapsed, craftTicks - 2);
  advance(w, 1);
  collect(w, "plank");
  assert.equal(p.plank, 2);
});

test("installing a bronze saw requires bronze knowledge, working hammer and local stock once per bench", () => {
  const run = preset("bronze-saw"),
    w = run.world,
    p = w.players[0];
  const bench = woodworkingBench(p)!;
  const other = { ...site("bench", p.x + 20, p.y), uid: p.nextSite++ };
  p.buildings.unshift(other);
  const install = () => command(w, p, { op: "installSaw" });
  const stock = () => [p.wood + p.storage.wood, p.bronze + p.storage.bronze];
  const [wood, bronze] = stock();
  delete p.questHistory.firstBronze;
  install();
  p.questHistory.firstBronze = w.t;
  p.toolCondition.hammer!.hp = p.toolCondition.hammer!.parts!.cord.hp = 0;
  install();
  p.toolCondition.hammer!.hp = p.toolCondition.hammer!.parts!.cord.hp = 2;
  assert.deepEqual(stock(), [wood, bronze]);
  assert.equal(workerTool("plank", p), "axe");
  install();
  install();
  assert.deepEqual(stock(), [wood - 1, bronze - 2]);
  assert.equal(p.toolCondition.hammer!.hp, 1);
  assert.equal(bench.bronzeSaw, true);
  assert.equal(woodworkingBench(p), bench);
  assert.equal(workerTool("plank", p), undefined);
  assert.ok("bronzeSaw" in p.questHistory);
  p.toolCondition.axe!.hp = p.toolCondition.axe!.parts!.cord.hp = 0;
  p.activeWorkshop = other.uid;
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(p.craft, null);
  p.activeWorkshop = bench.uid!;
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  advance(w, craftTicks);
  assert.deepEqual(stock(), [wood - 5, bronze - 2]);
  assert.equal(p.toolCondition.axe!.hp, 0);
  const saved = decodeRun(encodeRun(run)).world;
  assert.equal(woodworkingBench(saved.players[0])?.bronzeSaw, true);
  collect(saved, "plank");
  assert.equal(saved.players[0].plank, 4);
  assert.equal(
    woodworkingBench(restoreWorld(structuredClone(w)).players[0])?.bronzeSaw,
    true,
  );
});
