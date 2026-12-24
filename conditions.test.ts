import test from "node:test";
import assert from "node:assert/strict";
import { daylightTicks, dayTicks, rates } from "./clock.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { command, dist, tick, world } from "./world.ts";
import { tickResidents, workRate } from "./residents.ts";
import { homeRange, roamWilds } from "./regional.ts";
import { onLand } from "./terrain.ts";

test("health and hunger stack once with fatigue for players and workers while injury leaves escape speed alone", () => {
  const w = preset("priorities").world,
    p = w.players[0],
    r = p.residents[0];
  const normal = workRate(r);
  for (const actor of [p, r]) {
    Object.assign(actor, { hp: 36, rest: 50, hunger: 26 });
    assert.equal(rates(actor).work, 1);
    actor.hp = 35;
    assert.equal(rates(actor).damage, 0.9);
    actor.hp = 15;
    assert.equal(rates(actor).move, 1);
    Object.assign(actor, { rest: 29, hunger: 25 });
    const result = rates(actor);
    assert.ok(Math.abs(result.work - 0.75 * 0.8 * 0.85) < 1e-8);
    assert.ok(Math.abs(result.damage - 0.9 * 0.8 * 0.85) < 1e-8);
    assert.equal(result.move, 0.85 * 0.85);
  }
  assert.ok(Math.abs(workRate(r) / normal - rates(p).work) < 1e-8);
});

test("workers and guards eat and take a daytime break, then resume the same assignment after reload", () => {
  for (const job of ["food", "guard"] as const) {
    const run = preset("priorities"),
      w = run.world,
      p = w.players[0],
      r = p.residents[0];
    p.storage.food = 3;
    Object.assign(r, { job, rest: 28, hunger: 22 });
    delete r.priorities;
    for (let i = 0; i < 250; i++) {
      w.t++;
      tickResidents(w, p);
    }
    assert.equal(r.hunger, 100);
    assert.equal(p.storage.food, 2);
    assert.equal(r.status, "Resting");
    assert.ok(r.rest > 28);
    const saved = decodeRun(encodeRun(run)).world,
      owner = saved.players[0],
      worker = owner.residents[0];
    worker.rest = 54.999;
    for (let i = 0; i < 5; i++) {
      saved.t++;
      tickResidents(saved, owner);
    }
    assert.notEqual(worker.status, "Resting");
    assert.equal(worker.job, job);
    assert.ok(worker.rest >= 55);
  }
});

test("crafting at low hunger or health takes more time, with no double hunger penalty", () => {
  for (const [hp, hunger, expected] of [
    [100, 100, 40],
    [100, 10, 28],
    [15, 100, 32],
  ]) {
    const w = world(8, true),
      p = w.players[0];
    Object.assign(p, {
      customized: true,
      hp,
      hunger,
      wood: 3,
      stone: 3,
      plantCord: 3, axeHead: 3,
      food: 0,
    });
    p.storage.food = 0;
    command(w, p, { op: "craftTool", key: "axe" });
    for (let i = 0; i < 40; i++) tick(w);
    assert.equal(p.craft?.elapsed, expected);
  }
});

test("Willowfen's reedlurker sees a player on the home trail after dark, closes and hits after a warning", () => {
  const run = preset("fen-night"),
    w = run.world,
    p = w.players[0];
  const hunter = w.mobs.find((m) => m.species === "reedlurker")!;
  const gap = dist(p, hunter);
  assert.ok(gap > homeRange(hunter, 0) && gap < homeRange(hunter, w.t));
  const visitor = w.mobs.find((m) => m.zone === p.zone && m.expires)!;
  const origin = { x: visitor.x, y: visitor.y };
  for (let i = 0; i < 30; i++) tick(w);
  assert.ok(dist(p, hunter) < gap - 100);
  assert.ok(dist(visitor, origin) > 30);
  assert.equal(p.hp, 100);
  const copy = decodeRun(encodeRun(run)).world;
  let warned = false;
  for (let i = 0; i < 70; i++) {
    tick(w);
    tick(copy);
    if (hunter.threat?.target === p.id) warned = true;
  }
  assert.ok(warned);
  assert.ok(p.hp < 100);
  assert.deepEqual(copy.mobs, w.mobs);
  assert.equal(copy.players[0].hp, p.hp);
});

test("night patrols cover more ground, remain on land and leave rooted monsters in place", () => {
  const w = world(42, true);
  const rooted = w.mobs.find((m) => m.species === "thornvine")!;
  const original = { ...rooted };
  roamWilds(rooted, daylightTicks);
  assert.deepEqual(rooted, original);
  const start = w.mobs.find((m) => m.species === "sporecap")!;
  const travel = (offset: number) => {
    const m = { ...start };
    let distance = 0;
    for (let t = 0; t < 500; t++) {
      const before = { ...m };
      roamWilds(m, offset + t);
      assert.deepEqual({ x: m.x, y: m.y }, onLand(m.x, m.y));
      distance += dist(m, before);
    }
    return distance;
  };
  assert.ok(travel(dayTicks + daylightTicks) > travel(0) * 3);
});
