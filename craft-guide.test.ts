import test from "node:test";
import assert from "node:assert/strict";
import { command, world, site } from "./world.ts";
import { arrowBench, recipeGoal, recipeTarget } from "./craft-guide.ts";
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
    ["farm", "Needs field plan", "fields"],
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

test("Track arrows follows patrol, bench construction, Moss and the route home without granting progress", () => {
  const w = preset("archery").world, p = w.players[0];
  const guide = () => recipeGoal(p, recipeTarget("arrow", p)!, w);
  const bench = p.buildings.find(b => b.kind === "bench")!;
  p.buildings = p.buildings.filter(b => b !== bench);
  delete p.questHistory.rescue;
  p.rescue.phase = "waiting";
  delete p.questHistory.patrol;
  assert.equal(guide().action, "questlog");
  p.questHistory.patrol = 11;
  assert.equal(guide().plan, "bench");
  assert.match(guide().tip, /8 wood and 4 stone/);
  const project = { kind: "bench" as const, x: 0, y: 0, uid: 99, paid: {}, stage: 0, progress: 0 };
  p.projects.push(project);
  assert.equal(guide().hint, "work-99");
  assert.match(guide().tip, /Deliver/);
  project.paid = { wood: 8, stone: 4 };
  assert.match(guide().tip, /hammer/);
  p.projects.pop();
  p.buildings.push(bench);
  assert.equal(guide().hint, "Outskirts");
  p.zone = "Outskirts";
  assert.equal(guide().hint, "rescue");
  assert.equal(p.questHistory.rescue, undefined);
  p.questHistory.rescue = w.t;
  assert.equal(guide().hint, "Home");
});

test("The arrow guide finds finished parts at a different bench and keeps the final batch visible", () => {
  const w = preset("archery").world, p = w.players[0];
  const guide = () => recipeGoal(p, recipeTarget("arrow", p)!, w);
  const remote = site("bench", -490, 0);
  p.buildings.push(remote);
  assert.match(guide().tip, /Make arrow shafts/);
  remote.finished = [{ id: "arrowShaft", amount: 1 }];
  assert.equal(arrowBench(p), remote);
  assert.match(guide().tip, /Collect arrow shafts/);
  remote.finished = [];
  p.arrowShaft = 1;
  p.flake = 0;
  p.flintStone = 1;
  assert.match(guide().tip, /Knap/);
  assert.equal(guide().picture, "flake");
  p.arrowPoint = 1;
  p.flightFeather = 0;
  assert.match(guide().tip, /feather/);
  p.fletching = 1;
  assert.match(guide().tip, /Assemble ten/);
  remote.finished = [{ id: "arrow", amount: 10 }];
  assert.equal(arrowBench(p), remote);
  assert.match(guide().tip, /Collect the finished arrows/);
});
