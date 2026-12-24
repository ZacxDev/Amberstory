import test from "node:test";
import assert from "node:assert/strict";
import { command, dist, hitMob, mob, tick } from "./world.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { brokenEquipment, grantSpear, grantBow } from "./armory.ts";
import {
  attackEscort,
  escortId,
  interceptCompanion,
  reviveEscort,
} from "./escort.ts";
import { awardDefense, defendCompanion } from "./companion-combat.ts";
import { drain } from "./feedback.ts";
import { hitBoar } from "./wildlife.ts";

function setup(bow = false) {
  const run = preset("priorities"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  Object.assign(p, { x: r.x, y: r.y });
  if (bow) grantBow(p, r);
  else grantSpear(p, r);
  command(w, p, { op: "partyJobs", key: "copperOre,defend", i: r.id });
  command(w, p, { op: "partyJoin", i: r.id });
  assert.ok(r.companion, p.notice);
  Object.assign(p, { zone: "Outskirts", x: 0, y: 0 });
  Object.assign(r, { x: 40, y: 0 });
  r.escort!.zone = p.zone;
  const m = mob(p.zone, "slime", 110, 0, 2);
  w.mobs = [m];
  return { run, w, p, r, m };
}

test("Defend interrupts gathering, consumes durability and pays Leadership once for a shared kill", () => {
  const { w, p, r, m } = setup();
  const townRole = r.job;
  const weapon = r.kit.weapon!;
  assert.ok("hp" in weapon);
  const before = weapon.hp;
  assert.ok(defendCompanion(w, p, r));
  assert.equal(r.status, "Defending");
  assert.equal(r.job, townRole);
  assert.ok(r.skills.guard > 0);
  assert.equal(weapon.hp, before - 1);
  assert.equal(p.skills.leadership, 0);
  defendCompanion(w, p, r);
  assert.equal(weapon.hp, before - 1);
  hitMob(w, m, 500, p);
  assert.equal(p.skills.leadership, 3);
  awardDefense(w, m);
  assert.equal(p.skills.leadership, 3);
  assert.ok(!defendCompanion(w, p, r));
});

test("A ranged companion spends carried arrows in the correct zone and fights unarmed when empty", () => {
  const { w, p, r, m } = setup(true);
  r.quiver = 1;
  m.x = 220;
  defendCompanion(w, p, r);
  assert.equal(r.quiver, 0);
  assert.ok(drain(w).some((e) => e.type === "arrow" && e.zone === p.zone));
  r.x = 116;
  w.t += 50;
  const before = dist(m, r);
  assert.ok(defendCompanion(w, p, r));
  assert.equal(r.status, "Intercepting");
  assert.ok(dist(m, r) < before);
  m.x = r.x + 33;
  const health = m.hp;
  assert.ok(defendCompanion(w,p,r));
  assert.equal(r.status,"Fighting unarmed");
  assert.equal(health-m.hp,1);
  assert.equal(r.quiver,0);
});

test("A melee companion intercepts a fresh blow, falls, and can only be revived nearby with carried food", () => {
  const { w, p, r, m } = setup();
  r.escort!.protectedUntil = 0;
  r.hp = 1;
  assert.ok(interceptCompanion(w, m, p));
  assert.equal(m.threat?.target, escortId(p, r));
  w.t = m.threat!.at;
  assert.ok(attackEscort(w, m));
  assert.equal(r.hp, 0);
  assert.equal(p.hp, 100);
  p.food = 1;
  p.x = 360;
  reviveEscort(w, p, r.id);
  assert.equal(r.hp, 0);
  p.x = 0;
  reviveEscort(w, p, r.id);
  assert.equal(r.hp, 50);
  assert.equal(p.food, 0);
  assert.equal(r.escort!.protectedUntil, w.t + 60);
  assert.ok(!interceptCompanion(w, m, p));
});

test("A non-defender withdraws from danger. Neutral boars, unrelated targets and bees do not initiate fights", () => {
  const { w, p, r, m } = setup();
  r.fieldJobs = ["copperOre"];
  r.x = 160;
  assert.ok(defendCompanion(w, p, r));
  assert.ok(r.x < 160);
  assert.deepEqual(m.contributors, undefined);
  m.threat = {
    target: 2,
    move: "Slam",
    at: w.t + 15,
    origin: { x: 110, y: 0 },
    x: 0,
    y: 0,
  };
  r.fieldJobs = ["defend"];
  assert.ok(!defendCompanion(w, p, r));
  assert.ok(!interceptCompanion(w, m, p));
  w.mobs = [];
  const b = w.boars.find((a) => a.zone === p.zone)!;
  Object.assign(b, { x: 90, y: 0 });
  assert.ok(!defendCompanion(w, p, r));
  b.target = p.id;
  b.contributors = [p.id];
  assert.ok(defendCompanion(w, p, r));
  hitBoar(w, p, b, 999);
  assert.equal(p.skills.leadership, 3);
});

test("Saved assists survive reloading and award the right Leadership for guardians and elites", () => {
  for (const [species, reward] of [
    ["matriarch", 12],
    ["wisp", 6],
  ] as const) {
    const run = preset("priorities"),
      w = run.world,
      p = w.players[0],
      target = w.mobs.find((m) => m.species === species)!;
    target.partyHits = [p.id];
    const loaded = decodeRun(encodeRun(run)).world;
    const m = loaded.mobs.find((m) => m.species === species)!;
    const leader = loaded.players[0];
    leader.zone = m.zone;
    hitMob(loaded, m, 9999, leader);
    assert.equal(leader.skills.leadership, reward);
  }
});

test("A live expedition crosses regions, finishes a hostile encounter and resumes following", () => {
  const { w, p, r, m } = setup();
  r.escort!.zone = p.name;
  m.x = 135;
  const role = r.job;
  for (let i = 0; i < 160 && m.hp; i++) tick(w);
  assert.equal(m.hp, 0);
  assert.ok(!w.mobs.includes(m));
  assert.ok(r.hp > 0 && r.hp < 100);
  assert.equal(p.skills.leadership, 3);
  tick(w);
  assert.equal(r.job, role);
  assert.equal(r.escort!.zone, p.zone);
  assert.equal(r.status, "Following");
});

test("A broken spear gives a visible warning and short-range unarmed defense until replaced", () => {
  const { w, p, r, m } = setup();
  const weapon = r.kit.weapon!;
  assert.ok("hp" in weapon);
  weapon.hp = 1;
  defendCompanion(w, p, r);
  assert.equal(brokenEquipment(r), weapon);
  w.t += 50;
  defendCompanion(w, p, r);
  assert.equal(r.status, "Intercepting");
  m.x = r.x + 32;
  const hp = m.hp;
  defendCompanion(w, p, r);
  assert.equal(r.status, "Fighting unarmed");
  assert.equal(hp - m.hp, 1);
  assert.equal(weapon.hp, 0);
  grantSpear(p, r);
  assert.equal(brokenEquipment(r), undefined);
});

test("A usable backup takes priority over fists when the main weapon breaks", () => {
  const { w, p, r, m } = setup();
  r.kit.backup = r.kit.weapon;
  delete r.kit.weapon;
  grantBow(p, r);
  const bow = r.kit.weapon!;
  assert.ok("hp" in bow);
  bow.hp = 0;
  const hp = m.hp;
  defendCompanion(w, p, r);
  assert.equal(r.status, "Backup spear");
  assert.ok(hp - m.hp > 1);
});
