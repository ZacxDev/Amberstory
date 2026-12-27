import assert from "node:assert/strict";
import test from "node:test";
import { dayTicks, daylightTicks } from "./clock.ts";
import { nightRisk, snapshotNight } from "./night-risk.ts";
import {
  missingDefense,
  nearestBuilding,
  raidTick,
  schedule,
} from "./raids.ts";
import { assignWorker } from "./residents.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { mob, tick, site, restoreWorld } from "./world.ts";
import { syncStorage } from "./storage.ts";

test("doubling a stocked town's shelves raises danger and raid size, but dusk fixes the current night", () => {
  const w = preset("town").world,
    p = w.players[0];
  p.wall = 1;
  p.wallHP = 90;
  w.t = dayTicks * 4;
  const risk = nightRisk(w, p);
  assert.ok(schedule(w, p));
  const before = p.assault.incoming.length;
  w.t += daylightTicks;
  snapshotNight(p, 5);
  for (const key of Object.keys(p.storage) as (keyof typeof p.storage)[])
    p.storage[key] *= 2;
  assert.equal(nightRisk(w, p).score, risk.score);
  assert.equal(p.assault.incoming.length, before);
  w.t += dayTicks - daylightTicks;
  const higher = nightRisk(w, p).score;
  assert.ok(higher > risk.score);
  w.t += 10 * dayTicks;
  assert.equal(nightRisk(w, p).score, higher);
  p.raidAt = 0;
  assert.ok(schedule(w, p));
  assert.ok(p.assault.incoming.length > before);
});

test("a warning alone gives no raid history, but an attack outlives broken defenses and reloads", () => {
  const w = preset("town").world,
    p = w.players[0];
  assert.ok(missingDefense(p));
  assert.ok(!schedule(w, p));
  p.wall = 1;
  p.wallHP = 90;
  assert.ok(schedule(w, p));
  p.wallHP = 0;
  raidTick(w, p);
  assert.equal(p.raidAt, 0);
  assert.equal(p.raided, false);
  p.wallHP = 90;
  assert.ok(schedule(w, p));
  w.t = p.raidAt;
  raidTick(w, p);
  assert.equal(p.raided, true);
  p.wallHP = 0;
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w))).players[0];
  assert.equal(missingDefense(loaded), "");
  // Old saves have no marker, only the result of their last battle.
  for (const [wins, report] of [
    [1, ""],
    [0, "Town overrun"],
  ] as const) {
    const old = JSON.parse(JSON.stringify(w));
    Object.assign(old.players[0], { underAttack: false, defenses: wins });
    old.players[0].assault.report = report;
    delete old.players[0].raided;
    assert.equal(missingDefense(restoreWorld(old).players[0]), "");
  }
});

test("raiders target a stocked crate ahead of an empty nearby building", () => {
  const w = preset("fresh").world,
    p = w.players[0];
  const near = { ...site("bench", 0, 0), uid: 1 },
    far = { ...site("crate", 200, 0), uid: 2 };
  p.buildings.push(near, far);
  const m = mob(p.name, "slime", 0, 0);
  assert.equal(nearestBuilding(p, m), near);
  p.storage.food = 10;
  syncStorage(p);
  assert.equal(nearestBuilding(p, m), far);
  p.storage.food = 0;
  syncStorage(p);
  assert.equal(nearestBuilding(p, m), near);
});

test("one forager delivers eight food, keeps the daily limit through a job change and checkpoint, and resumes at dawn", () => {
  const run = preset("depleted"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  assert.ok(assignWorker(p, "food", r.id));
  for (let i = 0; i < 5000; i++) tick(w);
  assert.equal(r.wildFood?.amount, 8);
  assert.equal(r.cargo, undefined);
  assert.equal(
    p.foodLog.bins.reduce((a, b) => a + b, 0),
    8,
  );
  assert.ok(assignWorker(p, "idle", r.id));
  assert.ok(assignWorker(p, "food", r.id));
  const copy = decodeRun(encodeRun(run)).world,
    fern = copy.players[0].residents[0];
  for (let i = 0; i < 500; i++) tick(copy);
  assert.equal(fern.wildFood?.amount, 8);
  assert.equal(fern.cargo, undefined);
  copy.t = dayTicks;
  for (let i = 0; i < 2000; i++) tick(copy);
  assert.equal(fern.wildFood?.day, 1);
  assert.ok(fern.wildFood.amount > 0);
});

test("a working basket raises the daily ceiling even on picked ground", () => {
  const w = preset("depleted").world,
    p = w.players[0],
    r = p.residents[0];
  r.kit.tool = { id: "basket", uid: "k-0-1", hp: 100, locked: false };
  assignWorker(p, "food", r.id);
  for (let i = 0; i < 5000; i++) tick(w);
  assert.equal(r.wildFood?.amount, 10);
  assert.equal(
    p.foodLog.bins.reduce((a, b) => a + b, 0),
    10,
  );
});
