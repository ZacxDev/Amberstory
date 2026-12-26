import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { preset } from "./playtest.ts";
import { indexRecipes } from "./recipe-index.ts";
import { makeBook, inspectRecipe, acquisition, labels } from "./recipe-book.ts";
import { nextCraft } from "./catalog-guide.ts";
import { industryRecipes } from "./industry.ts";
import { materialArt, isMaterial } from "./inventory.ts";
import { paintedName } from "./material-art.ts";
import { componentRecipes } from "./axe-model.ts";
const book = makeBook();
const entry = (id: string) => book.byId.get(id)!;
test("All production and hand component patterns have stable destinations, sources and art", () => {
  for (const k of Object.keys(industryRecipes))
    assert.ok(entry("station-" + k), k);
  for (const k of Object.keys(componentRecipes))
    assert.ok(entry("component-" + k), k);
  for (const row of book.rows) {
    const sprite =
      row.sprite ?? (isMaterial(row.output) ? materialArt[row.output] : "");
    if (!row.item)
      assert.ok(
        sprite && existsSync("public/art/" + paintedName(sprite) + ".webp"),
        row.id,
      );
    for (const k of Object.keys(row.inputs))
      assert.ok(acquisition[k] || book.makes.has(k), k);
  }
  assert.deepEqual(
    book.makes.get("pickHead")?.map((r) => r.station),
    ["By hand", "Hafting Bench"],
  );
  assert.equal(book.uses.get("flightFeather")?.[0].key, "fletching");
});
test("Names, typos, functions, stations and indirect materials all reach recipes", () => {
  for (const [query, id] of [
    ["arow", "station-arrow"],
    ["feather", "station-arrow"],
    ["trestle bench", "station-arrow"],
    ["chop", "hand-axe"],
    ["Bloomery", "station-ironBloom"],
    ["cotpper", "station-copper"],
    ["knap", "component-flake"],
  ])
    assert.ok(book.search(query).includes(entry(id)), query);
  assert.equal(book.search("arrows")[0].key, "arrow");
  assert.equal(book.search("unknownxyz").length, 0);
});
test("The index rejects duplicates, missing acquisition instructions, invalid costs and cycles", () => {
  const r = entry("component-flake");
  assert.throws(() => indexRecipes([r, r], labels, acquisition), /Duplicate/);
  assert.throws(() => indexRecipes([r], labels, {}), /No source/);
  assert.throws(
    () => indexRecipes([{ ...r, inputs: { typo: 1 } }], labels, acquisition),
    /Invalid/,
  );
  assert.throws(
    () => indexRecipes([{ ...r, inputs: { flake: 1 } }], labels, acquisition),
    /Circular/,
  );
});
test("Live availability and dependencies follow one character without changing their world", () => {
  for (const name of ["fresh", "rescue", "archery", "town"] as const) {
    const w = preset(name).world,
      p = w.players[0],
      original = JSON.stringify(w);
    for (const r of book.rows) {
      assert.ok(inspectRecipe(p, r).status);
      assert.ok(nextCraft(p, r).tip, r.id);
    }
    assert.equal(JSON.stringify(w), original);
    if (name === "rescue")
      assert.equal(inspectRecipe(p, entry("station-arrow")).status, "locked");
    if (name === "archery") {
      assert.equal(
        inspectRecipe(p, entry("station-arrow")).status,
        "materials",
      );
      assert.equal(nextCraft(p, entry("station-arrow")).step.key, "arrowShaft");
      p.buildings = p.buildings.filter((b) => b.kind !== "bench");
      assert.equal(inspectRecipe(p, entry("station-arrow")).status, "station");
      assert.equal(nextCraft(p, entry("station-arrow")).step.id, "plan-bench");
    }
  }
});
test("5,000 generated variants use the same search and dependency index", () => {
  const base = entry("station-arrow");
  const variants = Array.from({ length: 5000 }, (_, i) => ({
    ...base,
    id: "synthetic-" + i,
    output: "sample-" + i,
    name: "Trail arrows " + i,
  }));
  const start = performance.now();
  const large = indexRecipes([...book.rows, ...variants], labels, acquisition);
  const indexed = performance.now();
  assert.equal(large.search("trail arrows 4999")[0].id, "synthetic-4999");
  assert.equal(
    large.search("feather").filter((r) => r.id.startsWith("synthetic")).length,
    5000,
  );
  assert.equal(large.uses.get("fletching")?.length, 5001);
  console.log(
    large.byId.size +
      " entries, index " +
      Math.round(indexed - start) +
      " ms, two searches " +
      Math.round(performance.now() - indexed) +
      " ms",
  );
});
