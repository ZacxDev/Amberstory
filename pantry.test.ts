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

import { dayTicks } from "./clock.ts";
import { spoil, spoilDrops } from "./pantry.ts";

test("drying and smoking convert one fresh portion each and last exactly seven days", () => {
  const w = preset("build").world,
    p = w.players[0];
  command(w, p, { op: "placeLight", key: "campfire", x: 0, y: 65 });
  p.food = p.storage.food = 0;
  for (const k of ["mushroom", "roast"] as const) {
    labelFood(p, w.t, "pack", k, 2);
    p.food += 2;
  }
  for (const key of ["dried", "smoked"]) command(w, p, { op: "cookMeal", key });
  assert.equal(p.food, 4);
  assert.equal(spoil(p, w.t + 2 * dayTicks - 1), 0);
  assert.equal(spoil(p, w.t + 2 * dayTicks), 1);
  assert.equal(spoil(p, w.t + 7 * dayTicks - 1), 1);
  assert.deepEqual(
    p.pantry.pack.map((b) => b.food),
    ["dried", "smoked"],
  );
  assert.equal(spoil(p, w.t + 7 * dayTicks), 2);
  assert.equal(p.food, 0);
  assert.equal(p.pantry.spoiled, 4);
});
test("only stored portions benefit from the cellar, including across a reload", () => {
  const run = preset("town"),
    w = run.world,
    p = w.players[0];
  p.storage.wood = 15;
  p.storage.stone = 20;
  command(w, p, { op: "cookMeal", key: "cellar" });
  assert.equal(p.pantry.cellar, true);
  command(w, p, { op: "cookMeal", key: "cellar" });
  assert.equal(p.storage.stone, 5);
  p.food = p.storage.food = 0;
  labelFood(p, w.t, "pack", "herb", 2);
  p.food += 2;
  p.food--;
  p.storage.food++;
  for (let i = 0; i < 3 * dayTicks; i++) spoil(p, ++w.t);
  assert.equal(p.food, 0);
  const q = decodeRun(encodeRun(run)).world.players[0];
  assert.equal(q.storage.food, 1);
  for (let i = 0; i < 3 * dayTicks; i++) spoil(q, ++w.t);
  assert.equal(q.storage.food, 0);
  assert.equal(q.pantry.spoiled, 2);
});
test("raw meat and dropped mushrooms keep their original expiry", () => {
  const w = preset("town").world,
    p = w.players[0];
  p.food = 0;
  p.rawMeat = 2;
  labelFood(p, w.t, "pack", "mushroom", 2);
  p.food += 2;
  const i = p.bag.findIndex((s) => s?.id === "food");
  command(w, p, { op: "dropStack", key: "food", i, y: 1 });
  assert.equal(w.drops.at(-1)?.meals?.[0].food, "mushroom");
  w.t += 2 * dayTicks;
  spoilDrops(w);
  spoil(p, w.t);
  assert.equal(
    w.drops.some((d) => d.meals),
    false,
  );
  assert.equal(p.rawMeat + p.food, 0);
});
