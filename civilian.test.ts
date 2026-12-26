import assert from "node:assert/strict";
import test from "node:test";
import { command, dist, tick, restoreWorld, type World } from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { isFern, validCivilians } from "./civilian-state.ts";
import {
  actorId,
  contactId,
  merchantId,
  person,
  residentId,
  people,
} from "./social-identity.ts";
import { visitor, gate } from "./recruitment.ts";
import { mossCamp } from "./tutorial.ts";
import { contacts } from "./rooms.ts";
import { objective } from "./journal.ts";
import { ensureResidents, loseResident } from "./residents.ts";
import { grantSpear, basketReason } from "./armory.ts";
import { travelerAt } from "./commerce.ts";

function near(w: World, key: string) {
  const p = w.players[0],
    a = person(w, key)!;
  Object.assign(p, { x: a.x + 8, y: a.y, zone: a.zone, roomId: a.room });
}
function defeat(w: World, key: string) {
  const p = w.players[0];
  near(w, key);
  for (let n = 0; n < 30 && person(w, key)?.hp; n++) {
    w.t = Math.max(w.t, p.cool);
    command(w, p, { op: "civilianAttack", key });
  }
  assert.equal(person(w, key)?.hp, 0, key);
  w.t = Math.max(w.t, p.cool);
}
function finish(w: World, key: string) {
  command(w, w.players[0], { op: "civilianFinish", key, i: 1 });
}

test("normal interaction, active founders, other areas and multiplayer cannot attack residents", () => {
  const w = preset("social-conflict").world,
    p = w.players[0],
    r = p.residents[0],
    key = residentId(p, r);
  command(w, p, { op: "use" });
  command(w, p, { op: "civilianAttack", key: actorId(p) });
  command(w, p, { op: "civilianAttack", key: "f:1" });
  p.zone = "Outskirts";
  command(w, p, { op: "civilianAttack", key });
  p.zone = p.name;
  for (const mode of [true, false]) {
    w.pvp = mode;
    command(w, p, { op: "civilianAttack", key });
    r.hp = 0;
    r.fallen = true;
    finish(w, key);
    r.hp = 100;
    delete r.fallen;
    assert.ok(p.residents.includes(r));
  }
  assert.equal(p.hp, 100);
  assert.equal(w.social.events.filter((e) => e.kind === "harm").length, 0);
  assert.equal(p.civilian.lost.length, 0);
});

test("resident attacks create witnessed harm, guards intervene, rescue consumes one meal and protects the survivor", () => {
  const w = preset("social-conflict").world,
    p = w.players[0],
    r = p.residents[0],
    guard = p.residents[1],
    key = residentId(p, r);
  guard.job = "guard";
  grantSpear(p, guard);
  r.hp = 1;
  const history = { ...p.questHistory },
    xp = p.xp,
    food = p.food,
    oldSkills = { ...p.skills };
  defeat(w, key);
  assert.equal(r.fallen, true);
  assert.equal(p.xp, xp);
  assert.deepEqual(p.skills, oldSkills);
  assert.deepEqual(p.questHistory, history);
  const event = w.social.events.find((e) => e.kind === "harm")!;
  assert.ok(
    w.social.memories[residentId(p, guard)].some((m) => m.id === event.id),
  );
  finish(w, key);
  assert.ok(p.residents.includes(r));
  const hp = p.hp;
  tick(w);
  assert.ok(p.hp < hp);
  assert.ok(w.social.events.some((e) => e.kind === "defend"));
  command(w, p, { op: "civilianRevive", key });
  command(w, p, { op: "civilianRevive", key });
  assert.equal(r.hp, 50);
  assert.equal(p.food, food - 1);
  assert.equal(w.social.events.filter((e) => e.kind === "rescue").length, 1);
  command(w, p, { op: "civilianAttack", key });
  assert.equal(r.hp, 50);
});

test("a second confirmed action is required for permanent death; personal and issued items survive once", () => {
  const run = preset("forage"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0],
    key = residentId(p, r);
  grantSpear(p, r);
  const weapon = structuredClone(r.kit.weapon);
  r.personal = [{ id: "stone", amount: 3 }, null, null, null, null, null];
  r.cargo = { kind: "food", amount: 2 };
  const food = p.storage.food,
    stone = p.storage.stone;
  defeat(w, key);
  command(w, p, { op: "civilianAttack", key });
  command(w, p, { op: "civilianFinish", key });
  assert.equal(p.residents.length, 1);
  const copy = decodeRun(encodeRun(run)).world,
    hero = copy.players[0];
  finish(copy, key);
  finish(copy, key);
  assert.equal(person(copy, key), undefined);
  assert.equal(hero.workers, 0);
  assert.equal(hero.storage.food, food + 2);
  assert.equal(hero.storage.stone, stone + 3);
  assert.ok(
    hero.armory.some((a) => JSON.stringify(a) === JSON.stringify(weapon)),
  );
  assert.equal(copy.social.events.filter((e) => e.kind === "kill").length, 1);
  assert.equal(hero.civilian.lost[0].name, "Fern");
  const loaded = restoreWorld(JSON.parse(JSON.stringify(copy)));
  const a = loaded.players[0];
  loaded.t = a.arrival;
  assert.notEqual(visitor(a, loaded.t)?.name, "Fern");
  assert.ok(validCivilians(a));
});

