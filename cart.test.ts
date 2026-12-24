import { collect } from "./exchange-fixture.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  dist,
  doors,
  hurtPlayer,
  mob,
  player,
  restoreWorld,
  site,
  tick,
  world,
  type Point,
  type Player,
  type World,
} from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { cartPace, canPlaceChest, validCart } from "./cart.ts";
import { price, unlock } from "./construction.ts";
import { openChest } from "./chests.ts";
import { currentContainer, containers } from "./storage.ts";
import { nearestBuilding, raidHit } from "./raids.ts";
import { stockItemKey } from "./armory.ts";

function step(w: World, count: number) {
  for (let i = 0; i < count; i++) tick(w);
}
function walk(w: World, p: Player, key: string, target: Point) {
  command(w, p, { op: "go", key, x: target.x, y: target.y });
  for (let tickIndex = 0; tickIndex < 450 && (p.target || p.focus); tickIndex++)
    tick(w);
}
function ready() {
  const run = preset("cart"),
    w = run.world,
    p = w.players[0];
  for (const op of ["craftWheel", "craftWheel", "craftCart"]) {
    command(w, p, { op });
  command(w, p, { op: "craftHeld", i: 1 });
    step(w, op === "craftCart" ? 120 : 80);
    collect(w, op === "craftCart" ? "handcart" : "wheel");
  }
  assert.equal(p.handcart, 1);
  command(w, p, { op: "hitch" });
  assert.equal(p.handcart, 0);
  assert.ok(p.cart.built);
  assert.ok(p.cart.hitched);
  return { run, w, p };
}
function trail() {
  const setup = ready(),
    { w, p } = setup;
  const exit = doors(p).find((d) => d.kind === "Outskirts")!;
  walk(w, p, exit.kind, exit);
  const chest = w.chests.find((c) => c.key === "cache-trail")!;
  walk(w, p, chest.key, chest);
  assert.equal(p.openChest, chest.key);
  return { ...setup, chest };
}
test("workshop progression is local, checks materials at completion, pauses and cancels without charges", () => {
  const run = preset("cart"),
    w = run.world,
    p = w.players[0];
  const fresh = world(undefined, true).players[0];
  assert.ok(unlock(fresh, "wagonshop"));
  fresh.buildings.push(site("storehouse", 20, 40));
  assert.equal(unlock(fresh, "wagonshop"), "");
  assert.deepEqual(price("wagonshop"), { wood: 8, stone: 4, plank: 4 });
  const shop = p.buildings.find((b) => b.kind === "wagonshop")!;
  const { wood, plank, leather } = p.storage;
  p.x = 450;
  command(w, p, { op: "craftWheel" });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(p.cart.job, "");
  walk(w, p, "wagonshop", shop);
  assert.equal(p.interaction, "cart");
  command(w, p, { op: "craftCart" });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(p.cart.job, "");
  command(w, p, { op: "craftWheel" });
  command(w, p, { op: "craftHeld", i: 1 });
  step(w, 40);
  command(w, p, { op: "cancelCart" });
  assert.deepEqual([p.storage.wood, p.storage.plank], [wood, plank]);
  command(w, p, { op: "craftWheel" });
  command(w, p, { op: "craftHeld", i: 1 });
  step(w, 79);
  p.x = 450;
  step(w, 10);
  assert.equal(p.cart.remaining, 1);
  p.x = shop.x;
  p.storage.plank = 0;
  step(w, 10);
  assert.equal(p.cart.remaining, 1);
  p.storage.plank = plank;
  tick(w);
  assert.equal(p.wheel, 0);
  collect(w, "wheel");
  assert.equal(p.wheel, 1);
  assert.equal(p.questHistory.wheel, undefined);
  command(w, p, { op: "craftWheel" });
  command(w, p, { op: "craftHeld", i: 1 });
  step(w, 18);
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0];
  command(copy, q, { op: "craftHeld", i: 1 });
  step(copy, 62);
  assert.equal(q.wheel, 1);
  collect(copy, "wheel");
  assert.equal(q.wheel, 2);
  assert.equal(q.questHistory.wheel, copy.t);
  command(copy, q, { op: "craftWheel" });
  command(copy, q, { op: "craftHeld", i: 1 });
  assert.equal(q.cart.job, "");
  command(copy, q, { op: "craftCart" });
  command(copy, q, { op: "craftHeld", i: 1 });
  step(copy, 120);
  assert.ok(!q.cart.built);
  assert.equal(q.wheel, 0);
  collect(copy, "handcart");
  assert.equal(q.handcart, 1);
  assert.equal(q.buildings.find(b => b.kind === "wagonshop")?.workXP, 14);
  assert.equal(q.questHistory.handcart, copy.t);
  assert.deepEqual(
    [q.storage.wood, q.storage.plank, q.storage.leather],
    [wood - 8, plank - 4, leather - 1],
  );
  command(copy, q, { op: "craftCart" });
  command(copy, q, { op: "craftHeld", i: 1 });
  assert.equal(q.cart.job, "");
});

