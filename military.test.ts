import assert from "node:assert/strict";
import test from "node:test";
import {
  world,
  site,
  command,
  tick,
  restoreWorld,
  mob,
  dist,
} from "./world.ts";
import { drain } from "./feedback.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { ensureResidents, assignWorker } from "./residents.ts";
import {
  militaryDuty,
  engageGuard,
  fletch,
  backupInUse,
  rallyPoints,
} from "./military.ts";
import { issueKits, kitRecipes, weaponType, type KitId } from "./armory.ts";
import { raidHit } from "./raids.ts";

function camp() {
  const w = world(7),
    p = w.players[0];
  p.tutorial.legacy = true;
  w.players = [p];
  w.mobs = [];
  p.workers = 2;
  p.buildings.push(
    { ...site("house", -220, 0), uid: 1 },
    { ...site("bench", 0, -184), uid: 2 },
  );
  p.nextSite = 3;
  ensureResidents(p);
  const [a, b] = p.residents;
  const add = (id: KitId) =>
    p.armory.push({
      id,
      uid: "k-0-" + p.armorySerial++,
      hp: kitRecipes[id].hp,
      locked: false,
    });
  return { w, p, a, b, add };
}
test("guards patrol and train without producing goods, militia respond only on breach", () => {
  const { w, p, a, b, add } = camp();
  add("woodenSpear");
  add("ironSpear");
  assignWorker(p, "guard", a.id);
  assignWorker(p, "food", b.id);
  command(w, p, { op: "militia", i: b.id });
  command(w, p, { op: "rally", key: "north" });
  assert.deepEqual(p.rally, rallyPoints.north);
  const start = { x: a.x, y: a.y };
  for (let i = 0; i < 100; i++) tick(w);
  assert.ok(dist(a, start) > 100);
  assert.ok(a.skills.guard > 0);
  assert.ok(!a.cargo);
  assert.equal(weaponType(a), "ironSpear");
  assert.equal(weaponType(b), "woodenSpear");
  p.underAttack = true;
  p.wallHP = 6;
  assert.equal(militaryDuty(w, p, b), false);
  p.wallHP = 0;
  const enemy = mob(p.name, "slime", b.x + 40, b.y);
  w.mobs.push(enemy);
  const prev = enemy.hp;
  assert.equal(militaryDuty(w, p, b), true);
  assert.ok(enemy.hp < prev);
  assert.equal(b.job, "food");
  assert.ok(b.skills.guard > 0);
  p.underAttack = false;
  assert.equal(militaryDuty(w, p, b), false);
});

test("fletcher charges once at 200 work ticks, respects target and resumes on demand", () => {
  const { w, p, a, b } = camp();
  Object.assign(p.storage,{arrowShaft:3,arrowPoint:3,fletching:3,treeResin:3,fiber:3});
  p.arrowTarget = 10;
  for (const r of [a, b]) {
    assignWorker(p, "fletcher", r.id);
    Object.assign(r, { x: 0, y: -148 });
  }
  for (let i = 0; i < 199; i++) {
    fletch(w, p, a);
    fletch(w, p, b);
  }
  assert.equal(p.arrows, 0);
  assert.equal(p.storage.arrowShaft, 3);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = saved.players[0];
  for (const r of q.residents) fletch(saved, q, r);
  assert.equal(q.arrows, 10);
  assert.equal(q.storage.arrowShaft, 2);
  assert.equal(q.storage.fiber, 2);
  command(saved, q, { op: "arrowTarget", i: 21 });
  assert.equal(q.arrowTarget, 10);
  command(saved, q, { op: "arrowTarget", i: 20 });
  q.storage.fiber = 0;
  fletch(saved, q, q.residents[1]);
  assert.equal(q.arrows, 10);
  q.storage.fiber = 1;
  fletch(saved, q, q.residents[1]);
  assert.equal(q.arrows, 20);
  assert.equal(q.buildings.find(b => b.kind === "bench")?.workXP, 20);
  assert.equal(q.storage.arrowShaft, 1);
  assert.equal(q.storage.fiber, 0);
});

