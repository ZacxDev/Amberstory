import test from "node:test";
import assert from "node:assert/strict";
import { command, type World } from "./world.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { gearStack } from "./treasure.ts";
import { rollGear } from "./gear.ts";
import { capacity } from "./inventory.ts";
import { lots, supplierAt } from "./market.ts";
import { dayTicks, hourTicks } from "./clock.ts";
import { ensureResidents } from "./residents.ts";
import { setPresence, joinTown, forHosting } from "./multiplayer.ts";
import {
  closedReason,
  dropStolen,
  isDefendedOffline,
  stallFor,
  stealStock,
  suggestedPrice,
  tickCommerce,
  travelerAt,
} from "./commerce.ts";
import { type PublicSite } from "./public-works.ts";
import { applyWorldPatch, viewFor, worldPatch } from "./world-wire.ts";

function market() {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0],
    buyer = w.players[1];
  const site: PublicSite = {
    id: w.publicWorks.next++,
    kind: "stall",
    owner: 0,
    zone: "Crossroads",
    built: true,
    rubble: false,
    maxHP: 80,
    hp: 80,
    x: 0,
    y: 0,
    paid: {},
    progress: 0,
    stage: 1,
    contributions: {},
    stock: {},
  };
  w.publicWorks.sites.push(site);
  for (const a of [p, buyer]) Object.assign(a, { x: 0, y: 0, zone: site.zone });
  const list = (x: number, y: number, n?: number) => {
    const stack = p.bag[x]!;
    command(w, p, {
      op: "stallList",
      i: site.id,
      key: stack.gear?.uid ?? stack.id,
      x,
      y,
      ...(n !== undefined && { cells: [n] }),
    });
  };
  return { run, w, p, buyer, i: site.id, site, list };
}

test("only the stall owner can list physical items, set a positive price and collect proceeds", () => {
  const { w, p, buyer, i, list } = market();
  buyer.bot = false;
  p.bag = [{ id: "food", amount: 7 }];
  for (const price of [-1, 0, 1.5, NaN, Infinity]) list(0, price);
  for (const n of [0, -1, 0.5, 8]) list(0, 2, n);
  assert.equal(p.food, 7);
  command(w, buyer, { op: "stallList", key: "wood", i, x: 0, y: 5 });
  assert.equal(stallFor(w, i)?.listings.length ?? 0, 0);
  list(0, 12, 3);
  const s = stallFor(w, i)!,
    x = s.listings[0].id;
  assert.equal(p.food, 4);
  assert.equal(s.listings[0].stack.amount, 3);
  const purchase = { op: "stallBuy", i, x, y: 12 };
  const cash = buyer.gold,
    food = buyer.food;
  command(w, p, purchase);
  command(w, buyer, { op: "stallPrice", i, x, y: 1 });
  assert.equal(s.listings[0].price, 12);
  command(w, p, { op: "stallPrice", i, x, y: 15 });
  command(w, buyer, purchase);
  assert.equal(buyer.gold, cash);
  buyer.x = 500;
  purchase.y = 15;
  command(w, buyer, purchase);
  assert.equal(s.gold, 0);
  buyer.x = 0;
  command(w, buyer, purchase);
  command(w, buyer, purchase);
  assert.equal(s.listings.length, 0);
  assert.equal(s.gold, 15);
  assert.equal(buyer.gold, cash - 15);
  assert.equal(buyer.food, food + 3);
  const gold = p.gold;
  command(w, buyer, { op: "stallCollect", i });
  assert.equal(s.gold, 15);
  command(w, p, { op: "stallCollect", i });
  command(w, p, { op: "stallCollect", i });
  assert.equal(p.gold, gold + 15);
  assert.equal(s.gold, 0);
});

test("generated gear round-trips through escrow and a guest purchase, keeping identity and wear", () => {
  const { run, w, p, i, list } = market();
  const item = gearStack(
    rollGear(p, 8, "legendary", "Camp", { id: "axe", unique: true }),
  );
  item.tool!.hp = 17;
  item.gear!.locked = true;
  p.bag = [item];
  list(0, 7);
  assert.ok(p.bag[0]);
  item.gear!.locked = false;
  const expected = structuredClone(item);
  list(0, 7);
  assert.equal(p.bag[0], null);
  const restored = decodeRun(encodeRun(run)).world;
  const store = stallFor(restored, i)!;
  assert.deepEqual(store.listings[0].stack, expected);
  const visitor = joinTown(restored, 2);
  Object.assign(visitor, {
    x: 0,
    y: 0,
    zone: "Crossroads",
    gold: 7,
    customized: true,
  });
  visitor.bag = Array.from({ length: capacity(visitor) }, () => ({
    id: "stone",
    amount: 20,
  }));
  const action = { op: "stallBuy", i, x: store.listings[0].id, y: 7 };
  command(restored, visitor, action);
  assert.equal(store.gold, 0);
  visitor.bag[0] = null;
  const before = structuredClone(viewFor(restored, 2));
  command(restored, visitor, action);
  assert.equal(visitor.gold, 0);
  assert.deepEqual(visitor.bag[0], expected);
  const after = viewFor(restored, 2);
  const patch = worldPatch(before, after);
  assert.deepEqual(
    applyWorldPatch(before as World, patch).players[2].bag[0],
    expected,
  );
  p.bag = [expected];
  assert.throws(() => decodeRun(encodeRun(run)), /stall|gear|equipment/i);
});

