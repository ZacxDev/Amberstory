import test from "node:test";
import assert from "node:assert/strict";
import { planComponents } from "./component-plan.ts";
import { axeStages } from "./axe-craft.ts";

test("joint outputs share a pebble and previously fitted parts skip preparation", () => {
  const raw = ["wood", "stone", "fiber", "binding"] as const;
  assert.deepEqual(planComponents(axeStages, "axe", raw).batches, [1,1,1,1,1]);
  assert.deepEqual(planComponents(axeStages, "axe", raw, { handle: null, cord: "binding" }), {
    cost: { stone: 1, binding: 1 }, batches: [1,0,1,0,1],
  });
});

test("batch yields round up and missing component sources fail at recipe definition", () => {
  const steps = [
    { inputs: ["wood"], outputs: ["peg", "peg"] },
    { inputs: ["peg", "peg", "peg"], outputs: ["frame"] },
  ];
  assert.deepEqual(planComponents(steps, "frame", ["wood"]), {
    cost: { wood: 2 }, batches: [2,1],
  });
  assert.throws(() => planComponents(steps.slice(1), "frame", ["wood"]), /peg/);
});
