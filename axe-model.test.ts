import assert from "node:assert/strict";
import test from "node:test";
import { command, tick, type World } from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { capacity } from "./inventory.ts";
import { maxUses, validCondition, wearTool } from "./tools.ts";
import { flintAxe } from "./axe-model.ts";

function step(w: World, n: number) {
  while (n-- > 0) tick(w);
}
test("components occupy inventory, batch work pauses explicitly and survives checkpoints", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  p.flintStone = 2;
  command(w, p, { op: "makeComponent", key: "flake", i: 2 });
  step(w, 40);
  assert.deepEqual([p.flintStone, p.flake, p.craft?.batches], [1, 1, 1]);
  command(w, p, { op: "pauseCraft" });
  const next = decodeRun(encodeRun(run)).world,
    q = next.players[0];
  step(next, 20);
  assert.equal(q.craft?.elapsed, 0);
  command(next, q, { op: "pauseCraft" });
  step(next, 40);
  assert.deepEqual([q.flintStone, q.flake, q.craft], [0, 2, null]);
  command(next, q, { op: "makeComponent", key: "axeHead" });
  step(next, 60);
  assert.deepEqual([q.flake, q.axeHead], [1, 1]);
  q.driedSinew = 1;
  command(next, q, { op: "makeComponent", key: "sinewCord" });
  step(next, 60);
  assert.deepEqual([q.driedSinew, q.sinewCord], [0, 1]);
  q.wood = 1;
  command(next, q, { op: "assembleAxe", key: "sinewCord" });
  step(next, 60);
  assert.deepEqual(
    q.bag.find((s) => s?.id === "axe")?.tool,
    flintAxe("sinewCord"),
  );
  assert.deepEqual([q.wood, q.axeHead, q.sinewCord, q.flake], [0, 0, 0, 1]);
});

test("broken joints stop use, repairs retain wear, salvaged parts survive and restore exactly once", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  p.equipped.axe = "axe";
  const state = (p.toolCondition.axe = flintAxe("plantCord"));
  for (let i = 0; i < 100; i++) wearTool(w, p, "axe");
  assert.deepEqual(
    [state.hp, state.parts.handle.hp, state.parts.head.hp],
    [0, 100, 60],
  );
  p.sinewCord = 1;
  command(w, p, { op: "axeService", key: "sinewCord" });
  step(w, 40);
  assert.equal(state.hp, 60);
  assert.equal(maxUses("axe", state), 130);
  command(w, p, { op: "axeService", key: "disassemble" });
  assert.equal(p.equipped.axe, undefined);
  assert.equal(p.sinewCord, 0);
  assert.equal(p.recoveredAxe?.head?.hp, 60);
  const restored = decodeRun(encodeRun(run)).world,
    q = restored.players[0];
  q.plantCord = 1;
  command(restored, q, { op: "assembleAxe", key: "plantCord" });
  step(restored, 60);
  const i = q.bag.findIndex((s) => s?.id === "axe"),
    tool = q.bag[i]!.tool!;
  assert.equal(q.recoveredAxe, undefined);
  assert.equal(tool.hp, 60);
  q.axeHead = 1;
  command(restored, q, { op: "axeService", key: "axeHead", i });
  step(restored, 40);
  assert.equal(tool.hp, 100);
  assert.equal(tool.parts!.handle.hp, 100);
  assert.equal(q.axeHead, 0);
  assert.ok(validCondition("axe", tool));
  assert.ok(!validCondition("axe", tool, true));
  tool.hp = 101;
  assert.throws(() => decodeRun(encodeRun({ ...run, world: restored })));
});

test("full packs block dismantling, and only usable parts return to stacks", () => {
  const w = preset("fresh").world,
    p = w.players[0];
  p.equipped.axe = "axe";
  p.toolCondition.axe = flintAxe("plantCord");
  p.stone = 20 * (capacity(p) - 1);
  command(w, p, { op: "axeService", key: "disassemble" });
  assert.equal(p.equipped.axe, "axe");
  p.stone -= 20;
  command(w, p, { op: "axeService", key: "disassemble" });
  assert.deepEqual([p.wood, p.axeHead, p.plantCord], [1, 1, 0]);
  assert.equal(p.equipped.axe, undefined);
});

test("cord strength changes plank speed, retaining fractional work across a checkpoint", () => {
  for (const [cord, ticks] of [
    ["plantCord", 80],
    ["sinewCord", 73],
    ["binding", 70],
  ] as const) {
    const run = preset("splitting"),
      w = run.world,
      p = w.players[0];
    p.toolCondition.axe = flintAxe(cord);
    command(w, p, { op: "saw" });
    step(w, 11);
    const saved = decodeRun(encodeRun(run)).world,
      q = saved.players[0];
    step(saved, ticks - 12);
    assert.ok(q.craft);
    tick(saved);
    assert.equal(q.craft, null);
    assert.equal(q.toolCondition.axe!.parts?.head.hp, 159);
  }
});

test("holding continues a batch, release and checkpoint reload preserve partial work", () => {
  const run = preset("fresh"), w = run.world, p = w.players[0];
  p.flintStone = 3;
  command(w,p,{op:"makeComponent",key:"flake",i:3});
  step(w,53);
  command(w,p,{op:"releaseComponent",key:"flake"});
  step(w,60);
  assert.deepEqual([p.flake,p.flintStone,p.craft?.elapsed,p.craft?.batches],[1,2,13,2]);
  command(w,p,{op:"holdComponent",key:"flake"});
  step(w,10);
  const saved = decodeRun(encodeRun(run)).world, q=saved.players[0];
  step(saved,60);
  assert.equal(q.craft?.elapsed,23);
  command(saved,q,{op:"holdComponent",key:"flake"});
  step(saved,57);
  assert.deepEqual([q.flake,q.flintStone,q.craft],[3,0,null]);
});