test("staff, overnight opening hours and explicit offline risk govern unattended sales", () => {
  const { w, p, site, i, list } = market();
  p.bag = [{ id: "wood", amount: 3 }];
  list(0, 1);
  command(w, p, { op: "stallHours", i, x: 20, y: 7 });
  assert.equal(closedReason(w, site), "");
  w.t = hourTicks * 5;
  assert.match(closedReason(w, site), /Closed/);
  w.t = hourTicks * 16;
  p.x = 500;
  assert.match(closedReason(w, site), /merchant/);
  p.workers = 1;
  ensureResidents(p);
  const staff = p.residents[0];
  Object.assign(staff, {
    x: site.x,
    y: site.y,
    escort: { zone: site.zone, protectedUntil: 0 },
    assignment: { site: i, role: "merchant", arrived: true },
  });
  assert.equal(closedReason(w, site), "");
  setPresence(w, new Set());
  assert.match(closedReason(w, site), /offline/);
  assert.equal(stealStock(w, i), undefined);
  setPresence(w, new Set([p.id]));
  p.x = 0;
  command(w, p, { op: "stallOffline", i, x: 1 });
  setPresence(w, new Set());
  assert.equal(isDefendedOffline(w, i), true);
  assert.equal(closedReason(w, site), "");
  staff.fallen = true;
  assert.match(closedReason(w, site), /merchant/);
});

test("theft transfers a single lot to the carrier and recovery preserves the original weapon", () => {
  const { w, p, i, list } = market();
  const item = gearStack(rollGear(p, 4, "epic", "Camp", { id: "spear" }));
  item.tool!.hp = 5;
  const expected = structuredClone(item);
  p.bag = [item];
  list(0, 5);
  const stolen = stealStock(w, i)!;
  assert.deepEqual(stolen, expected);
  assert.equal(stealStock(w, i), undefined);
  dropStolen(w, p.id, p.zone, p, stolen);
  assert.equal(viewFor(w, 1).drops.length, 0);
  command(w, p, { op: "pickup", i: w.drops[0].id });
  assert.deepEqual(p.bag[0], expected);
  assert.equal(w.drops.length, 0);
});

test("regional supply lowers estimates and funded AI demand spends actual gold and receives real stock", () => {
  const { w, p, i, list, buyer } = market();
  const item = { id: "stone" as const, amount: 10 };
  p.bag = [item];
  const initial = suggestedPrice(w, p.zone, item);
  list(0, 7);
  const low = suggestedPrice(w, p.zone, { id: "stone", amount: 10 });
  assert.ok(low < initial);
  buyer.storage.stone = 0;
  buyer.stone = 0;
  buyer.gold = 6;
  w.t = hourTicks;
  tickCommerce(w);
  assert.equal(stallFor(w, i)!.gold, 0);
  buyer.gold = 7;
  w.t += hourTicks;
  tickCommerce(w);
  assert.equal(stallFor(w, i)!.gold, 7);
  assert.equal(buyer.gold, 0);
  assert.equal(buyer.storage.stone, 10);
  assert.ok(suggestedPrice(w, p.zone, { id: "stone", amount: 10 }) > initial);
  assert.equal(
    suggestedPrice(w, "Outskirts", { id: "stone", amount: 10 }),
    initial,
  );
});

test("Crossing standing orders and live merchant share finite stock and buying funds through dawn", () => {
  const { w, p, run } = market();
  const store = supplierAt(w);
  assert.ok(travelerAt(w));
  store.lots.food = 1;
  p.gold = 10;
  command(w, p, { op: "fieldImport", key: "food" });
  assert.equal(store.lots.food, 0);
  const saved = decodeRun(encodeRun(run)).world,
    a = saved.players[0];
  saved.t = 16 * hourTicks;
  assert.equal(travelerAt(saved), undefined);
  command(saved, a, { op: "fieldImport", key: "food" });
  assert.equal(a.gold, 5);
  saved.commerce.supplier.gold = 0;
  command(saved, a, { op: "fieldSell", key: "food" });
  assert.equal(a.food, lots.food.amount);
  saved.t = dayTicks;
  command(saved, a, { op: "fieldImport", key: "food" });
  assert.equal(a.gold, 0);
  assert.equal(a.food, lots.food.amount * 2);
});

