import test from "node:test";
import assert from "node:assert/strict";
import {
  capacity,
  nextCarryingLevel,
  visiblePackSlots,
  overflowCount,
  load,
  space,
  roomFor,
} from "./inventory.ts";
import { command, restoreWorld, world } from "./world.ts";
import { encodeRun, decodeRun, preset } from "./playtest.ts";
import { gearStack } from "./treasure.ts";
import { rollGear } from "./gear.ts";

test("Carrying awards only milestone slots and keeps pack and lining bonuses", () => {
  const p = world(37, true).players[0];
  for (const [i, level] of [2, 3, 5, 8, 13, 21, 34, 55].entries()) {
    p.skills.carrying = (level - 1) * 50 - 1;
    assert.equal(nextCarryingLevel(p.skills.carrying), level);
    assert.equal(capacity(p), 24 + i);
    p.skills.carrying++;
    assert.equal(capacity(p), 25 + i);
  }
  p.skills.carrying = 5000;
  assert.equal(nextCarryingLevel(p.skills.carrying), undefined);
  assert.equal(capacity(p), 32);
  p.pack = 1;
  assert.equal(capacity(p), 56);
  p.pack = 2;
  assert.equal(capacity(p), 92);
  p.field.crafted.rucksack = 1;
  assert.equal(capacity(p), 98);
});

test("legacy saves and checkpoints keep excess stacks usable without creating new overflow", () => {
  const run = preset("storage");
  const p = run.world.players[0];
  p.skills.carrying = 600;
  p.bag = Array.from({ length: 30 }, () => ({ id: "wood", amount: 20 }));
  p.bag.push({ id: "stone", amount: 3 });
  const item = gearStack(rollGear(p, 3, "rare", "Test", { id: "mail" }));
  item.gear!.locked = true;
  p.bag.push(item);
  const w = decodeRun(encodeRun(run)).world;
  for (const hero of [
    w.players[0],
    restoreWorld(JSON.parse(JSON.stringify(run.world))).players[0],
  ]) {
    assert.equal(capacity(hero), 29);
    assert.equal(overflowCount(hero), 3);
    assert.equal(visiblePackSlots(hero), 32);
    assert.equal(hero.bag[31]?.gear?.uid, item.gear!.uid);
    assert.ok(hero.bag[31]?.gear?.locked);
    assert.equal(roomFor(hero, "stone"), 0);
  }
  const q = w.players[0];
  command(w, q, { op: "store", key: "wood", i: 0, x: -1 });
  assert.equal(q.bag[0], null);
  assert.equal(space(q), 0);
  command(w, q, { op: "take", key: "wood", i: 0, x: 0 });
  assert.equal(q.bag[0], null);
  command(w, q, { op: "moveStack", key: "mail", i: 31, x: 0 });
  assert.equal(q.bag.at(0)?.gear?.uid, item.gear!.uid);
  assert.equal(visiblePackSlots(q), 31);
  command(w, q, { op: "moveStack", key: "mail", i: 0, x: 31 });
  assert.equal(q.bag[31], null);
  command(w, q, { op: "store", key: "stone", i: 30, x: -1 });
  command(w, q, { op: "store", key: "wood", i: 29, x: -1 });
  assert.equal(load(q), 29);
  assert.equal(overflowCount(q), 0);
  assert.equal(visiblePackSlots(q), capacity(q));
  assert.equal(
    decodeRun(encodeRun({ ...run, world: w })).world.players[0].bag[0]?.gear
      ?.uid,
    item.gear!.uid,
  );
  p.bag[36] = { id: "ore", amount: 1 };
  assert.throws(() => decodeRun(encodeRun(run)));
});
