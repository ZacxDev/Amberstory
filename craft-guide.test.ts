import test from "node:test";
import assert from "node:assert/strict";
import { command, world, site } from "./world.ts";
import { recipeGoal, recipeTarget } from "./craft-guide.ts";
import { questTargets } from "./journal.ts";
import { rollGear } from "./gear.ts";
import { residentAlerts, priorityBlocker } from "./resident-help.ts";
import { residentStatus } from "./icons.ts";
import { preset } from "./playtest.ts";
import { withTools } from "./tool-fixture.ts";
import { maxUses } from "./tools.ts";

test("Track only missing supplies, count storage and hand-gather without mutating quest history", () => {
  const w = world(),
    p = w.players[0];
  const target = recipeTarget("hammer")!;
  const history = { ...p.questHistory };
  const guide = () => recipeGoal(p, target);
  assert.deepEqual(
    [...questTargets(w, p, guide().gather, true).keys()]
      .map((n) => n.kind)
      .sort(),
    ["branch", "grass", "pebble"],
  );
  p.buildings.push(site("house", 0, 100));
  p.storage.wood = 1;
  p.fiber = 2;
  assert.deepEqual(guide().gather, ["stone"]);
  p.stone = 1;
  assert.equal(guide().hint, "inventory");
  assert.deepEqual(guide().gather, []);
  assert.deepEqual(p.questHistory, history);
  assert.equal(recipeTarget("unknown"), undefined);
});
test("Pack repairs target the selected basic tool, reject stale slots and spend only once", () => {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  withTools(p);
  p.toolCondition.hammer!.hp = 40;
  p.bag.push({ id: "hammer", amount: 1, tool: { hp: 5, reinforced: false } });
  const i = p.bag.length - 1,
    act = (index: number) =>
      command(w, p, { op: "repairTool", key: "hammer", i: index });
  p.stone = 2;
  act(i);
  assert.equal(p.stone, 2);
  assert.equal(p.bag[i]!.tool?.hp, 5);
  p.fiber = 2;
  act(i + 1);
  act(-2);
  assert.equal(p.fiber, 2);
  act(i);
  act(i);
  assert.equal(p.bag[i]!.tool?.hp, maxUses("hammer"));
  assert.equal(p.toolCondition.hammer!.hp, 40);
  assert.equal(p.stone, 1);
  assert.equal(p.fiber, 1);
  p.bag[i]!.gear = rollGear(p, 3, "rare", "Field", { id: "hammer" });
  p.bag[i]!.tool!.hp = 5;
  act(i);
  assert.equal(p.bag[i]!.tool!.hp, 5);
  assert.equal(p.fiber, 1);
});
test("A skipped role and a current delivery can both have actionable alerts", () => {
  const p = preset("weaving").world.players[0],
    r = p.residents[0];
  r.priorities = ["build", "food"];
  r.job = "food";
  r.status = "Needs storage space";
  assert.equal(priorityBlocker(p, r, "build"), "Needs hammer");
  const help = residentAlerts(p, r);
  assert.equal(help[0].title, "Needs storage space");
  assert.ok(help.some((h) => h.guide?.action === "craftTool:hammer"));
  const html = residentStatus("Hauling · Needs hammer");
  assert.match(html, /avatar-hammer.webp/);
  assert.match(html, /aria-label="Needs hammer"/);
  assert.doesNotMatch(html, />Needs hammer</);
});
test("Workplace, supply and weapon blockers show the relevant action", () => {
  const p = preset("forage").world.players[0],
    r = p.residents[0];
  for (const [job, status, op] of [
    ["archer", "Out of arrows", "arrowRecipe"],
    ["guard", "Needs spear", "townPage:armory"],
    ["farm", "Needs Produce", "build"],
    ["fletcher", "Needs bench", "build"],
  ] as const) {
    r.job = job;
    r.status = status;
    assert.ok(
      residentAlerts(p, r).some((h) => h.next?.[0] === op),
      status,
    );
  }
});
