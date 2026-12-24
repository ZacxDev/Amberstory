import assert from "node:assert/strict";
import test from "node:test";
import { reachable } from "./health.ts";
import { compare } from "./history.mjs";
import { readFileSync } from "node:fs";
test("a closed cycle blocks descendants until another producer breaks the loop", () => {
  const chain = [
    { id: "axe", inputs: ["head"] },
    { id: "head", inputs: ["flake"], output: "head" },
    { id: "loop", inputs: ["head"], output: "flake" },
  ];
  assert.equal(reachable(chain, ["stone"]).size, 0);
  chain.push({ id: "knap", inputs: ["stone"], output: "flake" });
  assert.equal(reachable(chain, ["stone"]).size, 4);
  assert.equal(reachable(chain, []).size, 0);
});
test("pace changes are reviewable, including removed routes and pre-health snapshots", () => {
  const original = JSON.parse(
    readFileSync(
      new URL("../atlas-history/launch.json", import.meta.url),
      "utf8",
    ),
  );
  const base = {
    ...original,
    health: {
      checks: [],
      milestones: [
        { id: "axe", ticks: 20 },
        { id: "rock", ticks: 40 },
      ],
    },
  };
  const next = {
    ...original,
    health: { checks: [], milestones: [{ id: "axe", ticks: 30 }] },
  };
  assert.deepEqual(compare(base, next).pace, [
    { id: "axe", before: 20, after: 30 },
    { id: "rock", before: 40, after: null },
  ]);
  assert.deepEqual(compare(original, next).pace, []);
});
