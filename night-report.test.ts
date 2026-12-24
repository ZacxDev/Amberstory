import test from "node:test";
import assert from "node:assert/strict";
import { tick, command, hitMob, type World } from "./world.ts";
import { dayTicks } from "./clock.ts";
import { nocturnal } from "./night.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { joinTown, setPresence } from "./multiplayer.ts";
import { site } from "./world.ts";

function advance(w: World, count: number) {
  while (count-- > 0) tick(w);
}
test("The dawn summary survives saving during a fight, attributes a broken weapon once and keeps the prior report", () => {
  const run = preset("night-watch"),
    w = run.world,
    p = w.players[0];
  advance(w, 40);
  assert.equal(p.residents[1].status, "Fighting unarmed");
  assert.equal(p.watch?.broken, 1);
  const m = w.mobs.find((m) => m.zone === p.name && nocturnal(m))!;
  assert.ok(m.hp < 17);
  hitMob(w, m, 100, p);
  const copy = decodeRun(encodeRun(run)).world,
    hero = copy.players[0];
  copy.t = dayTicks * 3 - 1;
  tick(copy);
  assert.deepEqual(hero.lastWatch, {
    day: 3,
    sightings: 1,
    kills: 1,
    broken: 1,
    glass: 1,
    wounded: [],
    damaged: [],
    destroyed: [],
  });
  assert.equal(hero.watch, undefined);
  advance(copy, 20);
  assert.equal(hero.lastWatch?.kills, 1);
});
test("A last stand passes control to Fern and preserves the founder’s supplies through emergency recovery", () => {
  const run = preset("last-stand"),
    w = run.world,
    p = w.players[0],
    gold = p.gold;
  advance(w, 1);
  assert.equal(p.controlledCharacterId, p.residents[0].id);
  advance(w, 459);
  assert.ok(!w.mobs.some((m) => nocturnal(m) && m.zone === p.name));
  assert.equal(p.lastWatch?.wounded.length, 2);
  assert.equal(p.lastWatch?.destroyed.length, 1);
  assert.equal(p.lastWatch?.damaged.length, 2);
  assert.equal(p.founder?.body?.gold, gold);
  assert.ok(p.dead);
  assert.equal(p.residents.length, 2);
  assert.equal(p.rubble.length, 1);
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  command(saved, q, { op: "respawn" });
  assert.equal(q.gold, gold);
  assert.equal(q.controlledCharacterId, undefined);
  const tent = q.rubble[0];
  Object.assign(q, { x: tent.x, y: tent.y });
  command(saved, q, { op: "rebuildSite", i: 0, key: "tent" });
  assert.equal(q.rubble.length, 0);
  assert.ok(q.buildings.includes(tent));
  const worker = q.residents[0],
    food = q.food;
  Object.assign(q, { x: worker.x, y: worker.y });
  command(saved, q, { op: "aidResident", i: worker.id });
  command(saved, q, { op: "aidResident", i: worker.id });
  assert.equal(worker.hp, 50);
  assert.equal(worker.wounded, false);
  assert.equal(q.food, food - 1);
  assert.equal(worker.aidedUntil, saved.t + 60);
});
test("Visitors cannot wound, damage or continue a previous night on a late reconnect", () => {
  const w = preset("last-stand").world,
    p = w.players[0],
    guest = joinTown(w, 2);
  const before = structuredClone([p.buildings, p.residents.map((r) => r.hp)]);
  for (let i = 0; i < 480; i++) tick(w, new Set([guest.id]));
  assert.deepEqual([p.buildings, p.residents.map((r) => r.hp)], before);
  assert.equal(p.rubble.length, 0);
  setPresence(w, new Set([p.id, guest.id]));
  assert.ok(!w.mobs.some((m) => m.zone === p.name && nocturnal(m)));
});
test("Worksites cannot be forged from rubble and invalid report data cannot become UI", () => {
  const run = preset("night-watch"),
    p = run.world.players[0];
  p.rubble.push({ ...site("bench", 0, 0), raidDamage: 1 });
  assert.throws(() => decodeRun(encodeRun(run)), /night watch/);
  p.rubble = [];
  p.watch!.glass = -5;
  assert.throws(() => decodeRun(encodeRun(run)), /night watch/);
});
