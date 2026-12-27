import test from "node:test";
import assert from "node:assert/strict";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { command, restoreWorld } from "./world.ts";
import { appetite, labelFood, nourish, syncPantry } from "./pantry.ts";
import { viewFor } from "./world-wire.ts";

test("old food becomes travel rations without changing inventory or storage", () => {
  const run = preset("town"),
    p = run.world.players[0];
  p.food = 4;
  const raw = JSON.parse(encodeRun(run));
  for (const member of raw.world.players) delete member.pantry;
  for (const world of [
    decodeRun(JSON.stringify(raw)).world,
    restoreWorld(JSON.parse(JSON.stringify(raw.world))),
  ]) {
    const q = world.players[0];
    assert.equal(q.food, 4);
    assert.equal(q.storage.food, p.storage.food);
    assert.equal(q.pantry.pack[0].food, "ration");
    assert.equal(q.pantry.shelf[0].count, q.storage.food);
  }
});
test("variety changes fullness and lasting power, and using a meal pays only once", () => {
  const w = preset("fresh").world,
    p = w.players[0];
  p.food = 0;
  p.storage.food = 0;
  labelFood(p, w.t, "pack", "mushroom", 1);
  p.food++;
  p.hunger = 10;
  command(w, p, { op: "meal", key: "mushroom" });
  assert.equal(p.food, 0);
  assert.equal(p.hunger, 75);
  const quick = appetite(p, 4);
  command(w, p, { op: "meal", key: "mushroom" });
  assert.equal(p.hunger, 75);
  nourish(p, "stew");
  assert.ok(appetite(p, 4) < quick);
  command(w, p, { op: "cookMeal", key: "stew" });
  assert.equal(p.food, 0);
  p.field.pouch.honey = 1;
  p.hunger = 5;
  command(w, p, { op: "meal", key: "honey" });
  assert.equal(p.field.pouch.honey, 0);
  assert.equal(p.hunger, 45);
});
test("partial transfers keep the food identity and its original age private", () => {
  const w = preset("town").world,
    p = w.players[0];
  p.food = 0;
  p.storage.food = 0;
  labelFood(p, 3000, "pack", "herb", 4);
  p.food += 4;
  p.food -= 2;
  p.storage.food += 2;
  syncPantry(p);
  assert.deepEqual(p.pantry.pack, p.pantry.shelf);
  assert.equal(p.pantry.shelf[0].born, 3000);
  const remote = viewFor(w, 1).players[0];
  assert.deepEqual(remote.pantry.pack, []);
});
