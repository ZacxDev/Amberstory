import test from "node:test";
import assert from "node:assert/strict";
import { canonical, compare, observations } from "./history.mjs";
import { journeys } from "./journeys.ts";

const fixture = {
  schemaVersion: 1,
  sourceHash: "a".repeat(64),
  nodes: [{ id: "one" }, { id: "two" }].map((n) => ({
    ...n,
    source: "world.ts:1",
    label: n.id,
  })),
  edges: [
    {
      from: "one",
      to: "two",
      kind: "uses",
      evidence: "declared",
      source: "world.ts:2",
    },
  ],
  metrics: { nodes: 2, edges: 1 },
  findings: [],
  curves: [{ id: "c", source: "world.ts:1" }],
  simulations: [{ id: "s", source: "world.ts:1" }],
};
test("canonical order, source validation, structural and balance changes", () => {
  assert.equal(canonical({ b: 2, a: 1 }), canonical({ a: 1, b: 2 }));
  assert.throws(() => canonical({ a: Infinity }));
  const other = structuredClone(fixture);
  other.nodes[0].id = "three";
  other.nodes[1].label = "new";
  assert.throws(() => compare(fixture, other), /Dangling/);
  other.edges[0].from = "three";
  other.simulations[0].id = "z";
  const d = compare(fixture, other);
  assert.deepEqual(d.removed, ["one"]);
  assert.deepEqual(d.added, ["three"]);
  assert.deepEqual(d.changed, ["two"]);
  assert.deepEqual(d.changedSimulations, ["s", "z"]);
  assert.equal(d.addedEdges, 1);
  assert.equal(d.removedEdges, 1);
});
test("private aggregate importer rejects raw events, duplicates and unknown nodes", () => {
  const r = { id: "one", attempts: 5, completions: 4, interruptions: 1 };
  assert.deepEqual(observations([r], fixture), [r]);
  for (const invalid of [
    [r, r],
    [{ ...r, id: "bad" }],
    [{ ...r, session: "private" }],
    [{ ...r, completions: 6 }],
    [{ ...r, attempts: -1 }],
  ])
    assert.throws(() => observations(invalid, fixture));
});
test("verified traces earn new quest IDs through gameplay", () => {
  const list = journeys();
  assert.deepEqual(list, journeys());
  assert.ok(
    list.find((j) => j.preset === "fresh")?.quests.includes("equip_pickaxe"),
  );
});
