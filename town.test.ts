import assert from "node:assert/strict";
import test from "node:test";
import { world, site, restoreWorld } from "./world.ts";
import { awardTown, nextTownReward, townLevel, townProgress } from "./town.ts";
import { grantBow } from "./armory.ts";
import { ensureResidents, tickResidents, assignWorker } from "./residents.ts";
import { syncStorage } from "./storage.ts";

test("town level thresholds escalate independently of player XP, with no daily limit", () => {
  const p = world().players[0];
  assert.deepEqual(townProgress(p), {
    level: 1,
    current: 0,
    total: 0,
    percent: 0,
    required: 100,
  });
  assert.match(nextTownReward(p), /crate/);
  assert.equal(awardTown(p, "invalid"), 0);
  assert.equal(awardTown(p, "build"), 25);
  assert.equal(awardTown(p, "furnish"), 15);
  assert.equal(awardTown(p, "recruit"), 45);
  assert.equal(townProgress(p).percent, 85);
  for (const [threshold, level] of [
    [100, 2],
    [500, 3],
    [1400, 4],
    [3000, 5],
    [5500, 6],
    [9100, 7],
  ]) {
    p.townXP = threshold - 1;
    assert.equal(townLevel(p), level - 1);
    assert.equal(awardTown(p, "food"), 1);
    const progress = townProgress(p);
    assert.equal(progress.level, level);
    assert.equal(progress.current, 0);
    assert.equal(progress.required, 100 * level * level);
  }
  for (let i = 0; i < 1000; i++) awardTown(p, "forge");
  assert.equal(p.townXP, 159100);
  assert.ok(townLevel(p) > 7);
  assert.equal(p.xp, 0);
});

function camp() {
  const w = world(7, true),
    p = w.players[0];
  w.players = [p];
  p.tutorial.legacy = true;
  p.workers = 1;
  p.buildings.push({ ...site("crate", 0, 0), uid: 1 });
  p.nextSite = 2;
  ensureResidents(p);
  const r = p.residents[0];
  Object.assign(r, { x: 0, y: 35 });
  return { w, p, r };
}

test("a blocked delivery stays in hand, partial deposits count once and the award waits for completion", () => {
  const { w, p, r } = camp();
  p.storage.food = 200;
  syncStorage(p);
  r.cargo = { kind: "food", foraged: true, amount: 3 };
  tickResidents(w, p);
  assert.equal(r.cargo.amount, 3);
  assert.equal(r.status, "Needs storage space");
  assert.equal(p.townXP, 0);
  p.storage.food--;
  tickResidents(w, p);
  assert.equal(r.cargo.amount, 2);
  assert.equal(p.storage.food, 200);
  assert.deepEqual(p.foodLog.bins, [1]);
  assert.equal(p.townXP, 0);
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w)));
  const q = loaded.players[0];
  q.storage.food -= 2;
  tickResidents(loaded, q);
  assert.equal(q.residents[0].cargo, undefined);
  assert.equal(q.townXP, 1);
  assert.equal(q.storage.food, 200);
  assert.deepEqual(q.foodLog.bins, [3]);
  tickResidents(loaded, q);
  assert.equal(q.townXP, 1);
  assert.equal(
    restoreWorld(JSON.parse(JSON.stringify(loaded))).players[0].townXP,
    1,
  );
});

test("a legacy farm load retains its harvest tier and pays once after changing jobs", () => {
  const { w, p, r } = camp();
  const farm = { ...site("farm", 155, 0), uid: 2, level: 3 };
  p.buildings.push(farm);
  p.storage.wood = 200;
  // A saved shipment can outlive the old tier-based production timer.
  Object.assign(r, { x: 155, y: 35, job: "farm", cargo:{kind:"food",amount:3,farmLevel:3} });
  tickResidents(w, p);
  assert.equal(r.cargo?.amount, 3);
  r.job = "idle";
  farm.level = 1;
  tickResidents(w, p);
  assert.equal(p.townXP, 0);
  assert.equal(r.status, "Needs storage space");
  p.storage.wood -= 20;
  for (let n = 0; n < 200; n++) tickResidents(w, p);
  assert.equal(p.storage.food, 3);
  assert.equal(p.townXP, 24);
});

test("partial hauls move to the next building before depositing and only finish once", () => {
  const { w, p, r } = camp();
  p.buildings.push({ ...site("crate", 235, 25), uid: 2 });
  p.storage.food = 199;
  syncStorage(p);
  r.cargo = { kind: "food", foraged: true, amount: 3 };
  tickResidents(w, p);
  assert.equal(p.storage.food, 200);
  assert.equal(r.cargo.amount, 2);
  assert.equal(p.townXP, 0);
  assert.equal(p.bins["2--1"].filter(Boolean).length, 0);
  tickResidents(w, p);
  assert.ok(r.moving);
  assert.equal(p.storage.food, 200);
  for (let n = 0; n < 150 && r.cargo; n++) tickResidents(w, p);
  assert.equal(r.cargo, undefined);
  assert.ok(r.x > 180);
  assert.equal(p.storage.food, 202);
  assert.equal(p.bins["2--1"][0]?.amount, 2);
  assert.equal(p.townXP, 1);
});

test("quivers draw from committed arrow stock; full storage protects returned arrows without displacing other goods", () => {
  const { w, p, r } = camp();
  p.storage.wood = 200;
  syncStorage(p);
  grantBow(p, r);
  assignWorker(p, "archer", r.id);
  r.quiver = 14;
  assignWorker(p, "idle", r.id);
  assert.equal(r.quiver, 0);
  assert.equal(p.storage.wood, 200);
  assert.equal(p.pending.arrow, 14);
  assert.equal(p.arrows, 0);
  assert.ok(
    p.bins["1--1"].every((slot) => slot?.id === "wood" && slot.amount === 20),
  );
  assignWorker(p, "archer", r.id);
  tickResidents(w, p);
  assert.equal(r.quiver, 0);
  p.storage.wood -= 20;
  syncStorage(p);
  assert.equal(p.pending.arrow, 0);
  assert.equal(p.arrows, 14);
  tickResidents(w, p);
  syncStorage(p);
  assert.equal(r.quiver, 14);
  assert.equal(p.arrows, 0);
  assert.equal(p.storage.wood, 180);
  assert.equal(p.pending.wood, 0);
});
