import test from "node:test";
import assert from "node:assert/strict";
import { calendarDate, dayTicks, seasonAt } from "./clock.ts";
import { cold, heatHomes, season } from "./seasons.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { tick, restoreWorld } from "./world.ts";
import { tickPlayerNeeds } from "./needs.ts";
import { assignWorker } from "./residents.ts";

test("four equal seasons, then spring again without changing elapsed time on migration", () => {
  assert.deepEqual(
    [0, 7, 14, 21, 28].map((n) => seasonAt(n * dayTicks)),
    ["Spring", "Summer", "Autumn", "Winter", "Spring"],
  );
  assert.equal(calendarDate(28 * dayTicks), "Spring 1 · Year 2");
  const old = JSON.parse(encodeRun(preset("town")));
  old.world.t += 23 * dayTicks;
  delete old.world.spring;
  for (const w of [
    restoreWorld(structuredClone(old.world)),
    decodeRun(JSON.stringify(old)).world,
  ]) {
    assert.equal(w.t, old.world.t);
    assert.equal(w.spring, 23 * dayTicks);
    assert.equal(season(w), "Spring");
    w.t += 21 * dayTicks;
    assert.equal(season(restoreWorld(JSON.parse(JSON.stringify(w)))), "Winter");
  }
});

test("a home burns wood once each winter dawn, and a cold resident consumes more", () => {
  const run = preset("town"),
    w = run.world,
    p = w.players[0];
  w.t += 21 * dayTicks;
  p.storage.wood = 0;
  heatHomes(w, p);
  assert.ok(cold(p));
  assert.ok(cold(p, p.residents[0]));
  p.hungerTicks = 0;
  tickPlayerNeeds(w, p);
  const hungry = p.hungerTicks;
  p.storage.wood = 10;
  heatHomes(w, p);
  assert.equal(p.storage.wood, 8);
  assert.ok(!cold(p));
  p.hungerTicks = 0;
  tickPlayerNeeds(w, p);
  assert.equal(hungry, p.hungerTicks * 1.25);
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0];
  heatHomes(copy, q);
  assert.equal(q.storage.wood, 8);
  copy.t += dayTicks;
  heatHomes(copy, q);
  assert.equal(q.storage.wood, 6);
  copy.t += dayTicks * 6;
  heatHomes(copy, q);
  assert.equal(q.storage.wood, 6);
  assert.ok(!cold(q));
});

test("winter limits picked ground and pauses farm work until spring", () => {
  const w = preset("depleted").world,
    p = w.players[0],
    r = p.residents[0];
  assignWorker(p, "food", r.id);
  w.t += 21 * dayTicks;
  for (let i = 0; i < 5000; i++) tick(w);
  assert.equal(r.wildFood?.amount, 1);
  const town = preset("town").world,
    a = town.players[0],
    farmer = a.residents.find((r) => r.job === "farm")!;
  town.t += 21 * dayTicks;
  for (let i = 0; i < 5000; i++) tick(town);
  assert.equal(farmer.harvestedFarm, undefined);
  assert.equal(farmer.status, "Waiting for spring");
  town.t += 7 * dayTicks;
  for (let i = 0; i < 5000; i++) tick(town);
  assert.equal(farmer.harvestedFarm, true);
});
