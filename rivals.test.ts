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
import { housing, needed } from "./construction.ts";
import { grantSpear, weaponType } from "./armory.ts";
import { owned } from "./inventory.ts";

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

// A quiet town at midday with its bench and first patrol behind it.
function settled() {
  const w = world(5174, true);
  addSoloNeighbor(w, true);
  w.mobs = [];
  run(w, 1);
  w.t = 6000;
  const p = w.players[1];
  p.questHistory.patrol = 1;
  p.buildings.push({ kind: "bench", x: 60, y: 60, level: 1, uid: p.nextSite++ });
  return { w, p };
}
test("a rival recruits only with a free bed, spare meals and the gold to pay", () => {
  function recruits(change: (p: World["players"][number]) => void) {
    const { w, p } = settled();
    p.buildings.find((b) => b.kind === "house")!.level = 2;
    p.storage.food = 40;
    p.gold = 100;
    p.defenses = 1;
    change(p);
    const before = { workers: p.workers, food: p.storage.food };
    for (let i = 0; i < 400 && p.workers === before.workers; i++) run(w, 1);
    return { p, hired: p.workers - before.workers, before };
  }
  const { p, hired, before } = recruits(() => {});
  assert.equal(hired, 1);
  assert.ok(p.residents.length <= housing(p));
  assert.ok(p.gold <= 90);
  assert.ok(p.storage.food <= before.food - 10);
  assert.equal(recruits((p) => (p.buildings.find((b) => b.kind === "house")!.level = 1)).hired, 0);
  assert.equal(recruits((p) => (p.storage.food = 15)).hired, 0);
  assert.equal(recruits((p) => (p.gold = 0)).hired, 0);
  // Growth waits until the town has held off a raid.
  assert.equal(recruits((p) => (p.defenses = 0)).hired, 0);
});
test("spears for the watch use up wood and fiber, and a town with neither makes none", () => {
  function arm(wood: number, fiber: number) {
    const { w, p } = settled();
    for (const n of w.nodes) if (n.zone !== "Crossroads") n.ready = 99 * dayTicks;
    p.gold = 0;
    p.food = 2;
    Object.assign(p.storage, { food: 12, wood, fiber, stone: 40 });
    p.wood = p.fiber = 0;
    const spent = () => wood + fiber - owned(p, "wood") - owned(p, "fiber");
    run(w, 3000);
    return { armed: p.residents.filter((r) => weaponType(r)).length, spent: spent() };
  }
  const { armed, spent } = arm(60, 24);
  assert.ok(armed >= 3, armed + " armed");
  assert.ok(spent >= armed * 4, spent + " spent on " + armed);
  assert.equal(arm(0, 0).armed, 0);
});
test("a rival mends its wall for five stone and cannot mend without them", () => {
  for (const stone of [30, 4]) {
    const { w, p } = settled();
    p.wallHP = 30;
    p.gold = 0;
    p.stone = 0;
    Object.assign(p.storage, { stone, pebble: 0 });
    let after = 0;
    for (let i = 0; i < 60 && p.wallHP === 30; i++) { run(w, 1); after = owned(p, "stone"); }
    assert.equal(p.wallHP, stone === 30 ? 90 : 30);
    if (stone === 30) assert.equal(after, 25);
  }
});
test("building sites leave two stone for repairs, counting pebbles", () => {
  const { w, p } = settled();
  p.stone = 0;
  Object.assign(p.storage, { stone: 3, pebble: 4 });
  command(w, p, { op: "upgrade", i: p.buildings.findIndex((b) => b.kind === "hall") });
  const site = p.projects[0], before = needed(site, "stone");
  tickConstruction(w, p);
  assert.equal(owned(p, "stone"), 2);
  assert.equal(before - needed(site, "stone"), 5);
});
test("rivals go to the Ridge for its stone only and leave most of it standing", () => {
  const { w, p } = settled();
  p.gold = 0;
  p.stone = p.wood = 0;
  Object.assign(p.storage, { stone: 6, pebble: 0, wood: 90, fiber: 40, food: 60 });
  for (const n of w.nodes)
    if (["rock", "pebble"].includes(n.kind) && n.zone !== "Ridge") n.ready = 99 * dayTicks;
  const rocks = w.nodes.filter((n) => n.zone === "Ridge" && n.kind === "rock");
  const others = w.nodes.filter((n) => n.zone === "Ridge" && n.kind !== "rock");
  let visited = false;
  for (let i = 0; i < 6000 && !rocks.some((n) => n.ready); i++) {
    run(w, 1);
    visited ||= p.zone === "Ridge";
  }
  assert.ok(visited);
  assert.ok(rocks.some((n) => n.ready));
  assert.ok(others.every((n) => !n.ready));
  const floor = Math.ceil(rocks.length * 0.6);
  for (const n of rocks.slice(floor)) n.ready = 99 * dayTicks;
  for (const n of rocks.slice(0, floor)) n.ready = 0;
  p.storage.stone = 0;
  assert.equal(mayGather(w, p, rocks[0]), false);
});
test("a save from before rival towns had plans loads and carries on", () => {
  const w = world(5174, true);
  addSoloNeighbor(w, true);
  run(w, 200);
  for (const p of w.players.slice(1)) {
    // Older towns had one gatherer, locked founding spears and no lessons.
    p.questHistory = {};
    grantSpear(p, p.residents[0]);
    for (const r of p.residents) { r.militia = false; delete r.rescue; }
  }
  const old = restoreWorld(JSON.parse(JSON.stringify(w)));
  run(old, 2400);
  const again = restoreWorld(JSON.parse(JSON.stringify(old)));
  for (const p of again.players.slice(1)) {
    assert.equal(p.residents.length >= 5, true);
    assert.ok(p.questHistory.patrol);
    assert.ok(p.residents.every((r) => r.militia || r.escort || r.job === "guard"));
  }
  run(again, 200);
});
test("both towns hold their people, hall and beds through two raids", () => {
  const w = world(2026, true);
  addSoloNeighbor(w, true);
  let falls = 0;
  const down = new Set<number>();
  run(w, 1);
  while (w.players.slice(1).some((p) => p.defenses < 2) && w.t < 5 * dayTicks) {
    run(w, 1);
    for (const p of w.players.slice(1)) {
      if (p.dead && !down.has(p.id)) falls++;
      if (p.dead) down.add(p.id);
      else down.delete(p.id);
    }
  }
  assert.ok(falls <= 2, falls + " falls");
  for (const p of w.players.slice(1)) {
    assert.equal(p.defenses, 2);
    assert.ok(p.residents.length >= 6);
    assert.ok(p.residents.length <= housing(p));
    assert.ok(p.buildings.some((b) => b.kind === "hall"));
    assert.ok(p.residents.filter((r) => weaponType(r)).length >= 4);
  }
});
