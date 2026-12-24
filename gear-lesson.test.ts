import test from "node:test";
import assert from "node:assert/strict";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { command } from "./world.ts";
import { gearLesson, qualifies } from "./gear-lesson.ts";
import { metalGoal } from "./journal.ts";
import { recipeGoal, recipeTarget } from "./craft-guide.ts";
import { smithRecipes } from "./smith-patterns.ts";
import { tickIndustry } from "./industry.ts";
import { smithOutput } from "./smith.ts";

function setup(kind: "haft" | "leatherworks") {
  const run = preset("smelting"),
    w = run.world,
    p = w.players[0];
  delete p.questHistory.firstGear;
  const b = p.buildings.find((b) => b.kind === kind)!;
  Object.assign(p, { activeWorkshop: b.uid, x: b.x, y: b.y + 52 });
  return { run, w, p, b };
}

test("An open frame with no bindings can make gloves. Another station's binding needs never override it.", () => {
  const { p, b } = setup("leatherworks");
  p.binding = p.storage.binding = 0;
  assert.equal(metalGoal(p)?.hint, b.kind);
  assert.match(metalGoal(p)!.tip, /press Make/);
  assert.equal(
    gearLesson(
      p,
      p.buildings.find((s) => s.kind === "haft")!,
      1,
    ).hint,
    "bench",
  );
  for (const [key, r] of Object.entries(smithRecipes)) {
    assert.ok(qualifies(key, 1));
    assert.equal(qualifies(key, 2), r.material === "copper");
    assert.equal(qualifies(key, 3), r.material === "bronze");
  }
  assert.equal(qualifies("charcoal", 1), false);
});

test("The selected spear order tracks its own part and the workbench tray", () => {
  const { w, p, b } = setup("haft");
  p.spearhead = p.storage.spearhead = 0;
  command(w, p, { op: "industryQueue", key: "stoneSpear", i: 1, y: b.uid });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(metalGoal(p)?.hint, "bench");
  assert.match(metalGoal(p)!.tip, /spearhead/);
  p.wood = p.stone = 0;
  const bench = p.buildings.find((s) => s.kind === "bench")!;
  bench.finished = [{ id: "spearhead", amount: 1 }];
  const guide = recipeGoal(p, recipeTarget("stoneSpear")!);
  assert.equal(guide.picture, "spearhead");
  assert.match(guide.tip, /Collect the spearhead/);
});

for (const [kind, key] of [
  ["haft", "stonePickaxe"],
  ["leatherworks", "wildwoodGloves"],
] as const) {
  test(
    kind +
      " tracks queued work, pause and earned gear by UID through load and collection",
    () => {
      const { w, p, run, b } = setup(kind);
      if(kind==="haft")p.pickHead=1;
      command(w, p, { op: "industryQueue", key, i: 1, y: b.uid });
      assert.match(metalGoal(p)!.tip, /Stay idle/);
      command(w, p, { op: "industryPause", x: 1, y: b.uid });
      assert.match(metalGoal(p)!.tip, /Resume/);
      command(w, p, { op: "industryPause", x: 0, y: b.uid });
      command(w, p, { op: "craftHeld", i: 1 });
      for (let i = 0; i < 160; i++) {
        w.t++;
        tickIndustry(w, p);
      }
      const at = p.questHistory.firstGear;
      assert.ok(at !== undefined);
      const uid = b.lessonGear!;
      assert.ok(uid);
      const copy = decodeRun(encodeRun(run)).world,
        hero = copy.players[0];
      const station = hero.buildings.find((s) => s.kind === kind)!;
      assert.equal(metalGoal(hero)?.title, "Collect your gear");
      assert.equal(metalGoal(hero)?.hint, kind);
      station.finished![1] = smithOutput(hero, station, key);
      command(copy, hero, {
        op: "collectCraft",
        key: uid,
        i: 1,
        x: -1,
        y: b.uid,
      });
      assert.equal(metalGoal(hero)?.title, "Collect your gear");
      command(copy, hero, {
        op: "collectCraft",
        key: uid,
        i: 0,
        x: -1,
        y: b.uid,
      });
      assert.notEqual(metalGoal(hero)?.title, "Collect your gear");
      assert.equal(hero.questHistory.firstGear, at);
      assert.equal(station.lessonGear, undefined);
    },
  );
}
