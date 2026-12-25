import assert from "node:assert/strict";
import test from "node:test";
import { command, doors, names, restoreWorld, tick, world } from "./world.ts";
import { terrainAt } from "./terrain.ts";
import { pathId, defaultPaths } from "./paths.ts";
import { regions } from "./geography.ts";
import { flintDirection, objective, questTargets } from "./journal.ts";
import { nodeChanges, applyNodeChanges } from "./node-updates.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { axeGuide } from "./axe-guide.ts";
import { recipeGoal, recipeTarget } from "./craft-guide.ts";
import { dayTicks } from "./clock.ts";
import { flintReturn } from "./resource-calendar.ts";

test("every river reach has five reproducible loose flints on clear, walkable gravel", () => {
  const positions = (seed: number) => {
    const w = world(seed);
    const deposits = w.nodes.filter((n) => n.kind === "flintStone");
    for (const zone of [...names, ...regions.filter((z) => z !== "town")]) {
      const local = deposits.filter((n) => n.zone === zone);
      assert.equal(local.length, 5, zone);
      for (const n of local) {
        const ground = terrainAt(zone, n.x, n.y, w.terrain);
        assert.equal(ground.surface, "gravel");
        assert.equal(ground.walkable, true);
        assert.equal(defaultPaths(zone)[pathId(n.x, n.y)], undefined);
        assert.ok(
          w.nodes.every(
            (m) =>
              m === n ||
              m.zone !== zone ||
              Math.hypot(n.x - m.x, n.y - m.y) >= 21,
          ),
        );
      }
    }
    return deposits;
  };
  assert.deepEqual(positions(1), positions(1));
  assert.notDeepEqual(positions(1), positions(2));
  positions(5174);
  positions(0xffffffff);
});

test("flint taken before regrowth existed waits a full term through migration and sparse snapshots", () => {
  const run = preset("fresh");
  const w = run.world;
  const i = w.nodes.findIndex((n) => n.kind === "flintStone");
  const p = w.players[0];
  w.t = 5000;
  Object.assign(w.nodes[i], { x: -60, y: -45, ready: 100, hits: 1 });
  Object.assign(w.nodes[i + 1], { x: 108, y: 180 });
  p.target = { x: 108, y: 180 };
  p.focus = "flintStone";
  for (const migrated of [
    restoreWorld(JSON.parse(JSON.stringify(w))),
    decodeRun(encodeRun(run)).world,
  ]) {
    const n = migrated.nodes[i];
    const due = n.ready;
    assert.ok(due >= migrated.t + 180 * dayTicks && due <= migrated.t + 360 * dayTicks);
    assert.ok(terrainAt(n.zone, n.x, n.y, migrated.terrain).flint);
    const next = migrated.nodes[i + 1];
    assert.equal(migrated.players[0].target?.x, next.x);
    assert.equal(migrated.players[0].target?.y, next.y);
    migrated.t += dayTicks * 179;
    tick(migrated);
    const client = world(migrated.terrain.seed);
    applyNodeChanges(client.nodes, nodeChanges(migrated.nodes));
    assert.deepEqual(client.nodes[i], n);
    assert.equal(n.ready, due);
    assert.equal(n.hits, 1);
    migrated.t = due;
    tick(migrated);
    assert.deepEqual([n.ready, n.hits], [0, 0]);
  }
});

test("river flint returns on scattered, repeatable dates without spending the loot RNG", () => {
  const w = world(5174);
  w.seed = 77;
  const spent = w.nodes.filter((n) => n.kind === "flintStone");
  assert.equal(spent.length, 45);
  // A bare 1 is the marker older saves used for "gone for good".
  for (const n of spent) n.ready = n.hits = 1;
  tick(w);
  assert.equal(w.seed, 77);
  const days = spent.map((n) => (n.ready - w.t) / dayTicks);
  assert.ok(Math.min(...days) >= 179.9 && Math.max(...days) <= 360);
  assert.ok(Math.min(...days) < 210 && Math.max(...days) > 330);
  assert.equal(new Set(days).size, 45);
  const i = w.nodes.indexOf(spent[0]);
  assert.equal(flintReturn(w, i), flintReturn(w, i));
  assert.notEqual(flintReturn(w, i), flintReturn({ ...w, t: w.t + 1 }, i));
});

test("the opening quest and both guides follow finite flint across an unlocked exit", () => {
  const w = world(5174),
    p = w.players[0];
  p.customized = true;
  for (const n of w.nodes)
    if (n.zone === p.zone && n.kind === "flintStone") n.ready = n.hits = 1;
  const objectiveNow = () => objective(p, w.t, w.drops, w);
  assert.equal(objectiveNow().hint, "Outskirts");
  for (const recipe of [axeGuide("flintStone")!, recipeTarget("axe", p)!]) {
    assert.equal(recipeGoal(p, recipe, w).hint, "Outskirts");
  }
  const d = doors(p).find((d) => d.kind === objectiveNow().hint)!;
  command(w, p, { op: "go", key: d.kind, x: d.x, y: d.y });
  for (let j = 0; j < 120 && p.zone === p.name; j++) tick(w);
  assert.equal(p.zone, "Outskirts");
  const n = [...questTargets(w, p, objectiveNow().gather, true).keys()][0];
  assert.equal(n.kind, "flintStone");
  command(w, p, { op: "go", key: n.kind, x: n.x, y: n.y });
  for (let j = 0; j < 160 && !p.flintStone; j++) tick(w);
  assert.equal(p.flintStone, 1);
  for (const node of w.nodes)
    if (node.kind === "flintStone") node.ready = node.hits = 1;
  assert.equal(flintDirection(w, p).hint, undefined);
  assert.match(flintDirection(w, p).tip, /salvage/);
});
