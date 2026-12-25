import assert from "node:assert/strict";
import test from "node:test";
import { command, dist, world, swingWeapon, restoreWorld } from "./world.ts";
import { hitBoar, attack, tickWildlife } from "./wildlife.ts";
import { awareness, hitPrey, tickPrey } from "./prey.ts";
import { huntAnimal, tickGame } from "./hunting.ts";
import { animalPoint } from "./regional.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import {
  huntingDamageBonus,
  huntingStealth,
  skillStep,
} from "./progression.ts";
import { ensureResidents } from "./residents.ts";
import { joinTown } from "./multiplayer.ts";
import { founderId } from "./character-control.ts";
import { animals } from "./field-data.ts";
import { withTools } from "./tool-fixture.ts";

const veteran = 50 * skillStep;

test("a spear throw pays both skills once, a miss or a defeated target pays neither", () => {
  for (const miss of [false, true]) {
    const run = preset("spear-hunt"),
      w = run.world,
      p = w.players[0];
    if (miss) p.aimSeed = 1600;
    command(w, p, { op: "toggleWeapon" });
    command(w, p, { op: "go", key: "animal0" });
    assert.equal(p.skills.hunting, miss ? 0 : 7);
    assert.equal(p.skills.throwing, miss ? 0 : 1);
    assert.equal(p.weaponXP.spear, 0);
    w.t += 50;
    command(w, p, { op: "go", key: "animal0" });
    assert.equal(p.skills.hunting, miss ? 0 : 7);
  }
});
test("small, medium and large quarry award a separate kill payment and prevent repeat claims", () => {
  for (const [id, bonus] of [
    ["bluebird", 5],
    ["fox", 10],
    ["goat", 15],
  ] as const) {
    const w = world(7),
      p = w.players[0],
      i = animals.findIndex((a) => a.id === id);
    withTools(p);
    p.zone = animals[i].zone === "town" ? p.name : animals[i].zone;
    p.sharp = 100;
    Object.assign(p, animalPoint(i, w.t, w, p.zone));
    for (let n = 0; n < 2; n++) {
      huntAnimal(w, p, "wild-" + i);
      assert.equal(p.skills.hunting, bonus + 2, id);
      w.t += 20;
    }
  }
});
test("each hunter's reduced detection distance is independent; rolls, jumps and swings still startle", () => {
  const w = world(3),
    p = w.players[0],
    a = w.prey[0];
  p.skills.hunting = veteran;
  const base = 116;
  assert.ok(huntingStealth(veteran) > 0);
  assert.equal(awareness(p, w.t, base), base * (1 - huntingStealth(veteran)));
  const gap = (base + awareness(p, w.t, base)) / 2;
  Object.assign(p, { x: a.x - gap, y: a.y });
  a.until = 100;
  tickPrey(w);
  assert.equal(a.fleeUntil, 0);
  for (const motion of ["jumpUntil", "rollUntil"] as const) {
    p.motion[motion] = w.t + 1;
    assert.ok(awareness(p, w.t, base) > base);
    p.motion[motion] = 0;
  }
  p.anim = w.t + 5;
  assert.ok(awareness(p, w.t, base) > base);
  p.anim = 0;
  const q = joinTown(w, 2);
  Object.assign(q, { zone: a.zone, x: a.x + base - 1, y: a.y });
  assert.ok(dist(q, a) > dist(p, a));
  const before = a.x;
  tickPrey(w);
  assert.ok(a.fleeUntil > w.t && a.x < before);
  const i = animals.findIndex((a) => a.id === "bluebird");
  const pt = animalPoint(i, w.t, w, p.zone);
  q.zone = q.name;
  Object.assign(p, { x: pt.x - 141, y: pt.y });
  tickGame(w);
  assert.equal(w.habitats.game[p.zone + "-" + i], undefined);
  p.skills.hunting = 0;
  tickGame(w);
  assert.ok(w.habitats.game[p.zone + "-" + i].fleeUntil > 0);
});

