import assert from "node:assert/strict";
import test from "node:test";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { command, mob, tick } from "./world.ts";
import { rangedHit } from "./archery.ts";
import { followSpears, nearestRecovery, recoverThrow } from "./thrown.ts";
import { founderId } from "./character-control.ts";
import { issuedWeapon } from "./weapons.ts";
import { isCarcass } from "./carcass.ts";

test("missed arrows persist across a reload and cannot be picked up twice", () => {
  const run = preset("deer-hunt"),
    w = run.world,
    p = w.players[0],
    start = p.arrow;
  p.aimSeed = 1900;
  const index = w.prey.findIndex((a) => a.zone === p.zone && a.buck);
  command(w, p, { op: "go", key: "animal" + index });
  assert.equal(p.arrow, start - 1);
  assert.equal(p.skills.archery, 0);
  const d = w.throws[0];
  assert.equal(d.quarry, undefined);
  Object.assign(p, { x: d.x, y: d.y });
  assert.equal(recoverThrow(w, p, d.id), false);
  const copy = decodeRun(encodeRun(run)).world,
    hero = copy.players[0];
  copy.t += 1500;
  assert.equal(nearestRecovery(copy, hero)?.id, d.id);
  command(copy, hero, { op: "pickup", i: d.id });
  command(copy, hero, { op: "pickup", i: d.id });
  assert.equal(hero.arrow, start);
  assert.equal(copy.throws.length, 0);
});

test("arrows follow moving deer, transfer to the right carcass and remain through a save", () => {
  const run = preset("deer-hunt"),
    w = run.world,
    p = w.players[0],
    start = p.arrow;
  const index = w.prey.findIndex((a) => a.zone === p.zone && a.buck),
    a = w.prey[index];
  const fire = () => {
    p.aimSeed = 1;
    p.cool = 0;
    command(w, p, { op: "go", key: "animal" + index });
  };
  fire();
  assert.ok(a.hp);
  a.x -= 15;
  w.t += 7;
  followSpears(w);
  assert.equal(w.throws[0].x, a.x);
  assert.equal(recoverThrow(w, p, w.throws[0].id), false);
  a.hp = 1;
  fire();
  const d = w.drops.find(isCarcass)!;
  assert.equal(w.throws.filter((s) => s.carcassId === d.id).length, 2);
  w.t += 7;
  const copy = decodeRun(encodeRun(run)).world,
    hero = copy.players[0];
  Object.assign(hero, { x: d.x, y: d.y });
  assert.ok(!nearestRecovery(copy, hero));
  command(copy, hero, { op: "pickup", i: d.id });
  command(copy, hero, { op: "recoverArrows", i: d.id });
  command(copy, hero, { op: "recoverArrows", i: d.id });
  assert.equal(hero.arrow, start);
  assert.equal(copy.throws.length, 0);
  assert.ok(copy.drops.some(isCarcass));
});

test("a monster carries its arrows independently of enemy list order", () => {
  const run = preset("deer-hunt"),
    w = run.world,
    p = w.players[0];
  const m = mob(p.zone, "slime", p.x + 170, p.y, 1);
  w.mobs.push(m);
  p.aimSeed = 1;
  assert.ok(rangedHit(w, p, m));
  w.mobs.reverse();
  m.x += 32;
  w.t += 6;
  followSpears(w);
  assert.equal(w.throws[0].x, m.x);
  Object.assign(p, { x: m.x, y: m.y });
  assert.equal(nearestRecovery(w, p), undefined);
  m.hp = 0;
  followSpears(w);
  assert.equal(nearestRecovery(w, p)?.kind, "arrow");
});

test("a voluntary switch keeps an idle founder in the field and preserves Reed’s pack and issued spear", () => {
  const run = preset("archery"),
    w = run.world,
    p = w.players[0],
    r = p.residents[1];
  const weapon = r.kit.weapon;
  r.personal = [null, { id: "wood", amount: 4 }, null, null, null, null];
  Object.assign(p, { zone: "Outskirts", x: -520, y: -188 });
  const before = JSON.stringify(p.bag);
  command(w, p, { op: "switchCharacter", i: r.id });
  assert.equal(p.wood, 4);
  assert.equal(p.bag[1]?.id, "wood");
  assert.equal(issuedWeapon(p, "spear"), weapon);
  for (let i = 0; i < 160; i++) tick(w);
  const copy = decodeRun(encodeRun(run)).world,
    hero = copy.players[0];
  command(copy, hero, { op: "switchCharacter", i: founderId });
  assert.deepEqual([hero.zone, hero.x, hero.y], ["Outskirts", -520, -188]);
  assert.deepEqual(hero.bag, JSON.parse(before));
  assert.equal(hero.residents[1].personal?.[1]?.amount, 4);
  assert.deepEqual(hero.residents[1].kit.weapon, weapon);
});
