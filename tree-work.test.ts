import assert from "node:assert/strict";
import test from "node:test";
import { preset } from "./playtest.ts";
import { resinPine, resinAvailable } from "./pine-resin.ts";
import { treeWork } from "./tree-work.ts";
import { command, tick } from "./world.ts";
import { continueHarvest } from "./tool-fixture.ts";
import { padSelection, padPrompt } from "./pad-target.ts";

test("a pine offers separate chop and resin targets at the same point", () => {
  const w = preset("spear-resin").world,
    p = w.players[0];
  const index = w.nodes.findIndex(
      (n, i) => n.zone === p.zone && resinAvailable(w, i),
    ),
    a = w.nodes[index];
  Object.assign(p, { x: a.x, y: a.y });
  const trunk = { a, k: "tree" },
    beads = { a, k: "resin-" + index };
  const picks = [beads, trunk];
  assert.equal(padSelection(p, picks).target, trunk);
  assert.equal(padPrompt(w, p, trunk), "Chop · Pine");
  assert.equal(padSelection(p, picks, trunk, { cycle: 1 }).target, beads);
  assert.equal(padSelection(p, picks, beads, { pinned: true }).target, beads);
});
test("pine takes extra wear with an ordinary axe, and upgrades restore normal effort", () => {
  for (const reinforced of [false, true]) {
    const w = preset("spear-resin").world,
      p = w.players[0];
    const index = w.nodes.findIndex(
        (n, i) => n.zone === p.zone && resinPine(w, i) && !n.ready,
      ),
      a = w.nodes[index];
    Object.assign(p, { x: a.x, y: a.y });
    p.toolCondition.axe = { hp: 40, reinforced };
    command(w, p, { op: "go", key: "tree", x: a.x, y: a.y });
    for (let j = 0; j < 180 && !a.ready; j++) {
      continueHarvest(w, p);
      tick(w);
    }
    assert.ok(a.ready);
    assert.equal(p.toolCondition.axe.hp, 40 - (reinforced ? 6 : 8));
    assert.ok(w.drops.some((d) => d.source === "tree" && d.kind === "wood"));
    assert.equal(resinAvailable(w, index), false);
  }
});
test("willow and pine work costs depend on species and axe, not season", () => {
  const costs = (i: number, z: string, metal = false) =>
    Array.from({ length: 6 }, (_, h) =>
      treeWork(
        i,
        z,
        h + 1,
        metal
          ? { gear: { material: "bronze", level: 1, upgrade: 0 } }
          : undefined,
      ),
    ).reduce((total, hit) => total + hit.wear, 0);
  assert.deepEqual(
    [
      costs(1, "Amberfall"),
      costs(1, "Willowfen"),
      costs(3, "Deepwood"),
      costs(3, "Deepwood", true),
    ],
    [6, 7, 8, 6],
  );
  assert.ok(treeWork(3, "Deepwood", 1).time > 1);
});
