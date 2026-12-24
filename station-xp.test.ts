import test from "node:test";
import assert from "node:assert/strict";
import {
  command,
  tick,
  world,
  site,
  restoreWorld,
  type World,
} from "./world.ts";
import {
  stationProgress,
  stationTicks,
  stationStep,
  stationAward,
} from "./station-xp.ts";
import { encodeRun, decodeRun, preset } from "./playtest.ts";
import { collect } from "./exchange-fixture.ts";
import { stationSite } from "./stations.ts";
import { compatibleGem, gems } from "./gear.ts";
import { tickIndustry } from "./industry.ts";
import { artisanWork } from "./construction.ts";
import { tanTicks, tendRack } from "./tanning.ts";

function step(w: World, count: number) {
  for (let i = 0; i < count; i++) tick(w);
}

test("station XP costs rise independently of construction tier and speed stays bounded", () => {
  const b = site("forge", 0, 0);
  b.level = 3;
  assert.deepEqual(stationProgress(b), {
    level: 1,
    current: 0,
    required: 100,
    percent: 0,
    bonus: 0,
  });
  assert.equal(stationAward(0), 1);
  assert.equal(stationAward(900), 45);
  b.workXP = 100;
  assert.deepEqual(stationProgress(b), {
    level: 2,
    current: 0,
    required: 125,
    percent: 0,
    bonus: 0.025,
  });
  b.workXP = 225;
  assert.equal(stationProgress(b).level, 3);
  assert.equal(stationProgress(b).required, 150);
  b.workXP = 1000000;
  assert.ok(stationProgress(b).bonus < 0.25);
  assert.equal(b.level, 3);
});

test("integer progress reaches the advertised time for short and long recipes", () => {
  const b = site("bench", 0, 0);
  for (const xp of [0, 99, 100, 225, 375, 5000, 1000000]) {
    b.workXP = xp;
    for (const ticks of [40, 80, 100, 120, 900, 1200, 1800]) {
      let work = 0;
      for (let i = 0; i < stationTicks(b, ticks) - 1; i++)
        work += stationStep(b, work);
      assert.ok(Number.isInteger(work) && work < ticks);
      assert.ok(work + stationStep(b, work) >= ticks);
    }
  }
});

test("only the active bench earns XP on completion, once across cancel, reload and pickup", () => {
  const run = preset("splitting"),
    w = run.world,
    p = w.players[0];
  const b = stationSite(p)!;
  b.workXP = 100;
  const spare = { ...site("bench", b.x + 22, b.y + 20), uid: p.nextSite++ };
  p.buildings.unshift(spare);
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  step(w, 20);
  command(w, p, { op: "cancelCraft" });
  assert.equal(b.workXP, 100);
  const wood = p.storage.wood + p.wood;
  const hp = p.toolCondition.axe!.hp;
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  step(w, stationTicks(b, 80) - 1);
  assert.equal(b.workXP, 100);
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0],
    bench = stationSite(q)!;
  command(copy, q, { op: "craftHeld", i: 1 });
  tick(copy);
  assert.equal(bench.workXP, 104);
  assert.equal(q.toolCondition.axe!.hp, hp - 1);
  assert.equal(q.storage.wood + q.wood, wood - 4);
  collect(copy, "plank");
  assert.equal(q.plank, 2);
  assert.equal(bench.workXP, 104);
  assert.equal(q.buildings[0].workXP, undefined);
  const restored = restoreWorld(JSON.parse(JSON.stringify(copy)));
  assert.equal(stationSite(restored.players[0])!.workXP, 104);
});

test("resident batches improve only the workshop doing the work", () => {
  const w = world(),
    p = w.players[0];
  const b = site("bench", 0, 0),
    saw = site("bench", 140, 0);
  saw.bronzeSaw = true;
  saw.workXP = 225;
  p.buildings.push(b, saw);
  p.storage.wood = 4;
  for (let i = 0; i < stationTicks(saw, 100) - 1; i++)
    artisanWork(w, p, saw, "plank");
  assert.equal(p.storage.plank, 0);
  artisanWork(w, p, saw, "plank");
  assert.equal(saw.workXP, 230);
  assert.equal(b.workXP, undefined);
  assert.equal(p.storage.plank, 4);
  assert.equal(p.storage.wood, 0);
});

test("the rack levels at the deadline even if nobody picks up the finished hide", () => {
  const w = world(),
    p = w.players[0],
    rack = site("rack", p.x, p.y);
  rack.workXP = 100;
  p.buildings.push(rack);
  p.storage.hide = 1;
  tendRack(w, p, p);
  assert.equal(rack.batch?.ready, w.t + stationTicks(rack, tanTicks));
  step(w, stationTicks(rack, tanTicks) - 1);
  assert.equal(rack.workXP, 100);
  tick(w);
  assert.equal(rack.workXP, 115);
  step(w, 30);
  assert.equal(rack.workXP, 115);
  command(w, p, { op: "go", key: "rack", x: p.x, y: p.y });
  command(w, p, { op: "tan", key: "collect", i: p.activeRack });
  assert.equal(p.leather, 1);
  assert.equal(rack.workXP, 115);
});

test("a hot kiln keeps individual XP through cancellation and never credits a refund", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  const b = { ...site("kiln", p.x, p.y + 40), uid: p.nextSite++, workXP: 100 };
  p.buildings.push(b);
  p.wood = 8;
  const queue = () =>
    command(w, p, { op: "industryQueue", key: "charcoal", i: 1, y: b.uid });
    command(w, p, { op: "craftHeld", i: 1 });
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) {
      w.t++;
      tickIndustry(w, p);
    }
  };
  queue();
  advance(30);
  command(w, p, { op: "industryCancel", key: "charcoal", i: 0, y: b.uid });
  assert.equal(b.workXP, 100);
  assert.equal(p.wood, 8);
  queue();
  advance(stationTicks(b, 1200) - 1);
  assert.equal(b.workXP, 100);
  advance(1);
  assert.equal(b.workXP, 160);
  assert.equal(p.wood, 4);
  collect(w, "charcoal");
  assert.equal(b.workXP, 160);
  assert.equal(p.charcoal, 2);
});

test("failed services are free, setting a gem credits the selected jeweler", () => {
  const w = preset("jeweler").world,
    p = w.players[0],
    j = stationSite(p)!;
  const gear = p.bag[0]!.gear!,
    x = gems.findIndex((k) => compatibleGem(gear, k));
  const op = { op: "socketGear", i: 0, key: gear.uid, x };
  j.level = 1;
  command(w, p, op);
  assert.equal(j.workXP, undefined);
  j.level = 2;
  command(w,p,{op:"putWork",key:gear.uid,i:0,x:j.uid});
  command(w,p,{...op,i:-2});
  assert.equal(j.workXP, 1);
});
