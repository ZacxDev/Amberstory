import { test } from "node:test";
import assert from "node:assert/strict";
import { preset } from "./playtest.ts";
import { command, dist, mob, tick } from "./world.ts";
import { dayTicks, daylightTicks } from "./clock.ts";
import { fallResident } from "./rescue-control.ts";
import { grantSpear } from "./armory.ts";
import { attackStructure } from "./night-damage.ts";
import { buildingMaxHP } from "./raids.ts";
import { copes, prepareTown, startLater, unattended, weekOutcome } from "./atlas-tools/town-study.ts";

function eveningTown() {
  const w = preset("town").world,
    p = w.players[0];
  w.t = dayTicks + daylightTicks + 1;
  w.habitats.nightDue[p.name] = w.t + dayTicks;
  p.nextMeal = w.t + dayTicks;
  // Indoors, so visitors choose between the residents.
  const home = p.buildings.find((b) => b.kind === "house")!;
  Object.assign(p, { zone: p.name + "/house", roomId: home.uid, x: 0, y: 110 });
  return { w, p };
}
function visitor(w: ReturnType<typeof eveningTown>["w"], x: number, y: number, hp: number) {
  const m = mob(w.players[0].name, "slime", x, y, 1);
  Object.assign(m, { species: "shadowslime", hp, full: hp, expires: dayTicks * 2 });
  w.mobs = [m];
  return m;
}

test("bare-handed militia reach a visitor standing against a building", () => {
  const { w, p } = eveningTown();
  const farm = p.buildings.find((b) => b.kind === "farm")!;
  const r = p.residents[2];
  command(w, p, { op: "militia", i: r.id });
  for (const other of p.residents) Object.assign(other, { x: -400, y: 110 });
  Object.assign(r, { x: farm.x - 160, y: farm.y + 60 });
  const m = visitor(w, farm.x + 30, farm.y, 40);
  // Rooted to the spot, so only the resident can close the distance.
  let struck = false;
  for (let i = 0; i < 300 && !struck; i++) {
    Object.assign(m, { x: farm.x + 30, y: farm.y, cd: w.t + 100 });
    tick(w);
    struck = m.hp < 40;
  }
  assert.ok(struck, r.status + " " + Math.round(dist(r, m)) + " away");
});

test("a casualty lying against a building is rescued", () => {
  const { w, p } = eveningTown();
  w.t = dayTicks + 1000;
  w.mobs = [];
  const farm = p.buildings.find((b) => b.kind === "farm")!;
  const [target, helper] = [p.residents[4], p.residents[2]];
  Object.assign(target, { x: farm.x - 20, y: farm.y + 7 });
  Object.assign(helper, { x: 182, y: 96 });
  fallResident(w, p, target);
  command(w, p, { op: "rescuePriority", i: helper.id, key: "on" });
  for (let i = 0; i < 1200 && target.fallen; i++) tick(w);
  assert.ok(!target.fallen, helper.status);
});

test("a rescuer under attack fights first, then finishes the rescue", () => {
  const { w, p } = eveningTown();
  const [target, helper] = [p.residents[4], p.residents[2]];
  Object.assign(target, { x: -430, y: 200 });
  Object.assign(helper, { x: 60, y: 120 });
  fallResident(w, p, target);
  command(w, p, { op: "militia", i: helper.id });
  command(w, p, { op: "rescuePriority", i: helper.id, key: "on" });
  grantSpear(p, helper);
  const m = visitor(w, 110, 120, 24);
  tick(w);
  assert.equal(helper.status, "Defending");
  assert.ok(m.hp < 24);
  for (let i = 0; i < 1500 && target.fallen; i++) tick(w);
  assert.ok(!w.mobs.includes(m));
  assert.ok(!target.fallen, helper.status);
});

test("losing the storehouse leaves its food for meals and rescues", () => {
  const { w, p } = eveningTown();
  const store = p.buildings.find((b) => b.kind === "storehouse")!;
  // Only the storehouse can hold food here.
  p.buildings.find((b) => b.kind === "tent")!.placed = [];
  store.raidDamage = buildingMaxHP(store) - 1;
  attackStructure(w, p, visitor(w, store.x, store.y, 20));
  w.mobs = [];
  w.t = dayTicks * 2 + 1000;
  assert.equal(p.rubble[0], store);
  assert.deepEqual([p.storage.food, p.pending.food], [0, 15]);
  const [target, helper] = [p.residents[4], p.residents[2]];
  fallResident(w, p, target);
  helper.hunger = 10;
  command(w, p, { op: "rescuePriority", i: helper.id, key: "on" });
  for (let i = 0; i < 1500 && target.fallen; i++) tick(w);
  assert.ok(helper.hunger > 90);
  assert.ok(!target.fallen, helper.status);
  assert.equal(p.storage.food + p.pending.food, 13);
});

for (const start of [0, 2.5, 6])
  test(`a prepared town left on day ${1 + start} lasts seven days`, () => {
    const w = preset("town").world;
    startLater(w, start);
    assert.deepEqual(prepareTown(w), {
      militia: 3, spears: 6, wall: 90, lights: 6, coverage: 44, tender: true, farmer: true,
    });
    const week = unattended(w);
    assert.equal(week.daily.length, 7);
    // Feeds itself, so the week ends with more food than it began with.
    assert.ok(copes(week), weekOutcome(week));
    assert.ok(week.raids >= 3, weekOutcome(week));
    assert.ok(week.daily.at(-1)!.food > week.start, weekOutcome(week));
    assert.ok(week.daily.at(-1)!.food < 350, weekOutcome(week));
    assert.doesNotMatch(weekOutcome(week), /overrun/);
    for (const d of week.daily) {
      assert.ok(d.able >= 1, `nobody standing after day ${d.day}`);
      assert.ok(d.food > 0, `no food after day ${d.day}`);
      assert.ok(d.buildings > week.standing / 2, `${d.buildings} buildings after day ${d.day}`);
    }
  });

test("the same town without preparation still falls", () => {
  const w = preset("town").world;
  const week = unattended(w);
  assert.equal(week.daily.at(-1)!.able, 0);
  // Its food is buried, not eaten, and the report has to say so.
  assert.equal(week.shortage, 0);
  assert.ok(!copes(week));
  assert.ok(w.players[0].pending.food > 0);
  assert.match(weekOutcome(week), /nobody standing by the end of day 4.* 6 of 6 buildings were destroyed, with [1-9]\d* food held.* overrun, it did not run out of food/);
});
