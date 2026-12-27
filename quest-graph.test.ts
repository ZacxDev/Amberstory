import test from "node:test";
import assert from "node:assert/strict";
import { chapters } from "./chapters.ts";
import { prize, questIds, type QuestId } from "./quest-rewards.ts";
import { met, questRules, questsIn } from "./unlock-rules.ts";
import { preset, encodeRun } from "./playtest.ts";
import { site } from "./world.ts";
import {
  questEdges,
  questTrace,
  requirements,
  questSearchText,
  type Requirement,
} from "./quest-graph.ts";

test("all 79 quests have one chapter, valid references and an acyclic route", () => {
  assert.equal(questIds.length, 79);
  assert.deepEqual(
    chapters.flatMap((c) => c.ids).sort(),
    questIds.slice().sort(),
  );
  const edges = questEdges();
  assert.equal(
    new Set(edges.map((e) => e.from + "->" + e.to)).size,
    edges.length,
  );
  const known = new Set(questIds);
  for (const { from, to } of edges) {
    assert.ok(known.has(from) && known.has(to));
    assert.notEqual(from, to);
    assert.ok(
      !questTrace(to, "down", edges).has(from),
      "Cycle through " + from + " and " + to,
    );
  }
  // The first gathering lesson and Flint's invitation can stand on their
  // own. Both are still nodes, even though no quest gate references them.
  assert.deepEqual(
    questIds.filter((id) => !edges.some((e) => e.from === id || e.to === id)),
    ["gather_axe", "flint"],
  );
  for (const id of questIds) {
    for (const prior of questRules[id].needs.flatMap(questsIn)) {
      assert.ok(
        edges.some((e) => e.from === prior && e.to === id),
        prior + " should lead to " + id,
      );
    }
    assert.ok(questSearchText(id).includes(prize(id).title.toLowerCase()));
  }
});

test("patrol and the Trestle Bench fan out, the basket and forage routes converge", () => {
  const edges = questEdges();
  const before = (to: QuestId) =>
    edges
      .filter((e) => e.to === to)
      .map((e) => e.from)
      .sort();
  for (const id of ["firstShop", "rescue", "firstPlanks"] as const)
    assert.deepEqual(before(id), ["bench", "patrol"]);
  assert.deepEqual(before("practice"), ["bench", "firstGear", "patrol"]);
  assert.deepEqual(before("explore"), ["basketGift", "forage"]);
  assert.deepEqual(before("firstGear"), ["firstShop"]);
  assert.ok(
    edges.some(
      (e) => e.from === "firstShop" && e.to === "firstGear" && e.alternative,
    ),
  );
  // The journal places gathering before assembly, but previously acquired
  // materials suffice. A spare bed likewise has no single required source.
  assert.deepEqual(before("craft_axe"), []);
  assert.deepEqual(before("flint"), []);
  assert.deepEqual(before("reed"), ["explore"]);
});

test("building, role and delivery requirements follow present state without awarding a quest", () => {
  const run = preset("fresh"),
    p = run.world.players[0];
  p.questHistory.bench = -1;
  p.questHistory.patrol = 1;
  p.recruits.push("farm");
  p.farmDelivery = true;
  const start = encodeRun(run);
  const rescue = requirements("rescue", p);
  assert.deepEqual(
    rescue.map((r) => r.met),
    [true, false],
  );
  assert.equal(rescue[1].atlas, "plan:bench");
  assert.equal(requirements("rack")[0].quest, "craft_hammer");
  assert.equal(requirements("farmer", p)[0].met, true);
  assert.equal(requirements("farmer", p)[1].atlas, "furnishing:farm:2");
  assert.equal(requirements("harvest", p)[0].quest, "farmer");
  assert.equal(requirements("harvest", p)[0].met, false);
  const delivery = requirements("ember", p)[1];
  assert.equal(delivery.met, true);
  assert.deepEqual(
    delivery.any?.map((r) => r.met),
    [true, false],
  );
  assert.equal(encodeRun(run), start);
  p.buildings.push(site("bench", 0, 0), site("leatherworks", 100, 100));
  assert.ok(requirements("rescue", p).every((r) => r.met));
  const workshops = requirements("firstGear", p)[0];
  assert.deepEqual(
    workshops.any?.map((r) => r.atlas),
    ["plan:haft", "plan:leatherworks"],
  );
  assert.deepEqual(
    workshops.any?.map((r) => r.met),
    [false, true],
  );
  assert.equal(workshops.met, true);
  p.ironBar = 2;
  assert.ok(
    requirements("blade", p).some(
      (r) => r.atlas === "material:ironBar" && r.met,
    ),
  );
});

test("the projection follows the live rules, including groups, and is neutral without a player", () => {
  function check(r: Requirement) {
    assert.ok(r.label);
    assert.equal(r.met, undefined);
    r.all?.forEach(check);
    r.any?.forEach(check);
  }
  for (const id of questIds) requirements(id).forEach(check);
  for (const key of ["fresh", "artisans", "town", "bronzework"] as const) {
    const p = preset(key).world.players[0];
    for (const id of questIds) {
      const rows = requirements(id, p);
      const { needs } = questRules[id];
      assert.deepEqual(
        rows.slice(0, needs.length).map((r) => r.met),
        needs.map((n) => met(p, n)),
        key + " / " + id,
      );
    }
  }
});

test("tracing in either direction stops at the edges of the revealed map", () => {
  const edges = questEdges();
  const up = questTrace("volley", "up", edges);
  assert.ok(up.has("equip_bow") && up.has("rescue") && up.has("patrol"));
  assert.ok(!up.has("volley") && !up.has("firstShop"));
  const down = questTrace("patrol", "down", edges);
  assert.ok(
    down.has("rescue") && down.has("firstGear") && down.has("wagonshop"),
  );
  const visible = edges.filter(
    (e) => e.from !== "equip_bow" && e.to !== "equip_bow",
  );
  assert.equal(questTrace("volley", "up", visible).size, 0);
  assert.equal(questTrace("patrol", "down", visible).has("volley"), false);
});

test("search indexes each quest's own people, buildings, items and chapter without adjacent titles", () => {
  assert.match(questSearchText("pip"), /farmer/);
  assert.match(questSearchText("fletcher"), /ivy/);
  assert.match(questSearchText("bench"), /trestle bench/);
  assert.match(questSearchText("blade"), /iron bar/);
  assert.match(questSearchText("equip_axe"), /flint axe/);
  assert.match(questSearchText("practice"), /the artisan’s path/);
  assert.doesNotMatch(
    questSearchText("patrol"),
    /rescue moss|tools of the trade/,
  );
  assert.doesNotMatch(questSearchText("rescue"), /first patrol/);
});
