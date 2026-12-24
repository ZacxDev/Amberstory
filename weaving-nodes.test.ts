import assert from "node:assert/strict";
import test from "node:test";
import { dryRoots, onLand } from "./terrain.ts";
import {
  command,
  covered,
  dist,
  names,
  restoreWorld,
  site,
  tick,
  world,
} from "./world.ts";
import { objective, questTargets } from "./journal.ts";
import { preset } from "./playtest.ts";
import { outskirtsNodes, weavingNodes } from "./weaving-data.ts";

test("each home map has a full basket recipe on dry land beyond the largest building envelope", () => {
  const w = world();
  for (const zone of names) {
    const patches = weavingNodes(zone);
    assert.deepEqual(
      w.nodes.filter(
        (n) => n.zone === zone && (n.kind === "reed" || n.kind === "fern"),
      ),
      patches,
    );
    const outside = { reed: 0, fern: 0 };
    const visible = { reed: 0, fern: 0 };
    for (const patch of patches) {
      const { x, y, kind } = patch;
      assert.deepEqual(onLand(x, y), { x, y });
      assert.ok(dryRoots(x, y, 52));
      if (kind === "reed")
        assert.ok(onLand(x, 565).y - y <= 30, "cattails stay on the bank");
      else
        assert.ok(
          w.nodes.some(
            (n) => n.zone === zone && n.kind === "tree" && dist(n, patch) < 145,
          ),
          "ferns grow at the forest edge",
        );
      // Distance to the nearest point of the entire buildable rectangle.
      if (
        dist(patch, {
          x: Math.min(490, Math.max(-490, x)),
          y: Math.min(253, Math.max(-253, y)),
        }) >= 120
      )
        outside[kind]++;
      if (Math.abs(x) < 600 && y >= -300 && y <= 360) visible[kind]++;
      assert.ok(
        patches.every((other) => other === patch || dist(patch, other) > 65),
      );
    }
    assert.ok(outside.reed >= 3 && outside.fern >= 2);
    assert.ok(visible.reed >= 3 && visible.fern >= 2);
  }
});
test("hand gathering follows the moving quest marker, then renews in an occupied settlement", () => {
  const w = preset("reeds").world,
    p = w.players[0];
  const picked = [];
  for (const key of ["reed", "reed", "reed", "fern", "fern"] as const) {
    const wanted = objective(p, w.t, w.drops);
    const target = [...questTargets(w, p, wanted.gather).keys()].find(
      (n) => n.kind === key,
    );
    assert.ok(target && "hits" in target);
    const before = p[key];
    command(w, p, { op: "go", key, x: target.x, y: target.y });
    for (let i = 0; i < 200 && !target.ready; i++) tick(w);
    assert.equal(p[key], before + 1);
    assert.equal(target.ready, w.t + 7 * 36000);
    picked.push(target);
  }
  assert.equal(objective(p, w.t, w.drops).hint, "weaver");
  const sheltered = picked.find((n) => n.kind === "fern")!;
  p.buildings.push(site("tent", sheltered.x, -245));
  assert.ok(covered(w, sheltered));
  const until = Math.max(...picked.map((n) => n.ready));
  w.t = until - 1;
  tick(w);
  assert.ok(sheltered.ready);
  assert.ok(
    picked.filter((n) => !covered(w, n)).every((n) => !n.ready && !n.hits),
  );
  p.buildings.pop();
  tick(w);
  assert.equal(sheltered.ready, 0);
  assert.equal(p.zone, p.name);
});
test("pre-weaving saves gain new patches once, preserving old deposit indices and depletion", () => {
  const w = world();
  w.nodes = w.nodes.slice(0, w.nodes.findIndex(n => n.kind === "reed"));
  const oldCount = w.nodes.length;
  w.nodes[0].hits = 2;
  const restored = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(restored.nodes.slice(0, oldCount), w.nodes);
  assert.deepEqual(
    restored.nodes.slice(
      oldCount,
      restored.nodes.findIndex((n) => n.zone === "Willowfen"),
    ),
    [...names.flatMap(weavingNodes), ...outskirtsNodes()],
  );
  assert.equal(restoreWorld(restored).nodes.length, world().nodes.length);
});
