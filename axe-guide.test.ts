import test from "node:test";
import assert from "node:assert/strict";
import { axeGuide } from "./axe-guide.ts";
import { recipeGoal } from "./craft-guide.ts";
import { questTargets } from "./journal.ts";
import { site, world } from "./world.ts";

test("axe guides point to hand supplies then reopen the requested slot without claiming rewards", () => {
  const w = world(),
    p = w.players[0];
  const history = { ...p.questHistory };
  for (const [material, slot, kind, count] of [
    ["flintStone", "head", "flintStone", 1],
    ["wood", "handle", "branch", 1],
    ["fiber", "cord", "grass", 2],
  ] as const) {
    const target = axeGuide(material)!;
    assert.equal(target.axeSlot, slot);
    const goal = () => recipeGoal(p, target, w);
    assert.deepEqual(goal().gather, [material]);
    const nearest = questTargets(w, p, goal().gather, !!goal().tool);
    assert.equal(nearest.size, 1);
    assert.equal([...nearest.keys()][0].kind, kind);
    p[material] = count;
    assert.equal(goal().hint, "inventory");
    assert.deepEqual(goal().gather, []);
  }
  assert.equal(axeGuide("bogus"), undefined);
  assert.deepEqual(p.questHistory, history);
});

test("batch counts include only accessible storage and local personal drops", () => {
  const w = world(),
    p = w.players[0];
  const target = axeGuide("fiber", 6)!;
  const goal = () => recipeGoal(p, target, w);
  p.fiber = 2;
  p.storage.fiber = 4;
  assert.equal(goal().steps[0].current, 2);
  p.buildings.push(site("tent", 50, 20));
  assert.equal(goal().hint, "inventory");
  p.zone = "Outskirts";
  assert.equal(goal().steps[0].current, 2);
  assert.equal(goal().hint, "Home");
});

test("sinew guide follows the player's carcass, drying batch and collected output", () => {
  const w = world(),
    p = w.players[0];
  const target = axeGuide("driedSinew")!;
  const goal = () => recipeGoal(p, target, w);
  const drop = {
    kind: "hide",
    source: "hide",
    carcass: true,
    owner: 1,
    zone: p.zone,
    x: 0,
    y: 0,
    id: 1,
    amount: 2,
  } as const;
  w.drops.push(drop);
  assert.equal(goal().hint, "hunt");
  w.drops.push({ ...drop, id: 2, owner: p.id, x: 200 });
  assert.deepEqual(
    [...questTargets(w, p, goal().gather, true).values()],
    ["Harvest boar"],
  );
  w.drops = [];
  const rack = site("rack", 0, 100);
  p.buildings.push(rack);
  p.rawSinew = 1;
  assert.equal(goal().hint, "rack");
  p.rawSinew = 0;
  rack.batch = { ready: w.t + 2, sinew: true, worker: false };
  assert.match(goal().tip, /drying/);
  w.t += 2;
  assert.match(goal().tip, /Collect/);
  p.driedSinew = 1;
  assert.equal(goal().hint, "inventory");
});
