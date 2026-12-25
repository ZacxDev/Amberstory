import assert from "node:assert/strict";
import test from "node:test";
import { world, site, command, restoreWorld } from "./world.ts";
import {
  productionStatus,
  stationActivity,
  craftTicks,
  restockTicks,
  forageTicks,
} from "./production.ts";
import { tanTicks } from "./tanning.ts";
import { artisanWork } from "./construction.ts";
import { ensureResidents, tickResidents } from "./residents.ts";
import { tickWildlife } from "./wildlife.ts";

test("tanning badges belong to individual racks and distinguish pickup from worker output", () => {
  const w = world(),
    p = w.players[0];
  const a = site("rack", 0, 50),
    b = site("rack", 160, 50);
  p.buildings.push(a, b);
  a.batch = { ready: tanTicks, worker: false };
  b.batch = { ready: tanTicks / 2, worker: true };
  w.t = tanTicks / 2;
  assert.deepEqual(productionStatus(p, a, w.t), {
    state: "working",
    item: "leather",
    seconds: 8,
    fraction: 0.5,
    label: "Tanning · 8s",
  });
  assert.equal(productionStatus(p, b, w.t)?.state, "waiting");
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w))).players[0];
  assert.equal(
    productionStatus(loaded, loaded.buildings[0], tanTicks)?.state,
    "ready",
  );
  delete a.batch;
  assert.equal(productionStatus(p, a, tanTicks), undefined);
});
test("splitting follows the active bench and reports automatic storage only briefly", () => {
  const w = world(),
    p = w.players[0];
  const a = site("bench", 0, 0),
    b = site("bench", 160, 0);
  p.buildings.push(a, b);
  p.workers = 1;
  ensureResidents(p);
  p.residents[0].status = "Splitting";
  p.storage.wood = 4;
  for (let n = 0; n < craftTicks / 2; n++) artisanWork(w, p, a, "plank");
  assert.equal(productionStatus(p, a, w.t)?.fraction, 0.5);
  assert.equal(productionStatus(p, b, w.t), undefined);
  for (let n = 0; n < craftTicks / 2; n++) artisanWork(w, p, a, "plank");
  assert.equal(productionStatus(p, a, w.t)?.state, "delivered");
  assert.equal(p.storage.plank, 2);
  assert.equal(productionStatus(p, a, w.t + 40), undefined);
  p.wood = 4;
  command(w, p, { op: "go", key: "bench", x: 0, y: 0 });
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(p.craft, null, "No axe, no splitting");
  assert.equal(p.wood, 4);
});
test("livestock, harvest hauling and trading match output without a false pickup", () => {
  const w = world(),
    p = w.players[0];
  const empty = site("farm", -300, 0),
    farm = site("farm", 0, 0),
    market = site("market", 190, 0);
  empty.placed = [];
  p.buildings.push(empty, farm, market);
  p.herd.adults = 1;
  p.herd.forage = forageTicks - 1;
  assert.equal(productionStatus(p, empty, w.t), undefined);
  assert.equal(productionStatus(p, farm, w.t)?.label, "Foraging · 1s");
  tickWildlife(w);
  assert.equal(productionStatus(p, farm, w.t)?.label, "Stored 1 food");
  w.t += 50;
  p.specialists = ["farm", "market"];
  ensureResidents(p);
  for (const r of p.residents) {
    r.x = r.specialty === "market" ? market.x : farm.x;
    r.y = 36;
    r.progress = craftTicks - 2;
  }
  tickResidents(w, p);
  assert.equal(productionStatus(p, farm, w.t)?.label, "Farming");
  assert.equal(productionStatus(p, market, w.t)?.label, "Trading");
  tickResidents(w, p);
  assert.equal(productionStatus(p, farm, w.t)?.label, "Delivering food");
  assert.equal(productionStatus(p, market, w.t)?.label, "+2 gold");
});
test("restocking uses the right room and slot and never offers pickup for paid recipes", () => {
  const w = world(),
    p = w.players[0];
  const farm = site("farm", 0, 0),
    other = site("farm", -200, 0);
  farm.uid = 1;
  other.uid = 2;
  farm.placed = other.placed = [{ index: 2, x: 0, y: 110, flip: false }];
  p.buildings.push(farm, other);
  p.zone = p.name + "/farm";
  p.roomId = 1;
  command(w, p, { op: "go", key: "placed-0", x: 0, y: 110 });
  // Activate the station while standing in interaction range.
  command(w, p, { op: "use" });
  assert.equal(productionStatus(p, farm, w.t)?.state, "working");
  assert.equal(productionStatus(p, other, w.t), undefined);
  assert.equal(stationActivity(p, farm, 0, w.t + restockTicks)?.state, "ready");
  assert.equal(
    productionStatus(p, farm, w.t + restockTicks)?.label,
    "Fresh produce ready",
  );
  const forge = site("forge", 0, 0);
  p.restock.Furnace = restockTicks;
  assert.equal(productionStatus(p, forge, 1)?.state, "working");
  assert.equal(productionStatus(p, forge, restockTicks), undefined);
});

test("ready indicators use the item each station supplies", () => {
  const p = world().players[0];
  const rack = site("rack", 0, 0);
  rack.batch = { ready: 1, worker: false };
  p.buildings.push(site("market", 100, 0));
  Object.assign(p.restock, { Produce: 1, "Straw sheaves": 1, Treasury: 1 });
  const farm = site("farm", 0, 0);
  assert.equal(productionStatus(p, rack, 1)?.item, "leather");
  assert.equal(stationActivity(p, farm, 0, 1)?.item, "wood");
  assert.equal(stationActivity(p, farm, 2, 1)?.item, "food");
  assert.equal(stationActivity(p, p.buildings[0], 2, 1)?.item, "gold");
});
