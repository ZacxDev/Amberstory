import { test } from "node:test";
import assert from "node:assert/strict";
import { boarDuel } from "./atlas-tools/tactical-study.ts";
import { world, command, tick, restoreWorld, mob } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import {
  defend,
  guard,
  effortReport,
  spendEnergy,
  workEnergy,
  tickTactics,
  meleeCost,
  counterPress,
} from "./tactics.ts";

test("a timed spear defense wins the same duel faster with less damage", () => {
  const held = boarDuel(false),
    timed = boarDuel(true);
  assert.ok(held.Win && timed.Win && held.Damage > 0);
  assert.ok(timed.Seconds < held.Seconds && timed.Damage <= held.Damage / 2);
  assert.equal(timed.Counters, 1);
  assert.equal(timed.Blocks, 1);
});
test("guard facing and fresh press protect a single target-specific counter", () => {
  const w = world(5174),
    p = w.players[0],
    m = mob(p.zone, "wolf", p.x + 30, p.y);
  guard(w, p, true, 1, 0);
  assert.equal(defend(w, p, m, { x: p.x - 40, y: p.y }, false), false);
  assert.ok(defend(w, p, m, m, false));
  assert.equal(meleeCost(w, p, m, 10), 1);
  counterPress(w, p);
  assert.equal(meleeCost(w, p, {}, 10), 1);
  counterPress(w, p);
  assert.equal(meleeCost(w, p, m, 10), 1.75);
  assert.equal(meleeCost(w, p, m, 10), 1);
  assert.equal(effortReport(p).counters, 1);
  w.t = 25;
  guard(w, p, true, 1, 0);
  w.t += 8;
  assert.equal(defend(w, p, m, m, true), false);
  assert.equal(p.guardSince, undefined);
});
test("early rolls are denied without delaying recovery or spending again", () => {
  const w = world(5174),
    p = w.players[0];
  p.stamina = 21;
  p.staminaAt = 0;
  command(w, p, { op: "roll", x: 1 });
  assert.equal(p.stamina, 21);
  assert.equal(p.motion.rollUntil, 0);
  for (w.t = 1; w.t < 20; w.t++) tickTactics(w, p);
  assert.equal(p.stamina, 21);
  tickTactics(w, p);
  assert.equal(p.stamina, 21.8);
  w.t++;
  tickTactics(w, p);
  command(w, p, { op: "roll", x: 1 });
  assert.ok(p.motion.rollUntil > w.t && p.stamina < 1);
});
test("work holds wait for breath, and saves keep actual stamina", () => {
  const w = world(5174),
    p = w.players[0];
  p.stamina = 2;
  p.staminaAt = 0;
  assert.ok(!workEnergy(p, 0, 5, 0.1));
  for (let i = 0; i < 55; i++) tick(w);
  assert.ok(workEnergy(p, w.t, 5, 0.1));
  const old = JSON.parse(JSON.stringify(w));
  assert.equal(
    restoreWorld(structuredClone(old)).players[0].stamina,
    p.stamina,
  );
  delete old.players[0].stamina;
  assert.equal(restoreWorld(structuredClone(old)).players[0].stamina, 100);
  old.players[0].stamina = 999;
  assert.throws(() => restoreWorld(old), /stamina/);
});
test("spear repeat and swaps cannot reset recovery", () => {
  const w = world(5174),
    p = w.players[0];
  withTools(p);
  w.mobs = [mob(p.zone, "wolf", p.x + 30, p.y)];
  command(w, p, { op: "use" });
  assert.equal(p.cool, 15);
  const hp = w.mobs[0].hp;
  command(w, p, { op: "selectMelee", key: "hammer" });
  command(w, p, { op: "use" });
  assert.equal(w.mobs[0].hp, hp);
  assert.ok(!spendEnergy(p, w.t, 110));
});
