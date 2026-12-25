import test from "node:test";
import assert from "node:assert/strict";
import {
  effortRates,
  fitnessSaving,
  playerActivity,
  restCost,
} from "./activity.ts";
import { tickResidentNeeds, foodForecast } from "./needs.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { tick, command } from "./world.ts";
import { workRate } from "./residents.ts";
import { skillStep } from "./progression.ts";

test("a single actual activity drives each awake tick and Fitness discounts only the additional cost", () => {
  const run = preset("splitting"),
    w = run.world,
    p = w.players[0];
  const before = p.rest;
  tick(w);
  assert.equal(playerActivity(p, w.t), "Idle");
  assert.equal(p.hungerTicks, 1);
  assert.equal(p.rest, before - restCost(w.t));
  command(w, p, { op: "go", x: p.x + 240, y: p.y });
  tick(w);
  assert.equal(p.hungerTicks, 2.2);
  assert.equal(playerActivity(p, w.t), "Walking");
  command(w, p, { op: "stop" });
  tick(w);
  assert.equal(p.hungerTicks, 3.2);
  const saved = decodeRun(encodeRun(run));
  assert.equal(saved.world.players[0].hungerTicks, 3.2);
  p.skills.fitness = skillStep * 20;
  assert.equal(fitnessSaving(p), 0.25);
  assert.deepEqual(effortRates(p, "Chopping"), { hunger: 1.75, rest: 1.75 });
  assert.deepEqual(effortRates(p, "Idle"), { hunger: 1, rest: 1 });
  const rest = p.rest;
  tick(w, new Set());
  assert.equal(p.hungerTicks, 3.2);
  assert.equal(p.rest, rest);
});

test("loaded cart motion, blocked work, automatic woodworking and passive firing have distinct costs", () => {
  const run = preset("loaded-cart"),
    w = run.world,
    p = w.players[0];
  command(w, p, { op: "go", x: p.x + 220, y: p.y });
  tick(w);
  assert.equal(p.hungerTicks, 2.2);
  command(w, p, { op: "stop" });
  tick(w);
  assert.equal(p.hungerTicks, 3.2);
  const split = preset("splitting").world,
    worker = split.players[0];
  command(split, worker, { op: "saw" });
  tick(split);
  assert.equal(worker.hungerTicks, 2);
  tick(split);
  assert.equal(worker.hungerTicks, 4);
  assert.equal(playerActivity(worker, split.t), "Chopping");
  command(split, worker, { op: "pauseCraft" });
  tick(split);
  assert.equal(worker.hungerTicks, 5);
  const forge = preset("smelting").world,
    smith = forge.players[0],
    f = smith.buildings.find((b) => b.kind === "furnace")!;
  command(forge, smith, {
    op: "industryAuto",
    key: "charcoal",
    x: 1,
    y: f.uid,
  });
  command(forge, smith, { op: "industryQueue", key: "copper", y: f.uid });
  tick(forge);
  assert.ok(f.industry?.queue[0].elapsed);
  assert.equal(smith.hungerTicks, 1);
});

test("resident mining changes demand, starvation clock stays independent, rest restores productivity", () => {
  const run = preset("town"),
    p = run.world.players[0],
    r = p.residents[0];
  r.status = "Mining";
  r.moving = false;
  r.hunger = 100;
  r.hungerTicks = 0;
  const daily = foodForecast(p).daily;
  for (let t = 1; t <= 600; t++) tickResidentNeeds(p, r, t);
  assert.ok(foodForecast(p).daily > daily);
  assert.equal(r.hunger, 98);
  assert.equal(r.hungerTicks, 360);
  assert.ok(r.rest < 99);
  const pace = workRate(r);
  r.rest = 5;
  assert.ok(workRate(r) < pace);
  r.status = "Resting";
  r.bed = true;
  for (let t = 0; t < 1500; t++) tickResidentNeeds(p, r, t);
  assert.ok(Math.abs(r.rest - 15) < 1e-6);
  assert.equal(
    decodeRun(encodeRun(run)).world.players[0].residents[0].rest,
    r.rest,
  );
  r.hunger = 0;
  r.hungerTicks = 0;
  r.hp = 50;
  p.storage.food = 0;
  r.status = "Mining";
  for (let t = 0; t < 99; t++) tickResidentNeeds(p, r, t);
  assert.equal(r.hp, 50);
  tickResidentNeeds(p, r, 100);
  assert.equal(r.hp, 49);
});

test("combat and gathering distinguish weapon hits from ordinary tool swings", () => {
  const w = preset("fresh").world,
    p = w.players[0];
  for (const [action, k] of [
    ["gather", "Gathering"],
    ["axe", "Chopping"],
    ["hammer", "Building"],
    ["pickaxe", "Mining"],
    ["bow", "Archery"],
    ["throw", "Throwing"],
  ] as const) {
    p.action = action;
    p.anim = w.t + 6;
    assert.equal(playerActivity(p, w.t), k);
  }
  p.action = "axe";
  p.meleeUntil = p.anim;
  assert.equal(playerActivity(p, w.t), "Melee");
});
