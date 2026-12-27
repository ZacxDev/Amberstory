import { travel as moveFixture } from "./world.ts";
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
  rescueProgress,
  warningTicks,
  regroupTicks,
  staggerTicks,
  tickRescue,
  validRescue,
} from "./rescue.ts";
import { bounds, onLand } from "./terrain.ts";
import { viewFor } from "./world-wire.ts";
import { joinTown } from "./multiplayer.ts";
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
  for (let i = 0; i < 24 && p.rescue.phase === "waiting"; i++) tick(w);
  assert.equal(p.rescue.nextAt, w.t + warningTicks);
  assert.equal(p.rescue.enemies.length, 0);
  for (let i = 0; i < warningTicks; i++) tick(w);
  assert.equal(p.rescue.enemies.length, 1);
  assert.equal(p.rescue.enemies[0].x, bounds.west);
  for (let i = 0; i < staggerTicks; i++) tick(w);
  assert.equal(p.rescue.enemies[1].y, bounds.north);
  assert.deepEqual(
    p.rescue.enemies.map((m) => m.kind),
    ["wolf", "wolf"],
  );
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
  assert.equal(viewFor(w, other.id).players[0].rescue, undefined);
  for (let i = 0; i < 85; i++) tick(w);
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
  for (let i = 0; i < 540; i++) {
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

test("death and leaving the region reset an unfinished rescue", () => {
  for (const reason of ["fall", "home"]) {
    const { w, p } = encounter();
    const rewards = { ...p.questHistory };
    if (reason === "fall") {
      p.hp = 1;
      p.invulnerable = 0;
      const wolf = p.rescue.enemies[0];
      Object.assign(wolf, { x: p.x, y: p.y, threat: undefined, cd: 0 });
    } else if (reason === "home") moveFixture(p, p.name);

    tickRescue(w, p);
    if (reason === "fall") assert.ok(p.dead);
    assert.deepEqual(p.rescue, rescueState());
    assert.deepEqual(p.questHistory, rewards);
    Object.assign(p, { zone: "Outskirts", dead: false, hp: 100 }, mossSpot);
    tickRescue(w, p);
    assert.equal(p.rescue.nextAt, w.t + warningTicks);
  }
});

test("the player can win using the existing melee weapon and receive the rescue once", () => {
  const { w, p } = encounter();
  const start = p.toolCondition.spear!.hp;
  let breakAt = 0;
  for (let i = 0; i < 1200 && p.rescue.phase === "fighting"; i++) {
    if (p.rescue.wave === 2 && !p.rescue.arrived && !breakAt) {
      breakAt = w.t;
      assert.equal(p.rescue.nextAt, w.t + regroupTicks);
      assert.equal(rescueProgress(p), 2);
      assert.equal(p.arrow, 0);
    }
    if (breakAt && w.t === breakAt + regroupTicks + 2 * staggerTicks) {
      assert.deepEqual(
        p.rescue.enemies.map((m) => m.kind),
        ["wolf", "wolf", "slime"],
      );
      assert.equal(p.rescue.enemies[2].x, bounds.west);
    }
    command(w, p, { op: "use" });
    tick(w);
  }
  assert.ok(breakAt > 0);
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

test("both waves chase to the far side of the region, crossing the former retreat radius", () => {
  for (const scenario of ["rescue-wave", "rescue-regroup"] as const) {
    const run = preset(scenario),
      w = run.world,
      p = w.players[0];
    Object.assign(p, { x: 830, y: 90, invulnerable: 9999 });
    while (p.rescue.nextAt >= 0) {
      const next = p.rescue.nextAt;
      while (w.t < next) {
        w.t++;
        tickRescue(w, p);
      }
      const m = p.rescue.enemies.at(-1)!;
      assert.deepEqual({ x: m.x, y: m.y }, onLand(m.x, m.y));
      assert.ok(dist(p, m) > 350);
      assert.ok(
        m.x === bounds.west || m.x === bounds.east || m.y === bounds.north,
      );
    }
    for (let i = 0; i < 680; i++) {
      w.t++;
      tickRescue(w, p);
    }
    assert.equal(p.rescue.phase, "fighting");
    for (const m of p.rescue.enemies) assert.ok(dist(m, p) < 210);
  }
});

test("delayed arrivals pause offline, survive a checkpoint and reject invented wave data", () => {
  const run = preset("rescue-regroup"),
    w = run.world,
    p = w.players[0];
  const guest = joinTown(w, 2);
  for (let i = 0; i < 80; i++) tick(w, new Set([guest.id]));
  assert.equal(p.rescue.nextAt - w.t, regroupTicks);
  tick(w, new Set([p.id, guest.id]));
  assert.equal(p.rescue.nextAt - w.t, regroupTicks - 1);
  const valid = preset("rescue-wave");
  const restored = decodeRun(encodeRun(valid));
  assert.deepEqual(
    restored.world.players[0].rescue,
    valid.world.players[0].rescue,
  );
  for (const change of [
    { wave: 3 },
    { arrived: 3 },
    { nextAt: -1 },
    { nextAt: 100000 },
  ]) {
    const data = JSON.parse(encodeRun(valid));
    Object.assign(data.world.players[0].rescue, change);
    assert.throws(() => decodeRun(JSON.stringify(data)));
  }
});

test("an old checkpoint keeps the surviving enemies as the last wave", () => {
  const raw = JSON.parse(encodeRun(preset("rescue")));
  raw.world.players[0].rescue = {
    phase: "fighting",
    shotAt: -1,
    enemies: [
      {
        zone: "Outskirts",
        kind: "slime",
        x: -250,
        y: -20,
        hp: 4,
        level: 2,
        cd: 0,
      },
    ],
  };
  const w = decodeRun(JSON.stringify(raw)).world,
    p = w.players[0];
  assert.equal(p.rescue.wave, 2);
  assert.equal(p.rescue.enemies[0].hp, 4);
  command(w, p, { op: "use" });
  tick(w);
  assert.equal(p.rescue.phase, "saved");
  assert.equal(p.arrow, 20);
  const legacy = restoreWorld(JSON.parse(JSON.stringify(raw.world)));
  assert.deepEqual(legacy.players[0].rescue, {
    ...raw.world.players[0].rescue,
    wave: 2,
    nextAt: -1,
    arrived: 3,
  });
});

test("a fatal pounce hands control to an able resident without leaving ghost attackers or paying the quest", () => {
  const run = preset("rescue-wave"),
    w = run.world,
    p = w.players[0];
  for (let i = 0; i < warningTicks; i++) tick(w);
  const monster = p.rescue.enemies[0];
  Object.assign(monster, { x: p.x, y: p.y, cd: 0 });
  p.hp = 1;
  p.invulnerable = 0;
  tick(w);
  assert.notEqual(p.controlledCharacterId, undefined);
  assert.equal(p.zone, p.name);
  assert.deepEqual(p.rescue, rescueState());
  assert.equal(p.questHistory.rescue, undefined);
  assert.equal(p.arrow, 0);
});

test("a private target also keeps player arrows and hits private", () => {
  const { w, p } = encounter();
  const m = p.rescue.enemies[0];
  Object.assign(m, { x: p.x + 185, y: p.y });
  p.equipped.ranged = "bow";
  p.arrow = 2;
  p.aimSeed = 1;
  drain(w);
  const i = enemiesFor(w, p).indexOf(m);
  command(w, p, { op: "go", key: "enemy-" + i, x: m.x, y: m.y });
  for (let n = 0; n < 3 && p.arrow === 2; n++) tick(w);
  const shots = drain(w).filter(
    (e) => e.type === "arrow" || e.type === "combat",
  );
  assert.ok(
    shots.some((e) => e.type === "arrow") &&
      shots.some((e) => e.type === "combat"),
  );
  assert.ok(shots.every((e) => e.owner === p.id));
});

test("switching home immediately ends the personal encounter", () => {
  const w = preset("rescue-wave").world,
    p = w.players[0];
  command(w, p, { op: "switchCharacter", i: p.residents[0].id });
  assert.equal(p.zone, p.name);
  assert.equal(p.rescue.phase, "waiting");
  assert.equal(p.questHistory.rescue, undefined);
});
