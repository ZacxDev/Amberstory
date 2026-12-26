import test from "node:test";
import assert from "node:assert/strict";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { command, restoreWorld, tick } from "./world.ts";
import {
  actorId,
  residentId,
  founderKey,
  merchantId,
  people,
  contactId,
} from "./social-identity.ts";
import {
  opinion,
  reputation,
  socialEvent,
  tell,
  tickSocial,
} from "./social.ts";
import { viewFor } from "./world-wire.ts";
import { dayTicks } from "./clock.ts";
import { joinTown } from "./multiplayer.ts";
import { supplierPrice } from "./market.ts";

test("a report stays local, distinguishes firsthand evidence, and cannot multiply when it loops", () => {
  const w = preset("social-meeting").world,
    p = w.players[0],
    actor = actorId(p);
  const [victim, first, second, far] = p.residents;
  const id = (r: typeof first) => residentId(p, r);
  Object.assign(far, { x: 490, y: -100 });
  const baseline = opinion(w, id(far), actor);
  const event = socialEvent(w, "harm", actor, id(victim), p);
  assert.deepEqual(opinion(w, id(far), actor), baseline);
  assert.ok(opinion(w, id(first), actor).trust < 0);
  command(w, p, { op: "socialNews", key: id(far) });
  assert.equal(w.social.memories[id(far)], undefined);
  Object.assign(far, { x: 0, y: 80 });
  assert.ok(tell(w, event, id(first), id(far)));
  const report = opinion(w, id(far), actor);
  assert.ok(report.trust < baseline.trust);
  assert.ok(!tell(w, event, id(first), id(far)));
  assert.ok(!tell(w, event, id(far), id(first)));
  assert.deepEqual(opinion(w, id(far), actor), report);
  assert.ok(tell(w, event, id(second), id(far)));
  assert.equal(w.social.memories[id(far)].length, 1);
  assert.equal(w.social.memories[id(far)][0].source, "corroborated");
  assert.ok(opinion(w, id(far), actor).trust < report.trust);
  assert.equal(reputation(w, 1, actor).known, 0);
});

test("room identity and private reports exclude bystanders, including other seats", () => {
  const w = preset("social-meeting").world,
    p = w.players[0],
    actor = actorId(p),
    [a, b] = p.residents;
  const watched = residentId(p, a),
    listener = residentId(p, b);
  const id = socialEvent(w, "harm", actor, watched, {
    x: a.x,
    y: a.y,
    zone: p.name,
    room: 102,
  });
  assert.equal(w.social.memories[listener], undefined);
  const v = viewFor(w, 1);
  assert.ok(!v.social.events.some((e) => e.id === id));
  assert.deepEqual(v.social.memories[listener], undefined);
  assert.equal(v.social.perceived?.[watched + "|" + actor], undefined);
  assert.equal(v.social.ties[watched + "|" + actor], undefined);
  const own: typeof w = JSON.parse(JSON.stringify(viewFor(w, 0)));
  assert.equal(own.social.events.length, 1);
  assert.deepEqual(opinion(own, watched, actor), opinion(w, watched, actor));
  assert.deepEqual(reputation(own, 0, actor), reputation(w, 0, actor));
  assert.ok(!JSON.stringify(own.social.memories).includes(watched));
});

test("trust unlocks a real meal, with no repeated gift farming or cross-character transfer", () => {
  const w = preset("social-meeting").world,
    p = w.players[0],
    a = p.residents[0],
    id = residentId(p, a),
    actor = actorId(p);
  a.personal = [{ id: "food", amount: 1 }, null, null, null, null, null];
  a.hunger = 95;
  const act = (op: string) => command(w, p, { op, key: id });
  const initial = p.food;
  act("socialGift");
  act("socialGift");
  assert.equal(p.food, initial - 1);
  act("socialPromise");
  act("socialRepay");
  assert.equal(p.food, initial - 2);
  assert.equal(w.social.promises.length, 0);
  assert.ok(opinion(w, id, actor).trust >= 15);
  act("socialAid");
  act("socialAid");
  assert.equal(a.personal[0], null);
  assert.equal(p.food, initial - 1);
  assert.equal(w.social.events.filter((e) => e.kind === "promise").length, 1);
});

