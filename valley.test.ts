import test from "node:test";
import assert from "node:assert/strict";
import {
  world,
  restoreWorld,
  doors,
  tick,
  dist,
  command,
  travel,
} from "./world.ts";
import { region, regions, trails, route, nextExit, crossingBlocked } from "./geography.ts";
import { chapters } from "./chapters.ts";
import { questIds } from "./quest-rewards.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { onLand } from "./terrain.ts";
import { treasures } from "./treasure.ts";

test("Ten lines account for every existing quest and its description exactly once", () => {
  assert.equal(chapters.length, 10);
  assert.deepEqual(chapters.flatMap((c) => c.ids).sort(), [...questIds].sort());
  for (const chapter of chapters)
    for (const id of chapter.ids) assert.ok(chapter.steps[id]);
});
test("Maplevale roads connect each region and every return trail lands clear of the exit", () => {
  assert.deepEqual(route("Amberfall", "Ridge"), [
    "town",
    "Outskirts",
    "Deepwood",
    "Ridge",
  ]);
  assert.deepEqual(route("Willowfen", "Ridge"), [
    "Willowfen",
    "Crossroads",
    "Ridge",
  ]);
  assert.equal(nextExit("Willowfen/tent", "Ridge"), "Outside");
  for (const from of regions) {
    for (const to of regions) assert.equal(route(from, to).at(-1), to);
    for (const d of trails[from]) {
      const w = world(11),
        p = w.players[0];
      const target = region(d.kind);
      assert.deepEqual(onLand(d.x, d.y), { x: d.x, y: d.y });
      travel(p, from === "town" ? p.name : from, d.x, d.y);
      command(w,p,{op:"go",key:d.kind,x:d.x,y:d.y});
      tick(w);
      if (crossingBlocked(w,from,d.kind)) {
        assert.equal(region(p.zone), from);
        assert.match(p.notice,/Bridge unfinished/);
        assert.ok(route(from,target,undefined,w).length>2);
        continue;
      }
      assert.equal(region(p.zone), target);
      const back = doors(p).find((e) => region(e.kind) === from);
      assert.ok(back);
      assert.ok(dist(p, back) > 35);
      assert.deepEqual(onLand(p.x, p.y), { x: p.x, y: p.y });
      command(w, p, { op: "go", key: back.kind, x: back.x, y: back.y });
      for (let i = 0; i < 45 && region(p.zone) !== from; i++) tick(w);
      assert.equal(region(p.zone), from, from + " via " + d.kind);
    }
  }
});
test("A pre-valley campaign and checkpoint gain new terrain once without changing old deposits, gear, history or encounters", () => {
  const run = preset("cart"),
    w = run.world;
  w.nodes = w.nodes.filter((n) => !["Ridge", "Willowfen"].includes(n.zone));
  w.mobs = w.mobs.filter((n) => !["Ridge", "Willowfen"].includes(n.zone));
  w.nodes[0].hits = 1;
  const saved = encodeRun(run);
  for (const copy of [
    decodeRun(saved).world,
    restoreWorld(JSON.parse(saved).world),
  ]) {
    assert.deepEqual(copy.nodes.slice(0, w.nodes.length), w.nodes);
    assert.deepEqual(copy.mobs.slice(0, w.mobs.length), w.mobs);
    assert.deepEqual(copy.players[0].questHistory, w.players[0].questHistory);
    assert.deepEqual(copy.players[0].bag, w.players[0].bag);
    assert.equal(copy.nodes.length, world().nodes.length);
    copy.mobs = copy.mobs.filter((m) => m.zone !== "Ridge");
    assert.equal(
      restoreWorld(copy).mobs.filter((m) => m.zone === "Ridge").length,
      0,
    );
  }
});
test("New regions have personal discoveries, shared tents, distinct harvests and checkpoint-safe carts", () => {
  for (const scenario of ["willowfen", "ridge"] as const) {
    const run = preset(scenario),
      w = run.world,
      p = w.players[0];
    assert.ok(
      w.nodes.some(
        (n) =>
          n.zone === p.zone &&
          n.kind === (scenario === "ridge" ? "ore" : "reed"),
      ),
    );
    const tent = treasures(p, w).find((f) => f.kind === "camp")!;
    p.x = tent.x;
    p.y = tent.y;
    Object.assign(p.cart, { built: true, zone: p.zone, x: p.x, y: p.y });
    for (let i = 0; i < 8; i++) tick(w);
    const key = "landmark." + tent.key;
    assert.ok(p.discoveries.includes(key));
    assert.ok(!w.players[1].discoveries.includes(key));
    assert.equal(decodeRun(encodeRun(run)).world.players[0].cart.zone, p.zone);
    command(w, p, { op: "go", key: tent.key, x: p.x, y: p.y });
    tick(w);
    assert.ok(p.zone.endsWith("/tent"), p.zone);
    assert.equal(decodeRun(encodeRun(run)).world.players[0].zone, p.zone);
  }
});
