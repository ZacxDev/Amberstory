import test from "node:test";
import assert from "node:assert/strict";
import {
  command,
  world,
  tick,
  resources,
  restoreWorld,
  travel,
  hurtPlayer,
} from "./world.ts";
import {
  growthTime,
  maturityTicks,
  expeditionYield,
  patchDays,
} from "./resource-calendar.ts";
import { depositFrame } from "./growth.ts";
import { encodeRun, decodeRun, preset } from "./playtest.ts";
import { validCart, cartPace, cartReason } from "./cart.ts";
import { freightWeight, priceFor, recoveryNeeds } from "./market.ts";
import { fieldAction } from "./regional.ts";
import { patchKeys } from "./field-data.ts";
import { withTools } from "./tool-fixture.ts";
import { capacity } from "./inventory.ts";
import { rollGear } from "./gear.ts";

test("Calendar cooldowns use game days, natural maturity and existing absolute deadlines", () => {
  const w = world(5, true),
    p = w.players[0];
  const days = {
    branch: 2,
    grass: 2,
    pebble: 5,
    tree: 60,
    rock: 90,
    ore: 120,
    mushroom: 3,
    herb: 4,
    reed: 7,
    fern: 7,
  };
  for (const [kind, d] of Object.entries(days)) {
    const node = w.nodes.find((n) => n.kind === kind && n.zone !== "Deepwood")!;
    assert.equal(maturityTicks(node), d * 36000);
    assert.equal(resources[node.kind].seconds, d * 1800);
    const stages = [0.01, 0.55, 0.92].map((remaining) =>
      depositFrame({ ...node, ready: Math.floor(d * 36000 * remaining) }, 0),
    );
    if (!["grass", "branch", "pebble"].includes(kind))
      assert.equal(new Set(stages.map((f) => f.height)).size, 3, kind);
  }
  assert.equal(maturityTicks({ zone: "Deepwood", kind: "tree" }), 120 * 36000);
  assert.equal(growthTime(36000 * 2 + 1500), "2d 1h");
  const old = w.nodes.find((n) => n.zone === p.name && n.kind === "tree")!;
  old.ready = 4200;
  old.hits = 6;
  const saved = restoreWorld(structuredClone(w));
  assert.equal(saved.nodes[w.nodes.indexOf(old)].ready, 4200);
  saved.t = 4199;
  tick(saved);
  assert.equal(saved.nodes[w.nodes.indexOf(old)].ready, 0);
});
test("Richer wilderness veins, specialist patches and improved tools reward expeditions", () => {
  const w = world(45, true),
    p = w.players[0];
  withTools(p);
  const ore = { zone: "Ridge", kind: "ore" } as const;
  assert.equal(expeditionYield(ore, p), 3);
  p.wornGear.pickaxe = rollGear(p, 10, "rare", "Ridge", { id: "pickaxe" });
  assert.equal(expeditionYield(ore, p), 5);
  travel(p, "Ridge", 483, -160);
  fieldAction(w, p, "patch-" + patchKeys.indexOf("moonstone"));
  assert.equal(p.field.pouch.moonstone, 2);
  assert.equal(w.habitats.due["g:Ridge:moonstone"], 180 * 36000);
  assert.equal(patchDays.silver, 150);
  assert.equal(patchDays.lily, 10);
});
test("The shared market checks location, gold, pack room and the bundle amount", () => {
  const w = world(),
    p = w.players[0];
  p.gold = 20;
  const buy = { op: "fieldImport", key: "stone" };
  command(w, p, buy);
  assert.equal(p.gold, 20);
  travel(p, "Crossroads");
  p.wood = 20 * capacity(p);
  command(w, p, buy);
  assert.equal(p.gold, 20);
  assert.equal(p.stone, 0);
  p.wood = 0;
  command(w, p, buy);
  assert.equal(p.gold, 10);
  assert.equal(p.stone, 10);
  command(w, p, { op: "fieldSell", key: "stone" });
  assert.equal(p.gold, 15);
  assert.equal(p.stone, 0);
  command(w, p, { op: "fieldSell", key: "stone" });
  assert.equal(p.gold, 15);
  for (const key of ["constructor", "toString", "__proto__", "food2"])
    command(w, p, { ...buy, key });
  assert.equal(p.gold, 15);
  assert.equal(priceFor(p, "wood"), 6);
});
test("Bulk loads survive parking, death, travel and reload, never sharing the cart with a chest", () => {
  const run = preset("cart"),
    w = run.world,
    p = w.players[0];
  p.gold = 150;
  travel(p, "Crossroads");
  Object.assign(p.cart, {
    built: true,
    hitched: true,
    zone: p.zone,
    x: p.x,
    y: p.y,
  });
  for (let i = 0; i < 11; i++)
    command(w, p, { op: "fieldImportCart", key: "stone" });
  assert.equal(freightWeight(p), 100);
  assert.equal(p.gold, 50);
  assert.equal(cartPace(p), 0.5);
  assert.match(cartReason(w, p, "loadCart"), /Unload/);
  travel(p, "Outskirts");
  hurtPlayer(p, 500);
  assert.equal(p.cart.hitched, false);
  const saved = decodeRun(encodeRun(run)),
    hero = saved.world.players[0];
  assert.equal(freightWeight(hero), 100);
  command(saved.world, hero, { op: "respawn" });
  const unload = { op: "fieldUnload", key: "stone" };
  command(saved.world, hero, unload);
  assert.equal(freightWeight(hero), 100);
  travel(hero, hero.cart.zone, hero.cart.x, hero.cart.y);
  const before = hero.stone;
  command(saved.world, hero, unload);
  assert.equal(hero.stone, before + 20);
  assert.equal(freightWeight(hero), 80);
  command(saved.world, hero, { op: "fieldLoad", key: "stone" });
  assert.equal(hero.stone, before);
  assert.equal(freightWeight(hero), 100);
  hero.cart.freight!.stone = 101;
  assert.equal(validCart(hero), false);
  assert.throws(() => decodeRun(encodeRun(saved)));
  const chest = preset("loaded-cart").world;
  command(chest, chest.players[0], { op: "fieldLoad", key: "wood" });
  assert.equal(freightWeight(chest.players[0]), 0);
});
test("No unlimited starter recovery, no new deposits and no replacement until local supplies run dry", () => {
  const w = world(41, true),
    p = w.players[0];
  p.customized = true;
  assert.deepEqual(recoveryNeeds(w, p), {});
  for (const n of w.nodes)
    if (["pebble", "branch", "grass"].includes(n.kind) && n.zone === p.zone)
      n.ready = 72000;
  p.wood = 4;
  p.fiber = 1;
  const before = structuredClone(w.nodes);
  command(w, p, { op: "fieldRelief" });
  assert.equal(p.wood, 4);
  assert.equal(p.stone, 2);
  assert.equal(p.fiber, 2);
  p.stone = 0;
  command(w, p, { op: "fieldRelief" });
  assert.equal(p.stone, 0);
  assert.deepEqual(w.nodes, before);
});
