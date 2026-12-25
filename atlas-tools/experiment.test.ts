import { test } from "node:test";
import assert from "node:assert/strict";
import { extract } from "./graph.ts";
import "./experiment.js";

type Plan = {
  ticks: number;
  materials: Record<string, number>;
  surplus: Record<string, number>;
  steps: { id: string; batches: number }[];
  error?: string;
};
type Result = {
  issues: string[];
  changes: { id: string; before: Plan | null; after: Plan }[];
};
const { analyze } = (
  globalThis as unknown as {
    amberExperiment: { analyze: (s: unknown, scenario?: unknown) => Result };
  }
).amberExperiment;

test("offline drafts match production, propagate changes and preserve the original snapshot", async () => {
  const graph = await extract();
  const base = JSON.stringify(graph);
  const recipes = graph.nodes
    .filter((n) => n.kind === "recipe" || n.kind === "kit")
    .map(({ id, label, details: d }) => ({
      id,
      label,
      output: d.output ?? null,
      ticks: d.ticks,
      amount: d.amount ?? 1,
      cost: d.cost,
    }));
  const same = analyze(graph, { version: 1, recipes });
  assert.deepEqual(same.issues, []);
  for (const { id, after } of same.changes) {
    const reference = graph.nodes.find((n) => n.id === id)!.details
      .production as Plan;
    for (const k of ["ticks", "materials", "surplus", "steps"] as const)
      assert.deepEqual(after[k], reference[k], id);
  }
  const copper = recipes.find((r) => r.id === "recipe:copper")!;
  const draft = { version: 1, recipes: [{ ...copper, amount: 2 }] };
  const result = analyze(graph, draft);
  assert.deepEqual(result, analyze(graph, JSON.parse(JSON.stringify(draft))));
  const axe = result.changes.find((c) => c.id === "recipe:bronzeAxe")!;
  assert.equal(axe.before?.ticks, 7450);
  assert.equal(axe.after.ticks, 5650);
  assert.equal(axe.after.surplus.copper, 1);
  assert.equal(axe.after.materials.copperOre, 10);
  const newRecipe = {
    id: "draft:sort",
    label: "Sort",
    output: "sortedOre",
    ticks: 40,
    cost: { copperOre: 1 },
    amount: 1,
  };
  const usesSorted = { ...copper, cost: { sortedOre: 1 } };
  const linked = analyze(graph, {
    version: 1,
    recipes: [newRecipe, usesSorted],
  });
  assert.equal(
    linked.changes.find((c) => c.id === "recipe:bronzeAxe")?.after.ticks,
    7810,
  );
  assert.deepEqual(linked.issues, []);
  const missing = analyze(graph, { version: 1, recipes: [usesSorted] });
  assert.ok(
    missing.issues.some(
      (i) =>
        i.includes("Missing source") &&
        i.includes("recipe:bronzeAxe") &&
        i.includes("sortedOre"),
    ),
  );
  const loop = analyze(graph, {
    version: 1,
    recipes: [usesSorted, { ...newRecipe, cost: { copper: 1 } }],
  });
  assert.ok(
    loop.issues.some(
      (i) =>
        i.includes("Cycle") &&
        i.includes("recipe:bronzeAxe") &&
        i.includes("draft:sort"),
    ),
  );
  assert.equal(JSON.stringify(graph), base);
});
test("scenario imports reject malformed edits and unsafe keys", () => {
  const graph = { nodes: [], edges: [] };
  const recipe = {
    id: "draft:test",
    label: "Test",
    output: "sample",
    ticks: 5,
    amount: 1,
    cost: { wood: 1 },
  };
  for (const recipes of [
    [recipe, recipe],
    [null],
    [{ ...recipe, amount: 0 }],
    [{ ...recipe, ticks: Infinity }],
    [{ ...recipe, cost: JSON.parse('{"__proto__":1}') }],
    [{ ...recipe, id: "recipe:typo" }],
    [{ ...recipe, code: "arbitrary" }],
  ])
    assert.throws(() => analyze(graph, { version: 1, recipes }));
  assert.throws(() => analyze(graph, { version: 2, recipes: [] }));
});
