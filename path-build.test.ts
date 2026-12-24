import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  tick,
  restoreWorld,
  world,
  site,
  covered,
  type Player,
} from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { previewPath } from "./path-build.ts";
import { defaultPaths, pathId, pathCenter, pathsFor } from "./paths.ts";
import { joinTown } from "./multiplayer.ts";
import { worldPatch, applyWorldPatch, viewFor } from "./world-wire.ts";

const strip = Array.from({ length: 10 }, (_, i) => pathId(-128 + i * 32, -48));
const stone = (p: Player) => p.stone + p.storage.stone + p.pending.stone;
test("Dirt, paving, refunds, undo and checkpoint restoration conserve stone and building slots", () => {
  const run = preset("roads"),
    w = run.world,
    p = w.players[0],
    count = p.buildings.length;
  const draw = (key: string) =>
    command(w, p, { op: "path", key, cells: strip });
  draw("dirt");
  assert.equal(stone(p), 100);
  assert.ok(strip.every((i) => p.paths[i] === "dirt"));
  const quote = previewPath(w, p, "cobble", strip);
  assert.equal(quote.cost, 20);
  draw("cobble");
  assert.deepEqual([p.stone, p.storage.stone], [0, 80]);
  draw("cobble");
  assert.equal(stone(p), 80);
  const loaded = decodeRun(encodeRun(run)).world,
    q = loaded.players[0];
  assert.deepEqual(q.paths, p.paths);
  command(loaded, q, { op: "path", key: "undo" });
  assert.equal(stone(q), 100);
  assert.ok(strip.every((i) => q.paths[i] === "dirt"));
  draw("erase");
  assert.equal(stone(p), 100);
  assert.ok(strip.every((i) => !p.paths[i]));
  draw("undo");
  assert.equal(stone(p), 80);
  draw("undo");
  assert.equal(stone(p), 80);
  assert.equal(p.buildings.length, count);
  assert.equal(p.projects.length, 0);
});

test("Blocked cells are skipped and material shortages reject the complete stroke", () => {
  const w = world(1, true),
    p = w.players[0],
    id = strip[0];
  const draw = (key: string, cells: number[]) =>
    command(w, p, { op: "path", key, cells });
  p.stone = 10;
  draw("cobble", [id]);
  assert.equal(p.paths[id], undefined);
  p.buildings.push(site("bench", -250, -100));
  draw("cobble", strip);
  assert.equal(p.stone, 10);
  assert.ok(strip.every((i) => !p.paths[i]));
  const tree = w.nodes.find((n) => n.zone === p.name && n.kind === "tree")!;
  const blocked = [
    pathId(tree.x, tree.y),
    pathId(-250, -100),
    pathId(-830, 280),
    pathId(0, 800),
    pathId(204, -318),
  ];
  draw("cobble", [id, ...blocked]);
  assert.equal(p.paths[id], "cobble");
  assert.ok(blocked.every((i) => !p.paths[i]));
  assert.equal(p.stone, 8);
  for (const cells of [
    [id, id],
    [id, -1],
    [id, 0.1],
    Array.from({ length: 129 }, (_, i) => id + i),
  ])
    draw("erase", cells);
  assert.equal(p.paths[id], "cobble");
  assert.equal(p.stone, 8);
});

test("Growth waits for removal, edible plants and flowers clear immediately, and no new harvest is granted", () => {
  const w = world(2, true),
    p = w.players[0],
    tree = w.nodes.find(
      (n) => n.zone === p.name && n.kind === "tree" && n.y < 0,
    )!;
  const grass = w.nodes.find((n) => n.zone === p.name && n.kind === "grass")!;
  const flower = w.habitats.colonies[p.name].flowers[0];
  const cells = [tree, grass, flower].map((n) => pathId(n.x, n.y));
  tree.ready = 2;
  command(w, p, { op: "path", key: "dirt", cells });
  assert.ok(cells.every((id) => p.paths[id] === "dirt"));
  assert.ok(grass.ready > w.t);
  assert.equal(p.fiber, 0);
  assert.equal(flower.stage, "seed");
  tick(w);
  tick(w);
  tick(w);
  assert.equal(covered(w, tree), true);
  assert.equal(tree.ready, 2);
  command(w, p, { op: "path", key: "erase", cells });
  tick(w);
  assert.equal(tree.ready, 0);
  assert.equal(covered(w, tree), false);
});

test("A building clears and refunds only its footprint, with no undo underneath", () => {
  const run = preset("roads"),
    w = run.world,
    p = w.players[0];
  command(w, p, { op: "path", key: "cobble", cells: strip });
  const before = stone(p);
  command(w, p, { op: "build", key: "crate", ...pathCenter(strip[4]) });
  assert.equal(p.projects.length, 1, p.notice);
  assert.equal(p.paths[strip[4]], undefined);
  assert.equal(p.paths[strip[0]], "cobble");
  assert.equal(
    stone(p) - before,
    2 * strip.filter((id) => !p.paths[id]).length,
  );
  assert.equal(p.pathUndo, undefined);
});

test("Old saves and checkpoints get clear roads without reindexing, resetting hits or advancing timers", () => {
  const run = preset("fresh"),
    w = run.world;
  assert.ok(w.nodes.every((n) => !defaultPaths(n.zone)[pathId(n.x, n.y)]));
  const index = w.nodes.findIndex(
    (n) => n.zone === "Outskirts" && n.kind === "tree",
  );
  const n = w.nodes[index];
  Object.assign(n, { x: 131, y: 0, ready: 785, hits: 3 });
  for (const p of w.players) Reflect.deleteProperty(p, "paths");
  const a = restoreWorld(JSON.parse(JSON.stringify(w)));
  const b = decodeRun(encodeRun(run)).world;
  for (const state of [a, b]) {
    const moved = state.nodes[index];
    assert.equal(state.nodes.length, w.nodes.length);
    assert.deepEqual([moved.kind, moved.hits, moved.ready], ["tree", 3, 785]);
    assert.equal(
      pathsFor(state, moved.zone)[pathId(moved.x, moved.y)],
      undefined,
    );
    assert.ok(Object.keys(state.players[0].paths).length);
  }
  assert.deepEqual(a.nodes[index], b.nodes[index]);
});
test("Guest views see path patches and visitors cannot edit or reuse the owner's undo", () => {
  const w = world(3, true),
    p = w.players[0],
    guest = joinTown(w, 2);
  guest.zone = p.name;
  const prior = JSON.parse(JSON.stringify(viewFor(w, guest.id)));
  const cells = [strip[0]];
  command(w, p, { op: "path", key: "dirt", cells });
  command(w, guest, { op: "path", key: "erase", cells });
  command(w, guest, { op: "path", key: "undo" });
  const next = JSON.parse(JSON.stringify(viewFor(w, guest.id)));
  const patched = applyWorldPatch(prior, worldPatch(prior, next));
  assert.equal(patched.players[0].paths[strip[0]], "dirt");
  assert.equal(patched.players[0].pathUndo, undefined);
  assert.equal(guest.paths[strip[0]], undefined);
  assert.equal(prior.players[0].paths[strip[0]], undefined);
});
test("Checkpoint validation rejects impossible paving and invalid undo indices", () => {
  const run = preset("roads"),
    p = run.world.players[0];
  p.paths = { ...p.paths, [strip[0]]: "boardwalk" };
  assert.throws(() => decodeRun(encodeRun(run)), /town paths/);
  delete p.paths[strip[0]];
  p.pathUndo = { cells: [-1], before: ["cobble"] };
  assert.throws(() => decodeRun(encodeRun(run)), /town paths/);
});