test("late promises stay with their maker through a switch and reload", () => {
  const run = preset("social-meeting"),
    w = run.world,
    p = w.players[0],
    id = residentId(p, p.residents[0]);
  command(w, p, { op: "socialPromise", key: id });
  command(w, p, { op: "switchCharacter", i: p.residents[1].id });
  const copy = decodeRun(encodeRun(run)).world,
    hero = copy.players[0],
    now = actorId(hero);
  const before = opinion(copy, id, now);
  copy.t += dayTicks;
  tickSocial(copy);
  tickSocial(copy);
  assert.equal(copy.social.promises.length, 0);
  assert.equal(copy.social.events.filter((e) => e.kind === "betray").length, 1);
  assert.ok(opinion(copy, id, founderKey(hero)).trust < 0);
  assert.deepEqual(opinion(copy, id, now), before);
});

test("merchant pricing reacts to one actor's history, not their neighbor's", () => {
  const w = preset("social-merchant").world,
    p = w.players[0],
    owner = actorId(p);
  const bad = supplierPrice(w, p, "wood");
  command(w, p, { op: "switchCharacter", i: p.residents[1].id });
  assert.ok(supplierPrice(w, p, "wood") < bad);
  assert.equal(opinion(w, merchantId(w), actorId(p)).trust, 0);
  assert.ok(opinion(w, merchantId(w), owner).trust < 0);
});

test("history is bounded and corrupt data is rejected without rewriting old saves", () => {
  const run = preset("social-meeting"),
    w = run.world,
    p = w.players[0];
  const id = residentId(p, p.residents[0]),
    actor = actorId(p);
  for (let i = 0; i < 530; i++) socialEvent(w, "harm", actor, id, p, []);
  assert.equal(w.social.events.length, 512);
  assert.equal(w.social.memories[id].length, 32);
  const saved = encodeRun(run);
  assert.deepEqual(decodeRun(saved).world.social, w.social);
  const bad = JSON.parse(saved);
  bad.world.social.memories[id][0].confidence = 101;
  assert.throws(() => decodeRun(JSON.stringify(bad)), /social/);
  const old = JSON.parse(saved).world;
  delete old.social;
  delete old.diplomacy;
  for (const a of old.players) delete a.civilian;
  const restored = restoreWorld(old);
  assert.equal(restored.social.next, 1);
  assert.deepEqual(restored.diplomacy.treaties, []);
});

test("personal stories and contact identities do not collide when a guest joins", () => {
  const w = preset("town").world,
    p = w.players[0],
    guest = joinTown(w, 2);
  assert.notEqual(contactId(p, "farm"), contactId(guest, "farm"));
  assert.notEqual(actorId(p), actorId(guest));
  const ids = people(w).map((n) => n.id);
  assert.equal(new Set(ids).size, ids.length);
  tick(w);
});

test("network clients can list people without private quest state and cannot inspect a stranger’s promise", () => {
  const w = preset("town").world,
    p = w.players[0],
    guest = joinTown(w, 2);
  const id = residentId(p, p.residents[0]);
  Object.assign(p, { x: p.residents[0].x, y: p.residents[0].y });
  command(w, p, { op: "socialPromise", key: id });
  const view: typeof w = JSON.parse(JSON.stringify(viewFor(w, guest.id)));
  assert.equal(w.social.promises.length, 1);
  assert.equal(view.social.promises.length, 0);
  assert.ok(people(view).some((n) => n.id === actorId(guest)));
});

test("a person wronged by the founder can refuse to follow, while a different leader can ask", () => {
  const w = preset("social-repair").world,
    p = w.players[0],
    r = p.residents[0];
  const id = residentId(p, r),
    actor = actorId(p);
  socialEvent(w, "harm", actor, id, p, []);
  const before = opinion(w, id, actor);
  command(w, p, { op: "partyJoin", i: r.id });
  assert.ok(!r.companion);
  const food = p.food;
  command(w, p, { op: "socialAtone", key: id });
  assert.ok(opinion(w, id, actor).trust > before.trust);
  assert.equal(p.food, food - 2);
  command(w, p, { op: "switchCharacter", i: p.residents[1].id });
  command(w, p, { op: "partyJoin", i: r.id });
  assert.ok(p.residents[0].companion);
});
