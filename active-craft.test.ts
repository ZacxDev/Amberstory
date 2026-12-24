import { setPresence } from "./multiplayer.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { command, tick, type World } from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { stationSite } from "./stations.ts";
import { grantWorkerTool } from "./armory.ts";
import { setPriorities } from "./residents.ts";
import { industryStatus } from "./industry.ts";
import { syncStorage } from "./storage.ts";

function step(w: World, n: number) {
  while (n-- > 0) tick(w);
}
test("a click starts work, explicit pause persists, reconnect and load resume idle work once", () => {
  const run = preset("bench-practice"),
    w = run.world,
    p = w.players[0];
  const stock = p.fiber + p.storage.fiber;
  command(w, p, { op: "craftPart", key: "binding" });
  step(w, 30);
  assert.equal(p.craft?.elapsed, 30);
  command(w, p, { op: "pauseCraft" });
  step(w, 80);
  assert.equal(p.craft?.elapsed, 30);
  assert.equal(stock, p.fiber + p.storage.fiber);
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  step(saved, 10);
  assert.equal(q.craft?.elapsed, 30);
  command(saved, q, { op: "pauseCraft" });
  tick(saved, new Set([1]));
  assert.equal(q.craft?.elapsed, 30);
  setPresence(saved, new Set([0]));
  step(saved, 10);
  assert.equal(q.craft?.elapsed, 40);
  const resumed = decodeRun(encodeRun({ ...run, world: saved })).world,
    hero = resumed.players[0];
  step(resumed, 40);
  assert.equal(hero.craft, null);
  const b = stationSite(hero)!;
  assert.equal(b.workXP, 100);
  assert.equal(b.finished?.[0]?.id, "binding");
  assert.equal(stock, hero.fiber + hero.storage.fiber + 2);
});

test("hand tools, loom and wagon jobs advance automatically, pause and cannot overlap", () => {
  for (const [id, op, key] of [
    ["craft", "craftTool", "axe"],
    ["weaving", "craftBasket", ""],
    ["cart", "craftWheel", ""],
  ] as const) {
    const w = preset(id).world,
      p = w.players[0];
    command(w, p, { op, key });
    const elapsed = () =>
      p.cart.job ? 80 - p.cart.remaining : p.craft?.elapsed;
    step(w, 22);
    assert.equal(elapsed(), 22, id);
    command(w, p, { op: "pauseCraft" });
    step(w, 100);
    assert.equal(elapsed(), 22, id);
    if (id === "cart") {
      Object.assign(p, { wood: 4, stone: 4, fiber: 4 });
      command(w, p, { op: "craftTool", key: "axe" });
      assert.equal(p.craft, null);
    }
    command(w, p, { op: "pauseCraft" });
    step(w, 60);
    assert.equal(p.cart.job, "");
    assert.equal(p.craft, null);
  }
});

test("shaping is automatic and loaded furnaces progress during manual interruptions", () => {
  const w = preset("smelting").world,
    p = w.players[0];
  const furnace = p.buildings.find((b) => b.kind === "furnace")!;
  const shop = p.buildings.find((b) => b.kind === "haft")!;
  command(w, p, { op: "industryQueue", key: "copper", y: furnace.uid });
  command(w, p, { op: "industryFuel", key: "charcoal", y: furnace.uid });
  step(w, 8);
  assert.equal(furnace.industry!.queue[0].elapsed, 8);
  Object.assign(p, { stoneEdge:1,x: shop.x, y: shop.y + 40 });
  command(w, p, { op: "industryQueue", key: "stoneAxe", y: shop.uid });
  step(w, 22);
  assert.equal(shop.industry!.queue[0].elapsed, 22);
  assert.equal(industryStatus(p, shop), "Working");
  p.x -= 200;
  step(w, 40);
  assert.equal(shop.industry!.queue[0].elapsed, 22);
  assert.equal(furnace.industry!.queue[0].elapsed, 70);
  p.x += 200;
  step(w, 100);
  assert.equal(shop.finished?.[0]?.id, "axe");
});