test("a loaded quiver lasts through combat, uses a real backup and returns rounds on reassignment", () => {
  const { w, p, a, add } = camp();
  add("bow");
  add("woodenSpear");
  assignWorker(p, "archer", a.id);
  p.arrows = 1;
  militaryDuty(w, p, a);
  assert.equal(a.quiver, 1);
  assert.equal(p.arrows, 0);
  p.underAttack = true;
  w.mobs.push(mob(p.name, "wolf", a.x - 180, a.y));
  p.arrows = 50;
  militaryDuty(w, p, a);
  assert.equal(a.quiver, 0);
  assert.equal(p.arrows, 50);
  assert.ok(drain(w).some((e) => e.type === "arrow"));
  assert.ok(backupInUse(a));
  assert.equal(weaponType(a, true), "woodenSpear");
  w.t = a.militaryCooldown;
  const wolf = w.mobs[0];
  Object.assign(wolf, { x: a.x - 55, y: a.y });
  const hp = wolf.hp;
  militaryDuty(w, p, a);
  assert.ok(wolf.hp < hp);
  assert.equal(a.quiver, 0);
  delete a.kit.backup;
  assert.equal(militaryDuty(w, p, a), true);
  assert.equal(a.status, "Intercepting");
  Object.assign(wolf, { x: a.x - 28, y: a.y });
  w.t = a.militaryCooldown;
  const health = wolf.hp;
  militaryDuty(w,p,a);
  assert.equal(a.status, "Fighting unarmed");
  assert.equal(health - wolf.hp, 1);
  assert.equal(a.quiver, 0);
  p.underAttack = false;
  militaryDuty(w, p, a);
  assert.equal(a.quiver, 30);
  assert.equal(p.arrows, 20);
  assignWorker(p, "food", a.id);
  assert.equal(p.arrows, 50);
  assert.equal(a.quiver, 0);
});

test("a fallen guard stays down through saves and requires rescue", () => {
  const { w, p, a, add } = camp();
  add("woodenSpear");
  assignWorker(p, "guard", a.id);
  p.underAttack = true;
  a.hp = 1;
  assert.ok(engageGuard(w, p, mob(p.name, "wolf", a.x + 2, a.y)));
  assert.ok(a.wounded);
  assert.equal(a.hp, 0);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = saved.players[0],
    r = q.residents[0];
  q.underAttack = false;
  for (let i = 0; i < 1500 && r.wounded; i++) tick(saved);
  assert.equal(r.hp, 0);
  assert.ok(r.wounded);
  Object.assign(q,{x:r.x,y:r.y,food:1});
  command(saved,q,{op:"aidResident",i:r.id});
  assert.equal(r.hp,50);
  assert.equal(r.wounded, false);
  assert.equal(weaponType(r), "woodenSpear");
  assert.equal(q.workers, 2);
});
test("an overrun preserves a fallen defender and their equipment", () => {
  const { w, p, b, add } = camp();
  add("ironSpear");
  assignWorker(p, "guard", b.id);
  b.wounded = true;
  b.hp = 0;
  p.health = 1;
  raidHit(w, p, p.buildings[0]);
  assert.equal(p.workers, 2);
  assert.ok(p.residents.includes(b));
  assert.equal(b.kit.weapon?.id,"ironSpear");
});
test("the garrison wins an actual raid without player help, with deterministic checkpoint replay", () => {
  const run = preset("military"),
    w = run.world,
    p = w.players[0];
  for (let i = 0; i < 460; i++) tick(w);
  const early = drain(w);
  assert.ok(early.some((e) => e.type === "arrow"));
  assert.ok(early.some((e) => e.type === "combat" && e.resident !== undefined));
  assert.ok(p.underAttack);
  const copy = decodeRun(encodeRun(run));
  for (let i = 0; i < 700; i++) {
    tick(w);
    tick(copy.world);
  }
  assert.equal(p.defenses, 1);
  assert.equal(p.underAttack, false);
  assert.equal(p.residents[1].quiver, 30);
  assert.equal(encodeRun(copy) === encodeRun(run), true);
});
test("old campaigns and checkpoints keep inventory and assign safe starting meters", () => {
  const raw = JSON.parse(encodeRun(preset("town"))),
    p = raw.world.players[0];
  for (const k of [
    "arrows",
    "arrowTarget",
    "rally",
    "jobTargets",
    "armory",
    "armorySerial",
    "orders",
    "hunger",
    "foodLog",
    "autoIssue",
  ])
    delete p[k];
  for (const r of p.residents)
    for (const k of [
      "kit",
      "kitLocks",
      "wounded",
      "hunger",
      "quiver",
      "militia",
    ])
      delete r[k];
  const loaded = decodeRun(JSON.stringify(raw)).world.players[0];
  assert.equal(loaded.hunger, 100);
  assert.equal(loaded.arrowTarget, 100);
  assert.equal(loaded.arrows, 0);
  assert.deepEqual(loaded.bag, p.bag);
  assert.ok(
    loaded.residents.every(
      (r) => r.hunger === 100 && !r.wounded && r.quiver === 0,
    ),
  );
});

