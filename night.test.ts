import test from "node:test";
import assert from "node:assert/strict";
import {
  nightTick,
  nightActivity,
  nightThreat,
  nightCapacity,
  monsterLevel,
  nocturnal,
  killXP,
} from "./night.ts";
import { dayTicks, daylightTicks, hourTicks } from "./clock.ts";
import {
  world,
  command,
  dist,
  hitMob,
  tick,
  site,
  mob,
  type Player,
} from "./world.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { lightCoverage, isLit } from "./lighting.ts";
import { coversNode } from "./footprints.ts";
import { homeRange } from "./regional.ts";
import { raidTick } from "./raids.ts";
import { militaryDuty } from "./military.ts";
import { isSettled } from "./ecology.ts";
const dusk = dayTicks + daylightTicks;
function lightTown(p: Player) {
  for (const x of [-400, 0, 400])
    for (const y of [-205, 125, 295]) {
      p.lighting.fixtures.push({
        uid: p.lighting.next++,
        kind: "moonlamp",
        fuel: 0,
        x,
        y,
      });
    }
}
test("Only dark ground outside buildings and away from residents can admit a night visitor", () => {
  const w = preset("priorities").world,
    p = w.players[0];
  assert.ok(isSettled(w, p.name));
  w.t = daylightTicks;
  nightTick(w, true);
  assert.ok(!w.mobs.some((m) => m.zone === p.name));
  w.t = dusk;
  p.lighting.fixtures.push({
    uid: p.lighting.next++,
    kind: "moonlamp",
    fuel: 0,
    x: 385,
    y: 0,
  });
  nightTick(w, true);
  const visitor = w.mobs.find((m) => m.zone === p.name && nocturnal(m))!;
  assert.ok(visitor);
  assert.ok(!isLit(w, p.name, visitor));
  assert.ok(dist(p, visitor) >= 195);
  assert.ok(p.residents.every((r) => dist(r, visitor) >= 165));
  assert.ok(p.buildings.every((b) => !coversNode(b, visitor)));
  assert.ok(
    !w.mobs.some((m) => m.zone === "Crossroads" || m.zone.includes("/")),
  );
  lightTown(p);
  assert.equal(lightCoverage(w, p), 100);
  w.t += 5 * hourTicks;
  nightTick(w, true);
  assert.deepEqual(
    w.mobs.filter((m) => m.zone === p.name),
    [visitor],
    "lighting doesn't destroy an existing monster",
  );
  w.mobs = w.mobs.filter((m) => m !== visitor);
  for (let t = w.t; t < 2 * dayTicks; t += 400) {
    w.t = t;
    nightTick(w, true);
  }
  assert.ok(!w.mobs.some((m) => m.zone === p.name));
});
test("Darkness increases wilderness difficulty without healing existing monsters or editing daytime den identities", () => {
  const w = world(5174, true),
    wolf = w.mobs[0];
  wolf.hp = 7;
  const base = homeRange(wolf, 0);
  assert.equal(monsterLevel(wolf, 0), 9);
  w.t = dusk;
  nightTick(w, true);
  assert.equal(monsterLevel(wolf, w.t), 10);
  assert.equal(homeRange(wolf, w.t), base * 2.25);
  assert.ok(killXP(w.t, wolf) > 5);
  const normal = nightCapacity(w, "Ridge");
  assert.ok(normal > nightCapacity(w, w.players[0].name));
  w.t += 5 * hourTicks;
  assert.ok(nightCapacity(w, "Ridge") > normal);
  assert.equal(homeRange(wolf, w.t), base * 2.6);
  assert.equal(monsterLevel(wolf, w.t), 11);
  w.habitats.posts.Ridge = { owner: 0, stage: 3 };
  assert.ok(nightCapacity(w, "Ridge") < normal);
  assert.equal(wolf.hp, 7);
  assert.equal(wolf.level, 9);
  w.t = dayTicks * 2;
  nightTick(w);
  assert.ok(!w.mobs.some(nocturnal));
  assert.equal(wolf.hp, 7);
  assert.equal(monsterLevel(wolf, w.t), 9);
});
test("Guard on duty intercepts in darkness without a player, and lit lamps do not prevent raids", () => {
  const w = preset("watch").world,
    p = w.players[0];
  p.zone = "Crossroads";
  w.t = dusk;
  nightTick(w, true);
  const m = w.mobs.find((m) => m.zone === p.name && nocturnal(m))!;
  assert.ok(m);
  const hp = m.hp;
  const r = p.residents.find((r) => r.job === "guard")!;
  Object.assign(r, { x: m.x + 20, y: m.y });
  assert.ok(militaryDuty(w, p, r));
  assert.ok(m.hp < hp);
  const other = world(),
    q = other.players[0];
  q.buildings.push(site("tent", 0, 0));
  q.wall = 1;
  q.wallHP = 90;
  lightTown(q);
  other.t = dusk;
  command(other, q, { op: "raid" });
  assert.ok(q.raidAt > dusk);
  other.t = q.raidAt;
  raidTick(other, q);
  assert.ok(other.mobs.some((a) => a.zone === q.name && a.route !== undefined));
  q.assault.incoming = [];
  other.mobs = other.mobs.filter((a) => a.zone !== q.name);
  other.mobs.push(m);
  raidTick(other, q);
  assert.equal(q.defenses, 1, "a night visitor cannot prolong a siege");
});
test("Nightglass is personal, survives checkpoints, and cannot be spent twice", () => {
  const run = preset("watch"),
    w = run.world,
    p = w.players[0];
  w.t = dusk;
  nightTick(w, true);
  const m = w.mobs.find((m) => m.zone === p.name && nocturnal(m))!;
  p.x = m.x;
  p.y = m.y;
  assert.ok(nightThreat(w, p));
  hitMob(w, m, 1000, p);
  assert.ok(nightActivity(w, p.name).length);
  assert.equal(p.field.nightglass, 1);
  assert.equal(w.players[1].field.nightglass, 0);
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0];
  const oil = q.lighting.oil;
  command(copy, q, { op: "fieldNightglass", key: "oil" });
  command(copy, q, { op: "fieldNightglass", key: "oil" });
  assert.equal(q.field.nightglass, 0);
  assert.equal(q.lighting.oil, oil + 2);
});
test("Residents shelter and sleep is interrupted by a real danger, not by a distant den", () => {
  const w = preset("priorities").world,
    p = w.players[0],
    r = p.residents[0];
  w.t = dusk + 1;
  p.zone = p.name + "/tent";
  p.roomId = p.buildings.find((b) => b.kind === "tent")!.uid!;
  assert.equal(nightThreat(w, p), "");
  const m = mob(p.name, "slime", r.x + 45, r.y);
  m.species = "shadowslime";
  m.expires = dayTicks * 2;
  w.mobs.push(m);
  assert.ok(nightThreat(w, p));
  tick(w);
  assert.equal(r.status, "Sheltering");
  assert.ok(r.hp < 100);
});

