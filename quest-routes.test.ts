import test from "node:test";
import assert from "node:assert/strict";
import { activities } from "./field-book.ts";
import { bronzeSawGoal, objective, woodworkingGoal } from "./journal.ts";
import { recipeGoal, recipeTarget } from "./craft-guide.ts";
import { preset } from "./playtest.ts";
import { site, type World } from "./world.ts";

function choices(w: World) {
  const p = w.players[0];
  const main = objective(p, w.t, w.drops, w);
  return activities(p, w.t, main, w);
}

test("Moss, metalworking and woodworking remain selectable without granting quest credit", () => {
  const w = preset("artisans").world;
  const p = w.players[0];
  const history = { ...p.questHistory };
  const quests = choices(w);
  assert.equal(quests[0].goal.reward, "firstShop");
  assert.equal(
    quests.find((q) => q.key === "watch-rescue")?.goal.reward,
    "rescue",
  );
  assert.equal(
    quests.find((q) => q.key === "woodworking")?.goal.reward,
    "firstPlanks",
  );
  assert.deepEqual(p.questHistory, history);
  p.questHistory.rescue = 80;
  assert.equal(choices(w)[0].goal.reward, "equip_bow");
  assert.equal(
    choices(w).find((q) => q.key === "metals")?.goal.reward,
    "firstShop",
  );
});

test("Reed’s optional lessons and kiln help survive a completed bronze route", () => {
  const w = preset("bronzework").world;
  const p = w.players[0];
  Object.assign(p.questHistory, { firstBronze: 50, bronzeGear: 53 });
  assert.equal(choices(w)[0].goal.reward, "rescue");
  assert.equal(
    choices(w).find((q) => q.key === "practice")?.goal.reward,
    "practice",
  );
  assert.equal(
    choices(w).find((q) => q.key === "charcoal")?.goal.reward,
    "firstCoal",
  );
  Object.assign(p.questHistory, { practice: 56, rescue: 60 });
  assert.equal(
    choices(w).find((q) => q.key === "practice")?.goal.reward,
    "repair",
  );
  p.questHistory.repair = 70;
  assert.equal(
    choices(w).find((q) => q.key === "practice")?.goal.reward,
    "salvage",
  );
  p.questHistory.salvage = 72;
  assert.equal(
    choices(w).some((q) => q.key === "practice"),
    false,
  );
});

test("The first stone tool points to fiber, binding, collection and the workshop", () => {
  const w = preset("artisans").world;
  const p = w.players[0];
  p.buildings.push(site("haft", 200, 90));
  const bench = p.buildings.find((b) => b.kind === "bench")!;
  p.binding = p.storage.binding = p.fiber = p.storage.fiber = 0;
  const next = () => choices(w)[0].goal;
  assert.deepEqual(next().gather, ["fiber"]);
  p.fiber = 2;
  assert.equal(next().hint, "bench");
  p.fiber = 0;
  bench.finished = [{ id: "binding", amount: 1 }];
  assert.match(next().tip, /Collect the binding/);
  bench.finished = [];
  p.binding = 1;
  assert.equal(next().hint, "haft");
});

test("Both trackers distinguish axe, tray and saw, including the last four wood", () => {
  const w = preset("artisans").world;
  const p = w.players[0];
  const bench = p.buildings.find((b) => b.kind === "bench")!;
  const guide = () => recipeGoal(p, recipeTarget("plank", p)!);
  p.wood = 4;
  assert.match(woodworkingGoal(p)!.tip, /Split 4 wood into 2/);
  p.toolCondition.axe!.hp = 0;
  assert.equal(guide().hint, "inventory");
  assert.equal(bronzeSawGoal(p), undefined);
  p.questHistory.firstBronze = 60;
  p.bronze = 2;
  assert.equal(bronzeSawGoal(p)?.hint, "bench");
  p.questHistory.bronzeSaw = 61;
  bench.bronzeSaw = true;
  assert.equal(bronzeSawGoal(p), undefined);
  assert.match(guide().tip, /Saw 4 wood into 4/);
  p.wood = p.storage.wood = 0;
  p.questHistory.firstPlanks = 62;
  bench.finished = [{ id: "plank", amount: 4 }];
  assert.equal(guide().hint, "bench");
  assert.deepEqual(guide().gather, []);
  assert.match(woodworkingGoal(p)!.tip, /finished tray/);
  bench.finished = [];
  assert.equal(woodworkingGoal(p), undefined);
});
