import { residentAlerts } from "./resident-help.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { dayTicks } from "./clock.ts";
import { stationAddress } from "./exchanges.ts";
import {
  flintAssigned,
  isMineOre,
  miningNodes,
  surveyedVeins,
} from "./mining.ts";
import { lots, priceFor } from "./market.ts";
import { canMeet, invitation, pendingInvitations } from "./recruitment.ts";
import { specialists } from "./rooms.ts";
import { dryRoots } from "./terrain.ts";
import { withTools } from "./tool-fixture.ts";
import {
  command,
  dist,
  interactions,
  resources,
  restoreWorld,
  site,
  tick,
  world,
} from "./world.ts";

function setup() {
  const w = world(114),
    p = w.players[0];
  w.players = [p];
  w.mobs = [];
  p.customized = true;
  return { w, p };
}

test("Willowfen veins append without changing saved node IDs, timers or the old ore stock", () => {
  const { w, p } = setup();
  const legacy = w.nodes.slice(0,w.nodes.findIndex(n => isMineOre(n.kind)));
  w.nodes = legacy;
  p.harvest = legacy.findIndex((n) => n.kind === "ore");
  const vein = w.nodes[p.harvest];
  vein.hits = 4;
  p.ore = 7;
  const saved = JSON.parse(JSON.stringify(w));
  for (const k of [
    "copperOre",
    "tinOre",
    "copper",
    "tin",
    "bronze",
    "charcoal",
  ]) {
    delete saved.players[0][k];
    delete saved.players[0].storage[k];
  }
  const loaded = restoreWorld(saved);
  assert.deepEqual(loaded.nodes.slice(0, legacy.length), legacy);
  assert.deepEqual(loaded.nodes.slice(legacy.length, legacy.length + miningNodes().length), miningNodes());
  const hero = loaded.players[0];
  assert.equal(hero.ore, 7);
  assert.equal(
    hero.copperOre +
      hero.tinOre +
      hero.copper +
      hero.tin +
      hero.bronze +
      hero.charcoal,
    0,
  );
  for (const n of loaded.nodes.slice(legacy.length, legacy.length + miningNodes().length)) {
    assert.ok(dryRoots(n.x, n.y, 80));
    assert.ok(
      loaded.nodes.every(
        (b) => n === b || b.zone !== n.zone || dist(n, b) >= 64,
      ),
    );
  }
});

test("a basic pickaxe mines copper and tin into distinct pickups and distant veins are richer", () => {
  // Copper seams are thick and tin is scarce.
  const yields = { copperOre: [6, 9], tinOre: [3, 6] };
  for (const kind of ["copperOre", "tinOre"] as const) {
    for (const vein of miningNodes().filter((v) => v.kind === kind)) {
      const { w, p } = setup();
      const n = w.nodes.find((n) => n.kind === kind && n.x === vein.x)!;
      Object.assign(p, { zone: n.zone, x: n.x, y: n.y });
      const strike = () =>
        command(w, p, { op: "go", key: kind, x: n.x, y: n.y });
      strike();
      tick(w);
      assert.equal(n.hits, 0);
      withTools(p, ["pickaxe"]);
      const hp = p.toolCondition.pickaxe!.hp;
      for (let i = 0; i < resources[kind].hits; i++) {
        while (w.t < p.cool) tick(w);
        strike();
        tick(w);
      }
      assert.equal(p.toolCondition.pickaxe!.hp, hp - resources[kind].hits);
      assert.equal(n.ready, w.t + dayTicks * (kind === "copperOre" ? 90 : 120));
      const drop = w.drops.find((d) => d.kind === kind)!;
      assert.equal(drop.amount, yields[kind][vein.level - 1]);
      assert.equal(p[kind], 0);
      command(w, p, { op: "pickup", i: drop.id });
      assert.equal(p[kind], yields[kind][vein.level - 1]);
      assert.equal(p.ore, 0);
    }
  }
});

test("King’s Crossing imports exhausted ore supplies through pack or cart without free purchases", () => {
  const { w, p } = setup();
  p.zone = "Crossroads";
  for (const key of ["copperOre", "tinOre", "charcoal"] as const) {
    const price = priceFor(p, key);
    p.gold = price - 1;
    command(w, p, { op: "fieldImport", key });
    assert.equal(p[key], 0);
    p.gold = price;
    command(w, p, { op: "fieldImport", key });
    assert.equal(p[key], lots[key].amount);
    assert.equal(p.gold, 0);
    Object.assign(p.cart, {
      built: true,
      hitched: true,
      zone: p.zone,
      x: p.x,
      y: p.y,
    });
    p.gold = price;
    command(w, p, { op: "fieldImportCart", key });
    assert.equal(p.cart.freight?.[key], lots[key].amount);
    assert.equal(p.gold, 0);
  }
});

