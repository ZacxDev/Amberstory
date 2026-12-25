import test from "node:test";
import assert from "node:assert/strict";
import { levelEffects } from "./level-effects.ts";
import { playerProgress, skillProgress } from "./progression.ts";
import { preset } from "./playtest.ts";
import { command } from "./world.ts";

test("each decade upgrades the baseline and adds a separate milestone flourish", () => {
  for (const kind of ["player", "town", "skill"] as const) {
    const first = levelEffects(kind, 9);
    assert.equal(first.particles, kind === "skill" ? 0 : 36);
    for (let level = 10; level <= 200; level += 10) {
      const prior = levelEffects(kind, level - 1),
        milestone = levelEffects(kind, level),
        next = levelEffects(kind, level + 1);
      assert.equal(prior.milestone, false);
      assert.equal(milestone.milestone, true);
      assert.equal(next.tier, level / 10);
      assert.ok(next.strength > prior.strength);
      assert.ok(milestone.particles > next.particles);
      assert.ok(milestone.duration > next.duration);
      assert.deepEqual(levelEffects(kind, level + 9), next);
    }
    assert.ok(levelEffects(kind, 100000).particles <= 102);
  }
});
test("one pickup triggers the correct player and skill levels for each milestone preset", () => {
  for (const id of ["level-10", "level-20", "level-30"] as const) {
    const w = preset(id).world,
      p = w.players[0],
      target = Number(id.slice(6));
    assert.equal(playerProgress(p.xp).level, target - 1);
    assert.equal(skillProgress(p.skills.carrying).level, target - 1);
    const history = {...p.questHistory};
    command(w, p, { op: "pickup" });
    assert.equal(playerProgress(p.xp).level, target);
    assert.equal(skillProgress(p.skills.carrying).level, target);
    assert.deepEqual(p.questHistory, history);
  }
});