test("ordered Crafting travels, pauses on reassignment, consumes only town supplies and falls back", () => {
  const run = preset("bench-practice"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0],
    b = stationSite(p)!;
  const stock = p.storage.fiber,
    pack = p.fiber;
  setPriorities(p, r.id, ["craft", "food"]);
  command(w, p, {
    op: "industryMaintain",
    key: "binding",
    i: 1,
    x: 1,
    y: b.uid,
  });
  step(w, 4);
  assert.equal(r.job, "craft");
  assert.equal(b.industry?.queue[0].elapsed, 0);
  for (let i = 0; i < 250 && !b.industry?.queue[0].elapsed; i++) tick(w);
  assert.ok(b.industry?.queue[0].elapsed);
  const before = b.industry.queue[0].elapsed;
  command(w, p, { op: "job", key: "idle", i: r.id });
  step(w, 90);
  assert.equal(b.industry.queue[0].elapsed, before);
  assert.equal(p.storage.fiber, stock);
  setPriorities(p, r.id, ["craft", "food"]);
  const saved = decodeRun(encodeRun(run)).world,
    hero = saved.players[0];
  step(saved, 220);
  assert.equal(hero.storage.binding, 1);
  assert.equal(hero.storage.fiber, stock - 2);
  assert.equal(hero.fiber, pack);
  assert.equal(hero.residents[0].job, "food");
  assert.ok(hero.residents[0].skills.craft > 0);
  assert.equal(hero.buildings.find((s) => s.uid === b.uid)?.workXP, 100);
});

test("wagon orders need a real hammer, assemble from local wheels and never clone a cart", () => {
  const run = preset("cart"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  const shop = p.buildings.find((b) => b.kind === "wagonshop")!;
  Object.assign(p, { x: shop.x, y: shop.y + 40 });
  setPriorities(p, r.id, ["craft", "food"]);
  command(w, p, { op: "industryQueue", key: "wheel", i: 2, x: 1, y: shop.uid });
  command(w, p, {
    op: "industryQueue",
    key: "handcart",
    i: 1,
    x: 1,
    y: shop.uid,
  });
  step(w, 45);
  assert.equal(shop.industry!.queue[0].elapsed, 0);
  grantWorkerTool(p, "hammer");
  step(w, 700);
  assert.equal(shop.workXP, 14);
  assert.equal(shop.finished!.filter(Boolean).length, 1);
  assert.equal(shop.finished![0]?.id, "handcart");
  assert.equal(p.storage.wood + p.storage.leather + p.storage.plank, 0);
  assert.equal(p.gearChest.find((s) => s.id === "hammer")?.tool?.hp, 147);
  decodeRun(encodeRun(run));
});

test("workers can weave and shape local stone gear but cannot take Flint's metal orders", () => {
  for (const [scenario, kind, key] of [
    ["weaving", "weaver", "basket"],
    ["smelting", "haft", "stoneAxe"],
    ["smelting", "furnace", "copper"],
  ] as const) {
    const w = preset(scenario).world,
      p = w.players[0],
      r = p.residents[0],
      b = p.buildings.find((b) => b.kind === kind)!;
    Object.assign(p, { x: b.x, y: b.y + 40 });
    Object.assign(p.storage, { reed: 3, fern: 2, binding: 1, copperOre: 2,stoneEdge:kind==="haft"?1:0 });
    if (kind === "haft") grantWorkerTool(p, "hammer");
    syncStorage(p);
    setPriorities(p, r.id, ["craft", "food"]);
    command(w, p, { op: "industryQueue", key, i: 1, x: 1, y: b.uid });
    step(w, 440);
    if (kind === "weaver") assert.equal(p.storage.basket, 1);
    if (kind === "haft")
      assert.ok(p.gearChest.some((s) => s.gear?.material === "stone"));
    if (kind === "furnace") {
      assert.equal(p.storage.copperOre, 2);
      assert.equal(b.industry?.queue[0].elapsed, 0);
    }
  }
});
