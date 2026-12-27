import test from "node:test";
import assert from "node:assert/strict";
import {
  command,
  mob,
  tick,
  restoreWorld,
  type Player,
  type World,
} from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { approach, ensureResidents } from "./residents.ts";
import { pathId, pathCenter } from "./paths.ts";
import {
  enclosed,
  fenceEdge,
  fenceEnds,
  fenceLine,
  nearestEdge,
  raidCrops,
  restoreFences,
} from "./fences.ts";
import { fieldReachable, fenceBlocked, fenceWaypoint } from "./fence-grid.ts";
import { dayTicks, hourTicks } from "./clock.ts";

const at = { x: 192, y: -120 },
  id = pathId(at.x, at.y);
const sides = (["N", "E", "S", "W"] as const).map((s) => fenceEdge(id, s));
const north = sides[0],
  east = sides[1];
function patch(p: Player, x = id) {
  return (p.fields.tiles[x] = {
    id: x,
    name: "North field",
    tilled: true,
    fertility: 78,
    history: [],
    plan: ["barley"],
    crop: "barley",
    sown: 0,
    ripe: 15000,
    debris: false,
    treated: false,
    weeds: false,
  });
}
function fixture() {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  p.wood = 20;
  return {
    run,
    w,
    p,
    act: (key: string, cells: number[]) =>
      command(w, p, { op: "fence", key, cells }),
  };
}
function simulate(w: World, n: number) {
  for (let j = 0; j < n; j++) tick(w);
}
test("shared panel IDs follow the 32 by 24 path grid and line drags connect at a corner", () => {
  assert.equal(north, fenceEdge(id - 128, "S"));
  assert.equal(east, fenceEdge(id + 1, "W"));
  assert.equal(nearestEdge({ x: 194, y: -131 }), north);
  assert.deepEqual(fenceEnds(north)[1], fenceEnds(east)[0]);
  assert.deepEqual(fenceLine(north, north - 6), [
    north,
    north - 2,
    north - 4,
    north - 6,
  ]);
  assert.deepEqual(fenceLine(east, east + 512), [east, east + 256, east + 512]);
  assert.deepEqual(fenceLine(east, -1), []);
});
test("wood is spent once per valid segment, no partial strokes or remote gate edits", () => {
  const { p, w, act } = fixture();
  for (const ids of [
    [north, north],
    [east, -1],
    [north, 1.2],
    [north, 2 ** 50],
    [],
    Array.from({ length: 65 }, (_, i) => 2 * i),
  ])
    act("place", ids);
  assert.equal(p.wood, 20);
  assert.deepEqual(p.fences, {});
  p.wood = 3;
  act("place", sides);
  assert.equal(p.wood, 3);
  p.wood = 20;
  const other = w.players[1];
  other.zone = p.name;
  other.wood = 6;
  command(w, other, { op: "fence", key: "place", cells: sides });
  assert.deepEqual(other.fences, {});
  act("place", sides);
  act("place", sides);
  assert.equal(p.wood, 16);
  assert.ok(enclosed(p, id));
  assert.ok(!fieldReachable(p, p, at));
  act("gate", [east]);
  assert.equal(p.wood, 14);
  act("toggle", [east]);
  assert.ok(!p.fences[east].open);
  Object.assign(p, at);
  act("toggle", [east]);
  assert.equal(enclosed(p, id), false);
  act("toggle", [east]);
  assert.ok(enclosed(p, id));
  act("remove", [north]);
  assert.equal(enclosed(p, id), false);
  assert.equal(p.wood, 14);
});
test("an enclosed field survives both loaders and rejects forged gates", () => {
  const { run, w, p, act } = fixture();
  act("place", sides);
  act("gate", [east]);
  for (const saved of [
    decodeRun(encodeRun(run)).world,
    restoreWorld(JSON.parse(JSON.stringify(w))),
  ]) {
    const q = saved.players[0];
    assert.deepEqual(q.fences, p.fences);
    assert.ok(enclosed(q, id));
  }
  for (const value of [
    { hp: 21 },
    { hp: -1 },
    { hp: 5, open: true },
    { hp: 0, gate: true, open: true },
    { hp: 5, gate: true, passing: 9 },
  ]) {
    const raw = JSON.parse(encodeRun(run));
    raw.world.players[0].fences[east] = value;
    assert.throws(() => decodeRun(JSON.stringify(raw)), /fence/);
  }
  const old = JSON.parse(JSON.stringify(p));
  delete old.fences;
  restoreFences(old);
  assert.deepEqual(old.fences, {});
});
test("closed fences block players and rolls, workers find their gate and automatically shut it", () => {
  const { w, p, act } = fixture();
  act("place", sides);
  act("gate", [east]);
  const outside = pathCenter(id + 1);
  assert.ok(fieldReachable(p, outside, at));
  Object.assign(p, outside);
  command(w, p, { op: "go", ...at });
  simulate(w, 8);
  assert.ok(p.x >= 208);
  command(w, p, { op: "roll", x: -1, y: 0 });
  simulate(w, 11);
  assert.ok(p.x >= 208);
  assert.equal(fenceWaypoint(p, p, at, "player"), undefined);
  assert.ok(fenceBlocked(p, { x: 160, y: -144 }, at));
  p.workers = 1;
  ensureResidents(p);
  const r = p.residents[0];
  Object.assign(r, pathCenter(id - 1));
  let reached = false;
  for (let i = 0; i < 100 && !reached; i++) reached = approach(p, r, at, 1);
  assert.ok(reached);
  assert.equal(pathId(r.x, r.y), id);
  assert.ok(p.fences[east].passing);
  simulate(w, 45);
  assert.ok(!p.fences[east].passing && !p.fences[east].open);
  act("toggle", [east]);
  command(w, p, { op: "go", ...at });
  simulate(w, 8);
  assert.equal(pathId(p.x, p.y), id);
});
test("rabbits seek an opening, eat one maturing crop and leave the soil recoverable", () => {
  const { w, p, act } = fixture();
  patch(p);
  act("place", sides);
  act("gate", [east]);
  w.t = 8 * hourTicks - 1;
  Object.assign(w.prey[0], pathCenter(id - 2));
  simulate(w, 240);
  assert.equal(p.fields.eaten, 0);
  assert.ok(p.fields.tiles[id].crop);
  act("remove", [east]);
  simulate(w, 650);
  assert.equal(p.fields.eaten, 1);
  const tile = p.fields.tiles[id];
  assert.equal(tile.crop, undefined);
  assert.ok(tile.debris && !tile.tilled);
  assert.equal(tile.fertility, 78);
  patch(p);
  simulate(w, 700);
  assert.equal(p.fields.eaten, 1);
});
test("boars can seek crops away from the player, guards discourage them and inactive towns are safe", () => {
  for (const guard of [false, true]) {
    const { w, p } = fixture();
    patch(p);
    w.t = dayTicks + 8 * hourTicks - 1;
    p.zone = "Outskirts";
    Object.assign(w.boars[0], pathCenter(id + 3));
    if (guard) {
      p.workers = 1;
      ensureResidents(p);
      Object.assign(p.residents[0], at, { job: "guard" });
    }
    tick(w);
    if (guard) {
      assert.equal(p.fields.grazer, undefined);
      continue;
    }
    assert.equal(p.fields.grazer?.kind, "boar");
    p.offline = true;
    simulate(w, 180);
    assert.equal(p.fields.eaten, 0);
    p.offline = false;
    simulate(w, 180);
    assert.equal(p.fields.eaten, 1);
  }
});
test("guarded fields defer crop theft, then raiders force the gate and steal only one plant each", () => {
  const { w, p, act } = fixture();
  patch(p);
  act("place", sides);
  act("gate", [east]);
  w.t = 15000;
  const m = { ...mob(p.name, "npc3", 110, -120), route: 0 };
  p.underAttack = true;
  p.wallHP = 5;
  assert.equal(raidCrops(w, p, m), false);
  p.wallHP = 0;
  for (let i = 0; i < 400 && !m.pillaged; i++) {
    w.t++;
    raidCrops(w, p, m);
  }
  assert.ok(m.pillaged);
  assert.equal(p.fields.stolen, 1);
  assert.equal(p.fences[east].hp, 0);
  assert.ok(!enclosed(p, id));
  assert.ok(p.fields.tiles[id].debris);
  patch(p);
  assert.equal(raidCrops(w, p, m), false);
  p.underAttack = false;
  act("repair", [east]);
  assert.equal(p.wood, 13);
  assert.ok(enclosed(p, id));
});
test("an actual unopposed raider can trample an immature crop through the world loop", () => {
  const { w, p } = fixture();
  patch(p);
  w.t = 12000;
  w.mobs = [{ ...mob(p.name, "npc3", 230, -120), route: 0 }];
  p.underAttack = true;
  p.zone = "Outskirts";
  simulate(w, 23);
  assert.equal(p.fields.damaged, 1);
  assert.equal(p.fields.stolen, 0);
});

