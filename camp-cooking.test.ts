import test from "node:test";
import assert from "node:assert/strict";
import { command, tick, type World } from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import {
  campReason,
  hasHuntingKnife,
  wearHuntingKnife,
} from "./camp-cooking.ts";
import { capacity, roomFor } from "./inventory.ts";

function step(w: World, n: number) {
  while (n-- > 0) tick(w);
}
function fixture() {
  const run = preset("build");
  const w = run.world,
    p = w.players[0];
  p.rawMeat = 2;
  command(w, p, { op: "placeLight", key: "campfire", x: 0, y: 65 });
  const lamp = p.lighting.fixtures.find((f) => f.kind === "campfire")!;
  assert.ok(lamp?.fuel);
  return { run, w, p, lamp };
}
test("campfire roasting requires fuel and proximity, waits on release, and never spends twice", () => {
  const { run, w, p, lamp } = fixture();
  const start = p.food;
  const roast = { op: "campCraft", key: "food" };
  command(w, p, roast);
  step(w, 26);
  assert.equal(p.craft?.elapsed, 26);
  command(w, p, { op: "releaseComponent", key: "food" });
  step(w, 12);
  assert.equal(p.craft?.elapsed, 26);
  command(w, p, { op: "holdComponent", key: "food" });
  lamp.fuel = 0;
  step(w, 5);
  assert.match(p.craft!.paused, /Refuel/);
  lamp.fuel = 100;
  p.x = 440;
  step(w, 12);
  assert.equal(p.craft?.elapsed, 26);
  assert.equal(p.rawMeat, 2);
  p.x = 0;
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  step(saved, 10);
  assert.equal(q.craft?.elapsed, 26);
  command(saved, q, { op: "holdComponent", key: "food" });
  step(saved, 53);
  assert.equal(q.rawMeat, 2);
  step(saved, 10);
  assert.equal(q.craft, null);
  assert.deepEqual([q.food, q.rawMeat], [start + 2, 1]);
});
test("knife durability remains in the pack through saves, depletes once per use and cannot underflow", () => {
  const { run, w, p } = fixture();
  Object.assign(p, { wood: 1, flintStone: 1, fiber: 1 });
  command(w, p, { op: "campCraft", key: "huntingKnife" });
  step(w, 59);
  assert.equal(hasHuntingKnife(p), false);
  step(w, 1);
  assert.equal(p.huntingKnife, 20);
  assert.equal(p.flintStone + p.fiber + p.wood, 0);
  assert.equal(hasHuntingKnife(p), true);
  wearHuntingKnife(p);
  const q = decodeRun(encodeRun(run)).world.players[0];
  assert.equal(q.huntingKnife, 19);
  for (let i = 0; i < 20; i++) wearHuntingKnife(q);
  assert.equal(q.huntingKnife, 0);
  assert.equal(hasHuntingKnife(q), false);
});
test("roasting rechecks output space and allows the last ingredient to free a slot", () => {
  const { w, p } = fixture();
  p.bag = Array.from({ length: capacity(p) }, () => ({
    id: "wood" as const,
    amount: 20,
  }));
  p.bag[0] = { id: "rawMeat", amount: 2 };
  assert.equal(roomFor(p, "food"), 0);
  assert.match(campReason(p, "food"), /slot/);
  p.rawMeat = 1;
  command(w, p, { op: "campCraft", key: "food" });
  step(w, 79);
  p.rawMeat = 2;
  step(w, 1);
  assert.equal(p.rawMeat, 2);
  p.rawMeat = 1;
  step(w, 1);
  assert.equal(p.food, 2);
  assert.equal(p.rawMeat, 0);
  assert.equal(p.bag.length, capacity(p));
});

test("pre-fieldcraft checkpoints keep the original pack, storage and pending supplies", () => {
  for (const id of ["fresh", "town", "build"] as const) {
    const run = preset(id);
    const old = JSON.parse(encodeRun(run));
    for (const p of old.world.players) {
      delete p.activeCarcass;
      for (const item of ["rawMeat","huntingKnife","treeResin"]) {
        delete p[item];
        delete p.storage[item];
        delete p.pending[item];
      }
    }
    const saved = decodeRun(JSON.stringify(old));
    const p = saved.world.players[0], original = run.world.players[0];
    assert.deepEqual(p.bag, JSON.parse(JSON.stringify(original.bag)));
    assert.deepEqual([p.rawMeat,p.huntingKnife,p.storage.rawMeat,p.storage.huntingKnife,p.pending.rawMeat,p.pending.huntingKnife],[0,0,0,0,0,0]);
    assert.deepEqual([p.treeResin,p.storage.treeResin,p.pending.treeResin],[0,0,0]);
    assert.equal(p.storage.food,original.storage.food);
    assert.equal(p.activeCarcass,0);
  }
});
