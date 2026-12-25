import test from "node:test";
import assert from "node:assert/strict";
import { flintAxe, wearCondition } from "./axe-model.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { setPresence } from "./multiplayer.ts";
import { founderId } from "./character-control.ts";
import { ensureResidents } from "./residents.ts";
import { command, tick, type World } from "./world.ts";
import { axeServiceLock, tickService, validCondition } from "./tools.ts";

function advance(w: World, n: number) {
  while (n-- > 0) tick(w);
}

const fit = { op: "serviceTool", key: "axe:sinewCord" };

test("a repair needs forty held ticks and only spends on completion across saves and disconnects", () => {
  const run = preset("worn-binding"),
    w = run.world,
    p = w.players[0];
  command(w, p, fit);
  advance(w, 10);
  command(w, p, { op: "stopService" });
  advance(w, 10);
  assert.equal(p.toolCondition.axe?.service?.elapsed, 10);
  command(w, p, fit);
  advance(w, 10);
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0],
    axe = q.toolCondition.axe!;
  advance(copy, 50);
  assert.equal(axe.service?.elapsed, 20);
  command(copy, q, fit);
  advance(copy, 10);
  setPresence(copy, new Set());
  setPresence(copy, new Set([q.id]));
  advance(copy, 30);
  assert.equal(axe.service?.elapsed, 30);
  command(copy, q, fit);
  advance(copy, 9);
  assert.equal(q.sinewCord, 1);
  assert.equal(axe.hp, 0);
  tick(copy);
  assert.equal(q.sinewCord, 0);
  assert.equal(axe.hp, 60);
  assert.equal(axe.service, undefined);
  assert.equal(q.plantCord, 0);
  assert.equal(q.recoveredAxe, undefined);
});

test("moving a bag tool or losing its last replacement cancels the hold without transferring progress", () => {
  const w = preset("fresh").world,
    p = w.players[0];
  const a = flintAxe("plantCord"),
    b = flintAxe("plantCord");
  wearCondition(a);
  wearCondition(b);
  p.bag = [
    { id: "axe", tool: a, amount: 1 },
    { id: "axe", tool: b, amount: 1 },
  ];
  p.axeHead = 1;
  const replace = { op: "serviceTool", key: "axe:axeHead", i: 0 };
  command(w, p, replace);
  advance(w, 12);
  [p.bag[0], p.bag[1]] = [p.bag[1], p.bag[0]];
  advance(w, 40);
  assert.equal(b.service, undefined);
  assert.equal(a.service?.elapsed, 12);
  command(w, p, { ...replace, i: 1 });
  advance(w, 27);
  p.axeHead = 0;
  tick(w);
  p.axeHead = 1;
  advance(w, 10);
  assert.equal(a.service?.elapsed, 39);
  assert.equal(p.axeHead, 1);
  command(w, p, { ...replace, i: 1 });
  tick(w);
  assert.equal(a.parts.head.hp, 160);
  assert.equal(p.recoveredAxe?.head?.hp, 159);
  assert.equal(p.axeHead, 0);
  p.axeHead = 1;
  assert.match(axeServiceLock(p, "axeHead", 0), /recovered head/);
  p.wood = 1;
  command(w, p, { op: "serviceTool", key: "axe:wood", i: 1 });
  advance(w, 40);
  assert.equal(p.recoveredAxe?.handle?.hp, 199);
  assert.equal(p.recoveredAxe?.head?.hp, 159);
  assert.equal(a.hp, 99);
});

test("nearby aid follows the specific resident slot and never dismantles or repairs remotely", () => {
  const w = preset("fresh").world,
    p = w.players[0];
  p.workers = 1;
  ensureResidents(p);
  const r = p.residents[0];
  const state = flintAxe("plantCord");
  wearCondition(state);
  r.kit.tool = { id: "axe", amount: 1, tool: state };
  p.sinewCord = 1;
  const start = {
    op: "serviceTool",
    key: "axe:sinewCord:resident:tool",
    i: r.id,
  };
  const work = (n: number) => {
    while (n--) {
      w.t++;
      tickService(w, p);
    }
  };
  r.x = p.x;
  r.y = p.y;
  command(w, p, { ...start, key: "axe:disassemble:resident:tool" });
  assert.ok(r.kit.tool);
  command(w, p, start);
  work(15);
  r.x += 500;
  work(40);
  assert.equal(state.service?.elapsed, 15);
  assert.match(axeServiceLock(p, "sinewCord", r.id, "axe", "tool"), /closer/);
  r.x = p.x;
  work(40);
  assert.equal(p.sinewCord, 1);
  command(w, p, start);
  work(25);
  assert.equal(state.parts.cord.id, "sinewCord");
  assert.equal(p.sinewCord, 0);
  assert.equal(state.parts.handle.hp, 199);
});

test("invalid saved component progress is rejected", () => {
  const run = preset("worn-binding");
  const state = run.world.players[0].toolCondition.axe!;
  for (const job of [
    { key: "hammerHead", elapsed: 1 },
    { key: "wood", elapsed: -1 },
    { key: "sinewCord", elapsed: 40 },
  ]) {
    state.service = job;
    assert.equal(validCondition("axe", state), false);
    assert.throws(() => decodeRun(encodeRun(run)));
  }
});

test("a character switch carries paused progress with the founder's equipment", () => {
  const run = preset("worn-binding");
  const w = run.world,
    p = w.players[0];
  p.workers = 1;
  ensureResidents(p);
  const r = p.residents[0];
  command(w, p, fit);
  advance(w, 16);
  command(w, p, { op: "switchCharacter", i: r.id });
  assert.equal(p.controlledCharacterId, r.id);
  const saved = decodeRun(encodeRun(run)).world;
  const q = saved.players[0];
  command(saved, q, { op: "switchCharacter", i: founderId });
  advance(saved, 60);
  assert.equal(q.toolCondition.axe?.service?.elapsed, 16);
  command(saved, q, fit);
  advance(saved, 24);
  assert.equal(q.toolCondition.axe?.hp, 60);
  assert.equal(q.sinewCord, 0);
});