test("a fallen gate visitor cannot be hired; the successor keeps identity and can receive the first basket", () => {
  const run = preset("recruitment"),
    w = run.world,
    p = w.players[0];
  p.food = 5;
  const old = contactId(p, "settler");
  defeat(w, old);
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 0);
  finish(w, old);
  const fresh = contactId(p, "settler"),
    name = visitor(p, w.t)!.name;
  assert.notEqual(fresh, old);
  assert.notEqual(name, "Fern");
  assert.ok(objective(p, w.t).title.includes(name));
  Object.assign(p, gate);
  command(w, p, { op: "welcome" });
  const r = p.residents[0];
  assert.equal(r.name, name);
  assert.equal(residentId(p, r), fresh);
  assert.ok(isFern(p, r));
  r.job = "food";
  p.questHistory.basketCraft = w.t;
  p.basket = 1;
  assert.equal(basketReason(p, r), "");
  assert.equal(people(w).filter((a) => a.id === fresh).length, 1);
  assert.equal(person(w, old), undefined);
  assert.equal(
    decodeRun(encodeRun(run)).world.players[0].residents[0].name,
    name,
  );
});

test("a displaced recruit keeps health, identity and position, and departure does not erase the prior relationship", () => {
  const w = preset("reed").world,
    p = w.players[0],
    key = contactId(p, "reed");
  near(w, key);
  const original = person(w, key)!;
  command(w, p, { op: "civilianAttack", key });
  for (let i = 0; i < 6; i++) tick(w);
  const moved = person(w, key)!;
  assert.ok(dist(moved, original) > 1);
  assert.ok(moved.hp < 100);
  near(w, key);
  command(w, p, { op: "recruit", key: "reed" });
  const hired = p.residents.find((r) => r.id === p.tutorial.guardId)!;
  assert.equal(residentId(p, hired), key);
  assert.equal(hired.hp, moved.hp);
  assert.equal(hired.x, moved.x);
  assert.ok(!p.civilian.contacts.reed);
  loseResident(p, hired, w.t);
  assert.equal(contactId(p, "reed"), key);
  assert.equal(person(w, key)?.name, "Reed");
});

test("Moss's role passes to a new archer with the same housing checks and no duplicate bow quest", () => {
  const run = preset("archery"),
    w = run.world,
    p = w.players[0];
  for (const r of p.residents) Object.assign(r, { x: -230, y: 0 });
  const key = contactId(p, "moss");
  const xp = p.xp;
  defeat(w, key);
  finish(w, key);
  assert.equal(p.xp, xp);
  const id = contactId(p, "moss");
  assert.notEqual(id, key);
  Object.assign(p, mossCamp, { interaction: "moss" });
  command(w, p, { op: "inviteMoss" });
  const archer = p.residents.find((r) => r.id === p.tutorial.mossId)!;
  assert.notEqual(archer.name, "Moss");
  assert.equal(residentId(p, archer), id);
  assert.equal(archer.job, "archer");
  assert.equal(p.bag.filter((s) => s?.id === "bow").length, 1);
  assert.ok(validCivilians(p));
});

test("the traveling merchant can be rescued or replaced and cannot be targeted from a different zone", () => {
  const run = preset("marketday"),
    w = run.world,
    p = w.players[0],
    key = merchantId(w);
  defeat(w, key);
  assert.equal(travelerAt(w)?.hp, 0);
  p.food = 1;
  command(w, p, { op: "civilianRevive", key });
  assert.equal(person(w, key)?.hp, 50);
  assert.equal(p.food, 0);
  w.t += 61;
  defeat(w, key);
  finish(w, key);
  assert.notEqual(merchantId(w), key);
  assert.notEqual(travelerAt(w)?.name, "Traveling merchant");
  assert.equal(person(w, key), undefined);
  const next = decodeRun(encodeRun(run)).world;
  assert.equal(merchantId(next), merchantId(w));
});