test("an experienced watchman attacks faster and harder and retains training on reassignment", () => {
  const { w, p, a, b, add } = camp();
  add("woodenSpear");
  add("woodenSpear");
  assignWorker(p, "guard", a.id);
  assignWorker(p, "guard", b.id);
  b.skills.guard = 2400;
  Object.assign(a, { x: 0, y: 70 });
  Object.assign(b, { x: 0, y: 70 });
  p.underAttack = true;
  const foe = mob(p.name, "wolf", 70, 70);
  w.mobs.push(foe);
  militaryDuty(w, p, a);
  militaryDuty(w, p, b);
  const hits = drain(w).filter((e) => e.type === "combat");
  assert.deepEqual(
    hits.map((e) => e.damage),
    [6, 10],
  );
  assert.ok(b.militaryCooldown < a.militaryCooldown);
  p.underAttack = false;
  assignWorker(p, "food", b.id);
  assert.equal(b.skills.guard, 2400);
  assert.equal(b.skills.food ?? 0, 0);
});

test("a lone forager can keep feeding the town without the player leaving", () => {
  const { w, p, a } = camp();
  const herb = w.nodes.find((n) => n.kind === "herb" && n.zone === p.name)!;
  herb.ready = w.t + 2;
  herb.hits = 1;
  tick(w);
  tick(w);
  assert.equal(herb.ready, 0);
  assert.equal(p.zone, p.name);
  assignWorker(p, "food", a.id);
  for (let i = 0; i < 600; i++) tick(w);
  assert.ok(p.storage.food > 0);
});

test("when starving the player's movement and damage drop and a meal restores both", () => {
  const { w, p } = camp();
  p.customized = true;
  p.hunger = 0;
  p.zone = "Outskirts";
  p.x = 0;
  p.y = 50;
  command(w, p, { op: "go", x: 150, y: 50 });
  tick(w);
  assert.equal(p.x, 5);
  const foe = mob(p.zone, "slime", 65, 50);
  w.mobs.push(foe);
  command(w, p, { op: "use" });
  assert.equal(foe.hp, 38);
  p.food = 1;
  tick(w);
  assert.equal(p.hunger, 100);
  assert.equal(p.x, 15);
});

test("only the named guard reaching a patrol post with a usable spear earns the patrol reward", () => {
  const { w, p, a, b, add } = camp();
  add("woodenSpear");
  assignWorker(p, "guard", a.id);
  assignWorker(p, "guard", b.id);
  p.tutorial.legacy = false;
  p.tutorial.guardId = b.id;
  for (let i = 0; i < 100; i++) {
    w.t++;
    for (const r of [a, b]) militaryDuty(w, p, r);
  }
  assert.equal(p.questHistory.patrol, undefined);
  add("woodenSpear");
  issueKits(p);
  Object.assign(b, { x: 0, y: 0 });
  militaryDuty(w, p, b);
  assert.equal(p.questHistory.patrol, undefined);
  for (let i = 0; i < 400 && p.questHistory.patrol === undefined; i++) {
    w.t++;
    militaryDuty(w, p, b);
  }
  assert.equal(p.questHistory.patrol, w.t);
  const xp = p.xp;
  for (let i = 0; i < 260; i++) {
    w.t++;
    militaryDuty(w, p, b);
  }
  assert.equal(p.xp, xp);
});

test("full storage holds a fletcher's batch before consuming materials or granting town XP", () => {
  const { w, p, a } = camp();
  p.campaign = true;
  p.buildings.push({ ...site("crate", 210, 0), uid: 3 });
  p.storage.fiber = 100;
  p.storage.wood = 100;
  assignWorker(p, "fletcher", a.id);
  Object.assign(a, { x: 0, y: -148, progress: 199 });
  fletch(w, p, a);
  assert.equal(a.status, "Storage full");
  assert.equal(p.storage.wood, 100);
  assert.equal(p.townXP, 0);
  p.storage.fiber -= 20;
  p.storage.wood -= 80;
  Object.assign(p.storage,{arrowShaft:1,arrowPoint:1,fletching:1,treeResin:1});
  fletch(w, p, a);
  assert.equal(p.townXP, 18);
  assert.equal(p.storage.arrowShaft, 0);
  assert.equal(p.storage.fiber, 79);
  assert.equal(p.storage.arrow, 10);
  assert.equal(p.arrows, 10);
});
test("defenders earn town XP on a killing blow, not while patrolling or attacking", () => {
  const { w, p, a, add } = camp();
  add("ironSpear");
  assignWorker(p, "guard", a.id);
  militaryDuty(w, p, a);
  assert.equal(p.townXP, 0);
  const target = mob(p.name, "slime", a.x + 40, a.y);
  w.mobs.push(target);
  p.underAttack = true;
  militaryDuty(w, p, a);
  assert.ok(target.hp > 0);
  assert.equal(p.townXP, 0);
  w.t = a.militaryCooldown;
  target.hp = 1;
  militaryDuty(w, p, a);
  assert.equal(p.townXP, 60);
});
