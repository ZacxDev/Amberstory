import assert from "node:assert/strict";
import test from "node:test";
import { daylightTicks, dayTicks } from "./clock.ts";
import { world, mob, site, dist } from "./world.ts";
import { nightTurn } from "./night.ts";
import { assignWorker, ensureResidents, tickResidents } from "./residents.ts";
import { militaryDuty, engageGuard } from "./military.ts";
import {
  issueKits,
  grantKit,
  grantSpear,
  defenseWeapon,
  validArmory,
} from "./armory.ts";
import { tickCompanion } from "./party.ts";
import { interceptCompanion } from "./escort.ts";

function town() {
  const w = world(24),
    p = w.players[0];
  w.players = [p];
  w.t = dayTicks + daylightTicks;
  p.dead = true;
  p.hp = 0;
  p.tutorial.legacy = true;
  p.workers = 2;
  p.autoIssue = false;
  const home = { ...site("house", 0, 0), uid: p.nextSite++ };
  p.buildings = [home];
  ensureResidents(p);
  const [guard, worker] = p.residents;
  assignWorker(p, "guard", guard.id);
  Object.assign(guard, { x: 38, y: 0, hp: 1, status: "Resting" });
  Object.assign(worker, { x: 12, y: 0, hp: 1, status: "Resting" });
  const foe = mob(p.name, "slime", 0, 0);
  foe.species = "shadowslime";
  foe.expires = w.t + 400;
  w.mobs = [foe];
  return { w, p, guard, worker, home, foe };
}

test("After death even empty-handed guards intercept, then sleepers take hits before buildings", () => {
  const { w, p, guard, worker, home, foe } = town();
  foe.threat = {
    target: p.id,
    origin: { x: 0, y: 0 },
    x: 0,
    y: 0,
    move: "Slam",
    at: w.t + 3,
  };
  nightTurn(w, foe);
  assert.equal(foe.threat, undefined);
  assert.equal(guard.hp, 0);
  assert.equal(worker.hp, 1);
  assert.equal(home.raidDamage, undefined);
  w.t = foe.cd;
  nightTurn(w, foe);
  assert.equal(worker.hp, 0);
  assert.deepEqual(p.watch?.wounded, [guard.id, worker.id]);
  w.t = foe.cd;
  nightTurn(w, foe);
  assert.equal(home.raidDamage, 5);
  assert.equal(p.residents.length, 2);
});

test("Nearby danger wakes the watch and civilians remain fallen even after danger passes", () => {
  const { w, p, guard, worker, foe } = town();
  p.zone = p.name + "/house";
  p.dead = false;
  p.hp = 100;
  guard.priorities = ["food", "guard"];
  guard.job = "food";
  guard.rest = 1;
  const hp = foe.hp;
  tickResidents(w, p);
  assert.equal(guard.status, "Fighting unarmed");
  assert.ok(foe.hp < hp);
  assert.equal(worker.status, "Sheltering");
  assert.equal(worker.hp, 1);
  Object.assign(worker, { hp: 0, wounded: true });
  for (let i = 0; i < 120; i++) {
    w.t++;
    militaryDuty(w, p, worker);
  }
  assert.equal(worker.hp, 0);
  w.mobs = [];
  for (let i = 0; i < 950; i++) {
    w.t++;
    militaryDuty(w, p, worker);
  }
  assert.equal(worker.hp, 0);
  assert.ok(worker.wounded);
});

test("Home companions defend without the leader and still need revival, travelling companions cannot be hit remotely", () => {
  const { w, p, guard, worker, foe } = town();
  guard.escort = { zone: p.name, protectedUntil: 0 };
  guard.companion = { mode: "follow" };
  guard.fieldJobs = ["defend"];
  worker.escort = { zone: "Outskirts", protectedUntil: 0 };
  worker.companion = { mode: "follow" };
  tickCompanion(w, p, guard);
  assert.equal(guard.status, "Fighting unarmed");
  nightTurn(w, foe);
  assert.equal(guard.hp, 0);
  assert.equal(guard.wounded, false);
  assert.equal(guard.status, "Needs revival");
  w.t = foe.cd;
  nightTurn(w, foe);
  assert.equal(worker.hp, 1);
  assert.equal(p.buildings[0].raidDamage, 5);
});

