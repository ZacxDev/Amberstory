import { flintAxe } from "./axe-model.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { command, tick, type World } from "./world.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { stationSite } from "./stations.ts";
import { collect } from "./exchange-fixture.ts";

function step(w: World, n: number) {
  while (n-- > 0) tick(w);
}

function setup() {
  const run = preset("batch-handoff");
  const w = run.world,
    p = w.players[0],
    b = stationSite(p)!;
  p.autoIssue = false;
  const order = (x: number) =>
    command(w, p, { op: "industryQueue", key: "fieldAxe", i: 1, x, y: b.uid });
  return { run, w, p, b, order };
}

test("the bench copies a learned axe into the tray without replacing the equipped tool", () => {
  const { run, w, p, b, order } = setup();
  p.crafted.axe = false;
  order(0);
  order(1);
  assert.ok(!b.industry?.queue.length);
  p.crafted.axe = true;
  const prior = structuredClone(p.toolCondition.axe);
  order(0);
  step(w, 60);
  assert.deepEqual(b.finished?.[0], {
    id: "axe",
    amount: 1,
    tool: flintAxe("plantCord"),
  });
  const restored = decodeRun(encodeRun(run)).world;
  collect(restored, "axe");
  assert.deepEqual(restored.players[0].toolCondition.axe, prior);
});

test("Fern completes a partial bench axe once from town stock after reload", () => {
  const { run, w, p, b, order } = setup();
  const prior = p.gearChest.length;
  const carried = [p.wood, p.axeHead, p.plantCord];
  const cost = [
    p.storage.wood - 1,
    p.storage.axeHead - 1,
    p.storage.plantCord - 1,
  ];
  order(0);
  step(w, 32);
  assert.equal(b.industry!.queue[0].elapsed, 32);
  p.x -= 180;
  step(w, 10);
  assert.equal(b.industry!.queue[0].elapsed, 32);
  assert.equal(b.industry!.queue[0].delegate, false);
  p.x += 180;
  command(w, p, {
    op: "industryDelegate",
    key: "fieldAxe",
    i: 0,
    x: 1,
    y: b.uid,
  });
  p.x -= 180;
  step(w, 1);
  assert.equal(b.industry!.queue[0].delegate, true);
  assert.ok(b.industry!.queue[0].elapsed >= 32);
  const restored = decodeRun(encodeRun(run)).world;
  step(restored, 500);
  const q = restored.players[0];
  assert.deepEqual(
    [q.storage.wood, q.storage.axeHead, q.storage.plantCord],
    cost,
  );
  assert.deepEqual([q.wood, q.axeHead, q.plantCord], carried);
  assert.equal(q.gearChest.length, prior + 1);
  const axe = q.gearChest.at(-1)!;
  assert.equal(axe.id, "axe");
  assert.ok(!axe.gear && "stockUid" in axe && axe.stockUid);
  assert.deepEqual(axe.tool, flintAxe("plantCord"));
  decodeRun(encodeRun({ ...run, world: restored }));
});