test("neighbor residents can be harmed only in person; switching cannot transfer blame", () => {
  const w = preset("forage").world,
    p = w.players[0],
    owner = w.players[1];
  ensureResidents(owner);
  const target = owner.residents[0],
    key = residentId(owner, target);
  command(w, p, { op: "switchCharacter", i: p.residents[0].id });
  const actor = actorId(p);
  assert.notEqual(actor, "f:0");
  near(w, key);
  command(w, p, { op: "civilianAttack", key });
  assert.ok(target.hp < 100);
  assert.equal(w.social.events.at(-1)?.actor, actor);
  assert.equal(w.social.events.at(-1)?.target, key);
});

test("old worlds initialize empty state and invalid contacts cannot forge identities or health", () => {
  const old = JSON.parse(JSON.stringify(preset("town").world));
  for (const p of old.players) delete p.civilian;
  assert.ok(restoreWorld(old).players.every(validCivilians));
  const p = old.players[0];
  p.civilian.contacts.farm = { x: 0, y: 0, hp: 1, id: "n:1:farm" };
  assert.equal(validCivilians(p), false);
  p.civilian.contacts.farm = { x: 0, y: 0, hp: -1 };
  assert.equal(validCivilians(p), false);
});

test("all five specialist roles and the first patrol retain reachable successors and retire the prior IDs", () => {
  for (const base of contacts) {
    const run = preset(base.kind === "reed" ? "reed" : "marketday"),
      w = run.world,
      p = w.players[0];
    p.discoveries.push(base.zone + ".meet" + base.kind);
    const old = contactId(p, base.kind);
    defeat(w, old);
    finish(w, old);
    const fresh = contactId(p, base.kind);
    assert.notEqual(fresh, old);
    const target = person(w, fresh)!;
    assert.ok(target, base.kind);
    assert.notEqual(target.name, base.name);
    assert.equal(target.hp, 100);
    assert.equal(person(w, old), undefined);
    const restored = decodeRun(encodeRun(run)).world;
    assert.equal(person(restored, fresh)?.name, target.name);
    if (base.kind === "reed") {
      command(w, p, { op: "recruit", key: "reed" });
      const guard = p.residents.find((r) => r.id === p.tutorial.guardId)!;
      assert.equal(residentId(p, guard), fresh);
      assert.equal(guard.name, target.name);
      assert.equal(guard.kit.weapon?.id, "woodenSpear");
    }
  }
});

test("a dormant founder can be rescued but never removed, and the meal is only charged once", () => {
  const w = preset("forage").world,
    p = w.players[0],
    r = p.residents[0];
  command(w, p, { op: "switchCharacter", i: r.id });
  p.food = 1;
  defeat(w, "f:0");
  finish(w, "f:0");
  assert.equal(p.founder?.hp, 0);
  assert.equal(p.civilian.lost.length, 0);
  command(w, p, { op: "aidRevive", i: p.founder!.id });
  command(w, p, { op: "civilianRevive", key: "f:0" });
  assert.equal(p.founder?.hp, 50);
  assert.equal(p.food, 0);
  assert.equal(w.social.events.filter((e) => e.kind === "rescue").length, 1);
});

test("an attack against one member of a large roster never touches another, and an invalid successor record is rejected", () => {
  const run = preset("large"),
    w = run.world,
    p = w.players[0];
  const target = p.residents.at(-1)!;
  const before = p.residents.map((r) => r.hp);
  near(w, residentId(p, target));
  command(w, p, { op: "civilianAttack", key: residentId(p, target) });
  assert.deepEqual(
    p.residents.slice(0, -1).map((r) => r.hp),
    before.slice(0, -1),
  );
  assert.ok(target.hp < before.at(-1)!);
  const data = JSON.parse(encodeRun(run));
  const [a, b] = data.world.players[0].residents;
  a.personId = b.personId = "n:0:reed:s1";
  assert.throws(() => decodeRun(JSON.stringify(data)), /civilian/i);
});

test("permanent loss cancels promises both ways without erasing unrelated obligations or producing posthumous betrayal", () => {
  const w = preset("recruitment").world,
    p = w.players[0],
    key = contactId(p, "settler");
  near(w, key);
  command(w, p, { op: "socialPromise", key });
  assert.equal(w.social.promises[0].target, key);
  const due = w.t + 800;
  w.social.promises.push(
    { actor: key, target: "f:1", due },
    { actor: "f:1", target: actorId(p), due },
  );
  defeat(w, key);
  assert.equal(w.social.promises.length, 3);
  finish(w, key);
  assert.deepEqual(w.social.promises, [
    { actor: "f:1", target: actorId(p), due },
  ]);
  w.t = 39999;
  tick(w);
  assert.ok(
    !w.social.events.some(
      (e) => e.kind === "betray" && (e.actor === key || e.target === key),
    ),
  );
});
