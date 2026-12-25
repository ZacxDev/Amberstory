import test from "node:test";
import assert from "node:assert/strict";
import {
  preset,
  encodeRun,
  decodeRun,
  scenarios,
  type Scenario,
} from "./playtest.ts";
import { command, tick, resources } from "./world.ts";
import { cords, toolNames, assemblyCost } from "./axe-model.ts";
import { toolSlots, catalog } from "./equipment.ts";
import { objective, questTargets } from "./journal.ts";
import { industryRecipes } from "./industry.ts";
import { validCondition } from "./tools.ts";
import { continueHarvest } from "./tool-fixture.ts";

test("later playtests use real components without replacing scenario weapons", () => {
  const opening = ["fresh", "craft", "flint-axe", "riverbank", "flint-trail"];
  for (const id of Object.keys(scenarios) as Scenario[]) {
    const p = preset(id).world.players[0];
    for (const tool of toolSlots) {
      const expected =
        !opening.includes(id) &&
        (!(id === "combo" || id === "xp-stream") || tool === "axe") &&
        !(id === "spear-resin" && tool === "spear");
      assert.equal(p.crafted[tool], expected, id + " " + tool);
      if (!expected) continue;
      const state =
        p.equipped[tool] === tool
          ? p.toolCondition[tool]
          : p.bag.find((s) => s?.id === tool)?.tool;
      assert.ok(state?.parts && validCondition(tool, state), id + " " + tool);
      assert.equal(
        p.questHistory[("craft_" + tool) as `craft_${typeof tool}`],
        -1,
      );
    }
    if (id === "flail-novice" || id === "flail-master")
      assert.equal(p.equipped.spear, "flail");
  }
  for (const tool of toolSlots)
    assert.equal(catalog[tool].name, toolNames[tool]);
});

function pineFixture() {
  const run = preset("spear-resin"),
    w = run.world,
    p = w.players[0],
    q = objective(p, w.t, w.drops, w);
  assert.deepEqual(q.gather, ["treeResin"]);
  const target = questTargets(w, p, q.gather, true);
  const i = w.nodes.findIndex((n) => target.has(n)),
    tree = w.nodes[i];
  assert.equal(tree.kind, "tree");
  assert.equal(target.get(tree), "Inspect resin");
  Object.assign(p, { x: tree.x, y: tree.y });
  command(w, p, { op: "go", key: "resin-" + i, x: tree.x, y: tree.y });
  assert.equal(p.activePine, i);
  return { run, w, p, i, tree };
}

test("resin is earned only after loosening and gathering from a standing pine", () => {
  const { w, p, i, tree, run } = pineFixture();
  command(w, p, { op: "gatherResin", key: "collect", i });
  tick(w);
  assert.equal(w.resin[i].elapsed, 0);
  command(w, p, { op: "gatherResin", key: "loosen", i });
  for (let j = 0; j < 14; j++) tick(w);
  command(w, p, { op: "stopResin" });
  tick(w);
  assert.equal(w.resin[i].elapsed, 14);
  const saved = decodeRun(encodeRun(run)).world,
    hero = saved.players[0];
  tick(saved);
  assert.equal(saved.resin[i].elapsed, 14);
  command(saved, hero, { op: "go", key: "resin-" + i, x: tree.x, y: tree.y });
  command(saved, hero, { op: "gatherResin", key: "loosen", i });
  for (let j = 0; j < 50; j++) tick(saved);
  assert.equal(hero.toolCondition.axe?.hp, 99);
  assert.equal(hero.treeResin, 0);
  assert.equal(saved.resin[i].elapsed, 40);
  command(saved, hero, { op: "gatherResin", key: "collect", i });
  for (let j = 0; j < 22; j++) tick(saved);
  assert.equal(hero.treeResin, 1);
  assert.ok("gather_spear" in hero.questHistory);
  assert.equal(saved.nodes[i].hits, 0);
  assert.equal(saved.nodes[i].ready, 0);
  assert.equal(
    objective(hero, saved.t, saved.drops, saved).title,
    "Knap a flake",
  );
  const ready = saved.resin[i].ready;
  assert.equal(ready, saved.t - 2 + 7 * 36000);
  assert.ok(
    !questTargets(saved, hero, ["treeResin"], true).has(saved.nodes[i]),
  );
  saved.t = ready;
  assert.ok(questTargets(saved, hero, ["treeResin"], true).has(saved.nodes[i]));
});