test("Flint joins from Willowfen before the fletcher lesson and walks to a delegated kiln before spending town wood", () => {
  const { w, p } = setup();
  const npc = specialists.find((n) => n.kind === "flint")!;
  assert.ok(canMeet(p, npc.kind));
  Object.assign(p, { x: npc.x, y: npc.y, zone: npc.zone, food: 6 });
  assert.ok(interactions(w, p).some((s) => s.key === "meetflint"));
  command(w, p, { op: "use", key: "meetflint" });
  assert.ok(pendingInvitations(p, w.t).some((c) => c.kind === "flint"));
  assert.ok(invitation(p, w.t, "flint").reason);
  p.buildings.push({ ...site("tent", -160, 40), uid: 1 });
  assert.equal(invitation(p, w.t, "flint").reason, "");
  command(w, p, { op: "recruit", key: "flint" });
  assert.equal(p.food, 0);
  assert.equal(p.questHistory.flint, w.t);
  assert.equal(p.questHistory.fern, undefined);
  const flint = p.residents.find((r) => r.specialty === "flint")!;
  assert.equal(flint.escort?.zone, "Willowfen");
  for (let i = 0; i < 800 && flint.escort; i++) tick(w);
  assert.equal(flint.escort, undefined);
  p.zone = p.name;
  const assign = () => command(w, p, { op: "assign", key: "flint" });
  assign();
  assert.equal(flintAssigned(p), false);
  const kiln = { ...site("kiln", 230, -80), uid: 2 };
  p.buildings.push(kiln);
  Object.assign(p, { x: kiln.x, y: kiln.y, wood: 10 });
  p.storage.wood = 4;
  command(w, p, {
    op: "industryQueue",
    key: "charcoal",
    i: 1,
    x: 1,
    y: stationAddress(p, kiln),
  });
  assert.ok(kiln.industry?.queue.length);
  tick(w);
  assert.equal(p.storage.wood, 4);
  assign();
  assert.ok(flintAssigned(p, flint));
  p.storage.wood = 0;
  tick(w);
  assert.equal(residentAlerts(p, flint)[0]?.storage, true);
  assert.equal(p.wood, 10);
  p.storage.wood = 4;
  tick(w);
  assert.equal(flint.status, "To Charcoal Kiln");
  assert.equal(p.storage.wood, 4);
  for (let i = 0; i < 280 && !kiln.industry!.queue[0].elapsed; i++) tick(w);
  assert.ok(dist(flint, kiln) <= 80);
  assert.equal(p.storage.wood, 0);
  assert.equal(p.wood, 10);
  assert.ok(flint.skills.flint > 0);
  command(w, p, { op: "unassign", key: "flint" });
  assert.equal(flintAssigned(p), false);
});

test("surveyed ore markers remember only the explored deposits and prefer ready veins", () => {
  const { w, p } = setup();
  assert.deepEqual(surveyedVeins(p, w.nodes), []);
  Object.assign(p, { zone: "Willowfen", x: -655, y: -196 });
  w.t = 9;
  tick(w);
  let report = surveyedVeins(p, w.nodes);
  assert.equal(report.length, 1);
  assert.equal(report[0].next.kind, "copperOre");
  assert.equal(report[0].available, 1);
  const first = w.nodes.find(
    (v) => v.kind === "copperOre" && v.x === report[0].next.x,
  )!;
  first.ready = w.t + 90 * dayTicks;
  assert.equal(surveyedVeins(p, w.nodes)[0].available, 0);
  Object.assign(p, { x: -427, y: -90 });
  w.t = 19;
  tick(w);
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w)));
  report = surveyedVeins(loaded.players[0], loaded.nodes);
  assert.equal(report.length, 1);
  assert.equal(report[0].count, 2);
  assert.equal(report[0].available, 1);
  assert.equal(report[0].next.x, -414);
});

test("inviting Flint early preserves Fern's gate, vacancy rules and first worker role", () => {
  const w = world(7, true),
    p = w.players[0];
  p.customized = true;
  w.t = 100;
  p.arrival = 1;
  const npc = specialists.find((n) => n.kind === "flint")!;
  Object.assign(p, { zone: npc.zone, x: npc.x, y: npc.y, food: 9 });
  p.buildings.push({
    ...site("tent", -120, 58),
    uid: 1,
    placed: [{ index: 0, x: 0, y: 0, flip: false }],
  });
  command(w, p, { op: "recruit", key: "flint" });
  assert.equal(p.food, 9);
  assert.equal(p.residents.length, 0);
  p.buildings.push({
    ...site("tent", 130, -90),
    uid: 2,
    placed: [{ index: 0, x: 0, y: 0, flip: false }],
  });
  p.questHistory.bedroll = 2;
  command(w, p, { op: "recruit", key: "flint" });
  assert.equal(p.food, 3);
  assert.equal(p.workers, 0);
  Object.assign(p, { zone: p.name, x: 344, y: 180 });
  assert.ok(
    interactions(w, p).some(
      (n) => n.key === "settler" && n.label.includes("Fern"),
    ),
  );
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 0);
  p.buildings.push({
    ...site("tent", 210, 137),
    uid: 3,
    placed: [{ index: 0, x: 0, y: 0, flip: false }],
  });
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 1);
  assert.equal(p.residents.find((r) => !r.specialty)?.name, "Fern");
  assert.equal(
    p.food,
    5,
    "Fern’s first invitation awards the normal food bundle",
  );
});
