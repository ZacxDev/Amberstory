import assert from "node:assert/strict";
import test from "node:test";
import { isCarcass } from "./carcass.ts";
import { dayTicks } from "./clock.ts";
import { animals, quarry } from "./field-data.ts";
import { huntAnimal, tickGame } from "./hunting.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { isBuck, tickPrey } from "./prey.ts";
import { animalPoint, animalPresent, fieldTick } from "./regional.ts";
import { command, dist, interactionReach } from "./world.ts";

test("only ordinary wildlife can be hunted, and each kill has one private, persistent carcass", () => {
  const run = preset("ridge"),
    w = run.world,
    p = w.players[0];
  for (const [i, a] of animals.entries()) {
    p.zone = a.zone === "town" ? p.name : a.zone;
    w.t += 50;
    Object.assign(p, animalPoint(i, w.t, w, p.zone));
    p.sharp = w.t + 1;
    const before = w.drops.length;
    huntAnimal(w, p, "wild-" + i);
    if (!Object.hasOwn(quarry, a.id)) {
      assert.equal(w.drops.length, before, a.id);
      continue;
    }
    assert.equal(w.drops.length, before + 1, a.id);
    const d = w.drops.at(-1)!;
    assert.ok(isCarcass(d));
    assert.equal(d.species, a.id);
    assert.equal(d.owner, p.id);
    assert.equal(animalPresent(w, i, p.zone), false);
    assert.equal(w.habitats.due[p.zone + "-" + i], w.t + dayTicks);
    p.cool = w.t;
    huntAnimal(w, p, "wild-" + i);
    assert.equal(w.drops.length, before + 1);
  }
  assert.equal(w.drops.length, Object.keys(quarry).length);
});

test("old worlds preserve one buck and one doe in a region. Only the buck offers antlers", () => {
  const w = preset("ridge").world,
    p = w.players[0];
  p.zone = "Outskirts";
  const sexes = [];
  for (const [i, a] of w.prey.entries()) {
    if (a.kind !== "deer" || a.zone !== p.zone) continue;
    const buck = a.buck;
    delete a.buck;
    assert.equal(isBuck(a, i), buck);
    sexes.push(buck);
    Object.assign(p, { x: a.x, y: a.y });
    for (let n = 0; n < 4 && a.hp; n++) {
      w.t += 40;
      huntAnimal(w, p, "animal" + i);
    }
    const d = w.drops.at(-1)!;
    assert.ok(isCarcass(d));
    assert.equal(d.species, buck ? "buck" : "deer");
    assert.equal(
      d.portions.some((x) => x.key === "antler"),
      buck,
    );
  }
  assert.deepEqual(sexes, [true, false]);
});

test("walking alerts prey outside melee range and startled birds continue fleeing through reload", () => {
  const run = preset("ridge"),
    w = run.world,
    p = w.players[0];
  const i = animals.findIndex((a) => a.id === "eagle");
  const at = animalPoint(i, w.t, w, p.zone);
  Object.assign(p, { x: at.x - 155, y: at.y });
  tickGame(w);
  assert.equal(w.habitats.game[p.zone + "-" + i], undefined);
  p.target = at;
  tickGame(w);
  assert.ok(dist(p, animalPoint(i, w.t, w, p.zone)) > 155);
  huntAnimal(w, p, "wild-" + i);
  assert.equal(w.drops.length, 0);
  const copy = decodeRun(encodeRun(run)).world;
  const before = dist(p, animalPoint(i, copy.t, copy, p.zone));
  copy.t++;
  tickGame(copy);
  assert.ok(dist(p, animalPoint(i, copy.t, copy, p.zone)) > before);
  const rabbit = w.prey[0];
  Object.assign(p, { zone: rabbit.zone, x: rabbit.x - 130, y: rabbit.y });
  assert.ok(dist(p, rabbit) > interactionReach);
  tickPrey(w);
  assert.ok(dist(p, rabbit) > 130);
});

test("a strike startles nearby animals, and a settled outpost blocks replenishment until abandoned", () => {
  const w = preset("ridge").world,
    p = w.players[0];
  p.zone = "Outskirts";
  const i = animals.findIndex((a) => a.id === "chipmunk");
  const pt = animalPoint(i, w.t, w, p.zone);
  const rabbit = w.prey.find((a) => a.zone === p.zone && a.kind === "rabbit")!;
  Object.assign(p, pt);
  Object.assign(rabbit, pt);
  huntAnimal(w, p, "wild-" + i);
  assert.ok(rabbit.fleeUntil > w.t);
  Object.assign(p, { x: 450, y: 50 });
  w.habitats.posts[p.zone] = { owner: p.id, stage: 3 };
  w.t = dayTicks;
  fieldTick(w);
  assert.equal(animalPresent(w, i, p.zone), false);
  delete w.habitats.posts[p.zone];
  w.t += 20;
  fieldTick(w);
  assert.equal(animalPresent(w, i, p.zone), true);
});

test("hunting presets exercise real inputs, including misses and physical recovery", () => {
  for (const scenario of ["spear-hunt", "small-game", "deer-hunt"] as const) {
    const run = preset(scenario),
      w = run.world,
      p = w.players[0];
    const key =
      scenario === "spear-hunt"
        ? "animal0"
        : scenario === "deer-hunt"
          ? "animal" + w.prey.findIndex((a) => a.zone === p.zone && a.buck)
          : "wild-3";
    if (scenario === "spear-hunt") command(w, p, { op: "toggleWeapon" });
    command(w, p, { op: "go", key });
    if (scenario === "deer-hunt") {
      assert.equal(p.skills.archery, 1);
      assert.equal(p.arrow, 23);
      assert.equal(w.throws.length, 1);
      assert.equal(w.throws[0].kind, "arrow");
    } else {
      assert.equal(p.skills.throwing, 1);
      assert.equal(
        w.throws[0].kind,
        scenario === "spear-hunt" ? "spear" : "pebble",
      );
      assert.equal(
        w.drops.filter(isCarcass)[0].species,
        scenario === "spear-hunt" ? "rabbit" : "bluebird",
      );
      assert.equal(decodeRun(encodeRun(run)).world.throws.length, 1);
    }
  }
  const run = preset("small-game"),
    w = run.world,
    p = w.players[0];
  p.aimSeed = 1600;
  command(w, p, { op: "go", key: "wild-3" });
  assert.equal(p.skills.throwing, 0);
  assert.equal(w.throws.length, 1);
  assert.ok(w.habitats.game[p.zone + "-3"].fleeUntil > w.t);
  assert.equal(w.drops.length, 0);
});
