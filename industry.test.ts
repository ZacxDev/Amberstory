import test from "node:test";
import assert from "node:assert/strict";
import {
  command,
  restoreWorld,
  site,
  type Player,
  type World,
  type Site,
} from "./world.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { syncStorage } from "./storage.ts";
import { ensureResidents } from "./residents.ts";
import {
  industrySite,
  industryWork,
  workIndustry,
  tickIndustry,
  industryStatus,
  industryRecipes,
  validIndustry,
  validIndustryOutput,
} from "./industry.ts";

function fixture(kind = "furnace", level = 1) {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  const b = { ...site(kind, p.x, p.y + 40), level, uid: p.nextSite++ } as Site;
  p.buildings.push(b);
  const send = (op: string, key = "", i = 1, x = 0) =>
    command(w, p, { op, key, i, x, y: b.uid });
  return { run, w, p, b, send };
}
function runFor(w: World, p: Player, n: number) {
  for (let i = 0; i < n; i++) {
    w.t++;
    tickIndustry(w, p);
  }
}

test("each log burns for 30 seconds, a cold load waits without losing copper ore, a hot one can finish unattended", () => {
  const { run, w, p, b, send } = fixture();
  p.copperOre = 2;
  p.wood = 2;
  send("industryQueue", "copper");
  runFor(w, p, 20);
  assert.equal(p.copperOre, 2);
  assert.match(industryStatus(p, b), /fuel/);
  send("industryFuel", "wood");
  send("industryFuel", "wood");
  assert.equal(p.wood, 1);
  runFor(w, p, 600);
  assert.equal(p.copperOre, 0);
  assert.equal(b.industry!.heat, 0);
  runFor(w, p, 40);
  assert.equal(b.industry!.queue[0].elapsed, 600);
  const saved = decodeRun(encodeRun(run)).world;
  const hero = saved.players[0],
    station = hero.buildings[0];
  assert.deepEqual(station.industry, b.industry);
  command(saved, hero, { op: "industryFuel", key: "wood", y: station.uid });
  hero.zone = "Willowfen";
  runFor(saved, hero, 299);
  assert.equal(station.finished, undefined);
  runFor(saved, hero, 1);
  assert.equal(station.industry!.queue.length, 0);
  assert.equal(station.industry!.heat, 300);
  assert.equal(hero.wood, 0);
  assert.deepEqual(station.finished?.[0], { id: "copper", amount: 1 });
  assert.ok(Object.hasOwn(hero.questHistory, "firstCopper"));
  hero.zone = hero.name;
  command(saved, hero, {
    op: "collectCraft",
    key: "copper",
    y: station.uid,
    i: 0,
  });
  assert.equal(hero.copper, 1);
  assert.equal(station.workXP, 45);
});

test("level two alloy furnace smelts tin then bronze in separate batches without wasting charcoal", () => {
  const { w, p, b, send } = fixture();
  p.tinOre = 2;
  p.copper = 3;
  p.tin = 1;
  p.charcoal = 2;
  p.wood = 4;
  send("industryQueue", "tin");
  assert.equal(b.industry, undefined);
  b.level = 2;
  send("industryAuto", "charcoal", 1, 1);
  send("industryQueue", "tin");
  send("industryQueue", "bronze");
  runFor(w, p, 1200);
  assert.deepEqual(b.finished?.[0], { id: "tin", amount: 1 });
  runFor(w, p, 1800);
  assert.deepEqual(b.finished?.[1], { id: "bronze", amount: 4 });
  assert.equal(b.industry!.heat, 1800);
  assert.deepEqual(
    [p.tinOre, p.charcoal, p.copper, p.tin, p.wood],
    [0, 0, 0, 0, 4],
  );
  assert.ok(Object.hasOwn(p.questHistory, "firstBronze"));
  assert.ok(Object.hasOwn(p.questHistory, "firstTin"));
  assert.ok(validIndustryOutput(b, { id: "bronze", amount: 3 }));
  assert.ok(!validIndustryOutput(b, { id: "bronze", amount: 5 }));
});

