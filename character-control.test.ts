import assert from "node:assert/strict";
import test from "node:test";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { command, world, hurtPlayer, restoreWorld, tick } from "./world.ts";
import { ensureResidents } from "./residents.ts";
import { founderId, closestMember, succession } from "./character-control.ts";
import { joinTown } from "./multiplayer.ts";
import { viewFor } from "./world-wire.ts";
import { withTools } from "./tool-fixture.ts";

function fixture(n = 2) {
  const w = world(5174, true),
    p = w.players[0];
  p.workers = n;
  p.customized = true;
  ensureResidents(p);
  return { w, p, residents: p.residents };
}

test("automatic control follows same area, route length and stable member IDs", () => {
  const {
    w,
    p,
    residents: [a, b, c],
  } = fixture(3);
  p.zone = "Ridge";
  a.escort = { zone: "Outskirts", protectedUntil: 0 };
  b.escort = { zone: "Deepwood", protectedUntil: 0 };
  c.escort = { zone: "Ridge", protectedUntil: 0 };
  assert.equal(closestMember(p), c);
  c.hp = 0;
  c.fallen = true;
  assert.equal(closestMember(p), b);
  a.escort.zone = "Deepwood";
  a.x = b.x;
  a.y = b.y;
  p.residents.reverse();
  assert.equal(closestMember(p), a);
  hurtPlayer(p, 1000);
  tick(w);
  assert.equal(p.controlledCharacterId, a.id);
  assert.equal(p.founder?.escort?.zone, "Ridge");
  assert.equal(p.founder?.fallen, true);
});