test("closing the only gate during a visit keeps the crop safe through a checkpoint", () => {
  const { run, w, p, act } = fixture();
  patch(p);
  act("place", sides);
  act("gate", [east]);
  Object.assign(p, pathCenter(id + 1));
  act("toggle", [east]);
  Object.assign(p, { x: 0, y: 65 });
  w.t = 8 * hourTicks - 1;
  Object.assign(w.prey[0], pathCenter(id - 4));
  tick(w);
  assert.equal(p.fields.grazer?.cell, id);
  Object.assign(p, pathCenter(id + 1));
  act("toggle", [east]);
  Object.assign(p, { x: 0, y: 65 });
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0];
  simulate(copy, 300);
  assert.ok(enclosed(q, id));
  assert.ok(q.fields.tiles[id].crop);
  assert.equal(q.fields.eaten, 0);
  assert.equal(q.fields.grazer?.cell, -1);
});

test("a planted settlement with no nearby wildlife receives only one seasonal visitor", () => {
  const w = preset("town").world,
    p = w.players[0];
  // This test isolates visitor eligibility from resident farm work.
  const spot = pathId(384, -216);
  p.fields.tiles = {};
  patch(p, spot);
  for (const a of [...w.prey, ...w.boars]) if (a.zone === p.name) a.hp = 0;
  w.t = 8 * hourTicks - 2;
  simulate(w, 2);
  const local = () => w.prey.filter((a) => a.zone === p.name && a.hp > 0);
  assert.equal(local().length, 1);
  local()[0].hp = 0;
  simulate(w, 5);
  assert.equal(local().length, 0);
  w.t = 21 * dayTicks + 8 * hourTicks - 2;
  simulate(w, 2);
  assert.equal(local().length, 0);
});
