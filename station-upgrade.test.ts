import test from "node:test";
import assert from "node:assert/strict";
import { command, site, type Site, type World } from "./world.ts";
import {
  constructionWork,
  duration,
  hammerTicks,
  stages,
} from "./construction.ts";
import { stationAddress } from "./exchanges.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { testBuilder, withTools } from "./tool-fixture.ts";
import { isWorks } from "./works.ts";

function send(w: World, b: Site, op: string) {
  const p = w.players[0],
    j = p.projects.find((j) => j.upgrade === b.uid);
  const c = {
    op,
    key: b.kind + "-" + b.level,
    i: stationAddress(p, b),
    x: j?.uid ?? 0,
    y: j?.stage ?? 0,
  };
  command(w, p, c);
  return c;
}

test("tier work resumes old bench projects, uses only carried supplies, and preserves station identity", () => {
  const run = preset("splitting"),
    w = run.world,
    p = w.players[0];
  const b = p.buildings.find((b) => b.kind === "bench")!;
  p.wood = 3;
  p.stone = 0;
  b.bronzeSaw = true;
  b.workXP = 81;
  const stock = p.storage.wood,
    uid = b.uid;
  command(w, p, { op: "upgrade", i: p.buildings.indexOf(b) });
  send(w, b, "tierDeliver");
  assert.deepEqual(p.projects[0].paid, { wood: 3 });
  assert.equal(p.storage.wood, stock);
  const loaded = decodeRun(encodeRun(run)).world,
    q = loaded.players[0],
    bench = q.buildings.find((a) => a.uid === uid)!;
  q.wood = 5;
  q.stone = 4;
  send(loaded, bench, "tierStart");
  assert.equal(q.projects.length, 1);
  send(loaded, bench, "tierDeliver");
  assert.equal(q.wood + q.stone, 0);
  const hammer = q.toolCondition.hammer!;
  const hp = hammer.hp;
  hammer.hp = 0;
  send(loaded, bench, "tierHammer");
  assert.equal(q.projects[0].progress, 0);
  hammer.hp = hp;
  const strike = send(loaded, bench, "tierHammer");
  command(loaded, q, strike);
  assert.equal(hammer.hp, hp - 1);
  for (let i = 0; i < 12 && q.projects.length; i++) {
    loaded.t += hammerTicks;
    command(loaded, q, strike);
  }
  assert.equal(q.projects.length, 0);
  assert.equal(bench.uid, uid);
  assert.equal(bench.level, 2);
  assert.equal(bench.bronzeSaw, true);
  assert.equal(bench.workXP, 81);
  command(loaded, q, strike);
  assert.equal(q.projects.length, 0);
});

test("indoor forge only operates on the matching building, refunds one current stage and ignores stale commands", () => {
  const run = preset("forge"),
    w = run.world,
    p = w.players[0];
  const forge = p.buildings.find((b) => b.kind === "forge")!;
  const originalLevel = forge.level;
  const other = { ...site("forge", p.x, p.y), uid: p.nextSite++ };
  p.buildings.push(other);
  send(w, other, "tierStart");
  send(
    w,
    p.buildings.find((b) => b.kind === "bench")!,
    "tierStart",
  );
  assert.equal(p.projects.length, 0);
  send(w, forge, "tierStart");
  const j = p.projects[0];
  assert.equal(j.upgrade, forge.uid);
  const cost = stages("forge")[0].cost;
  withTools(p, ["hammer"]);
  Object.assign(p, cost);
  const stale = send(w, forge, "tierDeliver");
  j.progress = duration(j) - 1;
  send(w, forge, "tierHammer");
  assert.equal(j.stage, 1);
  p.wood = 2;
  command(w, p, stale);
  assert.equal(p.wood, 2);
  send(w, forge, "tierDeliver");
  const before = p.storage.wood + p.pending.wood;
  const stone = p.storage.stone + p.pending.stone;
  p.roomId = other.uid;
  send(w, forge, "tierCancel");
  assert.equal(p.projects.length, 1);
  p.roomId = forge.uid!;
  const cancel = send(w, forge, "tierCancel");
  command(w, p, cancel);
  assert.equal(p.projects.length, 0);
  assert.equal(p.storage.wood + p.pending.wood, before + 2);
  assert.equal(p.storage.stone + p.pending.stone, stone);
  assert.equal(forge.level, originalLevel);
});

test("local upgrades validate position, tier limit, and the same costs as builder work", () => {
  for (const kind of ["haft", "leatherworks", "furnace", "jeweler"] as const) {
    const w = preset("fresh").world,
      p = w.players[0];
    const b = { ...site(kind, p.x + 200, p.y), uid: p.nextSite++ };
    p.buildings.push(b);
    send(w, b, "tierStart");
    assert.equal(p.projects.length, 0);
    p.x = b.x;
    send(w, b, "tierStart");
    const j = p.projects[0];
    assert.equal(j.upgrade, b.uid);
    const cost = stages(kind, isWorks(kind) ? 1 : 0)[0].cost;
    Object.assign(p.storage, cost);
    const worker = testBuilder(p, b);
    constructionWork(w, p, worker, j);
    assert.deepEqual(j.paid, cost);
    assert.ok(j.progress > 0);
    j.progress = duration(j) - 1;
    constructionWork(w, p, worker, j);
    assert.equal(b.level, 2);
    b.level = kind === "furnace" ? 2 : 3;
    send(w, b, "tierStart");
    assert.equal(p.projects.length, 0);
  }
});