test("pulling slows walking, doubles hunger while moving and blocks fighting, rolls and jumps until parked", () => {
  const { w, p } = ready();
  assert.equal(cartPace(p), 0.65);
  p.hunger = 100;
  p.hungerTicks = 400; // 80 ticks remain until the next 480-tick hunger point.
  step(w, 10);
  assert.equal(p.hungerTicks, 410);
  const from = { x: p.x, y: p.y };
  command(w, p, { op: "go", x: p.x + 300, y: p.y });
  step(w, 35);
  assert.equal(p.hunger, 99);
  assert.equal(dist(p, from), 35 * 6.5);
  command(w, p, { op: "stop" });
  const foe = mob(p.zone, "slime", p.x + 45, p.y);
  w.mobs.unshift(foe);
  const hp = foe.hp;
  command(w, p, { op: "go", key: "enemy-0", x: foe.x, y: foe.y });
  command(w, p, { op: "use" });
  command(w, p, { op: "roll", x: 1 });
  command(w, p, { op: "jump" });
  assert.equal(foe.hp, hp);
  assert.equal(p.motion.rollUntil + p.motion.jumpUntil, 0);
  command(w, p, { op: "unhitch" });
  assert.equal(cartPace(p), 1);
  command(w, p, { op: "go", key: "enemy-0", x: foe.x, y: foe.y });
  assert.ok(foe.hp < hp);
});

test("only one visitor can secure the shared chest, and death leaves all cargo at the fall site", () => {
  const { w, p, chest } = trail();
  const peer = player(2, false, 41, true);
  Object.assign(peer, { zone: p.zone, x: p.x, y: p.y });
  w.players.push(peer);
  openChest(w, peer, chest);
  assert.equal(peer.openChest, chest.key);
  command(w, p, { op: "loadCart", key: "cache-wolf" });
  assert.equal(Boolean(p.cart.cargo), false);
  command(w, p, { op: "loadCart", key: chest.key });
  assert.equal(cartPace(p), 0.5);
  assert.equal(peer.openChest, "");
  assert.equal(w.chests.includes(chest), false);
  const contents = structuredClone(chest.slots);
  command(w, peer, { op: "takeAllLoot", key: chest.key });
  assert.deepEqual(p.cart.cargo?.slots, contents);
  const death = { zone: p.zone, x: p.x, y: p.y };
  hurtPlayer(p, 500);
  assert.equal(p.cart.hitched, false);
  command(w, p, { op: "respawn" });
  command(w, p, { op: "hitch" });
  assert.equal(p.cart.hitched, false);
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = loaded.players[0];
  assert.deepEqual(q.cart.cargo?.slots, contents);
  assert.deepEqual({ x: q.cart.x, y: q.cart.y, zone: q.cart.zone }, death);
  assert.ok(!loaded.chests.some((c) => c.key === chest.key));
  Object.assign(q, death);
  command(loaded, q, { op: "hitch" });
  assert.ok(q.cart.hitched);
});