test("Long-range visitors pursue available guards before civilians and leave offline towns alone", () => {
  const { w, p, guard, worker, foe } = town();
  Object.assign(foe, { x: 275, y: 100 });
  Object.assign(guard, { x: 650, y: 100 });
  Object.assign(worker, { x: 285, y: 100 });
  const d = dist(foe, guard);
  p.offline = true;
  nightTurn(w, foe);
  assert.equal(dist(foe, guard), d);
  p.offline = false;
  nightTurn(w, foe);
  assert.ok(dist(foe, guard) < d);
  assert.equal(worker.hp, 1);
  guard.aidedUntil = w.t + 30;
  nightTurn(w, foe);
  assert.equal(worker.hp, 0);
});

test("Unarmed field defenders intercept and auto-issue exchanges only unlocked broken gear when back home", () => {
  const { w, p, guard, worker, foe } = town();
  worker.hp = 0;
  guard.hp = p.hp = 100;
  p.dead = false;
  guard.escort = { zone: p.name, protectedUntil: 0 };
  guard.companion = { mode: "follow" };
  guard.fieldJobs = ["defend"];
  Object.assign(p, { x: 65, y: 0 });
  assert.ok(interceptCompanion(w, foe, p));
  grantSpear(p, guard);
  const old = guard.kit.weapon!;
  assert.ok("hp" in old);
  old.hp = 0;
  p.autoIssue = true;
  const next = grantKit(p, "woodenSpear");
  assert.equal(guard.kit.weapon, old);
  assert.ok(defenseWeapon(guard).unarmed);
  guard.kitLocks.weapon = false;
  next.locked = true;
  issueKits(p);
  assert.equal(guard.kit.weapon, old);
  next.locked = false;
  guard.escort.zone = "Outskirts";
  issueKits(p);
  assert.equal(guard.kit.weapon, old);
  guard.escort.zone = p.name;
  issueKits(p);
  assert.equal(guard.kit.weapon, next);
  assert.ok(p.armory.includes(old));
  assert.ok(validArmory(p));
});

test("Closed walls keep a bare-handed guard and civilian out of reach", () => {
  const { w, p, guard, worker, foe } = town();
  p.wallHP = 90;
  p.wall = 1;
  Object.assign(foe, { x: 476, y: 168 });
  for (const r of [worker, guard]) Object.assign(r, { x: 454, y: 149 });
  assert.equal(engageGuard(w, p, foe), false);
  nightTurn(w, foe);
  assert.equal(guard.hp, 1);
  assert.equal(worker.hp, 1);
  p.wallHP = 0;
  nightTurn(w, foe);
  assert.equal(guard.hp, 0);
});

test("A visitor closes to the edge of an occupied building instead of idling at an unreachable sleeper", () => {
  const { w, p, guard, worker, foe, home } = town();
  guard.hp = 0;
  Object.assign(worker, { x: home.x, y: home.y, status: "Resting" });
  Object.assign(foe, { x: home.x + 272, y: home.y });
  for (let i = 0; i < 140 && worker.hp; i++) {
    nightTurn(w, foe);
    w.t++;
    assert.ok(dist(foe, home) >= 50);
  }
  assert.equal(worker.hp, 0);
  assert.equal(home.raidDamage, undefined);
});

test("A protected player prevents demolition, a distant player draws pursuit, and wounded residents stay down", () => {
  const { w, p, guard, worker, foe, home } = town();
  guard.hp = 0;
  worker.wounded = true;
  worker.hp = 24;
  Object.assign(p, {
    x: 586,
    y: 0,
    dead: false,
    hp: 70,
    invulnerable: w.t + 40,
  });
  Object.assign(foe, { x: 59, y: 0 });
  nightTurn(w, foe);
  assert.equal(home.raidDamage, undefined);
  assert.equal(foe.x, 59);
  w.t = p.invulnerable;
  nightTurn(w, foe);
  assert.ok(foe.x > 59);
  assert.equal(home.raidDamage, undefined);
  assert.equal(worker.hp, 24);
  p.zone = p.name + "/house";
  nightTurn(w, foe);
  assert.equal(worker.hp, 24);
  assert.equal(home.raidDamage, 5);
});

