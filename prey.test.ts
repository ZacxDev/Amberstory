import assert from "node:assert/strict";
import test from "node:test";
import { hitPrey, tickPrey } from "./prey.ts";
import { onLand } from "./terrain.ts";
import {
  command,
  dist,
  restoreWorld,
  site,
  tick,
  world,
  type World,
} from "./world.ts";

function advance(w: World, count = 1) {
  for (let i = 0; i < count; i++) {
    w.t++;
    tickPrey(w);
  }
}

test("rabbits and deer idle, move in both directions and face their stride", () => {
  const w = world(),
    p = w.players[0];
  p.zone = "Outskirts";
  const animals = w.prey.filter((a) => a.zone === p.zone);
  for (const a of animals) {
    const states = new Set<string>();
    for (let i = 0; i < 500; i++) {
      const x = a.x,
        y = a.y;
      advance(w);
      if (a.stride === 0) {
        assert.deepEqual([x, y], [a.x, a.y]);
        states.add("idle");
      } else if (Math.abs(a.x - x) > 0.01) {
        assert.equal(a.left, a.x < x);
        states.add(a.left ? "left" : "right");
      }
      assert.deepEqual({ x: a.x, y: a.y }, onLand(a.x, a.y));
    }
    assert.equal(states.size, 3);
  }
});

test("old saves gain wildlife, and unarmed clicks startle only local animals without attacking", () => {
  const saved = JSON.parse(JSON.stringify(world()));
  delete saved.prey;
  const w = restoreWorld(saved);
  const p = w.players[0],
    a = w.prey[0],
    hp = a.hp;
  const remote = w.prey.findIndex((b) => b.zone !== p.zone);
  command(w, p, { op: "go", key: "animal" + remote });
  assert.equal(w.prey[remote].fleeUntil, 0);
  const start = dist(a, p);
  command(w, p, { op: "go", key: "animal0" });
  tick(w);
  assert.ok(dist(a, p) > start);
  assert.equal(a.hp, hp);
  assert.equal(a.waryOf, -1);
  assert.equal(p.target, null);
});

test("fleeing prey avoid buildings and keep clear of a hunter after reload", () => {
  const w = world(),
    p = w.players[0],
    a = w.prey[0];
  Object.assign(p, { x: a.x - 30, y: a.y });
  const house = site("house", a.x + 105, a.y);
  p.buildings.push(house);
  hitPrey(w, p, a, 10);
  assert.ok(a.hp > 0);
  for (let i = 0; i < 45; i++) {
    advance(w);
    assert.ok(dist(a, house) >= 78);
  }
  assert.ok(dist(a, p) >= 310);
  const restored = restoreWorld(JSON.parse(JSON.stringify(w)));
  const hunter = restored.players[0],
    rabbit = restored.prey[0];
  Object.assign(hunter, { x: rabbit.x + 160, y: rabbit.y });
  advance(restored);
  assert.ok(dist(hunter, rabbit) > 170);
  assert.equal(rabbit.left, true);
});

test("a strong blow can defeat either species and respawn clears prior state", () => {
  const w = world(),
    p = w.players[0];
  p.zone = "Outskirts";
  const animals = w.prey.filter((a) => a.zone === p.zone);
  for (const a of animals) {
    hitPrey(w, p, a, 24);
    assert.equal(a.hp, 0);
  }
  w.t += 17998;
  advance(w);
  assert.ok(animals.every((a) => a.hp === 0));
  advance(w);
  assert.ok(animals.every((a) => a.hp > 0 && a.waryOf === -1));
});