test("A closed gate shields a traveler from a night visitor, and an open breach admits it", () => {
  const w = world(5174, true),
    p = w.players[0];
  w.players = [p];
  w.t = dusk + 1;
  Object.assign(p, { wall: 1, wallHP: 90, x: 396, y: 112 });
  const m = mob(p.name, "wolf", 486, 195);
  m.species = "nightcrawler";
  m.expires = dayTicks * 2;
  w.mobs = [m];
  tick(w);
  assert.equal(m.threat, undefined);
  assert.equal(m.x, 486);
  assert.equal(p.wallHP, 90);
  p.wallHP = 0;
  for (let i = 0; i < 6; i++) tick(w);
  assert.equal(w.mobs[0].threat?.target, p.id);
});

test("After a kill, visitors respect their cooldown; a duskrat steals one meal only from an unlit store", () => {
  const w = preset("priorities").world,
    p = w.players[0];
  p.zone = "Crossroads";
  w.t = dusk + 1;
  p.residents = [];
  p.workers = 0;
  const tent = p.buildings.find((b) => b.kind === "tent")!;
  const m = mob(p.name, "slime", tent.x, tent.y);
  m.species = "duskrat";
  m.expires = dayTicks * 2;
  w.mobs = [m];
  const stock = p.storage.food;
  lightTown(p);
  tick(w);
  assert.equal(p.storage.food, stock);
  p.lighting.fixtures.length = 0;
  tick(w);
  tick(w);
  assert.equal(p.storage.food, stock - 1);
  assert.ok(!w.mobs.includes(m));
  nightTick(w, true);
  assert.ok(!w.mobs.some((a) => a.zone === p.name));
  w.t += 2400;
  nightTick(w, true);
  assert.ok(w.mobs.some((a) => a.zone === p.name));
});
