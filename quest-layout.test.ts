import test from "node:test";
import assert from "node:assert/strict";
import { questEdges } from "./quest-graph.ts";
import { foldGraph, groupId, layout } from "./quest-layout.ts";
import { questIds } from "./quest-rewards.ts";

test("a branch, join and long cross-chapter links keep all cards independently reachable", () => {
  const edges = questEdges();
  const plot = layout(questIds, edges);
  assert.deepEqual(plot, layout(questIds, edges));
  assert.equal(plot.nodes.length, 79);
  assert.equal(plot.paths.length, edges.length);
  for (const path of plot.paths) {
    const from = plot.nodes.find((v) => v.id === path.from)!,
      to = plot.nodes.find((v) => v.id === path.to)!;
    assert.ok(from.x + plot.cardWidth < to.x);
    assert.ok(
      path.d.startsWith(
        "M" + (from.x + plot.cardWidth) + " " + (from.y + plot.cardHeight / 2),
      ),
    );
    assert.ok(path.d.endsWith(" " + (to.y + plot.cardHeight / 2)));
  }
});

test("chapter folding supports cycles without dropping paths or overlapping cards", () => {
  const keys = [...new Set(questIds.map(groupId))];
  for (const folded of [[], ...keys.map((k) => [k]), keys]) {
    const { groups, links } = foldGraph(
      questIds,
      questEdges(),
      new Set(folded),
    );
    const g = layout([...groups.keys()], links, folded === keys);
    assert.deepEqual([...groups.values()].flat().sort(), [...questIds].sort());
    assert.equal(g.paths.length, links.length);
    assert.equal(g.nodes.length, groups.size);
    for (const a of g.nodes) {
      assert.ok(
        a.x >= 0 &&
          a.y >= 0 &&
          a.x + g.cardWidth <= g.width &&
          a.y + g.cardHeight <= g.height,
      );
      for (const b of g.nodes)
        if (a !== b)
          assert.ok(
            Math.abs(a.x - b.x) >= g.cardWidth ||
              Math.abs(a.y - b.y) >= g.cardHeight,
          );
    }
    for (const p of g.paths) assert.doesNotMatch(p.d, /NaN|Infinity/);
  }
  const partial = foldGraph(
    ["patrol", "bench", "rescue"],
    questEdges(),
    new Set(keys),
  );
  assert.equal(partial.groups.size, 3);
  assert.equal(partial.links.length, 3);
  assert.deepEqual([...partial.groups.values()].flat(), [
    "patrol",
    "bench",
    "rescue",
  ]);
});