test("stall withdrawals and sales stay atomic under concurrent buyers and a battle lock", () => {
  const { w, p, buyer, site, i, list } = market();
  const guest = joinTown(w, 2);
  Object.assign(guest, { zone: site.zone, x: 0, y: 0, gold: 10 });
  p.bag = [{ id: "huntingKnife", amount: 18.25 }];
  list(0, 4, 3.25);
  const store = stallFor(w, i)!,
    x = store.listings[0].id;
  assert.equal(p.huntingKnife, 15);
  site.battleUntil = w.t + 1;
  command(w, p, { op: "stallTake", i, x });
  command(w, guest, { op: "stallBuy", i, x, y: 4 });
  assert.equal(store.listings.length, 1);
  assert.equal(guest.gold, 10);
  w.t++;
  command(w, guest, { op: "stallBuy", i, x, y: 4 });
  assert.equal(guest.huntingKnife, 3.25);
  const cash = buyer.gold;
  command(w, buyer, { op: "stallBuy", i, x, y: 4 });
  assert.equal(buyer.gold, cash);
  assert.equal(store.gold, 4);
  assert.equal(viewFor(w, guest.id).commerce.stalls[0].gold, 0);
  assert.equal(viewFor(w, p.id).commerce.stalls[0].gold, 4);
  list(0, 10);
  command(w, p, { op: "stallTake", i, x: store.listings[0].id });
  assert.equal(p.huntingKnife, 15);
  assert.equal(store.listings.length, 0);
});

test("old campaigns get an empty counter, invalid listings cannot enter a saved market", () => {
  const { run, p, list } = market();
  const old = JSON.parse(encodeRun(run));
  delete old.world.commerce;
  assert.deepEqual(decodeRun(JSON.stringify(old)).world.commerce.stalls, []);
  p.bag = [{ id: "wood", amount: 4 }];
  list(0, 2);
  const listing = run.world.commerce.stalls[0].listings[0];
  listing.price = 0;
  assert.throws(() => decodeRun(encodeRun(run)), /stall/);
  listing.price = 2;
  listing.stack.amount = 1.1;
  assert.throws(() => decodeRun(encodeRun(run)), /stall/);
});

test("the hosted copy keeps shared construction but releases private property with the retiring seat", () => {
  const { w, site, p, i, list } = market();
  const third = joinTown(w, 2);
  third.bot = true;
  delete w.pvp;
  p.bag = [{ id: "food", amount: 8 }];
  list(0, 5);
  const npcSite = {
    ...site,
    id: w.publicWorks.next++,
    owner: third.id,
    contributions: { 2: 4 },
  };
  w.publicWorks.sites.push(npcSite, {
    ...npcSite,
    id: w.publicWorks.next++,
    kind: "lamp",
  });
  w.commerce.stalls.push({ ...stallFor(w, i)!, id: npcSite.id, listings: [] });
  const projected = forHosting(w);
  assert.deepEqual(
    projected.commerce.stalls.map((s) => s.id),
    [i],
  );
  assert.deepEqual(
    projected.publicWorks.sites.map((s) => s.owner),
    [0, 0],
  );
  assert.equal(w.commerce.stalls.length, 2);
  assert.equal(projected.players.length, 2);
});

test("AI builders pay real materials, deploy a worker and commit only available surplus", () => {
  const { w, buyer: bot } = market();
  bot.zone = bot.name;
  bot.wood = 0;
  bot.stone = 0;
  bot.storage.wood = 35;
  bot.storage.stone = 2;
  bot.storage.food = 0;
  bot.food = 0;
  bot.relations[0] = 0;
  // Two settlers, so one can leave for the counter.
  bot.workers = 2;
  ensureResidents(bot);
  for (let t = 200; t <= 3600; t += 200) {
    w.t = t;
    tickCommerce(w);
  }
  const built = w.publicWorks.sites.find(
    (s) => s.owner === bot.id && s.kind === "stall",
  )!;
  assert.ok(built.built);
  const store = stallFor(w, built.id)!;
  assert.deepEqual(
    store.listings.map((l) => l.stack),
    [{ id: "wood", amount: 10 }],
  );
  assert.equal(bot.storage.wood, 35 - 8 - 10);
  assert.equal(bot.storage.stone, 0);
  assert.ok(bot.residents.some((r) => r.assignment?.site === built.id));
  assert.match(closedReason(w, built), /merchant/);
});
test("a town with a single settler keeps them at home instead of staffing its stall", () => {
  const { w, buyer: bot } = market();
  bot.storage.wood = 35;
  bot.storage.stone = 2;
  bot.relations[0] = 0;
  ensureResidents(bot);
  for (let t = 200; t <= 3600; t += 200) {
    w.t = t;
    tickCommerce(w);
  }
  assert.ok(w.publicWorks.sites.some((s) => s.owner === bot.id && s.built));
  assert.equal(bot.workers, 1);
  assert.ok(bot.residents.every((r) => !r.assignment));
});
