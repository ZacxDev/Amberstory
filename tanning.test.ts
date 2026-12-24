import assert from "node:assert/strict";
import test from "node:test";
import { world, restoreWorld, command, site, tick } from "./world.ts";
import { tanTicks, tendRack } from "./tanning.ts";
import { objective } from "./journal.ts";
import { capacity } from "./inventory.ts";

test("tanning uses one carried hide per rack and takes 15 seconds, including across reload", () => {
  let w = world(),
    p = w.players[0];
  p.buildings.push(site("rack", 0, 45));
  p.hide = 2;
  p.storage.hide = 3;
  command(w, p, { op: "go", key: "rack", x: 0, y: 45 });
  const i = p.activeRack;
  const load = { op: "tan", key: "load", i, x: 0 };
  const collect = { op: "tan", key: "collect", i };
  assert.equal(p.hide, 2);
  const before = p.notice;
  command(w, p, load);
  assert.equal(p.notice, before, "the running batch already shows success");
  command(w, p, load);
  assert.equal(p.notice, "Rack occupied");
  assert.equal(p.hide, 1);
  assert.equal(p.storage.hide, 3);
  assert.equal(objective(p, w.t).title, "Tanning in progress");
  for (let n = 0; n < 299; n++) tick(w);
  command(w, p, collect);
  assert.equal(p.leather, 0);
  w = restoreWorld(JSON.parse(JSON.stringify(w)));
  p = w.players[0];
  tick(w);
  assert.equal(objective(p, w.t).title, "Collect leather");
  assert.equal(p.leather, 0);
  command(w, p, load);
  assert.equal(p.hide, 1);
  command(w, p, collect);
  command(w, p, collect);
  assert.equal(p.leather, 1);
  assert.equal(p.storage.hide, 3);
  assert.equal(p.buildings[0].batch, undefined);
});
test("rack checks proximity, slot contents, worker occupancy, and room for leather", () => {
  const w = world(),
    p = w.players[0],
    rack = site("rack", 0, 40);
  p.buildings.push(rack);
  p.hide = 1;
  p.wood = 1;
  command(w, p, { op: "go", key: "rack", x: rack.x, y: rack.y });
  const i = p.activeRack,
    load = { op: "tan", key: "load", i, x: 0 };
  command(w, p, { ...load, x: 1 });
  p.x = 260;
  command(w, p, load);
  p.x = 0;
  assert.equal(p.hide, 1);
  p.storage.hide = 1;
  tendRack(w, p, p);
  command(w, p, load);
  assert.equal(p.hide, 1);
  w.t += tanTicks;
  tendRack(w, p, p);
  assert.equal(p.storage.leather, 1);
  command(w, p, load);
  assert.equal(p.hide, 0);
  w.t += tanTicks;
  p.wood = capacity(p) * 20;
  command(w, p, { op: "tan", key: "collect", i });
  assert.ok(rack.batch);
  assert.equal(p.leather, 0);
  p.wood -= 20;
  command(w, p, { op: "tan", key: "collect", i });
  assert.equal(p.leather, 1);
});

test("a worker batch can be collected by hand after the tanner leaves", () => {
  const w = world(),
    p = w.players[0],
    rack = site("rack", 0, 40);
  p.buildings.push(rack);
  p.storage.hide = 1;
  tendRack(w, p, p);
  assert.equal(rack.batch?.worker, true);
  for (let n = 0; n < tanTicks; n++) tick(w);
  command(w, p, { op: "go", key: "rack", x: 0, y: 40 });
  command(w, p, { op: "tan", key: "collect", i: p.activeRack });
  assert.equal(p.leather, 1);
  assert.equal(p.storage.leather, 0);
  assert.equal(rack.batch, undefined);
});

test("a full town keeps the finished leather on the rack until it fits", () => {
  const w = world(9, true),
    p = w.players[0],
    rack = { ...site("rack", 0, 0), uid: 2, batch: { worker: true, ready: 1 } };
  p.buildings.push({ ...site("crate", 200, 50), uid: 1 }, rack);
  w.t = 40;
  p.storage.wood = 200;
  tendRack(w, p, rack);
  assert.ok(rack.batch);
  assert.equal(p.storage.leather, 0);
  assert.equal(p.townXP, 0);
  p.storage.wood -= 20;
  tendRack(w, p, rack);
  assert.equal(rack.batch, undefined);
  assert.equal(p.storage.leather, 1);
  assert.equal(p.townXP, 12);
  tendRack(w, p, rack);
  assert.equal(p.townXP, 12);
});
