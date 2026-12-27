import { starterPlot } from "./atlas-tools/starter-plot.ts";
import { soilAt, forecastYield, fieldWorkTicks } from "./fields.ts";
import { pathCenter } from "./paths.ts";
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
  const [id] = starterPlot(w, p);
  p.fields.established = true;
  const tile = (p.fields.tiles[id] = {
    ...soilAt(w, p, id),
    tilled: true,
    crop: "barley" as const,
    sown: 0,
    ripe: w.t,
  });
  const yieldCount = forecastYield(tile),
    stored = p.storage.food;
  const pip = p.residents.find((r) => r.specialty === "farm")!;
  const trader = p.residents.find((r) => r.specialty === "market")!;
  Object.assign(pip, pathCenter(id));
  Object.assign(trader, { x: market.x, y: 36, progress: craftTicks - 2 });
  tickResidents(w, p);
  assert.equal(pip.fieldTask, "harvest");
  assert.equal(productionStatus(p, farm, w.t)?.label, "Harvesting");
  assert.equal(productionStatus(p, empty, w.t), undefined);
  assert.equal(
    productionStatus(p, farm, w.t)?.fraction,
    pip.progress / fieldWorkTicks("harvest"),
  );
  assert.equal(productionStatus(p, market, w.t)?.label, "Trading");
  w.t++;
  tickResidents(w, p);
  assert.equal(productionStatus(p, market, w.t)?.label, "+2 gold");
  for (let i = 0; i < 100 && !pip.cargo; i++) {
    w.t++;
    tickResidents(w, p);
  }
  assert.equal(pip.cargo?.amount, yieldCount);
  assert.equal(p.storage.food, stored);
  assert.equal(productionStatus(p, farm, w.t)?.label, "Delivering food");
  for (let i = 0; i < 400 && pip.cargo; i++) {
    w.t++;
    tickResidents(w, p);
  }
  assert.equal(p.storage.food, stored + yieldCount);
  assert.equal(productionStatus(p, farm, w.t)?.state, "delivered");
});
test("restocking uses the right room and slot and never offers pickup for paid recipes", () => {
  const w = world(),
    p = w.players[0];
  const market = site("market", 0, 0),
    other = site("market", -200, 0);
  market.uid = 1;
  other.uid = 2;
  market.placed = other.placed = [{ index: 2, x: 0, y: 110, flip: false }];
  p.buildings.push(market, other);
  p.zone = p.name + "/market";
  p.roomId = 1;
  command(w, p, { op: "go", key: "placed-0", x: 0, y: 110 });
  // Activate the station while standing in interaction range.
  command(w, p, { op: "use" });
  assert.equal(productionStatus(p, market, w.t)?.state, "working");
  assert.equal(productionStatus(p, other, w.t), undefined);
  assert.equal(
    stationActivity(p, market, 0, w.t + restockTicks)?.state,
    "ready",
  );
  assert.equal(
    productionStatus(p, market, w.t + restockTicks)?.label,
    "Market dues ready",
  );
  const forge = site("forge", 0, 0);
  p.restock.Furnace = restockTicks;
  assert.equal(productionStatus(p, forge, 1)?.state, "working");
  assert.equal(productionStatus(p, forge, restockTicks), undefined);
});

test("legacy farm timers never advertise a free harvest, other stations still report pickup", () => {
  const p = world().players[0];
  const rack = site("rack", 0, 0);
  rack.batch = { ready: 1, worker: false };
  p.buildings.push(site("market", 100, 0));
  Object.assign(p.restock, { Produce: 1, "Straw sheaves": 1, Treasury: 1 });
  const farm = site("farm", 0, 0);
  assert.equal(productionStatus(p, rack, 1)?.item, "leather");
  assert.equal(stationActivity(p, farm, 0, 1), undefined);
  assert.equal(stationActivity(p, farm, 2, 1), undefined);
  assert.equal(productionStatus(p, farm, 0), undefined);
  assert.equal(stationActivity(p, p.buildings[0], 2, 1)?.item, "gold");
});

test("a non-specialist's outdoor task sets the shed meter and flax delivery icon", () => {
  const w = world(5174),
    p = w.players[0],
    shed = site("farm", 0, 0);
  shed.placed = [];
  p.buildings.push(shed);
  const [id] = starterPlot(w, p);
  p.fields.established = true;
  p.fields.tiles[id] = {
    ...soilAt(w, p, id),
    plan: ["flax"],
    crop: "flax",
    sown: 0,
    ripe: 1,
    tilled: true,
  };
  p.workers = 1;
  ensureResidents(p);
  const worker = p.residents[0];
  Object.assign(worker, {
    job: "farm",
    status: "Farming",
    fieldCell: id,
    ...pathCenter(id),
  });
  for (const [task, label, total] of [
    ["till", "Tilling", 48],
    ["weed", "Weeding", 24],
    ["harvest", "Harvesting", 40],
  ] as const) {
    worker.fieldTask = task;
    worker.progress = total / 2;
    const status = productionStatus(p, shed, w.t);
    assert.equal(status?.label, label);
    assert.equal(status?.fraction, 0.5);
  }
  worker.status = "Hauling";
  worker.cargo = { kind: "fiber", amount: 3, farmLevel: 1 };
  assert.deepEqual(productionStatus(p, shed, w.t), {
    state: "waiting",
    item: "fiber",
    label: "Delivering fiber",
  });
  worker.status = "Idle";
  delete worker.cargo;
  assert.equal(productionStatus(p, shed, w.t), undefined);
});
