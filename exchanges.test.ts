import test from "node:test";
import assert from "node:assert/strict";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { command, restoreWorld, tick } from "./world.ts";
import { loseResident } from "./residents.ts";
import { gearStack } from "./treasure.ts";
import { rollGear } from "./gear.ts";
import { collect } from "./exchange-fixture.ts";
import { capacity } from "./inventory.ts";
import { outputSlots } from "./craft-site.ts";
import { personalSlots } from "./exchanges.ts";

test("station holds the finished batch across campaign and checkpoint loads, rejects a remote or stale pickup", () => {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0];
  command(w, p, { op: "craftBasket" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 80; i++) tick(w);
  assert.equal(p.basket, 0);
  assert.equal(p.storage.basket, 0);
  for (const saved of [
    decodeRun(encodeRun(run)).world,
    restoreWorld(JSON.parse(JSON.stringify(w))),
  ]) {
    const hero = saved.players[0],
      b = hero.buildings.find((b) => b.kind === "weaver")!;
    const get = { op: "collectCraft", key: "basket", i: 0, x: 9, y: b.uid };
    hero.x = 500;
    command(saved, hero, get);
    assert.equal(hero.basket, 0);
    hero.x = b.x;
    command(saved, hero, { ...get, x: capacity(hero) });
    command(saved, hero, { ...get, key: "wood" });
    assert.equal(hero.basket, 0);
    command(saved, hero, get);
    command(saved, hero, get);
    assert.equal(hero.bag[9]?.id, "basket");
    assert.equal(hero.basket, 1);
    assert.equal(b.finished?.[0], null);
  }
});

test("a full station pauses before spending and releasing one slot lets work finish", () => {
  const w = preset("weaving").world,
    p = w.players[0],
    b = p.buildings.find((b) => b.kind === "weaver")!;
  command(w, p, { op: "craftBasket" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 79; i++) tick(w);
  b.finished = Array.from({ length: outputSlots }, () => ({
    id: "basket",
    amount: 1,
  }));
  tick(w);
  assert.match(p.craft!.paused, /slot/);
  assert.equal(p.reed, 3);
  collect(w, "basket");
  for (let i = 0; i < 8; i++) tick(w);
  assert.equal(p.craft, null);
  assert.equal(p.reed, 0);
  assert.equal(b.finished.filter(Boolean).length, outputSlots);
  assert.equal(p.basket, 1);
});

test("personal slots transfer both ways nearby, keep hauling separate and preserve items on departure", () => {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  p.wood = 17;
  const i = p.bag.findIndex((s) => s?.id === "wood");
  const give = { op: "givePersonal", i, x: 4, y: r.id, key: "wood" };
  r.x = 600;
  command(w, p, give);
  assert.equal(p.wood, 17);
  Object.assign(r, { x: p.x, y: p.y });
  command(w, p, give);
  assert.equal(p.wood, 0);
  assert.equal(r.personal![4]!.amount, 17);
  const take = { op: "takePersonal", key: "wood", i: 4, x: -1, y: r.id };
  p.zone = "Outskirts";
  command(w, p, take);
  assert.equal(p.wood, 0);
  p.zone = p.name;
  command(w, p, take);
  assert.equal(p.wood, 17);
  const gear = rollGear(p, 2, "rare", "Test", { id: "axe" });
  const stack = gearStack(gear);
  stack.tool!.hp = 14;
  p.bag[7] = structuredClone(stack);
  command(w, p, { op: "givePersonal", key: gear.uid, i: 7, x: -1, y: r.id });
  assert.equal(p.bag[7], null);
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0],
    fern = q.residents[0];
  assert.deepEqual(fern.personal![0], stack);
  command(copy, q, {
    op: "takePersonal",
    key: gear.uid,
    i: 0,
    x: 7,
    y: fern.id,
  });
  assert.deepEqual(q.bag[7], stack);
  loseResident(p, r, w.t);
  assert.equal(p.gearChest.find((s) => s.gear?.uid === gear.uid)?.tool?.hp, 14);
});

test("basket goes to a personal slot when it cannot be equipped, then equips once on a nearby transfer", () => {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  Object.assign(r, { x: p.x, y: p.y, job: "idle" });
  p.questHistory.basketCraft = w.t;
  p.basket = 1;
  const give = () =>
    command(w, p, {
      op: "givePersonal",
      key: "basket",
      i: p.bag.findIndex((s) => s?.id === "basket"),
      x: -1,
      y: r.id,
    });
  give();
  assert.equal(r.personal![0]?.id, "basket");
  assert.equal(Boolean(r.kit.tool), false);
  assert.ok(!("basketGift" in p.questHistory));
  command(w, p, { op: "takePersonal", key: "basket", i: 0, x: -1, y: r.id });
  r.job = "food";
  give();
  give();
  assert.equal(r.kit.tool?.id, "basket");
  assert.equal(p.basket, 0);
  assert.ok("basketGift" in p.questHistory);
});

test("checkpoint validation rejects duplicate gear and nonphysical station or resident slots", () => {
  const run = preset("weaving"),
    p = run.world.players[0],
    r = p.residents[0];
  const item = gearStack(rollGear(p, 1, "rare", "Test", { id: "mail" }));
  p.bag[4] = item;
  r.personal = Array(personalSlots).fill(null);
  r.personal![1] = item;
  assert.throws(() => decodeRun(encodeRun(run)));
  delete r.personal;
  const b = p.buildings.find((b) => b.kind === "weaver")!;
  b.finished = Array(outputSlots).fill(null);
  b.finished![1] = { id: "basket", amount: 2 };
  assert.throws(() => decodeRun(encodeRun(run)));
  b.finished![1] = { id: "binding", amount: 1 };
  assert.throws(() => decodeRun(encodeRun(run)));
});

test("pre-inventory checkpoints retain the earlier wheel balance", () => {
  const run = preset("cart"),
    p = run.world.players[0];
  p.cart.wheels = 2;
  const data = JSON.parse(encodeRun(run));
  for (const hero of data.world.players) {
    for (const k of ["wheel", "handcart"]) {
      delete hero[k];
      delete hero.storage[k];
      delete hero.pending[k];
    }
  }
  const w = decodeRun(JSON.stringify(data)).world;
  command(w, w.players[0], { op: "craftCart" });
  command(w, w.players[0], { op: "craftHeld", i: 1 });
  for (let i = 0; i < 120; i++) tick(w);
  collect(w, "handcart");
  assert.equal(w.players[0].handcart, 1);
});
