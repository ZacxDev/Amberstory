import assert from "node:assert/strict";
import test from "node:test";
import { command, tick, type World } from "./world.ts";
import { setPriorities } from "./residents.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { stationSite } from "./stations.ts";
import { collect } from "./exchange-fixture.ts";
import { atStation } from "./craft-site.ts";

function advance(w: World, n: number) {
  while (n-- > 0) tick(w);
}
function start() {
  const run = preset("batch-handoff"),
    w = run.world,
    p = w.players[0],
    b = stationSite(p)!;
  command(w, p, { op: "craftPart", key: "binding", x: 5 });
  command(w, p, { op: "craftHeld", i: 1 });
  advance(w, 29);
  command(w, p, { op: "pauseCraft" });
  assert.equal(p.craft!.elapsed, 29);
  return { run, w, p, b };
}
test("a handoff moves a partial batch once, preserving station and town spending across reload", () => {
  const { w, p, b, run } = start();
  const initial = [p.fiber, p.binding];
  advance(w, 60);
  assert.ok(!b.industry?.queue.length);
  assert.equal(p.craft!.elapsed, 29);
  command(w, p, { op: "handoffCraft" });
  p.x -= 150;
  advance(w, 1);
  assert.ok(!atStation(p, b));
  assert.equal(p.craft, null);
  const queue = () => b.industry?.queue[0];
  assert.equal(queue()?.elapsed, 29);
  assert.equal(queue()?.count, 5);
  const saved = decodeRun(encodeRun(run)).world;
  advance(saved, 650);
  const q = saved.players[0],
    bench = q.buildings.find((a) => a.uid === b.uid)!;
  assert.deepEqual([q.fiber, q.binding], initial);
  assert.equal(q.storage.binding, 5);
  assert.equal(q.storage.fiber, 10);
  assert.equal(bench.industry!.queue.length, 0);
  assert.equal(bench.workXP, 20);
  assert.equal(q.projects.length, 0);
});
test("unassigned jobs pause, higher priorities win, and taking back work never makes a duplicate", () => {
  const { w, p, b } = start(),
    r = p.residents[0];
  command(w, p, { op: "job", key: "food", i: r.id });
  p.x -= 180;
  advance(w, 30);
  assert.equal(p.craft!.elapsed, 29);
  setPriorities(p, r.id, ["food", "craft"]);
  p.x += 180;
  command(w, p, { op: "handoffCraft" });
  p.x -= 180;
  advance(w, 10);
  assert.equal(r.job, "food");
  const order = b.industry!.queue[0];
  assert.equal(order.elapsed, 29);
  p.x = b.x;
  p.y = b.y + 31;
  command(w, p, { op: "industryTake", key: "binding", i: 0, y: b.uid });
  assert.equal(b.industry!.queue.length, 0);
  assert.equal(p.craft!.elapsed, 29);
  command(w, p, { op: "craftHeld", i: 1 });
  advance(w, 51);
  assert.equal(p.craft!.batches, 4);
  command(w, p, { op: "cancelCraft" });
  collect(w, "binding");
  assert.equal(p.binding, 7);
  assert.equal(b.workXP, 4);
  assert.equal(p.storage.binding, 0);
});
test("a long manual batch pauses when the tray fills and can be cancelled without spending the remainder", () => {
  const run = preset("batch-handoff"),
    w = run.world,
    p = w.players[0],
    b = stationSite(p)!;
  command(w, p, { op: "craftPart", key: "binding", x: 10 });
  command(w, p, { op: "craftHeld", i: 1 });
  advance(w, 680);
  assert.equal(b.finished!.filter(Boolean).length, 6);
  assert.equal(p.craft!.batches, 4);
  assert.equal(p.storage.fiber + p.fiber, 14);
  assert.equal(b.workXP, 24);
  command(w, p, { op: "cancelCraft" });
  assert.equal(p.storage.fiber + p.fiber, 14);
});
test("ordinary campaign ticks, raising workshop level and a reload never initiate tier construction", () => {
  const { run, w, p, b } = start();
  b.workXP = 99;
  command(w, p, { op: "pauseCraft" });
  advance(w, 60);
  assert.ok(b.workXP > 100);
  assert.equal(b.level, 1);
  const copy = decodeRun(encodeRun(run)).world;
  advance(copy, 2450);
  assert.ok(!copy.players[0].projects.some((j) => j.upgrade));
  assert.equal(
    copy.players[0].buildings.find((a) => a.uid === b.uid)!.level,
    1,
  );
});

test("a queued weapon passes to Crafting after departure, retaining the completed work and tool cost", async () => {
  const { grantWorkerTool } = await import("./armory.ts");
  const { syncStorage } = await import("./storage.ts");
  const { world: w } = preset("smelting"),
    p = w.players[0],
    r = p.residents[0],
    b = p.buildings.find((b) => b.kind === "haft")!;
  Object.assign(p, { x: b.x, y: b.y + 52, activeWorkshop: b.uid });
  Object.assign(p.storage, { binding: 2, stone: 6, wood: 6,stoneEdge:2 });
  grantWorkerTool(p, "hammer");
  syncStorage(p);
  setPriorities(p, r.id, ["craft", "food"]);
  command(w, p, { op: "industryQueue", i: 2, key: "stoneAxe", y: b.uid });
  command(w, p, { op: "craftHeld", i: 1 });
  advance(w, 27);
  command(w, p, { op: "pauseCraft" });
  const order = b.industry!.queue[0];
  assert.equal(order.delegate, false);
  assert.equal(order.elapsed, 27);
  command(w, p, {
    op: "industryDelegate",
    i: 0,
    key: "stoneAxe",
    x: 1,
    y: b.uid,
  });
  p.x -= 200;
  advance(w, 1);
  assert.ok(order.delegate);
  assert.equal(order.elapsed, 27);
  // Both batches require a trip to the two physical supply bins.
  advance(w, 650);
  assert.equal(b.industry!.queue.length, 0);
  assert.equal(
    p.gearChest.filter((s) => s.id === "axe" && s.gear?.material === "stone")
      .length,
    2,
  );
  assert.equal(p.gearChest.find((s) => s.id === "hammer")?.tool?.hp, 148);
});

test("a crafter uses a real axe until the local bench has a saw", async () => {
  const { grantWorkerTool } = await import("./armory.ts");
  for (const fitted of [false, true]) {
    const run = preset("batch-handoff"),
      w = run.world,
      p = w.players[0],
      b = stationSite(p)!;
    b.bronzeSaw = fitted;
    p.storage.wood = 12;
    command(w, p, { op: "saw", x: 2 });
    command(w, p, { op: "handoffCraft" });
    p.x -= 150;
    advance(w, 320);
    if (!fitted) {
      assert.equal(p.storage.plank, 0);
      grantWorkerTool(p, "axe");
      advance(w, 30);
      assert.doesNotThrow(() => decodeRun(encodeRun(run)));
      advance(w, 360);
      assert.equal(p.gearChest.find((s) => s.id === "axe")?.tool?.hp, 98);
    }
    assert.equal(p.storage.wood, 4);
    assert.equal(p.storage.plank, fitted ? 8 : 4);
  }
});
