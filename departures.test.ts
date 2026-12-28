import assert from "node:assert/strict";
import test from "node:test";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { tick, command, restoreWorld } from "./world.ts";
import { hourTicks } from "./clock.ts";
import { tickDepartures } from "./departures.ts";
import { people, residentId } from "./social-identity.ts";
import { ensureResidents } from "./residents.ts";

function fixture() {
  const run = preset("town"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  r.hunger = 0;
  p.storage.food = 0;
  w.mobs = [];
  return { run, w, p, r };
}
test("warnings precede departure, restocking cancels it and the active member and founder stay", () => {
  const { w, p, r } = fixture();
  for (let i = 0; i < 3 * hourTicks - 1; i++) tickDepartures(w);
  assert.equal(r.starvingTicks, 4499);
  assert.equal(r.escort, undefined);
  p.storage.food = 1;
  tick(w);
  assert.ok(r.hunger > 0);
  assert.equal(r.starvingTicks, undefined);
  r.hunger = 0;
  r.controlled = true;
  p.controlledCharacterId = r.id;
  p.founder = { ...r, id: -1, controlled: false };
  for (let i = 0; i < 3 * hourTicks + 1; i++) tickDepartures(w);
  assert.equal(r.leavingFor, undefined);
  assert.equal(p.founder.leavingFor, undefined);
});
test("a specialist follows the signs across a save and joins exactly once, leaving a successor", () => {
  const { run, w, p } = fixture();
  p.recruits.push("forge");
  ensureResidents(p);
  const r = p.residents.find((a) => a.specialty === "forge")!;
  r.personId = "n:0:forge";
  r.hunger = 0;
  r.starvingTicks = 4499;
  const id = residentId(p, r),
    n = w.players[1].workers;
  tickDepartures(w);
  assert.equal(r.escort?.zone, p.name);
  for (let i = 0; i < 600 && r.escort?.zone === p.name; i++) tickDepartures(w);
  assert.equal(r.escort?.zone, "Outskirts");
  for (const world of [
    decodeRun(encodeRun(run)).world,
    restoreWorld(JSON.parse(JSON.stringify(w))),
  ]) {
    const [a, b] = world.players;
    const traveler = a.residents.find((x) => x.id === r.id)!;
    let crossing = false;
    for (let i = 0; i < 2700 && a.residents.includes(traveler); i++) {
      tickDepartures(world);
      if (traveler.escort?.zone === "Crossroads") crossing = true;
    }
    assert.ok(crossing);
    assert.equal(b.workers, n + 1);
    assert.equal(a.residents.includes(traveler), false);
    assert.ok(a.civilian.contacts.forge?.id);
    assert.notEqual(a.civilian.contacts.forge?.id, id);
    assert.equal(a.civilian.lost.length, 0);
    const saved = restoreWorld(JSON.parse(JSON.stringify(world)));
    assert.deepEqual(
      people(saved)
        .filter((person) => person.id === id)
        .map((person) => person.town),
      [1],
    );
  }
});
test("meet on the road, offer food once and walk back", () => {
  const { w, p, r } = fixture();
  r.starvingTicks = 4499;
  for (let i = 0; i < 350; i++) tickDepartures(w);
  assert.equal(r.escort?.zone, "Outskirts");
  p.food = 1;
  const give = { op: "offerMeal", i: r.id };
  command(w, p, give);
  assert.equal(p.food, 1);
  Object.assign(p, { zone: r.escort!.zone, x: r.x, y: r.y });
  command(w, p, give);
  command(w, p, give);
  assert.equal(p.food, 0);
  assert.ok(r.hunger > 0);
  assert.equal(r.leavingFor, undefined);
  for (let i = 0; i < 1400 && r.escort; i++) tick(w);
  assert.equal(r.escort, undefined);
  assert.ok(p.residents.includes(r));
});
test("a monster can kill a departing resident on the trail without creating a second copy", () => {
  const w = preset("escort").world,
    p = w.players[0],
    r = p.residents.find((r) => r.id === p.tutorial.guardId)!;
  const id = residentId(p, r);
  r.leavingFor = 1;
  r.hp = 1;
  p.zone = p.name;
  for (let i = 0; i < 40; i++) tick(w);
  assert.equal(p.civilian.diedTravelling, 1);
  assert.equal(p.civilian.lost.filter((a) => a.id === id).length, 1);
  assert.equal(people(w).filter((a) => a.id === id).length, 0);
  assert.ok(p.civilian.contacts.reed?.id);
});

test("hungry rival residents can leave without adding mouths to a human settlement", () => {
  const run = preset("town"),
    w = run.world,
    [p, ai] = w.players;
  const r = ai.residents[0],
    count = p.residents.length;
  r.hunger = 0;
  r.starvingTicks = 3 * hourTicks - 1;
  tickDepartures(w);
  assert.equal(r.leavingFor, p.id);
  const copy = decodeRun(encodeRun(run)).world;
  for (let i = 0; i < 2500; i++) tickDepartures(copy);
  assert.equal(copy.players[0].residents.length, count);
  assert.ok(!copy.players[1].residents.some((a) => a.id === r.id));
  assert.match(copy.players[1].departure, /left the valley/);
});
