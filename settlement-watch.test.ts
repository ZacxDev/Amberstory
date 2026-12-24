import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  dist,
  mob,
  restoreWorld,
  site,
  tick,
  world,
} from "./world.ts";
import { ensureResidents } from "./residents.ts";
import { grantSpear, grantBow } from "./armory.ts";
import { militaryDuty, assistRange } from "./military.ts";
import { attack, tickWildlife } from "./wildlife.ts";
import { tickPrey } from "./prey.ts";
import { isSettled } from "./ecology.ts";
import { drain } from "./feedback.ts";
import { withTools } from "./tool-fixture.ts";
import { objective } from "./journal.ts";
import { preset } from "./playtest.ts";

function watch() {
  const w = world(21),
    p = w.players[0];
  w.players = [p];
  w.mobs = [];
  p.tutorial.legacy = true;
  p.workers = 2;
  p.buildings.push({ ...site("house", -245, -125), uid: 1 });
  ensureResidents(p);
  withTools(p);
  const [reed, moss] = p.residents;
  reed.job = "guard";
  moss.job = "archer";
  grantSpear(p, reed);
  grantBow(p, moss);
  const b = w.boars[0];
  Object.assign(p, { x: b.x - 52, y: b.y });
  Object.assign(reed, { x: b.x - 150, y: b.y });
  Object.assign(moss, { x: b.x - 185, y: b.y, quiver: 6 });
  return { w, p, reed, moss, b };
}

test("patrol joins a provoked boar fight, pays for arrows, respects cooldowns and stops after one personal drop", () => {
  const { w, p, reed, moss, b } = watch();
  militaryDuty(w, p, reed);
  militaryDuty(w, p, moss);
  assert.equal(moss.quiver, 6);
  assert.equal(b.hp, 30);
  const originalHP = p.toolCondition.spear!.hp;
  attack(w, p, b);
  const distance = dist(b, reed);
  militaryDuty(w, p, reed);
  assert.equal(reed.status, "Intercepting");
  assert.ok(dist(b, reed) < distance);
  militaryDuty(w, p, moss);
  assert.equal(moss.quiver, 5);
  militaryDuty(w, p, moss);
  assert.equal(moss.quiver, 5);
  for (let i = 0; i < 150 && b.hp > 0; i++) tick(w);
  assert.equal(b.hp, 0);
  assert.equal(p.toolCondition.spear!.hp, originalHP - 1);
  assert.equal(
    w.drops.filter((d) => d.kind === "hide" && d.owner === p.id).length,
    1,
  );
  assert.ok(Object.hasOwn(p.questHistory, "hunt"));
  assert.ok(!Object.hasOwn(p.questHistory, "volley"));
  const hits = drain(w).filter(
    (e) =>
      e.type === "combat" && e.source === "boar" && e.resident !== undefined,
  );
  assert.ok(hits.length > 0);
  assert.equal(hits.filter((e) => e.type === "combat" && e.final).length, 1);
  const left = moss.quiver;
  for (let i = 0; i < 50; i++) tick(w);
  assert.equal(left, moss.quiver);
  assert.equal(w.boars[1].hp, 30);
});

test("the watch prioritizes a raid and won't attack a neutral boar, assist remotely or cross its response radius", () => {
  const { w, p, b, reed, moss } = watch();
  attack(w, p, b);
  const after = b.hp;
  moss.x = b.x + assistRange + 1;
  militaryDuty(w, p, moss);
  assert.equal(moss.quiver, 6);
  Object.assign(reed, { x: b.x - 50, y: b.y });
  p.zone = "Outskirts";
  militaryDuty(w, p, reed);
  assert.equal(b.hp, after);
  p.zone = p.name;
  p.raidAt = 100;
  militaryDuty(w, p, reed);
  assert.equal(b.hp, after);
  p.raidAt = 0;
  p.underAttack = true;
  const raider = mob(p.zone, "npc3", reed.x + 45, reed.y);
  const hp = raider.hp;
  w.mobs.push(raider);
  militaryDuty(w, p, reed);
  assert.ok(raider.hp < hp);
  assert.equal(b.hp, after);
});

test("armed defenders join monsters already fighting the local owner outside raids", () => {
  const { w, p, reed } = watch();
  const monster = mob(p.zone, "slime", reed.x + 40, reed.y);
  w.mobs.push(monster);
  const hp = monster.hp;
  militaryDuty(w, p, reed);
  assert.equal(monster.hp, hp);
  monster.contributors = [p.id];
  militaryDuty(w, p, reed);
  assert.ok(monster.hp < hp);
});

test("occupied shelters suppress wild respawn across travel and reload until abandoned; livestock and wilderness stay separate", () => {
  const { w, p, b } = watch();
  const rabbit = w.prey[0],
    other = w.boars.find((other) => other.zone === "Outskirts")!;
  assert.ok(isSettled(w, p.name));
  assert.equal(isSettled(w, "Outskirts"), false);
  b.hp = 0;
  b.respawn = 10;
  rabbit.hp = 0;
  rabbit.until = 10;
  other.hp = 0;
  other.respawn = 10;
  p.herd.adults = 2;
  p.zone = "Outskirts";
  w.t = 910;
  tickWildlife(w);
  assert.equal(b.hp, 0);
  assert.ok(other.hp > 0);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w))),
    hero = saved.players[0];
  hero.zone = hero.name;
  tickPrey(saved);
  tickWildlife(saved);
  assert.equal(saved.prey[0].hp, 0);
  assert.equal(saved.boars[0].hp, 0);
  assert.equal(saved.boars[1].hp, 30);
  assert.equal(hero.herd.adults, 2);
  hero.residents = [];
  tickPrey(saved);
  tickWildlife(saved);
  assert.ok(saved.prey[0].hp > 0);
  assert.ok(saved.boars[0].hp > 0);
});

test("one cleared town cannot strand the second tent hunt", () => {
  const { world: w } = preset("explore"),
    p = w.players[0];
  p.questHistory.explore = 1;
  for (const b of w.boars) if (b.zone === p.name) b.hp = 0;
  const goal = () => objective(p, w.t, w.drops, w);
  assert.equal(goal().hint, "Outskirts");
  p.zone = "Outskirts";
  assert.equal(goal().hint, "hunt");
});

test("outdoor plans are valid with zero materials, survive reload, and accept later deliveries", () => {
  const w = world(17, true),
    p = w.players[0];
  assert.equal(p.wood + p.stone, 0);
  command(w, p, { op: "build", key: "crate", x: 0, y: 130 });
  assert.equal(p.projects.length, 0, "locked");
  command(w, p, { op: "build", key: "rack", x: 0, y: 130 });
  assert.equal(p.projects.length, 1);
  assert.deepEqual(p.projects[0].paid, {});
  assert.equal(objective(p, w.t, w.drops, w).title, "Gather your bearings");
  const saved = restoreWorld(JSON.parse(JSON.stringify(w))),
    hero = saved.players[0];
  const j = hero.projects[0];
  hero.wood = 2;
  command(saved, hero, { op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
  tick(saved);
  assert.equal(j.paid.wood, 2);
  assert.equal(hero.wood, 0);
  assert.equal(j.progress, 0);
});
