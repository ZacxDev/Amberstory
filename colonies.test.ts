import test from "node:test";
import assert from "node:assert/strict";
import { world } from "./world.ts";
import { dayTicks, daylightTicks, hourTicks } from "./clock.ts";
import {
  hive,
  hiveInfo,
  harvestComb,
  attackBee,
  tickColonies,
  validColonies,
  pollinationBonus,
} from "./colonies.ts";

function setup() {
  const w = world(14),
    p = w.players[0],
    c = w.habitats.colonies[p.name];
  Object.assign(p, hive);
  let stings = 0;
  function run(n: number) {
    for (let i = 0; i < n; i++) {
      w.t++;
      tickColonies(w, (victim) => {
        assert.equal(p, victim);
        stings++;
      });
    }
    assert.ok(validColonies(w.habitats.colonies, w.t));
    return stings;
  }
  return { w, p, c, run };
}

test("A healthy colony has a daytime harvest window, pollinates and delivers nectar, then returns at night", () => {
  const { w, p, c, run } = setup();
  assert.equal(hiveInfo(c).surplus, 2);
  run(80);
  for (let i = 0; i < 30; i++) {
    assert.equal(hiveInfo(c).guards, 0);
    run(1);
  }
  assert.deepEqual(harvestComb(w, p, 0), {
    taken: 2,
    sustainable: true,
    guards: 0,
  });
  p.x += 200; // Leave before returning foragers can defend.
  assert.equal(c.nectar, 0);
  run(hourTicks);
  assert.ok(c.nectar > 0);
  assert.ok(
    c.flowers.some((f) => f.stage === "pollinated" && f.kind === "clover"),
  );
  for (const kind of ["flax", "herb"]) {
    const f = c.flowers.find((f) => f.kind === kind)!;
    assert.equal(pollinationBonus(w, p.name, kind, f), 1);
    assert.equal(pollinationBonus(w, p.name, kind, f), 0);
  }
  run(daylightTicks);
  assert.equal(hiveInfo(c).home, 12);
  const ready = c.ready,
    nectar = c.nectar;
  run(hourTicks);
  assert.deepEqual([c.ready, c.nectar], [ready, nectar]);
  assert.ok(c.flowers.length > 12);
});

test("Prolonged food shortages cost workers. A flowering valley lets a depleted hive refill and grow", () => {
  const { w, p, c, run } = setup();
  for (let i = 0; i < 5; i++) harvestComb(w, p, 1);
  p.x += 300;
  run(dayTicks);
  assert.ok(c.bees.length < 12);
  run(dayTicks * 2 - 1);
  assert.equal(c.ready, 8);
  run(dayTicks * 4);
  assert.equal(hiveInfo(c).size, "Large");
  assert.ok(c.flowers.length <= 32);
});

test("Harvested flax and herbs cannot feed bees until they regrow. The last pair survive", () => {
  const { w, p, c, run } = setup();
  c.bees.length = 2;
  c.ready = 0;
  c.flowers = c.flowers.filter((f) => f.kind === "flax");
  w.habitats.due["g:" + p.name + ":flax"] = dayTicks * 7;
  for (const n of w.nodes) if (n.kind === "herb") n.ready = dayTicks * 4;
  run(dayTicks);
  assert.equal(c.nectar, 0);
  assert.equal(hiveInfo(c).size, "Small");
  assert.equal(c.bees.length, 2);
  assert.equal(c.flowers.length, 2);
  assert.ok(c.flowers.every((f) => f.stage === "seed"));
});

test("Defense is personal, capped across repeated harvests and interrupted by flight. Swatting removes a guard", () => {
  for (const [level, count] of [
    [1, 3],
    [2, 2],
    [8, 1],
  ]) {
    const { w, p, c, run } = setup();
    assert.equal(attackBee(w, p, 0), false);
    assert.equal(harvestComb(w, p, 1, level).guards, count);
    assert.equal(harvestComb(w, p, 1, level).guards, 0);
    assert.equal(run(19), 0);
    assert.equal(attackBee(w, p, 0), true);
    assert.equal(c.bees.length, 11);
    p.x -= 200;
    assert.equal(run(50), 0);
    assert.ok(c.bees.every((b) => b.mode !== "defending"));
  }
});

test("Time spent offline leaves the colony intact and a corrupt flight target fails validation", () => {
  const { w, p, c, run } = setup();
  p.offline = true;
  run(100);
  assert.equal(c.age, 0);
  p.offline = false;
  run(1);
  c.bees[0].flower = 999;
  assert.ok(!validColonies(w.habitats.colonies, w.t));
});

test("Dodged stings cost no bees and pursuit expires even beside the hive", () => {
  const { w, p, c } = setup();
  harvestComb(w, p, 1);
  let attempts = 0;
  for (let i = 0; i < 401; i++) {
    w.t++;
    tickColonies(w, () => {
      attempts++;
      return false;
    });
  }
  assert.ok(attempts > 0);
  assert.equal(c.bees.length, 12);
  assert.equal(c.alarm, undefined);
  assert.ok(c.bees.every((b) => b.mode !== "defending"));
});

test("A small colony protects the last pair, then recovers when well fed", () => {
  const { w, p, c, run } = setup();
  c.bees.length = 3;
  c.ready = 4;
  harvestComb(w, p, 1);
  assert.equal(run(400), 1);
  assert.equal(c.bees.length, 2);
  run(dayTicks);
  assert.ok(c.bees.length > 2);
});
