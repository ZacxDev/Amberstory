import { travel as moveFixture } from "./world.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { growthFrame } from "./growth.ts";
import { outskirtsNodes } from "./weaving-data.ts";
import { dryRoots, onLand } from "./terrain.ts";
import { command, dist, restoreWorld, tick, world } from "./world.ts";
import { preset } from "./playtest.ts";
import { objective, questTargets } from "./journal.ts";

test("Outskirts weaving patches occupy a new tail, never displacing existing home nodes", () => {
  const w = world();
  w.nodes.splice(w.nodes.findIndex((n) => n.zone === "Willowfen"));
  const added = outskirtsNodes();
  assert.deepEqual(w.nodes.slice(-added.length), added);
  assert.ok(added.filter((n) => n.kind === "reed").length >= 3);
  assert.ok(added.filter((n) => n.kind === "fern").length >= 2);
  for (const n of added) {
    assert.equal(n.zone, "Outskirts");
    assert.deepEqual(onLand(n.x, n.y), { x: n.x, y: n.y });
    assert.ok(dryRoots(n.x, n.y, 52));
    if (n.kind === "reed") assert.ok(onLand(n.x, 565).y - n.y <= 32);
    else
      assert.ok(
        w.nodes.some(
          (t) => t.zone === n.zone && t.kind === "tree" && dist(t, n) < 145,
        ),
      );
    assert.ok(added.every((a) => a === n || dist(a, n) > 65));
  }
  w.nodes.splice(-added.length);
  w.nodes.at(-1)!.ready = w.t + 1200;
  w.nodes.at(-1)!.hits = 1;
  const restored = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(restored.nodes.slice(0, w.nodes.length), w.nodes);
  assert.deepEqual(
    restored.nodes.slice(w.nodes.length, w.nodes.length + added.length),
    added,
  );
});

for (const [kind, seconds] of [
  ["reed", 7 * 1800],
  ["fern", 7 * 1800],
] as const) {
  test(
    kind +
      " progresses from cut to shoots to young leaves before the final mature sprite",
    () => {
      const deadline = seconds * 20;
      const frames = [0, 0.25, 0.6, 0.99].map((f) =>
        growthFrame(kind, deadline, deadline * f, seconds),
      );
      assert.deepEqual(
        frames.map((f) => f.stage),
        ["cut", "sprout", "growing", "growing"],
      );
      const mature = growthFrame(kind, 0, deadline, seconds);
      assert.equal(mature.stage, "mature");
      assert.equal(mature.remaining, 0);
      assert.ok(
        frames.every(
          (frame, i) =>
            frame.height < mature.height &&
            (!i || frame.height > frames[i - 1].height),
        ),
      );
      assert.equal(
        growthFrame(kind, deadline, deadline - 1, seconds).remaining,
        1,
      );
      assert.notEqual(
        growthFrame(kind, deadline, deadline, seconds).stage,
        "mature",
      );
    },
  );
  test(
    kind +
      " cannot be gathered early or double-picked, and renews while the Outskirts remain occupied",
    () => {
      const w = world(),
        p = w.players[0];
      w.players = [p];
      p.zone = "Outskirts";
      p.x = -310;
      p.y = 0;
      const patch = outskirtsNodes().find((n) => n.kind === kind)!;
      const i = w.nodes.findIndex(
        (n) =>
          n.kind === kind &&
          n.zone === p.zone &&
          n.x === patch.x &&
          n.y === patch.y,
      );
      const target = w.nodes[i];
      const click = { op: "go", key: kind, x: target.x, y: target.y };
      command(w, p, click);
      for (let step = 0; step < 120 && !target.ready; step++) tick(w);
      assert.equal(p[kind], 1);
      assert.equal(target.ready, w.t + seconds * 20);
      assert.ok(!questTargets(w, p, [kind]).has(target));
      const saved = restoreWorld(JSON.parse(JSON.stringify(w))),
        hero = saved.players[0],
        node = saved.nodes[i];
      assert.equal(node.ready, target.ready);
      saved.t = node.ready - 2;
      command(saved, hero, click);
      tick(saved);
      assert.equal(hero[kind], 1);
      assert.ok(node.ready);
      tick(saved);
      assert.equal(node.ready, 0);
      assert.equal(hero.zone, "Outskirts");
      command(saved, hero, click);
      command(saved, hero, click);
      tick(saved);
      assert.equal(hero[kind], 2);
    },
  );
}

test("the east path guides a depleted settlement to enough wild ingredients for one basket", () => {
  const w = preset("reeds").world,
    p = w.players[0];
  for (const n of w.nodes) {
    if (n.zone !== p.name || (n.kind !== "reed" && n.kind !== "fern")) continue;
    n.hits = 1;
    n.ready = w.t + 2300;
  }
  const goal = () => objective(p, w.t, w.drops, w);
  function go(key: string, { x, y }: { x: number; y: number }) {
    command(w, p, { op: "go", key, x, y });
    for (let i = 0; i < 250 && (p.target || p.harvest >= 0); i++) tick(w);
  }
  assert.equal(goal().hint, "Outskirts");
  go("Outskirts", { x: 465, y: 166 });
  assert.equal(p.zone, "Outskirts");
  for (let i = 0; i < 5; i++) {
    const [next] = questTargets(w, p, goal().gather).keys();
    assert.ok(next && (next.kind === "reed" || next.kind === "fern"));
    go(next.kind, next);
  }
  assert.deepEqual([p.reed, p.fern], [3, 2]);
  assert.equal(goal().action, "home");
  moveFixture(p, p.name);
  assert.equal(goal().hint, "weaver");
});
