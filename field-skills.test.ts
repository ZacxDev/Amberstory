import test from "node:test";
import assert from "node:assert/strict";
import {
  skillProgress,
  huntingDamageBonus,
  huntingStealth,
  processingSpeedBonus,
  processingYieldChance,
} from "./progression.ts";
import {
  preset,
  encodeRun,
  decodeRun,
  exercise,
  finishedExercise,
} from "./playtest.ts";
import { addSoloNeighbor, command, restoreWorld, tick } from "./world.ts";
import { objective } from "./journal.ts";

test("only field skills have increasing costs, diminishing bonuses and no level one boost", () => {
  for (const skill of ["hunting", "processing"] as const) {
    let total = 0;
    for (let level = 1; level <= 100; level++) {
      const required = 50 + (level - 1) * 10;
      assert.deepEqual(skillProgress(total, skill), {
        level,
        current: 0,
        required,
        percent: 0,
      });
      assert.equal(
        skillProgress(total + required - 1, skill).current,
        required - 1,
      );
      total += required;
    }
  }
  for (const [bonus, cap] of [
    [huntingDamageBonus, 0.5],
    [huntingStealth, 0.4],
    [processingSpeedBonus, 0.8],
    [processingYieldChance, 0.35],
  ] as const) {
    assert.equal(bonus(49), 0);
    assert.equal(bonus(810), cap / 2);
    let previous = Infinity;
    for (let n = 1; n <= 100; n++) {
      const xp = 5 * n * (n + 9);
      const gain = bonus(xp) - bonus(xp - 1);
      assert.ok(gain > 0 && gain < previous && bonus(xp) < cap);
      previous = gain;
    }
  }
  assert.deepEqual(skillProgress(100, "combat"), {
    level: 3,
    current: 0,
    required: 50,
    percent: 0,
  });
});
test("old campaign and checkpoint skill maps migrate without a new payout", () => {
  const run = preset("fresh");
  const copy = JSON.parse(encodeRun(run));
  for (const p of copy.world.players) {
    delete p.skills.hunting;
    delete p.skills.processing;
  }
  const loaded = decodeRun(JSON.stringify(copy));
  for (const p of [
    loaded.world.players[0],
    restoreWorld(copy.world).players[0],
  ]) {
    assert.equal(p.skills.hunting, 0);
    assert.equal(p.skills.processing, 0);
    assert.equal(p.xp, run.world.players[0].xp);
  }
  loaded.world.players[0].skills.hunting = -1;
  assert.throws(() => decodeRun(encodeRun(loaded)));
});
test("a completed repair relinquishes the tracker without a second payment, including on reload", () => {
  const run = preset("worn-binding"),
    w = run.world,
    p = w.players[0];
  assert.ok(exercise(run));
  const history = { ...p.questHistory };
  command(w, p, { op: "serviceTool", key: "axe:sinewCord", i: -1 });
  for (let n = 0; n < 40; n++) tick(w);
  assert.ok(finishedExercise(run));
  assert.equal(exercise(run), undefined);
  const saved = decodeRun(encodeRun(run));
  assert.equal(exercise(saved), undefined);
  assert.equal(objective(p, w.t, w.drops, w).title, "Clear a space");
  assert.deepEqual(p.questHistory, history);
});
test("the third town in a campaign checkpoint must be the original AI neighbor", () => {
  const run = preset("fresh");
  addSoloNeighbor(run.world, true);
  assert.equal(decodeRun(encodeRun(run)).world.players.length, 3);
  run.world.players[2].bot = false;
  assert.throws(() => decodeRun(encodeRun(run)));
});
