import { raidHit } from "./raids.ts";
import { fallResident, reviveMember } from "./rescue-control.ts";
import { tick } from "./world.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { dayTicks } from "./clock.ts";
import { owned } from "./inventory.ts";
import { labelFood } from "./pantry.ts";
import { rebuildCost } from "./night-damage.ts";
import { rivalGoals, rivalIntent, rivalPhase, tickRival } from "./rivals.ts";
import { preservedMeals, seasonText, winterPlan } from "./seasons.ts";
import { addSoloNeighbor, world } from "./world.ts";

function autumn() {
  const w = world(5174, true);
  addSoloNeighbor(w, true);
  w.t = 14 * dayTicks;
  w.mobs = [];
  const p = w.players[1];
  p.food = 2;
  p.storage.food = 0;
  const plan = () => {
    w.t += 40 - (rivalPhase(w, p) % 40);
    tickRival(w, p, false);
  };
  return { w, p, plan };
}
test("the same winter estimate is shown to players and used to plan supplies", () => {
  const { w, p } = autumn();
  const target = winterPlan(w, p);
  assert.equal(target.days, 7);
  assert.equal(target.meals, Math.ceil((p.residents.length + 1) * 10.5));
  assert.ok(seasonText(w, p).includes("/" + target.meals + " stored"));
  assert.equal(rivalGoals(p, w).food, Math.max(12, target.meals));
  assert.equal(winterPlan(w, { ...p, bot: false }).meals, target.meals);
  w.t += 13 * dayTicks;
  assert.equal(winterPlan(w, p).days, 1);
  w.t += dayTicks;
  assert.equal(winterPlan(w, p).days, 7);
});
test("cellars consume real materials and drying converts exactly one portion", () => {
  const { w, p, plan } = autumn();
  p.storage.stone = 0;
  p.storage.pebble = 15;
  p.storage.wood = 30;
  labelFood(p, w.t, "shelf", "grain", 3);
  p.storage.food += 3;
  const wood = owned(p, "wood"),
    stone = owned(p, "stone"),
    food = owned(p, "food");
  plan();
  assert.equal(p.pantry.cellar, true);
  assert.equal(owned(p, "wood"), wood - 10);
  assert.equal(owned(p, "stone"), stone - 15);
  plan();
  assert.equal(rivalIntent(p)?.action, "Preserving");
  assert.equal(preservedMeals(p), 1);
  assert.equal(owned(p, "food"), food);
});
test("a rival must reach a ruined home and pay the same rebuilding and hammer costs", () => {
  const { p, plan } = autumn();
  p.pantry.cellar = true;
  p.storage.wood = p.storage.stone = 50;
  const index = p.buildings.findIndex((b) => b.kind === "house");
  const [house] = p.buildings.splice(index, 1);
  p.rubble.push(house);
  const cost = rebuildCost(house),
    wood = owned(p, "wood"),
    stone = owned(p, "stone"),
    hp = p.toolCondition.hammer!.hp;
  p.x = house.x + 250;
  p.y = house.y;
  plan();
  assert.ok(p.rubble.includes(house));
  assert.equal(owned(p, "wood"), wood);
  p.target = null;
  p.x = house.x;
  plan();
  assert.ok(p.buildings.includes(house));
  assert.equal(owned(p, "wood"), wood - cost.wood);
  assert.equal(owned(p, "stone"), stone - cost.stone);
  assert.ok(p.toolCondition.hammer!.hp < hp);
});
test("rival rescues require proximity and one real meal from the leader’s pack", () => {
  const { w, p, plan } = autumn();
  tick(w);
  const r = p.residents[0];
  fallResident(w, p, r);
  assert.ok(r.fallen);
  p.x = r.x + 220;
  p.y = r.y;
  reviveMember(w, p, r.id);
  assert.ok(r.fallen);
  p.target = null;
  p.harvest = -1;
  p.food = 2;
  plan();
  assert.equal(rivalIntent(p)?.action, "Rescuing");
  assert.equal(p.food, 2);
  for (let i = 0; i < 60 && r.fallen; i++) tick(w);
  assert.ok(!r.fallen && r.hp > 0);
  assert.equal(p.food, 1);
});
test("a breach leaves the same rescuable casualty and storage losses for either leader", () => {
  for (const bot of [true, false]) {
    const { p, w } = autumn();
    tick(w);
    p.bot = bot;
    p.gold = 100;
    p.health = 1;
    p.storage.food = 20;
    const count = p.residents.length;
    raidHit(w, p, p.buildings[0]);
    assert.equal(p.gold, 100);
    assert.equal(p.storage.food, 13);
    assert.equal(p.residents.length, count);
    assert.equal(p.residents.filter((r) => r.fallen).length, 1);
  }
});