test("hunting damage applies to boars and prey, never ordinary monster attacks", () => {
  const losses = [];
  for (const xp of [0, veteran]) {
    const w = world(17),
      p = w.players[0],
      b = w.boars[0],
      a = w.prey[0];
    withTools(p);
    p.skills.hunting = xp;
    const before = b.hp;
    attack(w, p, b);
    assert.equal(b.target, p.id);
    const expected = Math.round(10 * (1 + huntingDamageBonus(xp)));
    assert.equal(before - b.hp, expected);
    const rabbit = a.hp;
    hitPrey(w, p, a, 10);
    assert.equal(rabbit - a.hp, Math.min(rabbit, expected));
    const hunt = p.skills.hunting;
    losses.push(swingWeapon(w, p, { x: 0, y: 0, kind: "wolf" }));
    assert.equal(p.skills.hunting, hunt);
  }
  assert.equal(losses[0], losses[1]);
  assert.ok(huntingDamageBonus(veteran) > 0);
});

test("participant credit follows the original hunter through a switch, checkpoint and guard finish", () => {
  const run = preset("spear-hunt"),
    w = run.world,
    p = w.players[0],
    b = w.boars[0];
  p.workers = 1;
  ensureResidents(p);
  hitBoar(w, p, b, 3);
  hitBoar(w, p, b, 3);
  assert.equal(p.skills.hunting, 4);
  command(w, p, { op: "switchCharacter", i: p.residents[0].id });
  assert.notEqual(p.controlledCharacterId, undefined);
  assert.equal(p.skills.hunting, 0);
  const saved = encodeRun(run);
  const copy = decodeRun(saved).world,
    h = copy.players[0],
    prey = copy.boars[0];
  hitBoar(copy, h, prey, 999, 123);
  assert.equal(h.skills.hunting, 0);
  assert.equal(h.founder!.skills.hunting, 19);
  assert.equal(prey.hunt, undefined);
  command(copy, h, { op: "switchCharacter", i: founderId });
  assert.equal(h.skills.hunting, 19);
  const invalid = JSON.parse(saved);
  const hunters = invalid.world.boars[0].hunt.hunters;
  hunters.push(hunters[0]);
  assert.throws(() => decodeRun(JSON.stringify(invalid)));
});

test("two hunters share credit once, healed HP cannot pay a second time, respawn resets the record", () => {
  const w = world(44),
    p = w.players[0],
    q = joinTown(w, 2);
  const b = w.boars.find((a) => a.zone === "Outskirts")!;
  p.zone = q.zone = b.zone;
  hitBoar(w, p, b, 4);
  b.hp += 4;
  hitBoar(w, p, b, 4);
  assert.equal(p.skills.hunting, 2);
  hitBoar(w, p, b, 2);
  const copy = restoreWorld(JSON.parse(JSON.stringify(w)));
  const prey = copy.boars[w.boars.indexOf(b)];
  hitBoar(copy, copy.players[q.id], prey, 999);
  assert.equal(copy.players[0].skills.hunting, 19);
  assert.equal(copy.players[q.id].skills.hunting, 17);
  hitBoar(copy, copy.players[q.id], prey, 999);
  assert.equal(copy.players[q.id].skills.hunting, 17);
  copy.t = prey.respawn;
  tickWildlife(copy);
  assert.ok(prey.hp > 0);
  hitBoar(copy, copy.players[q.id], prey, 999);
  assert.equal(copy.players[q.id].skills.hunting, 34);
  assert.equal(copy.players[0].skills.hunting, 19);
});

test("Hunting scales both improvised weapons in either mode on wild animals", () => {
  for (const key of ["branch", "pebble", "branchMelee", "pebbleMelee"]) {
    const losses = [0, veteran].map((xp) => {
      const w = preset("small-game").world,
        p = w.players[0],
        rabbit = w.prey[0];
      p.skills.hunting = xp;
      Object.assign(p, { x: rabbit.x - 80, y: rabbit.y });
      command(w, p, { op: "readyWeapon", key });
      const before = rabbit.hp;
      command(w, p, { op: "go", key: "animal0" });
      assert.equal(p.skills.hunting, xp + 2, key);
      assert.equal(p.skills.throwing, key.endsWith("Melee") ? 0 : 1, key);
      return before - rabbit.hp;
    });
    assert.ok(losses[1] > losses[0], key);
  }
});