test("kiln takes four logs per minute and recovers one load on cancellation, including after save", () => {
  const { w, p, b, send } = fixture("kiln");
  p.wood = 8;
  send("industryQueue", "charcoal", 2);
  runFor(w, p, 1250);
  assert.equal(p.wood, 0);
  assert.deepEqual(b.finished?.[0], { id: "charcoal", amount: 2 });
  assert.equal(b.industry!.queue[0].count, 1);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  const hero = saved.players[0];
  for (let i = 0; i < 2; i++)
    command(saved, hero, {
      op: "industryCancel",
      i: 0,
      key: "charcoal",
      y: b.uid,
    });
  assert.equal(hero.wood, 4);
  assert.equal(hero.buildings[0].industry!.queue.length, 0);
});

test("automatic fueling respects reserve, blocked output, pause, distance and inactivity", () => {
  const { w, p, b, send } = fixture();
  p.wood = 2;
  p.copperOre = 2;
  send("industryAuto", "wood", 1, 1);
  send("industryQueue", "copper");
  send("industryPause", "", 1, 1);
  runFor(w, p, 10);
  assert.equal(p.wood, 2);
  send("industryPause");
  b.finished = Array.from({ length: 6 }, () => ({ id: "copper", amount: 1 }));
  runFor(w, p, 10);
  assert.equal(p.wood, 2);
  b.finished[0] = null;
  send("industryReserve", "", 1);
  runFor(w, p, 605);
  assert.equal(p.wood, 1);
  assert.match(industryStatus(p, b), /reserve/);
  send("industryReserve", "", 0);
  p.zone = "Willowfen";
  runFor(w, p, 50);
  send("industryFuel", "wood");
  assert.equal(p.wood, 1);
  p.zone = p.name;
  runFor(w, p, 300);
  assert.equal(p.wood, 0);
  p.wood = 8;
  runFor(w, p, 700);
  assert.equal(p.wood, 8);
});

test("process stops after the last whole batch, maintain counts waiting supplies and yields to finite orders", () => {
  const { w, p, b, send } = fixture("kiln");
  p.wood = 9;
  send("industryProcess", "charcoal");
  runFor(w, p, 2400);
  assert.equal(p.wood, 1);
  assert.equal(b.industry!.queue.length, 0);
  p.wood = 9;
  send("industryMaintain", "charcoal", 4);
  send("industryQueue", "charcoal");
  runFor(w, p, 1210);
  assert.equal(p.wood, 5);
  assert.equal(b.industry!.queue.length, 1);
  assert.equal(industryStatus(p, b), "Stock target met");
  command(w, p, { op: "collectCraft", key: "charcoal", y: b.uid, i: 0 });
  runFor(w, p, 2);
  assert.equal(p.wood, 5);
  p.charcoal = 0;
  command(w, p, { op: "collectCraft", key: "charcoal", y: b.uid, i: 1 });
  p.charcoal = 0;
  runFor(w, p, 1);
  assert.equal(p.wood, 1);
});