test("felling a pine never pays resin or leaves a harvestable patch", () => {
  const { w, p, i, tree } = pineFixture();
  command(w, p, { op: "go", key: "tree", x: tree.x, y: tree.y });
  for (let j = 0; j < 130 && !tree.ready; j++) {
    continueHarvest(w, p);
    tick(w);
  }
  assert.equal(tree.hits, resources.tree.hits);
  assert.equal(p.treeResin, 0);
  assert.ok(!w.drops.some((d) => d.kind === "treeResin"));
  command(w, p, { op: "go", key: "resin-" + i, x: tree.x, y: tree.y });
  assert.equal(p.activePine, undefined);
});
test("resin and binding are independently required, charged once, and resin is not salvaged", () => {
  for (const cord of cords) {
    const w = preset("spear-resin").world,
      p = w.players[0];
    p.spearPoint = 1;
    const start = () =>
      command(w, p, { op: "assembleTool", key: "spear:" + cord });
    p.treeResin = 1;
    start();
    assert.equal(p.craft, null);
    p[cord] = 1;
    p.treeResin = 0;
    start();
    assert.equal(p.craft, null);
    p.treeResin = 1;
    start();
    for (let i = 0; i < 59; i++) tick(w);
    assert.equal(p.treeResin, 1);
    p.treeResin = 0;
    tick(w);
    assert.equal(p.spearPoint, 1);
    p.treeResin = 1;
    tick(w);
    assert.deepEqual([p.treeResin, p.spearPoint, p[cord]], [0, 0, 0]);
    const index = p.bag.findIndex((s) => s?.id === "spear");
    assert.ok(index >= 0);
    command(w, p, { op: "serviceTool", key: "spear:disassemble", i: index });
    assert.deepEqual([p.treeResin, p.spearPoint], [0, 1]);
    assert.equal(assemblyCost(cord, p, "spear").treeResin, 1);
  }
  for (const key of ["stoneSpear", "copperSpear", "bronzeSpear"]) {
    assert.equal(industryRecipes[key].cost.treeResin, 1);
    assert.equal(industryRecipes[key].cost.binding, 1);
  }
});

test("the binding exercise keeps worn components after a replacement", () => {
  const run = preset("worn-binding"),
    p = run.world.players[0];
  assert.equal(p.toolCondition.axe?.hp, 0);
  command(run.world, p, { op: "serviceTool", key: "axe:sinewCord", i: -1 });
  for (let n = 0; n < 40; n++) tick(run.world);
  const axe = decodeRun(encodeRun(run)).world.players[0].toolCondition.axe!;
  assert.equal(axe.hp, 60);
  assert.equal(axe.parts?.cord.id, "sinewCord");
  assert.equal(axe.parts?.handle.hp, 100);
});

test("full packs leave loose beads on the tree and a broken axe cannot start a scrape", () => {
  const { w, p, i } = pineFixture();
  const axe = p.toolCondition.axe!;
  axe.hp = 0;
  command(w, p, { op: "gatherResin", i, key: "loosen" });
  tick(w);
  assert.equal(w.resin[i].elapsed, 0);
  axe.hp = 1;
  axe.parts!.cord.hp = 1;
  command(w, p, { op: "gatherResin", i, key: "loosen" });
  for (let j = 0; j < 40; j++) tick(w);
  assert.equal(axe.hp, 0);
  p.bag = Array.from({ length: 24 }, () => ({ id: "wood", amount: 20 }));
  command(w, p, { op: "gatherResin", i, key: "collect" });
  tick(w);
  assert.equal(w.resin[i].elapsed, 40);
  p.bag[0] = null;
  command(w, p, { op: "gatherResin", i, key: "collect" });
  for (let j = 0; j < 20; j++) tick(w);
  assert.equal(p.treeResin, 1);
});

test("two visitors cannot duplicate a shared patch or scrape a tree from afar", () => {
  const { world: w } = preset("town"),
    [p, q] = w.players;
  q.bot = false;
  q.customized = true;
  p.zone = q.zone = "Outskirts";
  const targets = questTargets(w, p, ["treeResin"], true);
  const i = w.nodes.findIndex((n) => targets.has(n)),
    pine = w.nodes[i];
  assert.ok(pine);
  const at = { x: pine.x, y: pine.y };
  const go = { op: "go", key: "resin-" + i, ...at };
  Object.assign(p, at);
  command(w, p, go);
  command(w, p, { op: "gatherResin", i, key: "loosen" });
  for (let j = 0; j < 40; j++) tick(w);
  assert.equal(w.resin[i].elapsed, 40);
  const get = { op: "gatherResin", i, key: "collect" };
  command(w, q, get);
  assert.equal(q.resinStep, undefined);
  Object.assign(q, at);
  command(w, q, go);
  command(w, p, get);
  command(w, q, get);
  assert.ok(p.resinStep);
  assert.equal(q.resinStep, undefined);
  for (let j = 0; j < 24; j++) tick(w);
  assert.equal(p.treeResin + q.treeResin, 1);
  assert.equal(q.activePine, undefined);
  assert.equal(pine.hits, 0);
});
