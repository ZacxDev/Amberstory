import test from "node:test";
import assert from "node:assert/strict";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { command, restoreWorld, type World } from "./world.ts";
import { dayTicks, hourTicks, rates } from "./clock.ts";
import { feedBeforeMovement, tickPlayerNeeds } from "./needs.ts";
import { fullnessLimit, durationBonus, fasting } from "./food-skills.ts";
import { founderId } from "./character-control.ts";

const start = () => {
  const run = preset("town"),
    w = run.world,
    p = w.players[0];
  p.storage.food = 30;
  p.food = 0;
  p.hunger = 100;
  return { run, w, p };
};
function steps(w: World, n: number) {
  for (let i = 0; i < n; i++) {
    w.t++;
    feedBeforeMovement(w.players[0]);
    tickPlayerNeeds(w, w.players[0]);
  }
}
test("extra meals never train automatically and repeated clicks and reloading pay once", () => {
  const { run, w, p } = start();
  p.hunger = 25;
  feedBeforeMovement(p);
  assert.equal(p.foodSkills, undefined);
  const before = p.storage.food;
  for (let i = 0; i < 20; i++) command(w, p, { op: "feast" });
  assert.equal(p.storage.food, before - 1);
  assert.equal(p.hunger, 110);
  assert.equal(fullnessLimit(p), 110);
  assert.ok(rates(p).move < 1);
  for (const copy of [
    decodeRun(encodeRun(run)).world,
    restoreWorld(JSON.parse(JSON.stringify(w))),
  ]) {
    const q = copy.players[0];
    copy.t += dayTicks;
    command(copy, q, { op: "feast" });
    assert.equal(q.foodSkills?.gluttony, 1);
    assert.equal(q.storage.food, before - 1);
    q.hunger = 49;
    steps(copy, 1);
    command(copy, q, { op: "meal", key: "ration" });
    command(copy, q, { op: "feast" });
    assert.equal(q.foodSkills?.gluttony, 2);
  }
  p.hunger = 49;
  steps(w, 1);
  command(w, p, { op: "meal", key: "ration" });
  command(w, p, { op: "feast" });
  assert.equal(fullnessLimit(p), 110);
});
test("a fast requires six consecutive hours, cannot pay at zero and cannot repeat for free", () => {
  const { run, w, p } = start();
  p.hunger = 25;
  command(w, p, { op: "fast" });
  steps(w, 6 * hourTicks - 1);
  assert.equal(p.foodSkills?.fasting, 0);
  assert.equal(p.storage.food, 30);
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0];
  steps(copy, 1);
  assert.equal(q.foodSkills?.fasting, 1);
  assert.equal(durationBonus(q), 1.05);
  for (let i = 0; i < 20; i++) command(copy, q, { op: "fast" });
  assert.equal(fasting(q), false);
  copy.t += 2 * dayTicks;
  command(copy, q, { op: "fast" });
  assert.equal(fasting(q), false);
  command(copy, q, { op: "meal", key: "ration" });
  command(copy, q, { op: "fast" });
  assert.equal(fasting(q), true);
  p.hunger = 1;
  p.hungerTicks = 479;
  steps(w, 1);
  assert.equal(p.hunger, 0);
  assert.equal(p.foodSkills?.fasting, 0);
  assert.equal(fasting(p), false);
});
test("a meal, a change of character or an interruption resets consecutive time", () => {
  const { w, p } = start();
  p.hunger = 25;
  command(w, p, { op: "fast" });
  steps(w, 2100);
  p.hunger = 26;
  steps(w, 1);
  assert.equal(p.foodSkills?.consecutive, 0);
  p.hunger = 24;
  steps(w, 100);
  command(w, p, { op: "meal", key: "ration" });
  assert.equal(fasting(p), false);
  command(w, p, { op: "feast" });
  command(w, p, { op: "fast" });
  steps(w, 1);
  command(w, p, { op: "switchCharacter", i: p.residents[0].id });
  assert.equal(fullnessLimit(p), 100);
  assert.equal(fasting(p), false);
  command(w, p, { op: "switchCharacter", i: founderId });
  assert.equal(fullnessLimit(p), 110);
  assert.equal(fasting(p), false);
});
test("five distinct training cycles reach the caps, with no sixth award", () => {
  const { w, p } = start();
  for (let i = 0; i < 6; i++) {
    command(w, p, { op: "feast" });
    p.hunger = 25;
    command(w, p, { op: "fast" });
    steps(w, 6 * hourTicks);
    command(w, p, { op: "meal", key: "ration" });
    if (p.hunger < fullnessLimit(p))
      command(w, p, { op: "meal", key: "ration" });
    command(w, p, { op: "fast" });
    assert.equal(fasting(p), false);
    w.t += dayTicks * 2;
  }
  assert.equal(fullnessLimit(p), 150);
  assert.equal(durationBonus(p), 1.25);
});
