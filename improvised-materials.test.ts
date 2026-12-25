import assert from "node:assert/strict";
import test from "node:test";
import { available, deposit, spend } from "./inventory.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";

test("sticks and pebbles work as basic materials without duplicating physical stacks", () => {
  const run = preset("fresh");
  const p = run.world.players[0];
  p.wood = 1;
  p.stone = 1;
  p.branch = 3;
  p.pebble = 4;
  assert.equal(p.wood, 4);
  assert.equal(p.stone, 5);
  assert.equal(spend(p, { wood: 2, branch: 3 }), false);
  assert.equal(p.wood, 4);
  assert.equal(spend(p, { wood: 1, stone: 2 }), true);
  assert.equal(p.branch, 3);
  assert.equal(p.pebble, 3);
  const loaded = decodeRun(encodeRun(run)).world.players[0];
  assert.equal(loaded.wood, 3);
  assert.equal(loaded.stone, 3);
  assert.equal(loaded.branch, 3);
  assert.equal(loaded.pebble, 3);
  assert.equal(spend(loaded, { stone: 2, pebble: 1 }), true);
  assert.equal(loaded.stone, 0);
  assert.equal(loaded.pebble, 0);
});

test("deposit preserves loose materials in storage and pays a wood recipe once", () => {
  const p = preset("town").world.players[0];
  p.wood = 0;
  p.storage.wood = 0;
  p.storage.branch = 0;
  p.branch = 2;
  p.wood += 1;
  deposit(p, "wood");
  assert.equal(p.storage.wood, 1);
  assert.equal(p.branch, 2);
  deposit(p, "branch");
  assert.equal(p.storage.branch, 2);
  assert.equal(p.wood, 0);
  assert.equal(available(p, "wood"), 3);
  assert.equal(spend(p, { wood: 2 }), true);
  assert.equal(p.storage.wood, 0);
  assert.equal(p.storage.branch, 1);
});