test("the loss happens once, rescuing leaves control with the rescuer and return is explicit", () => {
  const {
    w,
    p,
    residents: [a],
  } = fixture(1);
  p.wood = 20;
  p.gold = 31;
  p.ore = 7;
  p.skills.logging = 99;
  a.personal = [{ id: "food", amount: 2 }, null, null, null, null, null];
  a.x = p.x;
  a.y = p.y;
  hurtPlayer(p, 1000);
  hurtPlayer(p, 1000);
  succession(w, p);
  assert.equal(p.controlledCharacterId, a.id);
  assert.equal(p.food, 2);
  assert.equal(p.gold, 0);
  assert.equal(p.wood, 0);
  command(w, p, { op: "switchCharacter", i: founderId });
  assert.equal(p.controlledCharacterId, a.id);
  command(w, p, { op: "aidRevive", i: founderId });
  assert.equal(p.food, 1);
  assert.equal(p.founder?.hp, 50);
  command(w, p, { op: "aidRevive", i: founderId });
  assert.equal(p.food, 1);
  assert.equal(p.controlledCharacterId, a.id);
  command(w, p, { op: "switchCharacter", i: founderId });
  assert.equal(p.hp, 50);
  assert.equal(p.invulnerable, w.t + 60);
  assert.equal(p.wood, 13);
  assert.equal(p.gold, 15);
  assert.equal(p.ore, 3);
  assert.equal(p.skills.logging, 99);
  assert.equal(a.personal?.[0]?.amount, 1);
});
test("emergency recovery returns only the founder after the entire group falls", () => {
  const {
    w,
    p,
    residents: [a, b],
  } = fixture();
  p.gold = 50;
  p.food = 20;
  for (let n = 0; n < 3; n++) {
    hurtPlayer(p, 500);
    succession(w, p);
  }
  assert.equal(p.dead, true);
  command(w, p, { op: "respawn" });
  assert.equal(p.controlledCharacterId, undefined);
  assert.equal(p.dead, false);
  assert.equal(p.hp, 70);
  assert.equal(p.gold, 25);
  assert.equal(p.food, 13);
  for (const r of [a, b]) assert.ok(r.fallen && !r.hp && !r.controlled);
});
test("switching and reloading preserve personal packs, gear and paused craft without sharing", () => {
  const run = preset("town"),
    w = run.world,
    p = w.players[0],
    a = p.residents[0];
  withTools(p);
  p.wood = 21;
  p.fiber = 10;
  p.gold = 47;
  command(w, p, { op: "makeComponent", key: "plantCord" });
  tick(w);
  assert.ok(p.craft);
  const founder = JSON.stringify([
    p.toolCondition,
    p.equipped,
    p.bag,
    p.skills,
    p.craft,
  ]);
  command(w, p, { op: "switchCharacter", i: a.id });
  p.gold = 9;
  p.ore = 2;
  p.skills.mining = 304;
  tick(w);
  assert.equal(p.craft, null);
  const restored = decodeRun(encodeRun(run)),
    q = restored.world.players[0];
  assert.equal(q.controlledCharacterId, a.id);
  command(restored.world, q, { op: "switchCharacter", i: founderId });
  assert.deepEqual(
    [q.toolCondition, q.equipped, q.bag, q.skills, q.craft],
    JSON.parse(founder),
  );
  assert.equal(q.gold, 47);
  const again = restoreWorld(JSON.parse(JSON.stringify(restored.world)));
  const hero = again.players[0];
  command(again, hero, { op: "switchCharacter", i: a.id });
  assert.equal(hero.ore, 2);
  assert.equal(hero.gold, 9);
  assert.equal(hero.skills.mining, 304);
});
test("multiplayer seats can switch only their own characters and keep reserve packs private", () => {
  const {
    w,
    p,
    residents: [a],
  } = fixture(1);
  const guest = joinTown(w, 2);
  p.gold = 33;
  p.wood = 13;
  command(w, guest, { op: "switchCharacter", i: a.id });
  assert.equal(guest.controlledCharacterId, undefined);
  command(w, p, { op: "switchCharacter", i: a.id });
  const remote = viewFor(w, 2).players[0];
  assert.equal(remote.founder?.body, undefined);
  assert.deepEqual(remote.founder?.personal, []);
  assert.equal(viewFor(w, 0).players[0].founder?.body?.gold, 33);
  assert.equal(w.players[0].id, 0);
  command(w, guest, { op: "founderTown", key: "food" });
  assert.deepEqual(p.founder?.priorities, []);
});
test("control round-trips through indoor, field and late-game checkpoints", () => {
  for (const id of [
    "sleeping",
    "storage",
    "forge",
    "town",
    "companions",
    "priorities",
    "artisans",
  ] as const) {
    const run = preset(id);
    const w = run.world,
      p = w.players[0];
    for (const r of p.residents.slice(0, 4)) {
      if (!r.hp || r.wounded) continue;
      command(w, p, { op: "switchCharacter", i: r.id });
      tick(w);
      const loaded = decodeRun(encodeRun(run));
      assert.equal(loaded.world.players[0].controlledCharacterId, r.id, id);
      command(w, p, { op: "switchCharacter", i: founderId });
      tick(w);
      assert.equal(
        decodeRun(encodeRun(run)).world.players[0].controlledCharacterId,
        undefined,
        id,
      );
    }
  }
});
test("reject missing or duplicate owners and invalid inactive pack data", () => {
  const run = preset("town"),
    w = run.world,
    p = w.players[0];
  command(w, p, { op: "switchCharacter", i: 0 });
  const original = encodeRun(run);
  for (const change of [
    (p: (typeof w.players)[0]) => (p.controlledCharacterId = 99),
    (p: (typeof w.players)[0]) => (p.residents[1].controlled = true),
    (p: (typeof w.players)[0]) =>
      p.founder!.body!.reserve.push({ id: "wood", amount: 222 }),
  ]) {
    const bad = JSON.parse(original);
    change(bad.world.players[0]);
    assert.throws(() => decodeRun(JSON.stringify(bad)), /control/);
  }
});

test("automatic succession grants the incoming member three seconds of protection, manual changes grant none",()=>{
  const {w,p,residents:[fern,reed]}=fixture(2);
  w.t=120;
  command(w,p,{op:"switchCharacter",i:fern.id});
  assert.ok(p.invulnerable<=w.t);
  hurtPlayer(p,500);
  succession(w,p);
  assert.equal(p.invulnerable,180);
  assert.ok(fern.fallen);
  assert.equal(p.dead,false);
  const next=p.controlledCharacterId===reed.id ? founderId:reed.id;
  command(w,p,{op:"switchCharacter",i:next});
  assert.ok(p.invulnerable<=w.t);
});
