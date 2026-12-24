import assert from "node:assert/strict";
import test from "node:test";
import { pathId, defaultPaths, pathCenter, type PathMap } from "./paths.ts";
import { dist, site, world, tick } from "./world.ts";
import { approach } from "./residents.ts";
import { preset } from "./playtest.ts";
import { waypoint, routeSnapshot } from "./resident-routing.ts";

function lane(y: number): PathMap {
  const cells: PathMap = {};
  for (let x = -288; x <= 288; x += 32) cells[pathId(x, y)] = "cobble";
  return cells;
}

test("Player and handcart gain the local surface multiplier, including in a visited town", () => {
  for (const [surface, foot, cart] of [
    ["dirt", 1, 1],
    ["cobble", 1.15, 1.6],
  ] as const)
    for (const hitched of [true, false]) {
      const w = world(24),
        p = w.players[0],
        owner = w.players[1];
      p.zone = owner.name;
      owner.paths = { [pathId(0, 0)]: surface };
      Object.assign(p, { x: 0, y: 0, target: { x: 120, y: 0 } });
      Object.assign(p.cart, { built: hitched, hitched, zone: p.zone });
      tick(w);
      assert.equal(p.x, hitched ? 6.5 * cart : 10 * foot);
    }
});

test("A nearby cobble shortcut saves time but distant paving does not distract workers", () => {
  function run(paths: PathMap) {
    const p = preset("priorities").world.players[0],
      r = p.residents[0];
    p.paths = paths;
    p.buildings = [];
    p.projects = [];
    Object.assign(r, { x: -320, y: 0 });
    const target = { x: 320, y: 0 };
    let ticks = 0,
      maxY = 0;
    while (!approach(p, r, target, 1)) {
      maxY = Math.max(maxY, r.y);
      assert.ok(++ticks < 200);
    }
    return { ticks, maxY };
  }
  const direct = run({}),
    near = run(lane(24)),
    far = run(lane(120));
  assert.ok(near.ticks < direct.ticks);
  assert.ok(near.maxY > 12);
  assert.deepEqual(far, direct);
});

test("Changing the road or building layout invalidates a cached route without clipping a site", () => {
  const p = preset("priorities").world.players[0],
    r = p.residents[0];
  p.buildings = [];
  p.projects = [];
  Object.assign(r, { x: -320, y: 0 });
  const target = { x: 320, y: 0 };
  p.paths = lane(24);
  assert.equal(waypoint(p, r, target, p.paths)?.y, 24);
  assert.ok(routeSnapshot(r)?.path.length);
  p.paths = lane(-24);
  assert.equal(waypoint(p, r, target, p.paths)?.y, -24);
  const building = site("house", 0, -24);
  p.buildings.push(building);
  for (let i = 0; i < 200 && !approach(p, r, target, 1); i++)
    assert.ok(dist(r, building) >= 50);
  assert.ok(dist(r, target) <= 1);
});

test("Both travelling recruits and companions benefit from the Willowfen boardwalk", () => {
  const p = preset("party-copper").world.players[0],
    r = p.residents[0];
  const map = defaultPaths("Willowfen");
  const start = pathCenter(pathId(-256, -24));
  assert.equal(map[pathId(start.x, start.y)], "boardwalk");
  const move = (zone: string) => {
    Object.assign(r, start);
    r.escort!.zone = zone;
    approach(p, r, { x: start.x + 48, y: start.y }, 1);
    return dist(r, start);
  };
  assert.ok(Math.abs(move("Willowfen") / move("Deepwood") - 1.1) < 0.001);
  delete r.companion;
  assert.ok(Math.abs(move("Willowfen") / move("Deepwood") - 1.1) < 0.001);
});