test("delivered chest keeps all 12 slots, allows local claims once and cannot be broken or duplicated", () => {
  const { run, w, p, chest } = trail();
  chest.slots[3] = { id: "gem", gem: "ruby", amount: 2 };
  chest.slots[4] = { id: "recipe", recipe: "mail", amount: 1 };
  chest.slots[5] = { id: "axe", tool: { hp: 27, reinforced: true }, amount: 1 };
  for (let i = 6; i < 12; i++) chest.slots[i] = { id: "stone", amount: i };
  const slots = structuredClone(chest.slots);
  command(w, p, { op: "loadCart", key: chest.key });
  command(w, p, { op: "placeChest", x: p.x, y: p.y });
  assert.equal(p.cart.cargo?.key, chest.key);
  const copy = decodeRun(encodeRun(run)),
    state = copy.world,
    hero = state.players[0];
  assert.deepEqual(hero.cart.cargo?.slots, slots);
  const exit = doors(hero).find((d) => d.kind === "Home")!;
  walk(state, hero, exit.kind, exit);
  assert.equal(hero.zone, hero.name);
  assert.equal(canPlaceChest(state, hero, { x: 0, y: 0 }), false);
  const at = { x: 250, y: 100 };
  assert.ok(canPlaceChest(state, hero, at));
  command(state, hero, { op: "placeChest", ...at });
  command(state, hero, { op: "placeChest", ...at });
  assert.equal(hero.questHistory.haul, state.t);
  assert.equal(hero.cart.cargo, undefined);
  assert.equal(hero.cart.hitched, false);
  assert.ok(Math.abs(hero.cart.x - at.x) >= 96);
  const restored = decodeRun(encodeRun(copy)).world,
    q = restored.players[0];
  const installed = q.buildings.filter((b) => b.hauled);
  assert.equal(installed.length, 1);
  const b = installed[0];
  assert.equal(b.chestKey, chest.key);
  assert.ok(!restored.chests.some((c) => c.key === chest.key));
  const stock = containers(q).find((c) => c.uid === b.uid)!;
  assert.equal(stock.capacity, 12);
  assert.deepEqual(
    stock.slots.map((s) => [s?.id, s?.amount]),
    slots.map((s) => [s?.id, s?.amount]),
  );
  const rolled = slots[2]!;
  if (!("gear" in rolled) || !rolled.gear)
    assert.fail("Expected rolled trail item");
  const imported = q.gearChest.find((s) => s.gear?.uid === rolled.gear!.uid)!;
  assert.deepEqual(imported.gear, { ...rolled.gear, locked: false });
  const axe = q.gearChest.find(
    (s) => stockItemKey(s) === stock.slots[5]?.stockKey,
  )!;
  assert.deepEqual(axe.tool, { hp: 27, reinforced: true });
  const gold = q.gold;
  command(restored, q, { op: "claimSpecial", i: 0 });
  assert.equal(q.gold, gold);
  walk(restored, q, "crate", b);
  assert.equal(currentContainer(q)?.uid, b.uid);
  for (let n = 0; n < 2; n++)
    for (const i of [0, 3, 4]) command(restored, q, { op: "claimSpecial", i });
  assert.equal(q.gold, gold + slots[0]!.amount);
  assert.equal(q.gems.ruby, 2);
  assert.ok(q.recipes.includes("mail"));
  command(restored, q, { op: "take", i: 6, key: "stone", x: -1, y: 4 });
  assert.equal(q.stone, 4);
  command(restored, q, {
    op: "store",
    i: q.bag.findIndex((s) => s?.id === "stone"),
    key: "stone",
    x: 6,
  });
  assert.equal(currentContainer(q)?.slots[6]?.amount, 6);
  assert.notEqual(nearestBuilding(q, mob(q.zone, "wolf", b.x, b.y)), b);
  for (let i = 0; i < 25; i++) raidHit(restored, q, b);
  assert.ok(q.buildings.includes(b));
});
test("malformed cart states and duplicate chest ownership never load", () => {
  const { w, p, run, chest } = trail();
  command(w, p, { op: "loadCart", key: chest.key });
  assert.ok(validCart(p));
  w.chests.push(chest);
  assert.throws(() => decodeRun(encodeRun(run)));
  w.chests.pop();
  p.cart.built = false;
  assert.throws(() => decodeRun(encodeRun(run)));
});
