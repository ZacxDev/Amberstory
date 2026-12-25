import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  dist,
  player,
  restoreWorld,
  site,
  tick,
  world,
} from "./world.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { withTools } from "./tool-fixture.ts";
import { drain } from "./feedback.ts";
import {
  enemiesFor,
  mossSpot,
  mossVisible,
  rescueState,
  tickRescue,
  validRescue,
} from "./rescue.ts";
import { attack } from "./wildlife.ts";

function encounter() {
  const run = preset("fresh");
  const w = run.world,
    p = w.players[0];
  Object.assign(p, { zone: "Outskirts", x: -320, y: -20 });
  p.questHistory.patrol = 0;
  p.buildings.push(site("bench", 0, 0));
  withTools(p);
  assert.ok(mossVisible(p));
  assert.equal(p.rescue.phase, "waiting");
  command(w, p, { op: "go", ...mossSpot });
  for (let i = 0; i < 24 && !p.rescue.enemies.length; i++) tick(w);
  assert.equal(p.rescue.enemies.length, 2);
  return { run, w, p };
}

test("Moss waits for the first patrol and workbench; approaching spawns only a personal wave", () => {
  const fresh = world(),
    hero = fresh.players[0];
  Object.assign(hero, mossSpot, { zone: "Outskirts" });
  tickRescue(fresh, hero);
  assert.ok(!mossVisible(hero));
  assert.deepEqual(hero.rescue, rescueState());
  const { w, p } = encounter();
  const other = player(2);
  Object.assign(other, { zone: p.zone, x: p.x, y: p.y });
  w.players.push(other);
  const shared = w.mobs.filter((m) => m.zone === p.zone);
  assert.deepEqual(enemiesFor(w, other), shared);
  assert.deepEqual(enemiesFor(w, p), [...shared, ...p.rescue.enemies]);
  const hits = drain(w).filter((e) => e.owner === p.id);
  assert.ok(hits.some((e) => e.type === "arrow"));
  assert.ok(hits.some((e) => e.type === "combat" && e.damage === 7));
  const before = structuredClone(p.rescue.enemies);
  const key = "enemy-" + shared.length;
  command(w, other, { op: "go", x: p.x, y: p.y, key });
  assert.deepEqual(p.rescue.enemies, before);
  assert.equal(other.rescue.phase, "waiting");
});

test("Moss assists but cannot finish enemies alone, even across saved combat", () => {
  const { w, p, run } = encounter();
  p.invulnerable = w.t + 1000;
  const loaded = decodeRun(encodeRun(run)).world;
  const hero = loaded.players[0];
  assert.deepEqual(hero.rescue, p.rescue);
  for (let i = 0; i < 420; i++) {
    loaded.t++;
    tickRescue(loaded, hero);
  }
  assert.equal(hero.rescue.phase, "fighting");
  assert.deepEqual(
    hero.rescue.enemies.map((m) => m.hp),
    [1, 1],
  );
  assert.equal(hero.xp, p.xp);
  assert.ok(validRescue(hero));
  hero.rescue.enemies[0].kind = "unknown";
  assert.equal(validRescue(hero), false);
});

test("death, leaving the zone and retreat all reset an unfinished rescue", () => {
  for (const reason of ["fall", "home", "retreat"]) {
    const { w, p } = encounter();
    const rewards = { ...p.questHistory };
    if (reason === "fall") {
      p.hp = 1;
      p.invulnerable = 0;
      const wolf = p.rescue.enemies[0];
      Object.assign(wolf, { x: p.x, y: p.y, threat: undefined, cd: 0 });
    } else if (reason === "home") command(w, p, { op: "home" });
    else p.x = 200;
    tickRescue(w, p);
    if (reason === "fall") assert.ok(p.dead);
    assert.deepEqual(p.rescue, rescueState());
    assert.deepEqual(p.questHistory, rewards);
    Object.assign(p, { zone: "Outskirts", dead: false, hp: 100 }, mossSpot);
    tickRescue(w, p);
    assert.equal(p.rescue.enemies.length, 2);
  }
});

test("the player can win using the existing melee weapon and receive the rescue once", () => {
  const { w, p } = encounter();
  const start = p.toolCondition.spear!.hp;
  for (let i = 0; i < 300 && p.rescue.phase === "fighting"; i++) {
    command(w, p, { op: "use" });
    tick(w);
  }
  assert.ok(!p.dead);
  assert.equal(p.rescue.phase, "saved");
  assert.equal(p.rescue.enemies.length, 0);
  assert.ok(p.questHistory.rescue !== undefined);
  assert.equal(p.arrow, 20);
  assert.equal(p.bag.filter((item) => item?.id === "bow").length, 1);
  assert.equal(w.drops.filter((d) => d.zone === "Outskirts").length, 0);
  assert.ok(p.toolCondition.spear!.hp < start);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  const q = saved.players[0];
  const xp = q.xp;
  assert.equal(q.rescue.phase, "saved");
  Object.assign(q, mossSpot);
  for (let i = 0; i < 100; i++) {
    saved.t++;
    tickRescue(saved, q);
  }
  assert.equal(q.xp, xp);
  assert.equal(q.arrow, 20);
  assert.equal(q.bag.filter((item) => item?.id === "bow").length, 1);
  assert.ok(!mossVisible(q));
});

test("a ranged boar attack needs ammunition and credits the volley only on a kill", () => {
  const w = world(),
    p = w.players[0],
    b = w.boars[0];
  p.equipped.ranged = "bow";
  p.aimSeed = 1; // Both practice shots land.
  p.x = b.x - 280;
  p.y = b.y;
  assert.ok(dist(p, b) > 250);
  const hp = b.hp;
  attack(w, p, b, true);
  assert.equal(b.hp, hp);
  assert.equal(b.target, -1);
  p.arrow = 2;
  attack(w, p, b, true);
  assert.equal(p.arrow, 1);
  assert.equal(p.action, "bow");
  assert.equal(b.target, p.id);
  assert.equal(p.questHistory.volley, undefined);
  tick(w);
  assert.ok(b.hp < hp);
  b.hp = 1;
  w.t = p.cool;
  attack(w, p, b, true);
  assert.equal(p.arrow, 0);
  assert.equal(b.hp, 0);
  assert.equal(p.questHistory.volley, w.t);
});