test("Militia fight night visitors, replace a spent short spear once, and stand down when safe", () => {
  const { w, p, guard, worker, foe } = town();
  guard.hp = 0;
  worker.militia = true;
  worker.hp = 100;
  assignWorker(p, "food", worker.id);
  p.autoIssue = true;
  const spent = grantKit(p, "woodenSpear"),
    spare = grantKit(p, "woodenSpear");
  assert.equal(worker.kit.weapon, spent);
  spent.hp = 1;
  assert.ok(militaryDuty(w, p, worker));
  assert.equal(worker.status, "Defending");
  assert.equal(worker.job, "food");
  assert.equal(spent.hp, 0);
  assert.equal(worker.kit.weapon, spare);
  assert.equal(p.armory.filter((item) => item === spent).length, 1);
  assert.equal(p.watch?.broken, 1);
  assert.ok(validArmory(p));
  w.mobs = [];
  assert.equal(militaryDuty(w, p, worker), false);
});

test("Pinned broken bows and empty quivers fall back to fists without spending arrows or durability", () => {
  const { w, p, guard, foe } = town();
  assignWorker(p, "archer", guard.id);
  const bow = grantKit(p, "reinforcedBow");
  guard.kit.weapon = bow;
  p.armory = [];
  guard.kitLocks.weapon = true;
  guard.quiver = 0;
  const hp = bow.hp;
  militaryDuty(w, p, guard);
  assert.equal(guard.status, "Fighting unarmed");
  assert.equal(bow.hp, hp);
  guard.quiver = 3;
  bow.hp = 0;
  w.t = guard.militaryCooldown;
  foe.x = guard.x + 24;
  foe.y = guard.y;
  militaryDuty(w, p, guard);
  assert.equal(guard.status, "Fighting unarmed");
  assert.equal(guard.quiver, 3);
  assert.equal(bow.hp, 0);
});

test("The broken weapon warning stays with an unarmed guard until an unlocked replacement arrives",()=>{
  const {p,worker,guard}=town();
  worker.hp=0;
  p.autoIssue=true;
  const broken=grantKit(p,"woodenSpear");
  assert.equal(guard.kit.weapon,broken);
  broken.hp=0;
  issueKits(p);
  assert.ok(defenseWeapon(guard).unarmed);
  assert.equal(guard.kit.weapon,broken);
  const fresh=grantKit(p,"woodenSpear");
  assert.equal(guard.kit.weapon,fresh);
  assert.equal(p.armory.filter(item=>item===broken).length,1);
  assert.ok(validArmory(p));
});

test("an idle survivor fends off a close visitor after a fall without joining the militia", () => {
  const {w,p,guard,worker,foe}=town();
  guard.hp=0;
  guard.fallen=true;
  worker.hp=100;
  worker.job="idle";
  const hp=foe.hp;
  foe.x=120;
  militaryDuty(w,p,worker);
  assert.equal(worker.status,"Sheltering");
  assert.equal(foe.hp,hp);
  foe.x=worker.x+10;
  foe.y=worker.y;
  militaryDuty(w,p,worker);
  assert.ok(foe.hp<hp);
  assert.equal(worker.job,"idle");
  assert.equal(worker.militia,false);
});

test("a handover protects the new leader without redirecting night attacks onto workers", () => {
  const {w,p,guard,worker,foe}=town();
  guard.hp=0;
  Object.assign(p,{x:30,y:0,dead:false,hp:70,invulnerable:w.t+60,handoverUntil:w.t+60});
  const start=w.t;
  nightTurn(w,foe);
  assert.equal(foe.threat?.target,p.id);
  for (w.t++; w.t<start+30; w.t++) nightTurn(w,foe);
  assert.equal(worker.hp,1);
  assert.equal(p.hp,70);
  assert.equal(p.x,30);
});
