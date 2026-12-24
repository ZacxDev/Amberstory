import { spend } from "./inventory.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { world, site, restoreWorld } from "./world.ts";
import { ensureResidents, tickResidents } from "./residents.ts";
import {
  tickPlayerNeeds,
  tickResidentNeeds,
  foodForecast,
  trackFood,
  hungerRate,
} from "./needs.ts";

test("each player automatically takes one meal every calendar day, storage before pack only at home", () => {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  p.buildings.push(site("tent", -120, 80));
  p.food = 2;
  p.storage.food = 1;
  for (let i = 0; i < 35999; i++) tickPlayerNeeds(w, p, true);
  assert.deepEqual(
    [p.hunger, p.hungerTicks, p.food, p.storage.food],
    [26, 479, 2, 1],
  );
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  const player = saved.players[0];
  tickPlayerNeeds(saved, player, false);
  assert.equal(player.hungerTicks, 479);
  tickPlayerNeeds(saved, player, true);
  assert.deepEqual(
    [player.hunger, player.hungerTicks, player.food, player.storage.food],
    [100, 0, 2, 0],
  );
  player.hunger = 25;
  tickPlayerNeeds(saved, player, true);
  assert.equal(player.food, 1);
  player.zone = "Deepwood";
  player.storage.food = 4;
  player.hunger = 5;
  tickPlayerNeeds(saved, player, true);
  assert.deepEqual(
    [player.hunger, player.food, player.storage.food],
    [100, 0, 4],
  );
  player.hunger = 25;
  tickPlayerNeeds(saved, player, true);
  assert.equal(player.hunger, 25);
  assert.equal(player.storage.food, 4);
});

test("starvation slows work progressively and cannot kill a resident or player", () => {
  const w = world(),
    p = w.players[0];
  Object.assign(p, { workers: 2, customized: true, food: 1 });
  p.buildings.push(site("house", -190, 0));
  ensureResidents(p);
  const [a, b] = p.residents;
  assert.notEqual(a.hungerTicks, b.hungerTicks);
  a.hunger = 26;
  a.hungerTicks = 479;
  tickResidents(w, p, true);
  assert.deepEqual([a.hunger, b.hunger, p.food], [25, 100, 1]);
  assert.match(p.notice, /needs food/);
  assert.deepEqual(
    [100, 26, 25, 10, 1, 0].map(hungerRate),
    [1, 1, 0.85, 0.7, 0.7, 0.5],
  );
  p.food = 0;
  p.hunger = a.hunger = 0;
  a.hp = p.hp = 2;
  for (let i = 0; i < 99; i++) {
    tickPlayerNeeds(w, p, true);
    tickResidentNeeds(p, a);
  }
  assert.equal(p.hp, 2);
  assert.equal(a.hp, 2);
  for (let i = 0; i < 500; i++) {
    tickPlayerNeeds(w, p, true);
    tickResidentNeeds(p, a);
  }
  assert.equal(a.hp, 1);
  assert.equal(p.hp, 1);
  assert.equal(p.dead, false);
  for (let day = 1; day <= 6; day++) {
    w.t = p.nextMeal;
    tickResidents(w, p, true);
  }
  assert.equal(p.workers, 2);
  assert.equal(a.stress, 0);
  assert.equal(a.need, "");
  p.storage.food = 1;
  w.t++;
  tickResidents(w, p, true);
  assert.equal(a.hunger, 100);
  assert.equal(a.hungerTicks, 0);
  assert.equal(a.hp, 1);
  assert.equal(p.storage.food, 0);
});

test("rolling forecast counts only deliveries, forgets old harvests, and freezes offline", () => {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  p.workers = 1;
  p.buildings.push(site("tent", 0, -110));
  ensureResidents(p);
  const r = p.residents[0];
  Object.assign(r, { x: 0, y: -140, cargo: { kind: "food", amount: 3 } });
  tickPlayerNeeds(w, p, true);
  tickResidents(w, p, true);
  assert.deepEqual(foodForecast(p), {
    daily: 2,
    reserve: 4,
    hungry: 0,
    low: true,
    days: Infinity,
    drain: 0,
    spending: 0,
    production: 15,
    net: 13,
  });
  p.storage.food = 11;
  assert.equal(foodForecast(p).production, 15);
  assert.equal(foodForecast(p).low, false);
  for (let i = 1; i < 36000; i++) tickPlayerNeeds(w, p, true);
  assert.equal(foodForecast(p).production, 3);
  assert.equal(p.foodLog.ticks, 36000);
  tickPlayerNeeds(w, p, false);
  assert.equal(p.foodLog.ticks, 36000);
  tickPlayerNeeds(w, p, true);
  assert.equal(foodForecast(p).production, 0);
  assert.equal(p.foodLog.bins.length, 10);
  trackFood(p, 10);
  assert.ok(foodForecast(p).net > 0);
});

test("net days subtract actual production and exclude other spending and the traveling hero", () => {
  const w = world(),
    p = w.players[0];
  p.workers = 3;
  p.buildings.push(site("house", 0, 0));
  ensureResidents(p);
  p.foodLog.ticks = 36000;
  p.storage.food = 15;
  trackFood(p, 2);
  assert.equal(foodForecast(p).drain, 2);
  assert.equal(foodForecast(p).days, 7.5);
  assert.ok(spend(p, { food: 3 }));
  assert.equal(foodForecast(p).spending, 3);
  assert.equal(foodForecast(p).net, -2);
  assert.equal(foodForecast(p).days, 6);
  p.zone = "Deepwood";
  const trip = foodForecast(p);
  assert.equal(trip.daily, 3);
  assert.equal(trip.days, 12);
  p.zone = p.name + "/house";
  p.hunger = 25;
  tickPlayerNeeds(w, p);
  assert.equal(p.storage.food, 11);
  assert.equal(foodForecast(p).daily, 4);
  assert.equal(foodForecast(p).spending, 3);
});
