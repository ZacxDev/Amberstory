import { tickConstruction } from "./construction.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  world,
  addSoloNeighbor,
  restoreWorld,
  tick,
  command,
  dist,
  doors,
  type World,
} from "./world.ts";
import { daylightTicks, dayTicks, hungry } from "./clock.ts";
import {
  forestReserve,
  mayGather,
  rivalPhase,
  rivalIntent,
  rivalEvents,
  rivalGoals,
  tickRival,
} from "./rivals.ts";
import { advanceWorld } from "./sleep.ts";
import { drain } from "./feedback.ts";
import { toolError, wearTool, maxUses } from "./tools.ts";
import { viewFor } from "./world-wire.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { gameReport } from "./rival-report.ts";
import { formatEvent } from "./event-log.ts";
import { gameSnapshots } from "./game-reader.ts";
import { reportBatch } from "./equipment-report.ts";

function run(w: World, n: number) {
  for (let i = 0; i < n; i++) {
    tick(w);
    drain(w);
  }
}
test("towns have independent schedules and stop cutting when supplies meet their goals", () => {
  const w = world(5174, true);
  addSoloNeighbor(w, true);
  const [, a, b] = w.players;
  assert.notEqual(rivalPhase(w, a) % 40, rivalPhase(w, b) % 40);
  for (const p of [a, b]) {
    p.storage.fiber = 8;
    p.storage.wood = 140;
  }
  // Include one job review in each town, before the next construction review.
  w.t = 100;
  run(w, 200);
  for (const p of [a, b]) {
    assert.equal(rivalIntent(p)?.action, "Home");
    assert.equal(p.toolCondition.axe?.hp, maxUses("axe"));
    assert.equal(p.job, "");
  }
  const before = rivalGoals(b);
  command(w, b, { op: "upgrade", i: 1 });
  assert.ok(rivalGoals(b).stone > before.stone);
  assert.equal(forestReserve(w).standing, forestReserve(w).total);
});
test("an actual shortage uses the outward and return trail, with no harvest below the forest reserve", () => {
  const w = world(5174),
    p = w.players[1];
  w.mobs = [];
  p.wood = 0;
  p.storage.fiber = 10;
  for (const n of w.nodes)
    if (["tree", "branch"].includes(n.kind) && n.zone !== "Deepwood")
      n.ready = dayTicks;
  const forest = forestReserve(w);
  const trees = w.nodes.filter(
    (n) => n.zone === "Deepwood" && n.kind === "tree",
  );
  for (const n of trees.slice(forest.floor + 1)) n.ready = dayTicks;
  const route = [];
  for (let i = 0; i < 1800; i++) {
    const pos = { x: p.x, y: p.y },
      zone = p.zone,
      exits = doors(p, w);
    tick(w);
    drain(w);
    if (p.zone !== zone) {
      assert.ok(
        exits.some(
          (d) =>
            d.kind === (p.zone === p.name ? "Home" : p.zone) &&
            dist(d, pos) < 113,
        ),
      );
      route.push(p.zone);
    }
    if (route.length === 4) break;
  }
  assert.deepEqual(route, ["Outskirts", "Deepwood", "Outskirts", p.name]);
  assert.equal(forestReserve(w).standing, forest.floor);
  const last = trees.find((n) => !n.ready)!;
  assert.equal(mayGather(w, p, last), false);
  assert.ok(
    rivalEvents(p).some((e) => e.event === "harvest" && e.to === "tree"),
  );
  assert.ok(p.toolCondition.axe!.hp < maxUses("axe"));
});
test("legacy rivals receive tools once, wear, pay to repair, and cannot refresh broken gear by reloading", () => {
  const w = world(5174),
    p = w.players[1];
  delete p.rivalEquipped;
  delete p.toolCondition.axe;
  delete p.equipped.axe;
  const old = restoreWorld(JSON.parse(JSON.stringify(w))),
    bot = old.players[1];
  assert.equal(bot.equipped.axe, "axe");
  bot.toolCondition.axe!.hp = 1;
  wearTool(old, bot, "axe");
  assert.ok(toolError(bot, "axe"));
  const after = restoreWorld(JSON.parse(JSON.stringify(old))),
    a = after.players[1];
  assert.equal(a.toolCondition.axe!.hp, 0);
  a.storage.fiber = 0;
  a.fiber = 0;
  command(after, a, { op: "repairTool", key: "axe", i: -1 });
  assert.equal(a.toolCondition.axe!.hp, 0);
  a.storage.fiber = 1;
  a.stone = 0;
  a.storage.stone = 2;
  after.t = 1200 - rivalPhase(after, a);
  tickRival(after, a, false);
  assert.equal(a.toolCondition.axe!.hp, maxUses("axe"));
  assert.equal(a.storage.fiber, 0);
  assert.equal(a.storage.stone, 1);
  const play = preset("fresh");
  play.world.players[1].toolCondition.axe!.hp = 0;
  assert.equal(
    decodeRun(encodeRun(play)).world.players[1].toolCondition.axe!.hp,
    0,
  );
});
test("a rival eats from its own supplies, walks to bed and sleeps without fast forwarding the player", () => {
  const w = world(5174),
    p = w.players[1];
  p.hunger = hungry;
  const meals = p.food + p.storage.food;
  tick(w, new Set([0]));
  assert.ok(p.hunger > hungry);
  assert.equal(p.food + p.storage.food, meals - 1);
  assert.ok(p.rest < 100);
  w.t = daylightTicks;
  p.rest = 30;
  run(w, 450);
  assert.equal(p.zone, p.name + "/house");
  assert.ok(p.sleepUntil);
  const t = w.t,
    rest = p.rest;
  advanceWorld(w, new Set([0]));
  assert.equal(w.t, t + 1);
  assert.ok(p.rest > rest);
  p.wall = p.wallHP = 90;
  p.raidAt = w.t + 30;
  tick(w);
  assert.equal(p.sleepUntil, 0);
});
test("rival reporting is bounded, private, dated and separated by session", () => {
  const w = world(5174, true);
  addSoloNeighbor(w, true);
  run(w, 160);
  const p = w.players[1];
  p.x += 57;
  p.hp -= 18;
  tick(w);
  assert.ok(rivalEvents(p).some((e) => e.event === "knockback"));
  const frame = viewFor(w, 0).players[1];
  assert.ok("rivalView" in frame && frame.rivalView);
  assert.deepEqual(frame.storage, {});
  const now = Date.now();
  const record = (session: string, tick: number) => {
    const data = gameReport(w, w.players[0], "playtest");
    const chunks = reportBatch(
      JSON.stringify({ ...data, secret: "discard" }),
      session,
      tick,
      now,
    );
    assert.ok(chunks.length > 1);
    return chunks.map((c) => formatEvent({ ...c, event: "game-v1" }));
  };
  const sample = record("one", 10);
  assert.deepEqual(gameSnapshots(sample.slice(1).join("")), []);
  const raw = [
    ...sample,
    ...record("other", 5),
    ...record("one", 20),
    "{bad",
  ].join("");
  const result = gameSnapshots(raw, now + 1000, true);
  assert.deepEqual(
    result.map((v) => v.tick),
    [10, 20],
  );
  assert.equal(result[1].status, "recent");
  assert.equal(gameSnapshots(raw, now + 60000)[0].status, "stale");
  assert.doesNotMatch(
    JSON.stringify(result),
    /discard|secret|session|token|gearChest|seed|questHistory/,
  );
  assert.equal(result[1].rivals[0].name, "Willowmere");
});

test("rival roof supplies require a present leader and a working axe, charging once per batch", () => {
  const w = world(5174),
    p = w.players[1];
  command(w, p, { op: "upgrade", i: 1 });
  const site = p.projects[0];
  site.stage = 2;
  p.storage.wood = 12;
  p.toolCondition.axe!.hp = 1;
  p.zone = "Outskirts";
  tickConstruction(w, p);
  assert.equal(p.storage.wood, 12);
  p.zone = p.name;
  tickConstruction(w, p);
  assert.equal(p.storage.wood, 8);
  assert.equal(site.paid.plank, 2);
  assert.equal(p.toolCondition.axe!.hp, 0);
  tickConstruction(w, p);
  assert.equal(p.storage.wood, 8);
  assert.equal(site.paid.plank, 2);
});
