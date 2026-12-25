import test from "node:test";
import assert from "node:assert/strict";
import { dayTicks, daylightTicks, hourTicks } from "./clock.ts";
import {
  world,
  site,
  command,
  travel,
  restoreWorld,
  isBuildable,
} from "./world.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { tickResidents } from "./residents.ts";
import { syncStorage } from "./storage.ts";
import {
  isLit,
  townSamples,
  tickLighting,
  lightAt,
  lightSources,
  lightCoverage,
  nightFuel,
  placementReason,
  validLighting,
} from "./lighting.ts";

test("A torch travels with the player, powers down at dawn, and costs exactly its illuminated time", () => {
  const w = world(42, true),
    p = w.players[0];
  w.players = [p];
  p.wood = 2;
  p.fiber = 2;
  command(w, p, { op: "makeTorch" });
  assert.equal(p.wood, 1);
  assert.equal(p.fiber, 1);
  assert.equal(p.lighting.torch, 12000);
  assert.equal(isLit(w, p.zone, p), false);
  w.t = daylightTicks;
  travel(p, "Ridge");
  assert.ok(isLit(w, p.zone, p));
  assert.ok(!isLit(w, p.name, p));
  w.t++;
  tickLighting(w, p);
  assert.equal(p.lighting.torch, nightFuel - 1);
  command(w, p, { op: "carryLight", key: "off" });
  w.t++;
  tickLighting(w, p);
  assert.equal(p.lighting.torch, nightFuel - 1);
  p.field.crafted.lantern = 1;
  command(w, p, { op: "carryLight", key: "lantern" });
  assert.equal(lightSources(w, p.zone)[0].radius, 240);
  w.t = dayTicks;
  assert.ok(!isLit(w, p.zone, p));
});
test("Placement validates the terrain and purchases once. Campaign and checkpoint restores retain charges", () => {
  const run = preset("build"),
    w = run.world,
    p = w.players[0];
  const at = { x: 0, y: 65 },
    put = { op: "placeLight", key: "campfire", ...at };
  assert.equal(placementReason(w, p, "campfire", at), "");
  const wood = p.wood;
  for (const key of [
    "constructor",
    "unknown",
    "beacon",
    "moonlamp",
    "wall-torch",
    "hearth-light",
  ])
    command(w, p, { ...put, key });
  command(w, p, { ...put, x: 10000 });
  assert.equal(p.wood, wood);
  assert.ok(isBuildable(w, p, at, "crate"));
  command(w, p, put);
  command(w, p, put);
  assert.equal(p.wood, wood - 2);
  assert.equal(p.lighting.fixtures.length, 1);
  assert.equal(isBuildable(w, p, at, "crate"), false);
  assert.ok(lightCoverage(w, p) > 0);
  w.t = daylightTicks;
  for (let n = 0; n < 100; n++) {
    w.t++;
    tickLighting(w, p);
  }
  const copy = decodeRun(encodeRun(run)).world;
  assert.deepEqual(copy.players[0].lighting, p.lighting);
  const next = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.equal(next.players[0].lighting.fixtures[0].fuel, 11900);
  const legacy = JSON.parse(JSON.stringify(w));
  delete legacy.players[0].lighting;
  assert.ok(validLighting(restoreWorld(legacy).players[0]));
  p.lighting.fixtures[0].fuel = -1;
  assert.throws(() => decodeRun(encodeRun(run)), /lighting/);
});
test("Dark fringes overlap; the permanent survey and actual night use the same ground samples", () => {
  const dim = { kind: "torch" as const, radius: 100, x: -110, y: 0 };
  assert.ok(lightAt([dim], { x: 0, y: 0 }) < 1);
  assert.equal(lightAt([dim, { ...dim, x: 110 }], { x: 0, y: 0 }), 1);
  const w = world(33, true),
    p = w.players[0];
  w.t = daylightTicks;
  for (const x of [-450, -150, 150, 450])
    for (const y of [-240, 0, 240])
      p.lighting.fixtures.push({
        uid: p.lighting.next++,
        kind: "moonlamp",
        x,
        y,
        fuel: 0,
      });
  assert.equal(lightCoverage(w, p), 100);
  assert.ok(townSamples.every((s) => isLit(w, p.name, s)));
});
test("Lamplighter tops up from town storage, falls back and returns before sunset without spending the player's pack", () => {
  const run = preset("priorities"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  p.storage.wood = 6;
  p.storage.food = 2;
  p.storage.fiber = 0;
  syncStorage(p);
  const at = { x: 180, y: 120 };
  Object.assign(r, at);
  p.lighting.fixtures.push({
    ...at,
    uid: p.lighting.next++,
    kind: "campfire",
    fuel: 0,
  });
  const before = p.wood;
  command(w, p, { op: "priorities", i: r.id, key: "lamp,food" });
  assert.equal(r.job, "lamp");
  for (let i = 0; i < 21; i++) {
    w.t++;
    tickResidents(w, p);
  }
  assert.equal(p.lighting.fixtures[0].fuel, nightFuel);
  assert.equal(p.storage.wood, 5);
  assert.equal(p.wood, before);
  assert.equal(r.job, "food");
  w.t = 12 * hourTicks;
  for (let i = 0; i < 24; i++) {
    w.t++;
    tickResidents(w, p);
  }
  assert.equal(p.lighting.fixtures[0].fuel, nightFuel * 2);
  assert.equal(p.storage.wood, 4);
  assert.ok(r.skills.lamp);
  assert.deepEqual(
    decodeRun(encodeRun(run)).world.players[0].residents[0].priorities,
    ["lamp", "food"],
  );
});
test("Lights on a wall, tower or hearth go dark when their supports are lost", () => {
  const w = world(11),
    p = w.players[0];
  w.t = daylightTicks;
  p.wallHP = 100;
  p.wall = 1;
  p.wood = 8;
  p.fiber = 2;
  p.stone = 4;
  p.plank = 4;
  p.buildings = [site("tower", 0, -135), site("house", -300, 0)];
  command(w, p, { op: "placeLight", key: "wall-torch", x: 588, y: 93 });
  command(w, p, { op: "placeLight", key: "beacon", x: 20, y: -145 });
  command(w, p, { op: "placeLight", key: "hearth-light", x: -300, y: 0 });
  assert.equal(p.lighting.fixtures.length, 3);
  assert.ok(isLit(w, p.name, { x: 0, y: -135 }));
  p.wallHP = 0;
  p.buildings = [];
  assert.deepEqual(lightSources(w, p.name), []);
});
test("A dusk load protects the entire night, including its last tick, and daylight never spends fuel", () => {
  const w = world(33, true),
    p = w.players[0];
  const at = { x: 0, y: 65 };
  p.wood = 4;
  p.stone = 1;
  command(w, p, { op: "placeLight", key: "campfire", ...at });
  const f = p.lighting.fixtures[0];
  for (w.t = 1; w.t <= daylightTicks; w.t++) tickLighting(w, p);
  assert.equal(f.fuel, nightFuel);
  for (; w.t < dayTicks; w.t++) tickLighting(w, p);
  assert.equal(f.fuel, 1);
  w.t = dayTicks - 1;
  assert.ok(isLit(w, p.name, at));
  w.t++;
  tickLighting(w, p);
  assert.equal(f.fuel, 0);
  command(w, p, { op: "refuelLight", i: f.uid });
  assert.equal(f.fuel, nightFuel);
  assert.equal(p.wood, 1);
});
test("A lamp's oil and a moonstone lamp's components are debited atomically and removal never refunds", () => {
  const w = world(48, true),
    p = w.players[0],
    at = { x: 0, y: 65 };
  p.wood = 5;
  p.copper = 1;
  p.stone = 2;
  p.plank = 2;
  p.food = 1;
  p.fiber = 1;
  p.field.pouch.moonstone = 1;
  command(w, p, { op: "placeLight", key: "moonlamp", ...at });
  assert.equal(p.plank, 2);
  assert.equal(p.field.pouch.moonstone, 1);
  p.field.pouch.resin = 1;
  command(w, p, { op: "placeLight", key: "moonlamp", ...at });
  assert.equal(p.plank, 0);
  assert.equal(p.field.pouch.moonstone, 0);
  assert.equal(p.field.pouch.resin, 0);
  const lamp = p.lighting.fixtures[0];
  command(w, p, { op: "removeLight", i: lamp.uid });
  assert.equal(p.plank, 0);
  command(w, p, { op: "placeLight", key: "lamppost", ...at });
  const post = p.lighting.fixtures[0];
  command(w, p, { op: "makeOil" });
  command(w, p, { op: "refuelLight", i: lamp.uid });
  assert.equal(p.lighting.oil, 2);
  command(w, p, { op: "refuelLight", i: post.uid });
  assert.equal(post.fuel, 2 * nightFuel);
  assert.equal(p.lighting.oil, 1);
  assert.equal(p.food + p.fiber, 0);
});
