import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  covered,
  isBuildable,
  site,
  tick,
  world,
  plans,
  type Kind,
} from "./world.ts";
import { buildingHeight, buildingWidth, overlaps } from "./footprints.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { applyNodeChanges, nodeChanges } from "./node-updates.ts";
import {testBuilder} from "./tool-fixture.ts";
import { duration,constructionWork } from "./construction.ts";

test("close placement uses painted dimensions on both the preview and build command", () => {
  const w = preset("priorities").world,
    p = w.players[0];
  const rack = p.buildings[0];
  assert.equal(rack.kind, "rack");
  assert.equal(buildingHeight("rack"), 93);
  assert.equal(buildingHeight("weaver"), 82);
  assert.ok(Math.round(buildingWidth("weaver")) === 80);
  const point = (dx: number) => ({ x: rack.x + dx, y: rack.y });
  assert.equal(isBuildable(w, p, point(87), "weaver"), false);
  assert.equal(isBuildable(w, p, point(88), "weaver"), true);
  assert.equal(isBuildable(w, p, point(87), "bench"), true);
  command(w, p, { op: "build", key: "weaver", ...point(87) });
  assert.equal(p.projects.length, 0);
  command(w, p, { op: "build", key: "weaver", ...point(88) });
  assert.equal(p.projects.length, 1);
  assert.equal(isBuildable(w, p, point(105), "crate"), false);
  command(w, p, { op: "priorities", key: "build,food", i: 0 });
  for (let i = 0; i < 500 && p.projects.length; i++) tick(w);
  assert.ok(p.buildings.some((b) => b.kind === "weaver"));
  tick(w);
  assert.equal(p.residents[0].job, "food");
});

test("mirrored outlines and reserved plans reject actual intersections", () => {
  const w = preset("priorities").world,
    p = w.players[0],
    rack = p.buildings[0];
  const pt = { x: rack.x + 18, y: rack.y + 78 };
  w.nodes = [];
  assert.equal(isBuildable(w, p, pt, "weaver"), false);
  assert.equal(isBuildable(w, p, pt, "weaver", true), true);
  command(w, p, { op: "build", key: "weaver", ...pt, flip: true });
  assert.equal(p.projects[0].flip, true);
  assert.ok(!isBuildable(w, p, pt, "crate"));
  for (const kind of Object.keys(plans) as Kind[]) {
    const a = site(kind, 0, 0),
      b = site("crate", 0, 0);
    assert.ok(overlaps(a, b), kind);
    for (const y of [-70, 0, 70])
      for (const x of [-100, 100]) {
        const near = { ...b, x, y, flip: true };
        assert.equal(overlaps(a, near), overlaps(near, a), kind);
      }
  }
});

test("a crowded upgrade still works and retains the fitting exterior", () => {
  const w = world(5, true),
    p = w.players[0];
  const b = { ...site("house", 0, 0), uid: 5 };
  const other = site("crate", 110, 0);
  while (overlaps(b, other)) other.x++;
  while (!overlaps(b, other)) other.x--;
  other.x++;
  assert.ok(overlaps({ ...b, level: 2 }, other));
  p.buildings.push(b, other);
  command(w, p, { op: "upgrade", i: 0 });
  Object.assign(p.projects[0], { stage: 2, progress: duration(p.projects[0])-2, paid: { plank: 4 } });
  constructionWork(w,p,testBuilder(p,b),p.projects[0]);
  assert.equal(b.level, 2);
  assert.equal(b.exteriorLevel, 1);
  assert.ok(!overlaps(b, other));
});

test("resource cover follows the site instead of erasing an adjacent patch", () => {
  const w = preset("priorities").world,
    p = w.players[0],
    b = p.buildings[0];
  const fern = w.nodes.find((n) => n.kind === "fern" && n.zone === p.name)!;
  Object.assign(fern, { x: b.x + 68, y: b.y - 4, ready: 1, hits: 1 });
  assert.equal(covered(w, fern), false);
  tick(w);
  assert.equal(fern.ready, 0);
  Object.assign(fern, { x: b.x + 12, y: b.y - 8, ready: 1, hits: 1 });
  tick(w);
  assert.ok(fern.ready);
});

test("network node snapshots include absolute growth deadlines and clear mature plants", () => {
  const w = world(),
    copy = world();
  const patch = w.nodes.find((n) => n.kind === "reed")!;
  const i = w.nodes.indexOf(patch);
  patch.ready = 3247;
  patch.hits = 1;
  w.nodes[1].hits = 3;
  applyNodeChanges(copy.nodes, nodeChanges(w.nodes));
  assert.equal(copy.nodes[i].ready, 3247);
  assert.equal(copy.nodes[1].hits, 3);
  patch.ready = 0;
  patch.hits = 0;
  applyNodeChanges(copy.nodes, nodeChanges(w.nodes));
  assert.equal(copy.nodes[i].ready, 0);
  assert.equal(copy.nodes[i].hits, 0);
});

test("checkpoint rejects duplicate, unknown or contradictory fallback jobs", () => {
  const run = preset("priorities");
  command(run.world, run.world.players[0], {
    op: "priorities",
    key: "build,food",
    i: 0,
  });
  const copy = decodeRun(encodeRun(run));
  assert.deepEqual(copy.world.players[0].residents[0].priorities, [
    "build",
    "food",
  ]);
  for (const list of [
    ["build", "food", "food"],
    ["food", "invalid"],
    ["food", "idle"],
    ["wood", "build"],
  ]) {
    const saved = JSON.parse(encodeRun(run));
    saved.world.players[0].residents[0].priorities = list;
    assert.throws(() => decodeRun(JSON.stringify(saved)));
  }
});