test("Flint physically starts a furnace then works elsewhere, only stored fuel and stock are used", () => {
  const { w, p, b, send } = fixture();
  const kiln = { ...site("kiln", 50, 60), uid: p.nextSite++ };
  p.buildings.push(kiln, { ...site("crate", 160, 60), uid: p.nextSite++ });
  p.specialists.push("flint");
  ensureResidents(p);
  const r = p.residents.find((r) => r.specialty === "flint")!;
  p.wood = 10;
  p.copperOre = 7;
  p.storage.copperOre = 2;
  p.storage.wood = 5;
  syncStorage(p);
  send("industryQueue", "copper", 1, 1);
  send("industryAuto", "wood", 1, 1);
  send("industryReserve", "", 1);
  p.zone = "Willowfen";
  r.x = -200;
  r.y = 0;
  assert.equal(industrySite(p, r), b);
  assert.ok(!workIndustry(w, p, b, r));
  assert.equal(p.storage.wood, 5);
  r.x = b.x;
  r.y = b.y;
  w.t++;
  assert.ok(workIndustry(w, p, b, r));
  tickIndustry(w, p);
  assert.equal(industrySite(p, r), undefined);
  runFor(w, p, 599);
  assert.equal(industrySite(p, r), b);
  p.storage.wood = 1;
  assert.match(industryWork(p, b), /reserve/);
  assert.ok(!workIndustry(w, p, b, r));
  p.storage.wood = 2;
  w.t++;
  assert.ok(workIndustry(w, p, b, r));
  tickIndustry(w, p);
  runFor(w, p, 299);
  assert.deepEqual(
    [
      p.storage.copper,
      p.storage.copperOre,
      p.storage.wood,
      p.copperOre,
      p.wood,
    ],
    [1, 0, 1, 7, 10],
  );
  assert.equal(b.finished, undefined);
  assert.equal(b.workXP, 45);
  assert.equal(kiln.workXP, undefined);
});

test("shaping waits for its worker, checks heat and inputs at completion, then stores unique gear", () => {
  const { run, w, p, b, send } = fixture("haft", 2);
  p.binding = 1;
  p.copperHammerHead = 1;
  p.plank = 1;
  p.wood = 1;
  send("industryQueue", "copperHammer");
  command(w, p, { op: "craftHeld", i: 1 });
  runFor(w, p, 200);
  assert.equal(b.industry!.queue[0].elapsed, 0);
  send("industryFuel", "wood");
  runFor(w, p, 30);
  p.x = 400;
  runFor(w, p, 30);
  assert.equal(b.industry!.queue[0].elapsed, 30);
  p.x = 0;
  p.binding = 0;
  runFor(w, p, 100);
  assert.equal(b.industry!.queue[0].elapsed, 30);
  p.binding = 1;
  runFor(w, p, industryRecipes.copperHammer.ticks - 30);
  assert.deepEqual([p.binding, p.plank, p.copperHammerHead], [0, 0, 0]);
  assert.equal(b.finished?.[0]?.gear?.material, "copper");
  assert.ok(Object.hasOwn(p.questHistory, "copperGear"));
  assert.ok(Object.hasOwn(p.questHistory, "firstGear"));
  const saved = decodeRun(encodeRun(run)).world.players[0];
  assert.deepEqual(saved.buildings[0].finished, b.finished);
});

test("reject forged stations, levels, keys, counts, non-head progress and oversized fuel stores", () => {
  const { run, b, send } = fixture();
  for (const key of [
    "__proto__",
    "constructor",
    "stoneHammer",
    "tin",
    "bronze",
  ])
    send("industryQueue", key);
  send("industryQueue", "copper", 100);
  assert.equal(b.industry, undefined);
  send("industryQueue", "copper");
  send("industryQueue", "copper");
  assert.equal(b.industry!.queue[0].count, 2);
  send("industryQueue", "copper", 1, 1);
  assert.equal(b.industry!.queue[1].delegate, true);
  b.industry!.queue[1].elapsed = 20;
  assert.throws(() => decodeRun(encodeRun(run)), /metalworking/);
  b.industry!.queue[1].elapsed = 0;
  b.industry!.heat = 2401;
  assert.ok(!validIndustry(b));
  b.industry!.heat = 0;
  assert.ok(validIndustry(b));
  b.kind = "rack";
  assert.ok(!validIndustry(b));
});

