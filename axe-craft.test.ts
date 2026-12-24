import test from "node:test";
import assert from "node:assert/strict";
import { axeStage, axeTicks } from "./axe-craft.ts";
import { command, restoreWorld, tick, world } from "./world.ts";
import { drain } from "./feedback.ts";
import { recipe } from "./tools.ts";

test("partially completed legacy axes retain their original costs and timing", () => {
  assert.deepEqual(recipe("craftTool", "axe"), {
    wood: 1,
    axeHead: 1,
    plantCord: 1,
  });
  assert.equal(axeTicks, 80);
  let w = world(),
    p = w.players[0];
  Object.assign(p, { customized: true, wood: 1, stone: 1, fiber: 1 });
  p.craft = { id: "axe", paused: "", elapsed: 0, resumeAt: w.t };
  for (const stage of ["flake", "handle", "head", "cord", "assemble"]) {
    assert.equal(axeStage(p.craft!.elapsed).id, stage);
    assert.deepEqual([p.wood, p.stone, p.fiber], [1, 1, 1]);
    if (stage === "head") {
      w = restoreWorld(JSON.parse(JSON.stringify(w)));
      p = w.players[0];
      assert.equal(p.craft?.elapsed, 32);
    }
    for (let n = 0; n < 16; n++) tick(w);
    assert.equal(
      drain(w).some((e) => e.type === "craft" && e.weaving),
      stage === "cord",
    );
  }
  assert.equal(p.craft, null);
  assert.deepEqual([p.wood, p.stone, p.fiber], [0, 0, 0]);
  assert.deepEqual(
    p.bag.filter(Boolean).map((s) => s!.id),
    ["axe"],
  );
});

test("field repair retains the reinforced handle and replaces the worn head and lashing", () => {
  const w = world(),
    p = w.players[0];
  Object.assign(p, { customized: true, stone: 1 });
  p.equipped.axe = "axe";
  const handle = (p.toolCondition.axe = {
    hp: 0,
    reinforced: true,
    woven: true,
  });
  command(w, p, { op: "repairTool", key: "axe" });
  assert.equal(p.stone, 1);
  assert.equal(handle.hp, 0);
  assert.equal(handle.woven, true);
  p.fiber = 1;
  command(w, p, { op: "repairTool", key: "axe" });
  assert.equal(p.toolCondition.axe, handle);
  assert.deepEqual(handle, { hp: 200, reinforced: true });
  assert.equal(p.stone + p.fiber, 0);
});
