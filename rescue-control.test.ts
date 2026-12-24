import { test } from "node:test";
import assert from "node:assert/strict";
import { fallResident, rescueDuty, reviveMember } from "./rescue-control.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { command, hurtPlayer, mob, tick } from "./world.ts";

function rescueTown() {
  const w = preset("town").world,
    p = w.players[0];
  const [target, helper] = p.residents;
  w.mobs = [];
  helper.rescue = true;
  target.personal = [{ id: "food", amount: 10 }, null, null, null, null, null];
  fallResident(w, p, target);
  return { w, p, target, helper };
}

test("one fall toll, no remote aid and only one meal per revival", () => {
  const { w, p, target } = rescueTown();
  const stock = target.personal![0]!.amount;
  assert.equal(stock, 6);
  fallResident(w, p, target);
  assert.equal(target.personal![0]!.amount, stock);
  p.food = 2;
  Object.assign(p, { x: target.x, y: target.y, zone: "Deepwood" });
  reviveMember(w, p, target.id);
  assert.equal(target.hp, 0);
  p.zone = p.name;
  reviveMember(w, p, target.id);
  reviveMember(w, p, target.id);
  assert.equal(p.food, 1);
  assert.equal(target.hp, 50);
  assert.ok(!target.fallen && !target.wounded);
  assert.equal(target.aidedUntil, w.t + 60);
  fallResident(w, p, target);
  assert.equal(target.personal![0]!.amount, 3);
});

test("a rescuer carries a real meal from town and revives across two trail exits", () => {
  const { w, p, target, helper } = rescueTown();
  target.escort = { zone: "Deepwood", protectedUntil: 0 };
  target.wounded = false;
  target.x = -445;
  target.y = 155;
  const initial = p.storage.food;
  const seen = new Set<string>();
  for (let i = 0; i < 1400 && !target.hp; i++) {
    tick(w);
    seen.add(helper.escort?.zone ?? p.name);
  }
  assert.ok(seen.has("Outskirts"));
  assert.ok(seen.has("Deepwood"));
  assert.ok(target.hp > 0, helper.status);
  assert.ok(!target.fallen);
  assert.ok(initial > 0);
  assert.ok(!helper.personal?.some((s) => s?.id === "food"));
  assert.equal(target.escort.protectedUntil, w.t + 60);
});

test("an AI rescuer avoids a guarded casualty and consumes personal food once the area clears", () => {
  const { w, p, target, helper } = rescueTown();
  Object.assign(helper, { x: target.x, y: target.y });
  helper.personal = [{ id: "food", amount: 1 }, null, null, null, null, null];
  const initial = p.storage.food;
  w.mobs.push(mob(p.name, "wolf", target.x, target.y));
  assert.equal(rescueDuty(w, p, helper), false);
  assert.equal(target.hp, 0);
  w.mobs = [];
  assert.ok(rescueDuty(w, p, helper));
  assert.equal(target.hp, 50);
  assert.equal(helper.personal[0], null);
  assert.equal(p.storage.food, initial);
});

test("a controlled resident pays only once even when a later AI damage callback arrives", () => {
  const { world: w } = preset("town"),
    p = w.players[0],
    r = p.residents[0];
  command(w, p, { op: "switchCharacter", i: r.id });
  assert.equal(p.controlledCharacterId, r.id);
  p.food = 10;
  p.gold = 21;
  hurtPlayer(p, 2000);
  hurtPlayer(p, 2000);
  tick(w);
  assert.ok(r.fallen && !r.controlled);
  const amount = () => r.personal?.find((s) => s?.id === "food")?.amount;
  assert.equal(amount(), 6);
  assert.equal(r.body?.gold, 10);
  fallResident(w, p, r);
  assert.equal(amount(), 6);
  assert.equal(r.body?.gold, 10);
});

test("an inactive resident stays in their particular room through a checkpoint and must be rescued there", () => {
  const run = preset("town"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  command(w, p, { op: "switchCharacter", i: r.id });
  const tent = p.buildings.find((b) => b.kind === "tent")!;
  assert.ok(tent.uid);
  p.zone = p.name + "/tent";
  p.roomId = tent.uid;
  p.x = 0;
  p.y = 0;
  command(w, p, { op: "switchCharacter", i: 1000000 });
  tick(w);
  assert.equal(r.status, "Waiting");
  assert.equal(r.escort?.zone, p.name + "/tent");
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0],
    target = q.residents[0];
  fallResident(saved, q, target);
  Object.assign(q, {
    x: 0,
    y: 0,
    zone: q.name + "/tent",
    roomId: tent.uid + 1,
    food: 1,
  });
  reviveMember(saved, q, target.id);
  assert.equal(target.hp, 0);
  assert.equal(q.food, 1);
  q.roomId = tent.uid;
  reviveMember(saved, q, target.id);
  assert.equal(q.food, 0);
  assert.equal(target.hp, 50);
});
