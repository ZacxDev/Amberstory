import {referenceIds,characters} from "../atlas-links.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { extract } from "./graph.ts";
import { scenarios } from "../playtest.ts";
import { questIds } from "../quest-rewards.ts";
import { industryRecipes } from "../industry.ts";
import { readFileSync } from "node:fs";

const graph = await extract();

test("game graph is reproducible, grounded, and complete over audited registries", async () => {
  assert.equal(JSON.stringify(graph), JSON.stringify(await extract()));
  const ids = new Set(graph.nodes.map((n) => n.id));
  assert.equal(ids.size, graph.nodes.length);
  for(const id of [...referenceIds(),...characters.values()])assert.ok(ids.has(id),id);
  for (const k of Object.keys(scenarios)) assert.ok(ids.has("preset:" + k), k);
  for (const k of questIds) assert.ok(ids.has("quest:" + k), k);
  for (const k of Object.keys(industryRecipes))
    assert.ok(ids.has("recipe:" + k), k);
  for (const e of graph.edges) assert.ok(ids.has(e.from) && ids.has(e.to));
  const lines = new Map<string, number>();
  for (const { source } of [...graph.nodes, ...graph.edges]) {
    const [file, line] = source.split(":");
    assert.ok(!file.startsWith("/") && !file.includes(".."), source);
    if (!lines.has(file))
      lines.set(
        file,
        readFileSync(new URL("../" + file, import.meta.url), "utf8").split("\n")
          .length,
      );
    assert.ok(+line > 0 && +line <= lines.get(file)!, source);
  }
  const linked = (a: string, b: string, k: string) =>
    graph.edges.some((e) => e.from === a && e.to === b && e.kind === k);
  assert.ok(linked("preset:fresh", "quest:gather_axe", "starts at"));
  for (const preset of [
    "social-meeting",
    "social-rumor",
    "social-repair",
    "social-merchant",
    "social-conflict",
    "social-treaty",
  ])
    assert.ok(
      linked("system:social", "preset:" + preset, "has scenario"),
      preset,
    );
  for (const rule of ["opinion", "reputation"])
    assert.ok(linked("system:social", "rule:" + rule, "scales via"), rule);
  assert.ok(linked("material:flake", "recipe:hand:axeHead", "consumed by"));
  assert.ok(linked("recipe:hand:axeHead", "material:axeHead", "produces"));
  assert.ok(linked("quest:forage", "job:wood", "enables in a preset"));
  for (const [quest, to] of [["patrol", "plan:haft"], ["forage", "job:wood"], ["harvest", "kit:bow"], ["rescue", "recipe:arrow"],
    ["patrol", "recipe:plank"], ["blade", "plan:jeweler"], ["patrol", "quest:rescue"], ["fletcher", "contact:forge"]])
    assert.ok(linked("quest:" + quest, to, "unlocks"), quest + " unlocks " + to);
  // Whatever a preset shows a quest opening, the tables say too.
  for (const e of graph.edges.filter((e) => e.kind === "enables in a preset"))
    assert.ok(linked(e.from, e.to, "unlocks"), e.from + " " + e.to);
  assert.ok(
    graph.nodes
      .filter((n) => n.kind === "system")
      .every((n) => n.depth && n.coverage),
  );
  assert.ok(!graph.findings.some((f) => f.level === "error"));
});

test("recipe rollups reuse surplus and count separately required wheels", () => {
  const { nodes } = graph;
  const plan = (id: string) =>
    nodes.find((n) => n.id === "recipe:" + id)!.details
      .production as import("./production.ts").Plan;
  assert.deepEqual(plan("assemble:axe:plantCord").materials, {
    flintStone: 1,
    wood: 1,
    fiber: 2,
  });
  assert.equal(plan("assemble:axe:plantCord").ticks, 220);
  assert.equal(plan("handcart").materials.wood, 16);
  assert.equal(plan("handcart").materials.hide, 1);
  assert.equal(plan("bronzeAxe").materials.copperOre, 18);
  assert.equal(plan("bronzeAxe").surplus.bronze, 8);
});
