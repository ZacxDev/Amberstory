import { collect } from "./exchange-fixture.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { command, tick, restoreWorld, world } from "./world.ts";
import { craftSite } from "./craft-site.ts";
import { handYield } from "./tools.ts";
import { maxStack } from "./inventory.ts";
import { drain } from "./feedback.ts";
import { objective, questTargets } from "./journal.ts";
import { grantKit } from "./armory.ts";
import { kitUnlocked } from "./unlocks.ts";
import { stages } from "./construction.ts";

test("depleted first day progresses from assignment to a real weaving station and regular expeditions", () => {
  const run = preset("depleted"),
    w = run.world,
    p = w.players[0];
  const goal = () => objective(p, w.t, w.drops);
  assert.equal(goal().hint, "assign-job");
  command(w, p, { op: "job", key: "food" });
  assert.equal(goal().plan, "weaver");
  assert.deepEqual(stages("weaver")[0].cost, { wood: 4, fiber: 2 });
  command(w, p, { op: "build", key: "weaver", x: 210, y: 8 });
  const j = p.projects[0];
  assert.ok(j);
  p.x = 210;
  p.y = 18;
  for (let i = 0; i < 120 && p.projects.length; i++) {
    command(w, p, { op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
    tick(w);
  }
  assert.ok("weaver" in p.questHistory);
  assert.equal(goal().title, "Gather basket materials");
  for (const k of ["reed", "reed", "reed", "fern", "fern"] as const) {
    const node = [...questTargets(w, p, goal().gather).keys()].find(
      (n) => n.kind === k,
    )!;
    assert.ok(node);
    assert.equal(handYield(k), k);
    command(w, p, { op: "go", key: k, x: node.x, y: node.y });
    for (let i = 0; i < 240 && (p.target || p.harvest >= 0); i++) tick(w);
  }
  assert.deepEqual([p.reed, p.fern], [3, 2]);
  assert.equal(goal().hint, "weaver");
  command(w, p, { op: "craftBasket" });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(p.craft, null);
  command(w, p, { op: "go", key: "weaver", x: j.x, y: j.y });
  for (let i = 0; i < 160 && p.target; i++) tick(w);
  assert.equal(p.interaction, "weaver");
  command(w, p, { op: "craftBasket" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 85; i++) tick(w);
  assert.equal(goal().title, "Collect your basket");
  assert.equal(p.basket, 0);
  collect(w, "basket");
  assert.equal(goal().hint, "assign-basket");
  assert.equal(kitUnlocked(p, "basket"), false);
  const fern = p.residents[0];
  p.x = fern.x;
  p.y = fern.y;
  command(w, p, {
    op: "givePersonal",
    i: p.bag.findIndex((s) => s?.id === "basket"),
    x: -1,
    y: fern.id,
    key: "basket",
  });
  const kit = p.residents[0].kit.tool;
  assert.equal(kit?.id, "basket");
  assert.equal(p.basket, 0);
  const xp = p.xp;
  command(w, p, { op: "giveBasket", i: 0 });
  assert.equal(p.xp, xp);
  assert.equal(p.residents[0].kit.tool, kit);
  assert.equal(kitUnlocked(p, "basket"), true);
  assert.ok(p.storage.food > 5);
  assert.equal(goal().hint, "Outskirts");
});

test("weaving pauses outside station reach and restarts from a checkpoint without paying twice", () => {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0];
  assert.equal(maxStack("basket"), 1);
  command(w, p, { op: "craftBasket" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 30; i++) tick(w);
  p.x = 330;
  for (let i = 0; i < 90; i++) tick(w);
  assert.equal(p.craft?.elapsed, 30);
  assert.equal(p.basket, 0);
  assert.deepEqual([p.reed, p.fern], [3, 2]);
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0];
  q.x = 0;
  for (let i = 0; i < 20; i++) tick(copy);
  assert.equal(q.craft?.elapsed,30);
  command(copy, q, { op: "holdComponent", key:"basket" });
  for (let i = 0; i < 52; i++) tick(copy);
  assert.equal(q.basket, 0);
  collect(copy, "basket");
  assert.equal(q.basket, 1);
  assert.equal(q.buildings.find(b => b.kind === "weaver")?.workXP, 4);
  assert.equal(q.reed + q.fern, 0);
  const events = drain(copy).filter((e) => e.type === "craft" && e.weaving);
  assert.ok(events.length > 1);
  assert.equal(events.filter((e) => e.type === "craft" && e.final).length, 1);
  command(copy, q, { op: "craftBasket" });
  command(copy, q, { op: "craftHeld", i: 1 });
  assert.equal(q.craft, null);
});

test("a paused craft remembers the selected loom across movement and checkpoint restore", () => {
  const run = preset("weaving"),
    p = run.world.players[0];
  const first = p.buildings.find((b) => b.kind === "weaver")!;
  const other = { ...first, uid: p.nextSite++, x: 260 };
  p.buildings.push(other);
  command(run.world, p, { op: "craftBasket" });
  command(run.world, p, { op: "craftHeld", i: 1 });
  p.x = 140;
  tick(run.world);
  const copy = decodeRun(encodeRun(run)).world.players[0];
  assert.ok(copy.craft?.paused);
  assert.equal(
    craftSite(copy, copy.craft.id, copy.craft.station)?.uid,
    first.uid,
  );
  // A checkpoint from before station IDs still gets the nearest valid site.
  delete copy.craft.station;
  assert.equal(
    craftSite(copy, copy.craft.id, copy.craft.station)?.uid,
    other.uid,
  );
});

test("prior worlds keep the awarded basket and gain the new plants and pack counters", () => {
  const w = preset("forage").world,
    p = w.players[0];
  p.residents[0].job = "food";
  p.questHistory.forage = 5;
  const basket = grantKit(p, "basket");
  const old = JSON.parse(JSON.stringify(w));
  old.nodes = old.nodes.slice(0, w.nodes.findIndex(n => n.kind === "reed"));
  const previous = old.nodes.length;
  for (const q of old.players)
    for (const k of ["reed", "fern", "basket"]) {
      delete q[k];
      delete q.storage[k];
      delete q.pending[k];
    }
  const saved = restoreWorld(old),
    h = saved.players[0];
  assert.equal(saved.nodes.length, world().nodes.length);
  assert.equal(saved.nodes[previous].kind, "reed");
  assert.equal(h.basket + h.reed + h.fern, 0);
  assert.equal(h.residents[0].kit.tool?.id, basket.id);
  assert.equal(h.questHistory.basketGift, -1);
  assert.equal(objective(h, saved.t).hint, "Outskirts");
});
