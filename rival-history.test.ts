import { craftedGear } from "./gear.ts";
import { skillNames } from "./progression.ts";
import { mob, hitMob, command, travel } from "./world.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { preset } from "./playtest.ts";
import { addSoloNeighbor, tick } from "./world.ts";
import { rivalHistory, rivalKey } from "./rival-history.ts";
import { localHistory, clearHistory } from "./playtest-history.ts";
import { drain } from "./feedback.ts";

test("recording rival movements leaves the simulation untouched and preserves the last partial interval", () => {
  const w = preset("town").world;
  addSoloNeighbor(w, true);
  const before = JSON.stringify(w);
  const record = rivalHistory(w, "town");
  assert.equal(JSON.stringify(w), before);
  for (let i = 0; i < 640; i++) {
    tick(w);
    record.observe();
    drain(w);
  }
  const r = record.read();
  assert.deepEqual(
    r.frames.map((f) => f.tick),
    [80, 680, 720],
  );
  assert.equal(r.frames[0].towns[0].goals, null);
  assert.equal(r.frames[0].towns[1].goals?.wood, 30);
  assert.equal(r.paths.length, 3);
  assert.ok(r.events.some((a) => a[2] === "decision"));
  assert.deepEqual(record.read(), r);
});
test("F8 restores matching observations only and clears them separately from saves", () => {
  const values = new Map<string, string>();
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => values.get(k),
      setItem: (k: string, v: string) => values.set(k, v),
      removeItem: (k: string) => values.delete(k),
    },
  });
  try {
    const w = preset("town").world;
    const h = localHistory(w, "town");
    tick(w);
    h.observe();
    h.save();
    const frames = () => JSON.parse(values.get(rivalKey)!).frames;
    assert.equal(frames().length, 2);
    localHistory(w, "town").save();
    assert.equal(frames().length, 2);
    localHistory(w, "other").save();
    assert.equal(frames().length, 1);
    values.set("solo", "untouched");
    clearHistory();
    assert.deepEqual([...values], [["solo", "untouched"]]);
  } finally {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else Reflect.deleteProperty(globalThis, "localStorage");
  }
});

test("the replay distinguishes leader and defense hits and records actual HP removed", () => {
  const w = preset("town").world,
    p = w.players[0];
  const history = rivalHistory(w, "town");
  const m = mob(p.zone, "wolf", 200, 0);
  m.hp = 12;
  w.mobs.push(m);
  hitMob(w, m, 5, p);
  hitMob(w, m, 30, p, true);
  drain(w);
  w.t++;
  const row = history.read().frames.at(-1)!.towns[0];
  assert.equal(row.activity.damage, 5);
  assert.equal(row.activity.guardDamage, 7);
  assert.equal(row.activity.kills, 0);
  assert.equal(row.activity.guardKills, 1);
  assert.equal(history.read().frames[0].towns[0].activity.guardKills, 0);
});
test("walk distance excludes region changes and replay levels use equipped gear and skill curves", () => {
  const w = preset("town").world,
    p = w.players[0];
  p.equipped.body = "mail";
  p.wornGear.body = craftedGear(p, "mail", "bronze");
  p.skills.hunting = 100;
  p.xp = 50;
  const history = rivalHistory(w, "town");
  command(w, p, { op: "go", key: "", x: p.x + 100, y: p.y });
  tick(w);
  history.observe();
  const a = history.read().frames.at(-1)!.towns[0];
  assert.ok(a.activity.walked > 0);
  assert.equal(a.level, 2);
  assert.equal(a.skills[skillNames.indexOf("hunting")], 2);
  assert.ok(a.gear.includes(p.wornGear.body.level));
  assert.equal(a.stock.gold, p.gold);
  travel(p, "Outskirts", 600, 10);
  w.t++;
  history.observe();
  assert.equal(
    history.read().frames.at(-1)!.towns[0].activity.walked,
    a.activity.walked,
  );
});
