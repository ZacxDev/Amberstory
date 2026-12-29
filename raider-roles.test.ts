import { strict as assert } from "node:assert";
import test from "node:test";
import { startShot } from "./combat.ts";
import { preset } from "./playtest.ts";
import { raidAdvice, raidStatus, schedule } from "./raids.ts";
import { coverRange, rolesSummary, towerDamage, waveRoles, type RaiderRole } from "./raider-roles.ts";
import { hitMob, mob, restoreWorld, tick, type World } from "./world.ts";

function town(defenses = 4) {
  const w = preset("town").world,
    p = w.players[0];
  p.wall = 1;
  p.wallHP = 90;
  p.defenses = defenses;
  w.mobs = [];
  return { w, p };
}
function raider(w: World, role: RaiderRole, x: number, y: number) {
  const p = w.players[0];
  p.underAttack = true;
  // Keep the raid open without anything else arriving.
  p.assault.incoming = [{ at: w.t + 1e6, wave: 3, kind: "slime", route: 0 }];
  const m = mob(p.name, "npc3", x, y, 3);
  Object.assign(m, { role, route: 3, entered: { x: 726, y: -85 } });
  w.mobs.push(m);
  return m;
}
const total = (w: World) => Object.values(w.players[0].storage).reduce((a, b) => a + b, 0) +
  Object.values(w.players[0].pending).reduce((a, b) => a + b, 0);

test("the first four raids keep ordinary attackers and the fifth brings roles without growing", () => {
  const before = town(3), after = town(4);
  assert.ok(schedule(before.w, before.p));
  assert.ok(schedule(after.w, after.p));
  assert.ok(before.p.assault.incoming.every((a) => !a.role));
  assert.equal(raidAdvice(before.p), "");
  const roles = after.p.assault.incoming.map((a) => a.role);
  for (const role of ["shield", "archer", "pillager"]) assert.ok(roles.includes(role as RaiderRole), role);
  assert.equal(after.p.assault.incoming.length, before.p.assault.incoming.length);
  assert.ok(after.p.assault.incoming.filter((a) => a.wave === 1).every((a) => !a.role));
  assert.match(raidStatus(after.w, after.p), /shield bearers?, .*archers?, .*pillager/);
  assert.match(raidAdvice(after.p), /^Expect /);
  assert.equal(rolesSummary([{ role: "archer" }, { role: "archer" }, {}]), "2 raider archers");
  // Arrivals are read from the front of the queue, so they must stay in order.
  const at = after.p.assault.incoming.map((a) => a.at);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.deepEqual(waveRoles(9, 1, 2, 2), ["shield", "archer"]);
});

test("a shield bearer blunts tower shots for raiders beside them, but not hits from people", () => {
  const { w } = town();
  const shield = raider(w, "shield", 560, 60), near = raider(w, "archer", 600, 60);
  const far = raider(w, "archer", 560 + coverRange + 40, 60);
  assert.equal(towerDamage(w, shield, 20), 5);
  assert.equal(towerDamage(w, near, 20), 5);
  assert.equal(towerDamage(w, far, 20), 20);
  const hp = near.hp;
  hitMob(w, near, 10, w.players[0], false, 1);
  assert.equal(near.hp, hp - 10);
  shield.hp = 0;
  assert.equal(towerDamage(w, near, 20), 20);
});

test("an archer wounds a guard over an intact wall, and closing in stops the shots", () => {
  const { w, p } = town();
  p.zone = "Crossroads";
  const guard = p.residents[2];
  guard.job = "guard";
  const m = raider(w, "archer", 640, 60);
  let hurt = false;
  for (let i = 0; i < 400 && !hurt; i++) {
    Object.assign(guard, { x: 440, y: 60, hp: 100 });
    Object.assign(m, { x: 640, y: 60, hp: 500 });
    tick(w);
    hurt = guard.hp < 100;
  }
  assert.ok(hurt);
  assert.equal(p.wallHP, 90);
  // Beside the archer, the guard is struck by hand on the usual rhythm.
  Object.assign(guard, { x: 610, y: 60, hp: 100 });
  Object.assign(m, { x: 640, y: 60, hp: 500, cd: 0 });
  tick(w);
  assert.equal(m.cd - w.t, 24);
});

test("a shot at the player lands where they stood", () => {
  for (const moved of [false, true]) {
    const { w, p } = town();
    for (const r of p.residents) r.job = "idle";
    Object.assign(p, { zone: p.name, x: 440, y: 60, hp: 100, invulnerable: 0, dead: false });
    const m = raider(w, "archer", 640, 60);
    startShot(w, m, p);
    if (moved) Object.assign(p, { x: 440, y: 160 });
    const at = { x: p.x, y: p.y };
    for (let i = 0; i < 20; i++) {
      Object.assign(p, at);
      tick(w);
    }
    assert.equal(p.hp < 100, !moved);
  }
});

test("a pillager gets around the wall, and killing them brings the goods back", () => {
  for (const caught of [true, false]) {
    const { w, p } = town();
    p.fields.tiles = {};
    p.zone = "Crossroads";
    for (const r of p.residents) Object.assign(r, { job: "idle", x: -400, y: 150, hunger: 100 });
    const m = raider(w, "pillager", 726, -85);
    for (let i = 0; i < 900 && !m.stolen; i++) { m.hp = 500; tick(w); }
    assert.ok(m.stolen, "took something");
    assert.equal(p.wallHP, 90, "without touching the wall");
    const { id, amount } = m.stolen.stack;
    assert.ok(amount >= 1 && amount <= 10);
    const copy = restoreWorld(JSON.parse(JSON.stringify(w)));
    assert.deepEqual(copy.mobs.find((a) => a.role)?.stolen, m.stolen);
    if (caught) {
      const before = total(w);
      hitMob(w, m, 1000, p, false, 1);
      assert.equal(total(w), before + amount, id);
    } else {
      for (let i = 0; i < 900 && w.mobs.includes(m); i++) { m.hp = 500; tick(w); }
      assert.ok(!w.mobs.includes(m), "escaped");
    }
  }
});

test("a save with an unknown role is refused and one without roles still loads", () => {
  const { w, p } = town();
  assert.ok(schedule(w, p));
  const good = JSON.parse(JSON.stringify(w));
  assert.equal(restoreWorld(structuredClone(good)).players[0].assault.incoming.length, p.assault.incoming.length);
  const plain = structuredClone(good);
  for (const a of plain.players[0].assault.incoming) delete a.role;
  assert.ok(restoreWorld(plain));
  good.players[0].assault.incoming.at(-1).role = "wizard";
  assert.throws(() => restoreWorld(good), /raider role/);
});
