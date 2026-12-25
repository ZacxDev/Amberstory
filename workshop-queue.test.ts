import assert from "node:assert/strict";
import test from "node:test";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { stationSite } from "./stations.ts";
import { command, tick } from "./world.ts";
import { syncStorage } from "./storage.ts";
import { industryStatus, queueCapacity } from "./industry.ts";

function fixture(
  scenario:
    | "batch-handoff"
    | "cart"
    | "forge"
    | "weaving"
    | "smelting" = "batch-handoff",
) {
  const run = preset(scenario),
    w = run.world,
    p = w.players[0],
    b =
      scenario === "smelting"
        ? p.buildings.find((b) => b.kind === "furnace")!
        : (stationSite(p) ??
          p.buildings.find(
            (b) => b.kind === "weaver" || b.kind === "wagonshop",
          )!);
  const send = (op: string, key = "", i = 1, x = 0) =>
    command(w, p, { op, key, i, x, y: b.uid });
  const make = (key: string, count = 1) => send("industryQueue", key, count);
  const step = (n: number) => {
    while (n-- > 0) tick(w);
  };
  const queue = () => b.industry!.queue;
  return { run, w, p, b, send, make, step, queue };
}

test("Consecutive makes merge without resetting progress, later rows preserve order and continue automatically", () => {
  const { run, p, b, send, make, step, queue } = fixture();
  make("binding");
  step(20);
  make("binding", 2);
  make("plank");
  make("binding");
  assert.deepEqual(
    queue().map((o) => [o.key, o.count, o.elapsed]),
    [
      ["binding", 3, 20],
      ["plank", 1, 0],
      ["binding", 1, 0],
    ],
  );
  send("industryAdjust", "binding", 0, 2);
  send("industryMove", "binding", 0, 1);
  assert.equal(queue()[1].elapsed, 20);
  decodeRun(encodeRun(run));
  send("industryPause", "", 0, 1);
  step(30);
  assert.equal(queue()[0].elapsed, 0);
  send("industryPause", "", 0, 0);
  const hp = p.toolCondition.axe!.hp;
  step(105);
  assert.equal(p.toolCondition.axe!.hp, hp - 1);
  assert.equal(b.finished![0]!.id, "plank");
  assert.equal(queue()[0].elapsed, 45);
  send("industryCancel", "binding", 1);
  step(150);
  step(10);
  assert.equal(queue().length, 0);
  assert.deepEqual(
    b.finished!.filter(Boolean).map((s) => s!.id),
    ["plank", "binding", "binding"],
  );
  assert.equal(b.workXP, 12);
  decodeRun(encodeRun(run));
});

test("Missing inputs wait without payment, the same queue allows explicit handoff and orders are capped at 99", () => {
  const { p, b, make, step, queue, send } = fixture();
  p.fiber = p.storage.fiber = 0;
  syncStorage(p);
  make("binding", 99);
  make("binding", 1);
  make("plank", 100);
  assert.equal(queue().length, 1);
  assert.equal(queue()[0].count, 99);
  assert.equal(queueCapacity(p, b, "binding"), 0);
  step(10);
  assert.match(industryStatus(p, b), /fiber/);
  assert.equal(queue()[0].elapsed, 0);
  p.storage.fiber = 10;
  syncStorage(p);
  send("industryAdjust", "binding", 0, 2);
  step(19);
  assert.equal(queue()[0].elapsed, 19);
  assert.equal(p.storage.fiber, 10);
  send("industryDelegate", "binding", 0, 1);
  p.x -= 190;
  step(1);
  assert.equal(queue()[0].delegate, true);
  step(440);
  assert.equal(queue().length, 0);
  assert.equal(p.storage.binding, 2);
  assert.equal(p.storage.fiber, 6);
});

test("Wheel orders stop at two and one manual cart consumes exactly those tray wheels", () => {
  const { run, b, make, step, queue, p } = fixture("cart");
  make("wheel");
  make("wheel");
  make("wheel");
  make("handcart");
  make("handcart");
  assert.deepEqual(
    queue().map((o) => o.count),
    [2, 1],
  );
  step(170);
  assert.equal(b.finished!.filter(Boolean).length, 2);
  step(125);
  assert.equal(queue().length, 0);
  assert.deepEqual(
    b.finished!.filter(Boolean).map((s) => s!.id),
    ["handcart"],
  );
  assert.equal(queueCapacity(p, b, "handcart"), 0);
  decodeRun(encodeRun(run));
});

test("Forge gear, arrows and baskets keep their physical outputs and existing recipe rules", () => {
  for (const [scenario, key] of [
    ["forge", "beret"],
    ["batch-handoff", "arrow"],
    ["weaving", "basket"],
  ] as const) {
    const { b, p, run, make, step, queue } = fixture(scenario);
    if (key === "arrow") {p.questHistory.rescue=4; Object.assign(p,{arrowShaft:1,arrowPoint:1,fletching:1,treeResin:1});}
    make(key);
    if (key==="basket") {
      step(100);
      assert.equal(queue()[0].elapsed,0);
      command(run.world,p,{op:"industryWeave",key,y:b.uid});
    }
    step(100);
    assert.equal(queue().length, 0, key);
    assert.equal(b.finished![0]?.id, key);
    assert.equal(b.finished![0]?.amount, key === "arrow" ? 10 : 1);
    if (key === "beret") assert.ok(b.finished![0]!.gear?.uid);
    decodeRun(encodeRun(run));
  }
});

test("A loaded furnace stays first, can be extended, and refunds just one loaded batch", () => {
  const { b, p, make, send, queue, step } = fixture("smelting");
  const before = p.copperOre + p.storage.copperOre;
  make("copper");
  send("industryFuel", "charcoal");
  step(22);
  make("copper");
  assert.equal(queue()[0].elapsed, 22);
  b.level = 2;
  make("tin");
  send("industryMove", "tin", 1, 0);
  assert.equal(queue()[0].key, "copper");
  send("industryCancel", "copper", 0);
  assert.equal(p.copperOre + p.storage.copperOre, before);
});