test("delegated shaping saves one physical, unlocked commission and never pulls missing stock from the pack", () => {
  const { run, w, p, b, send } = fixture("leatherworks", 3);
  p.buildings.push({ ...site("crate", 190, 65), uid: p.nextSite++ });
  p.specialists.push("flint");
  ensureResidents(p);
  const worker = p.residents.find((r) => r.specialty === "flint")!;
  worker.x = b.x;
  worker.y = b.y;
  p.storage.binding = 1;
  p.storage.leather = 1;
  p.storage.charcoal = 1;
  p.bronze = 3;
  send("industryQueue", "bronzeBody", 1, 1);
  send("industryAuto", "charcoal", 1, 1);
  assert.match(industryWork(p, b), /bronze/);
  assert.equal(workIndustry(w, p, b, worker), false);
  assert.equal(p.storage.charcoal, 1);
  p.storage.bronze = 3;
  syncStorage(p);
  for (let i = 0; i < 300 && b.industry!.queue.length; i++) {
    w.t++;
    assert.ok(workIndustry(w, p, b, worker));
    tickIndustry(w, p);
  }
  assert.equal(b.industry!.queue.length, 0);
  assert.equal(p.storage.bronze, 0);
  assert.equal(p.bronze, 3);
  assert.equal(p.gearChest.length, 1);
  const gear = p.gearChest[0]!.gear!;
  assert.equal(gear.material, "bronze");
  assert.equal(gear.locked, false);
  assert.ok(p.questHistory.bronzeGear);
  const saved = decodeRun(encodeRun(run)).world.players[0];
  assert.equal(saved.gearChest[0]?.gear?.uid, gear.uid);
  assert.equal(
    Object.values(saved.bins)
      .flat()
      .filter((s) => s?.stockKey === gear.uid).length,
    1,
  );
});

test("fulfilled town targets count loads in flight, avoiding two kilns spending the same reserve", () => {
  const { w, p, b, send } = fixture("kiln");
  const other = { ...site("kiln", 60, p.y), uid: p.nextSite++ };
  p.buildings.push(other, { ...site("crate", 180, p.y), uid: p.nextSite++ });
  p.specialists.push("flint");
  ensureResidents(p);
  const worker = p.residents.find((r) => r.specialty === "flint")!;
  worker.x = b.x;
  worker.y = b.y;
  p.storage.wood = 8;
  send("industryMaintain", "charcoal", 2, 1);
  command(w, p, {
    op: "industryMaintain",
    key: "charcoal",
    i: 2,
    x: 1,
    y: other.uid,
  });
  w.t++;
  assert.ok(workIndustry(w, p, b, worker));
  tickIndustry(w, p);
  assert.equal(industryWork(p, other), "Stock target met");
  assert.equal(industrySite(p, worker), undefined);
  runFor(w, p, 1199);
  assert.equal(p.storage.wood, 4);
  assert.equal(p.storage.charcoal, 2);
  assert.equal(industrySite(p, worker), undefined);
});

test("Flint tops up a loaded furnace before a nearer order, then resumes shaping", () => {
  const { w, p, b, send } = fixture();
  const haft = { ...site("haft", 140, 60), level: 2, uid: p.nextSite++ };
  p.buildings.push(haft, { ...site("crate", 250, 70), uid: p.nextSite++ });
  p.specialists.push("flint");
  ensureResidents(p);
  const flint = p.residents.find((r) => r.specialty === "flint")!;
  Object.assign(p.storage, {
    wood: 5,
    copperOre: 2,
    plank: 1,
    binding: 1,
    copperAxeHead: 1,
  });
  syncStorage(p);
  send("industryQueue", "copper", 1, 1);
  assert.equal(b.industry?.autoFuel, true);
  Object.assign(flint, { x: b.x, y: b.y });
  assert.ok(workIndustry(w, p, b, flint));
  tickIndustry(w, p);
  runFor(w, p, 599);
  Object.assign(p, { x: haft.x, y: haft.y });
  Object.assign(flint, { x: haft.x, y: haft.y });
  command(w, p, { op: "industryQueue", key: "copperAxe", x: 1, y: haft.uid });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(industrySite(p, flint), b);
  Object.assign(flint, { x: b.x, y: b.y });
  assert.ok(workIndustry(w, p, b, flint));
  assert.equal(industrySite(p, flint), haft);
});
