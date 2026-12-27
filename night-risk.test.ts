import assert from "node:assert/strict";
import test from "node:test";
import { dayTicks, daylightTicks, hourTicks } from "./clock.ts";
import { joinTown } from "./multiplayer.ts";
import { lightCoverage,spawnPressure } from "./lighting.ts";
import { nightCapacity, nightTick, nocturnal } from "./night.ts";
import { nightRisk, riskBand } from "./night-risk.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { site, world, type World } from "./world.ts";

const dusk = (day: number) => (day - 1) * dayTicks + daylightTicks;
const intruders = (w: World) =>
  w.mobs.filter((m) => m.zone === w.players[0].name && nocturnal(m));

test("Threat bands change exactly at the score thresholds", () => {
  for (const [tier, [score, label, normal, deep, lo, hi]] of [
    [0, "Quiet", 1, 1, 16, 24],
    [10, "Low", 1, 2, 24, 32],
    [25, "Moderate", 2, 3, 30, 42],
    [45, "Dangerous", 3, 4, 38, 52],
    [70, "Severe", 4, 6, 48, 65],
    [100, "Extreme", 5, 8, 60, 80],
  ].entries()) {
    assert.deepEqual(riskBand(Number(score)), {
      tier,
      threshold: score,
      label,
      normal,
      deep,
      minHP: lo,
      maxHP: hi,
    });
    if (tier) assert.equal(riskBand(Number(score) - 1).tier, tier - 1);
  }
});

test("Settled residents, producers, levels and stored supplies contribute to the forecast", () => {
  const w = preset("party-copper").world,
    p = w.players[0];
  p.buildings = [
    "farm",
    "bench",
    "rack",
    "tower",
    "house",
    "crate",
    "hall",
    "tent",
    "storehouse",
  ].map((k) => site(k, 0, 0));
  p.townXP = 500;
  p.xp = 100000;
  const arriving = p.residents.find((r) => !r.companion)!;
  arriving.escort = { zone: "Outskirts", protectedUntil: 0 };
  const r = nightRisk(w, p);
  assert.equal(r.residents, p.residents.length - 1);
  assert.equal(r.buildings, 3);
  assert.equal(r.townLevel, 3);
  assert.equal(r.wealth, 6);
  assert.equal(r.score, 3 * r.residents + 6 + 4 + 5 + r.wealth);
  p.xp = 350; // Level 5
  assert.equal(nightRisk(w, p).score, r.score - 4);
});

test("Dusk snapshot survives a checkpoint and updates the following day; legacy checkpoints still load", () => {
  const run = preset("priorities"),
    w = run.world,
    p = w.players[0];
  w.t = dusk(3);
  nightTick(w);
  const first = nightRisk(w, p);
  p.townXP += 20_000;
  nightTick(w, true);
  const loaded = decodeRun(encodeRun(run)).world;
  assert.deepEqual(nightRisk(loaded, loaded.players[0]), first);
  w.t = dayTicks * 3;
  assert.ok(nightRisk(w, p).score > first.score);
  p.nightRisk!.residents = -1;
  assert.throws(() => decodeRun(encodeRun(run)), /night risk/);
  p.nightRisk = undefined;
  assert.doesNotThrow(() => decodeRun(encodeRun(run)));
});

test("Strong towns keep opening-night protections, then unlock more simultaneous and varied visitors", () => {
  const w = world(281, true),
    p = w.players[0];
  p.townXP = 10_000_000;
  w.t = dusk(1);
  nightTick(w, true);
  assert.equal(intruders(w).length, 0);
  w.t = dusk(2) + 5 * hourTicks;
  for (let n = 0; n < 4; n++) nightTick(w, true);
  assert.deepEqual(
    intruders(w).map((m) => m.hp),
    [16],
  );
  w.t = dayTicks * 2;
  nightTick(w);
  w.t = dusk(3);
  for (let n = 0; n < 9; n++) nightTick(w, true);
  assert.equal(intruders(w).length, 5);
  w.t += 5 * hourTicks;
  for (let n = 0; n < 9; n++) nightTick(w, true);
  assert.equal(intruders(w).length, 8);
  assert.ok(
    intruders(w).every((m) => m.hp >= 60 && m.hp <= 80 && m.hp === m.full),
  );
  for (const kind of ["hollowhound", "nightfang", "phantom"] as const) {
    assert.ok(nightRisk(w, p).species.includes(kind));
    assert.ok(intruders(w).some((m) => m.species === kind));
  }
  const baseline = world(281, true);
  baseline.t = w.t;
  for (const zone of [
    "Ridge",
    "Outskirts",
    "Deepwood",
    "Willowfen",
    "Crossroads",
  ])
    assert.equal(nightCapacity(w, zone), nightCapacity(baseline, zone));
});

test("Light coverage reduces dusk arrivals by pressure band, without rerolling the world seed", () => {
  const w = world(39, true),
    p = w.players[0],
    seed = w.seed;
  p.lighting.fixtures.push({
    kind: "moonlamp",
    x: 0,
    y: 0,
    uid: p.lighting.next++,
    fuel: 0,
  });
  const coverage = lightCoverage(w, p);
  assert.ok(coverage > 0 && coverage < 100);
  let arrivals = 0;
  // The deterministic dusk roll visits every percentage once in 100 days.
  for (let day = 3; day < 103; day++) {
    w.t = dusk(day);
    w.mobs = [];
    nightTick(w);
    arrivals += intruders(w).length;
  }
  assert.equal(coverage,30);
  assert.equal(arrivals, 70);
  assert.equal(arrivals,spawnPressure(coverage));
  assert.equal(w.seed, seed);
});

test("An offline town takes no new snapshot and neither active nor scheduled raids draw extra visitors", () => {
  const w = world(88, true),
    p = w.players[0];
  w.t = dusk(4);
  p.offline = true;
  nightTick(w, true);
  assert.equal(p.nightRisk, undefined);
  assert.equal(intruders(w).length, 0);
  p.offline = false;
  p.raidAt = w.t + 10;
  nightTick(w, true);
  assert.equal(intruders(w).length, 0);
  p.raidAt = 0;
  p.underAttack = true;
  nightTick(w, true);
  assert.equal(intruders(w).length, 0);
});

test("Shared worlds scale each settlement independently of its owner's current position", () => {
  const w = world(842, true),
    large = w.players[0],
    small = joinTown(w, 2);
  large.townXP = 10_000_000;
  large.zone = small.name;
  small.zone = large.name;
  w.t = dusk(3);
  nightTick(w);
  assert.equal(nightCapacity(w, large.name), 5);
  assert.equal(nightCapacity(w, small.name), 1);
  assert.ok(!nightRisk(w, small).species.includes("hollowhound"));
  assert.equal(large.watch?.sightings, 1);
  assert.equal(small.watch?.sightings, 1);
  small.townXP = large.townXP;
  w.t += 5 * hourTicks;
  nightTick(w, true);
  assert.equal(nightCapacity(w, small.name), 1);
  w.t = dusk(4);
  nightTick(w, true);
  assert.equal(nightCapacity(w, small.name), 5);
});
