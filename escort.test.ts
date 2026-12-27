import { travel as moveFixture } from "./world.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { homeOptions, availableWorker } from "./residents.ts";
import { nearResident } from "./exchanges.ts";
import { invite, gate } from "./recruitment.ts";
import { contacts } from "./rooms.ts";
import {
  command,
  dist,
  exits,
  restoreWorld,
  site,
  tick,
  type World,
} from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { deployed } from "./military.ts";
import { revivalFood } from "./escort.ts";

const step = (w: World, n: number) => {
  for (let i = 0; i < n; i++) tick(w);
};
test("Fern walks from the invitation to the reserved tent before foraging", () => {
  const run = preset("quest-reward"),
    w = run.world,
    p = w.players[0];
  command(w, p, { op: "welcome" });
  const fern = p.residents[0];
  assert.equal(fern.escort?.zone, p.name);
  assert.equal(dist(fern, gate), 0);
  assert.ok(fern.home);
  assert.equal(homeOptions(p)[0].free, 0);
  assert.equal(availableWorker(fern), false);
  command(w, p, { op: "job", key: "food", i: fern.id });
  tick(w);
  assert.ok(dist(fern, gate) > 0 && dist(fern, gate) < 6);
  assert.equal(fern.status, "Walking home");
  assert.equal(fern.node, -1);
  for (let n = 0; n < 300 && fern.escort; n++) tick(w);
  assert.equal(fern.escort, undefined);
  assert.ok(
    dist(
      fern,
      p.buildings.find((b) => b.uid === fern.home)!,
    ) <= 55,
  );
  assert.equal(fern.job, "food");
});

test("a Crossroads recruit uses the correct trail entrances while the player is home", () => {
  const run = preset("repair-lesson"),
    w = run.world,
    p = w.players[0];
  const pip = contacts.find((n) => n.kind === "farm")!;
  Object.assign(p, { zone: pip.zone, x: pip.x, y: pip.y, food: 6 });
  p.buildings.push({ ...site("farm", 235, 103), uid: p.nextSite++ });
  w.mobs = [];
  invite(w, p, "farm");
  const r = p.residents.find((r) => r.specialty === "farm")!;
  const home = r.home;
  assert.equal(dist(r, pip), 0);
  moveFixture(p, p.name);
  assert.equal(p.zone, p.name);
  let previous = r.escort!.zone;
  const zones = [previous];
  for (let i = 0; i < 1000 && r.escort; i++) {
    const start = { x: r.x, y: r.y };
    tick(w);
    if (r.escort && r.escort.zone !== previous) {
      assert.ok(dist(start, exits[previous][0]) < 2);
      const gate =
        previous === "Crossroads"
          ? exits.Outskirts.find((d) => d.kind === previous)!
          : exits.town[0];
      assert.equal(dist(r, gate), 0);
      previous = r.escort.zone;
      zones.push(previous);
    } else assert.ok(dist(start, r) < 6);
  }
  assert.deepEqual(zones, ["Crossroads", "Outskirts", p.name]);
  assert.equal(r.escort, undefined);
  assert.equal(r.home, home);
});

test("offscreen attacks can down Reed; he keeps his location, reservation and gear until revived in person", () => {
  const run = preset("escort"),
    w = run.world,
    p = w.players[0],
    r = p.residents.find((r) => r.id === p.tutorial.guardId)!;
  const original = structuredClone({ home: r.home, spear: r.kit.weapon });
  moveFixture(p, p.name);
  command(w, p, { op: "job", i: r.id, key: "guard" });
  assert.ok(!deployed(p, r));
  step(w, 30);
  assert.equal(r.hp, 0);
  assert.equal(r.status, "Needs revival");
  assert.equal(r.escort!.zone, "Outskirts");
  assert.equal(p.questHistory.patrol, undefined);
  assert.deepEqual({ home: r.home, spear: r.kit.weapon }, original);
  const before = { x: r.x, y: r.y };
  const revive = { op: "reviveEscort", i: r.id };
  const meals = p.food;
  Object.assign(p, before);
  assert.ok(!nearResident(p, r));
  command(w, p, revive);
  assert.equal(p.food, meals);
  w.mobs = [];
  step(w, 400);
  assert.equal(dist(r, before), 0);
  assert.equal(r.hp, 0);
  assert.equal(homeOptions(p).find((h) => h.uid === r.home)?.free, 0);
  for (const saved of [
    decodeRun(encodeRun(run)).world,
    restoreWorld(JSON.parse(JSON.stringify(w))),
  ]) {
    const hero = saved.players[0],
      reed = hero.residents.find((a) => a.id === r.id)!;
    assert.equal(reed.escort?.zone, "Outskirts");
    assert.equal(reed.hp, 0);
    Object.assign(hero, { zone: "Outskirts", x: 225, y: 65 });
    command(saved, hero, revive);
    assert.equal(hero.food, meals);
    Object.assign(hero, before, { food: 0 });
    command(saved, hero, revive);
    assert.equal(reed.hp, 0);
    hero.food = meals;
    command(saved, hero, revive);
    command(saved, hero, revive);
    assert.equal(hero.food, meals - revivalFood);
    assert.equal(reed.hp, 50);
    assert.equal(reed.escort?.protectedUntil, saved.t + 60);
    step(saved, 500);
    assert.equal(reed.escort, undefined);
    assert.ok("patrol" in hero.questHistory);
    assert.deepEqual({ home: reed.home, spear: reed.kit.weapon }, original);
  }
});
test("a nearby player draws the enemy off a recruit and bad checkpoint locations are refused", () => {
  const run = preset("escort"),
    w = run.world,
    p = w.players[0],
    r = p.residents.find((r) => r.id === p.tutorial.guardId)!;
  Object.assign(p, { x: r.x - 25, y: r.y - 28 });
  tick(w);
  assert.equal(w.mobs.at(-1)?.threat?.target, p.id);
  step(w, 25);
  assert.equal(r.hp, 10);
  assert.ok(p.hp < 100);
  const bad = JSON.parse(encodeRun(run));
  bad.world.players[0].residents[1].escort.zone = "invented";
  assert.throws(() => decodeRun(JSON.stringify(bad)), /Invalid/);
});
