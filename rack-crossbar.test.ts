import test from "node:test";
import assert from "node:assert/strict";
import { command, site, world } from "./world.ts";
import {
  tanTicks,
  dryTicks,
  returnBatch,
  tendRack,
  validRack,
} from "./tanning.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
function fixture() {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0],
    rack = p.buildings.find((b) => b.kind === "rack")!;
  p.x = rack.x;
  p.y = rack.y;
  command(w, p, { op: "go", key: "rack", x: p.x, y: p.y });
  const action = (key: string, x = 0, y = 0) =>
    command(w, p, { op: "tan", key, i: rack.uid, x, y });
  p.plank = 2;
  p.plantCord = 2;
  p.hide = 2;
  p.rawSinew = 1;
  const slot = (id: string) => p.bag.findIndex((s) => s?.id === id);
  return { run, p, w, rack, action, slot };
}
test("the transferable crossbar is consumed by one specific rack and may only be dismantled when empty", () => {
  const { run, w, p, rack, action, slot } = fixture();
  action("load", slot("hide"), 1);
  assert.equal(p.hide, 2);
  action("craftCrossbar");
  assert.deepEqual([p.rackCrossbar, p.plank, p.plantCord], [1, 0, 0]);
  p.x += 250;
  action("installCrossbar");
  assert.equal(p.rackCrossbar, 1);
  p.x -= 250;
  action("installCrossbar");
  assert.equal(p.rackCrossbar, 0);
  assert.ok(rack.crossbar);
  action("dry", slot("rawSinew"), 1);
  action("load", slot("hide"));
  assert.equal(rack.batch?.ready, w.t + tanTicks);
  assert.equal(rack.secondBatch?.ready, w.t + dryTicks);
  action("removeCrossbar");
  assert.ok(rack.crossbar);
  const copy = decodeRun(encodeRun(run)).world;
  assert.deepEqual(
    copy.players[0].buildings.find((b) => b.uid === rack.uid)?.secondBatch,
    rack.secondBatch,
  );
  const leather = p.leather;
  w.t += tanTicks;
  action("collect");
  assert.equal(p.leather, leather + 1);
  action("removeCrossbar");
  assert.ok(rack.crossbar);
  w.t += dryTicks;
  const sinew = p.driedSinew;
  action("collect", 0, 1);
  assert.equal(p.driedSinew, sinew + 1);
  const plank = p.storage.plank + p.pending.plank;
  const cord = p.storage.plantCord + p.pending.plantCord;
  action("removeCrossbar");
  action("removeCrossbar");
  assert.equal(rack.crossbar, undefined);
  assert.equal(p.rackCrossbar, 0);
  assert.equal(p.storage.plank + p.pending.plank, plank + 1);
  assert.equal(p.storage.plantCord + p.pending.plantCord, cord + 1);
});
test("one tanner can fill both rails independently and a destroyed rack returns both batches", () => {
  const w = world(5174),
    p = w.players[0],
    rack = { ...site("rack", 0, 40), uid: 1, crossbar: true as const };
  p.buildings.push(rack);
  p.storage.hide = 2;
  tendRack(w, p, rack);
  w.t++;
  tendRack(w, p, rack);
  assert.ok(rack.batch?.worker && rack.secondBatch?.worker);
  assert.equal(p.storage.hide, 0);
  returnBatch(p, rack, rack.batch.ready);
  assert.equal(p.storage.leather, 1);
  assert.equal(p.storage.hide, 1);
  assert.equal(rack.batch, undefined);
  assert.equal(rack.secondBatch, undefined);
});
test("legacy racks retain one slot and forged second batches fail validation", () => {
  const { run, rack } = fixture();
  assert.equal(validRack(rack), true);
  rack.secondBatch = { ready: 200, worker: false };
  assert.equal(validRack(rack), false);
  assert.throws(() => decodeRun(encodeRun(run)), /Invalid rack batch/);
});
