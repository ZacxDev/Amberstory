import test from "node:test";
import assert from "node:assert/strict";
import {
  terrainAt,
  terrainCenter,
  terrainCell,
  createTerrain,
  validTerrain,
  onLand,
  riverCourse,
} from "./terrain.ts";
import { world, isBuildable, tick, dist } from "./world.ts";
import { pathBonus, pathId } from "./paths.ts";
import { preset } from "./playtest.ts";
import { approach } from "./residents.ts";

test("shared river geometry separates accessible gravel, shallow water and the deep channel", () => {
  const terrain = createTerrain(23);
  const at = (x: number, y: number) => terrainAt("Amberfall", x, y, terrain);
  const bank = onLand(0, 565);
  const gravel = at(0, bank.y - 15);
  assert.ok(gravel.flint && gravel.walkable && !gravel.buildable);
  assert.ok(gravel.moisture > at(0, 0).moisture);
  assert.ok(gravel.elevation < at(0, 0).elevation);
  assert.equal(at(0, bank.y).walkable, true);
  assert.equal(at(0, bank.y + 1).walkable, false);
  const shallow = at(0, bank.y + 35);
  assert.equal(shallow.surface, "shallows");
  assert.ok(
    !shallow.walkable &&
      !shallow.buildable &&
      !shallow.flint &&
      shallow.depth > 0,
  );
  for (const point of riverCourse) {
    const t = at(point.x, point.y);
    assert.ok(t.depth > 99.99 && !t.walkable && t.walk === 0 && t.wheels === 0);
    assert.ok(Math.abs(Math.hypot(t.flow.x, t.flow.y) - 1) < 1e-9);
  }
});
test("seeded terrain remains fixed across queries and town edits stay local", () => {
  const state = createTerrain(1);
  const surfaces = (s: typeof state) =>
    Array.from({ length: 100 }, (_, i) => {
      const x = i * 12 - 865;
      return terrainAt("Amberfall", x, onLand(x, 565).y - 16, s).surface;
    });
  const first = surfaces(state);
  assert.notDeepEqual(first, surfaces(createTerrain(5174)));
  assert.deepEqual(first, surfaces(JSON.parse(JSON.stringify(state))));
  const cell = terrainCell(-9, 75),
    at = terrainCenter(cell);
  assert.equal(terrainCell(at.x, at.y), cell);
  state.edits.Amberfall = { [cell]: { surface: "mud", height: 5 } };
  assert.equal(validTerrain(state), true);
  const changed = terrainAt("Amberfall", at.x, at.y, state),
    other = terrainAt("Willowmere", at.x, at.y, state);
  assert.equal(other.surface, "grass");
  assert.equal(changed.surface, "mud");
  assert.ok(Math.abs(changed.elevation - other.elevation - 5) < 1e-9);
  assert.ok(changed.slope > other.slope);
  for (const edit of [
    { surface: "river" },
    { surface: ["mud"] },
    { height: Infinity },
    { height: 101 },
    { slope: 3 },
    {},
  ])
    assert.equal(
      validTerrain({ ...state, edits: { Amberfall: { [cell]: edit } } }),
      false,
    );
  assert.equal(validTerrain({ ...state, edits: { Town: {} } }), false);
  assert.equal(
    validTerrain({ ...state, edits: { Amberfall: { "-1": { height: 1 } } } }),
    false,
  );
});

test("players, carts and residents use the sampled surface and roads override it", () => {
  for (const [surface, walk, wheels] of [
    ["mud", 0.7, 0.4],
    ["sand", 0.85, 0.6],
    ["gravel", 0.95, 0.85],
  ] as const) {
    for (const hitched of [false, true]) {
      const w = world(17),
        p = w.players[0];
      p.paths = {};
      Object.assign(p, { x: 0, y: 0, target: { x: 100, y: 0 } });
      Object.assign(p.cart, { built: hitched, hitched, zone: p.zone });
      w.terrain.edits[p.name] = { [terrainCell(0, 0)]: { surface } };
      tick(w);
      assert.ok(Math.abs(p.x - (hitched ? 6.5 * wheels : 10 * walk)) < 0.0001);
      const id = pathId(p.x, p.y);
      assert.equal(
        pathBonus({ [id]: "dirt" }, p, hitched, p.zone, w.terrain),
        1,
      );
      assert.equal(
        pathBonus({ [id]: "cobble" }, p, hitched, p.zone, w.terrain),
        hitched ? 1.6 : 1.15,
      );
    }
    const w = preset("priorities").world,
      p = w.players[0],
      r = p.residents[0];
    p.paths = {};
    p.buildings = [];
    p.projects = [];
    function speed() {
      Object.assign(r, { x: 0, y: 0 });
      approach(p, r, { x: 100, y: 0 }, 1);
      return dist(r, { x: 0, y: 0 });
    }
    const plain = speed();
    w.terrain.edits[p.name] = { [terrainCell(0, 0)]: { surface } };
    assert.ok(Math.abs(speed() / plain - walk) < 1e-9);
  }
});
test("placement validates the whole foundation edge, including soft terrain and steep ground", () => {
  const w = world(17),
    p = w.players[0];
  w.nodes = [];
  const at = { x: 0, y: 0 };
  assert.ok(isBuildable(w, p, at));
  const edge = terrainCell(-20, 0);
  w.terrain.edits[p.name] = { [edge]: { surface: "sand" } };
  assert.ok(!isBuildable(w, p, at));
  w.terrain.edits[p.name] = { [edge]: { height: 8 } };
  assert.ok(!isBuildable(w, p, at));
});
