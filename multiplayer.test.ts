import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  doors,
  hitMob,
  mob,
  restoreWorld,
  site,
  tick,
  travel,
  world,
  type World,
} from "./world.ts";
import { joinTown, setPresence } from "./multiplayer.ts";
import { preset } from "./playtest.ts";
import { advanceWorld } from "./sleep.ts";
import { dayTicks, daylightTicks } from "./clock.ts";
import { ensureResidents } from "./residents.ts";
import { syncStorage } from "./storage.ts";
import { schedule } from "./raids.ts";

function party() {
  const w = world(123, true);
  const host = w.players[0];
  const guest = joinTown(w, 2);
  host.customized = guest.customized = true;
  return { w, host, guest };
}
function advance(w: World, n: number, ...ids: number[]) {
  const online = new Set(ids);
  while (n-- > 0) tick(w, online);
}

test("late joins own separate towns, keep the AI slot and cannot reset returning players", () => {
  const { w, host, guest } = party();
  w.t = dayTicks * 7;
  host.gold = 23;
  const third = joinTown(w, 3);
  assert.equal(w.players.length, 4);
  assert.equal(w.players[1].bot, true);
  assert.throws(() => joinTown(w, 1));
  assert.throws(() => joinTown(w, 4));
  assert.deepEqual(third.discoveries, [third.name]);
  assert.equal(third.hunger, 100);
  assert.equal(third.campaign, true);
  assert.notEqual(third.storage, guest.storage);
  guest.wood = 8;
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.equal(joinTown(loaded, 2).wood, 8);
  assert.equal(joinTown(loaded, 0).gold, 23);
  assert.equal(loaded.players.length, 4);
  setPresence(loaded, new Set());
  const snapshot = JSON.stringify(loaded);
  advanceWorld(loaded, new Set());
  assert.equal(JSON.stringify(loaded), snapshot);
  advance(loaded, 3, 3);
  assert.equal(loaded.players[0].offline, true);
  assert.equal(loaded.players[2].offline, true);
  assert.ok(!loaded.players[3].offline);
  assert.equal(loaded.t, w.t + 3);
});

test("offline production, residents, gate arrivals, regrowth and raid countdowns pause while a guest plays", () => {
  const w = preset("smelting").world,
    host = w.players[0],
    guest = joinTown(w, 2);
  const furnace = host.buildings.find((b) => b.kind === "furnace")!;
  command(w, host, {
    op: "industryQueue",
    key: "copper",
    i: 1,
    y: furnace.uid,
  });
  command(w, host, { op: "industryFuel", key: "charcoal", y: furnace.uid });
  advance(w, 5, 0, 2);
  const industry = structuredClone(furnace.industry);
  assert.ok(industry?.queue[0].elapsed);
  const rack = host.buildings.find((b) => b.kind === "rack")!;
  rack.batch = { ready: w.t + 5, worker: false };
  host.wallHP = 80;
  host.wall = 1;
  assert.ok(schedule(w, host));
  host.nextMeal = w.t + 2;
  host.arrival = w.t + 25;
  host.restock.Hearth = w.t + 12;
  host.sharp = w.t + 13;
  host.field.poison = w.t + 20;
  const node = w.nodes.find((n) => n.zone === host.name && n.kind === "tree")!;
  node.ready = w.t + 2;
  const resident = host.residents[0];
  const frozen = () => [
    host.rest,
    host.hunger,
    host.hp,
    host.hungerTicks,
    host.foodLog.ticks,
    host.townXP,
    resident.x,
    resident.y,
    resident.hunger,
    resident.hungerTicks,
    resident.rest,
    resident.status,
    host.storage.food,
  ];
  const before = frozen(),
    activeRest = guest.rest;
  advance(w, 600, 2);
  assert.deepEqual(frozen(), before);
  assert.ok(guest.rest < activeRest);
  assert.deepEqual(furnace.industry, industry);
  assert.equal(rack.batch.ready - w.t, 5);
  assert.equal(host.restock.Hearth - w.t, 12);
  assert.equal(host.sharp - w.t, 13);
  assert.equal(host.raidAt - w.t, 400);
  assert.equal(host.assault.incoming[0].at - w.t, 400);
  assert.equal(host.nextMeal - w.t, 2);
  assert.equal(host.arrival - w.t, 25);
  assert.equal(host.field.poison - w.t, 20);
  assert.equal(node.ready - w.t, 2);
  advance(w, 5, 0, 2);
  assert.equal(rack.batch.ready, w.t);
  assert.equal(rack.workXP, 15);
  assert.equal(host.raidAt - w.t, 395);
  assert.equal(
    furnace.industry!.queue[0].elapsed,
    industry.queue[0].elapsed + 5,
  );
});

test("a guest sleeping through dawn does not fast-forward an offline town or its attack", () => {
  const { w, host, guest } = party();
  guest.buildings.push({
    ...site("house", 0, 0),
    uid: guest.nextSite++,
    placed: [{ x: 0, y: 0, index: 0, flip: false }],
  });
  guest.zone = guest.name + "/house";
  guest.x = guest.y = 0;
  guest.roomId = 1;
  w.t = dayTicks - 400;
  host.workers = 1;
  host.buildings.push({ ...site("tent", 0, -100), uid: host.nextSite++ });
  ensureResidents(host);
  host.wallHP = 90;
  host.wall = 1;
  host.underAttack = true;
  host.lighting.torch = 90;
  host.lighting.carried = "torch";
  const invader = mob(host.name, "wolf", 454, 160);
  invader.cd = w.t + 8;
  w.mobs.push(invader);
  const guestOnly = new Set([guest.id]);
  setPresence(w, guestOnly);
  command(w, guest, { op: "sleep", key: "dawn" });
  assert.equal(guest.sleepVote, "dawn");
  do advanceWorld(w, guestOnly);
  while (guest.sleepUntil);
  assert.equal(w.t, dayTicks);
  assert.equal(host.lighting.torch, 90);
  assert.equal(host.wallHP, 90);
  assert.equal(invader.cd - w.t, 8);
  assert.equal(host.rest, 100);
  assert.equal(host.residents[0].hungerTicks, 0);
  assert.ok(host.underAttack);
});

test("crossroads visits allow walking and intentional handoffs but no harvesting, stock access or wildlife attacks", () => {
  const { w, host, guest } = party();
  const crate = { ...site("crate", 0, 65), uid: host.nextSite++ };
  host.buildings.push(crate);
  host.storage.wood = 12;
  syncStorage(host);
  travel(guest, "Crossroads");
  const gate = doors(guest).find((d) => d.kind === host.name)!;
  guest.x = gate.x;
  guest.y = gate.y;
  command(w, guest, { op: "go", key: host.name, x: gate.x, y: gate.y });
  advance(w, 2, 0, 2);
  assert.equal(guest.zone, host.name);
  command(w, guest, { op: "go", key: "crate", x: 0, y: 65 });
  assert.equal(guest.openStorage, "");
  command(w, guest, { op: "take", key: "wood", y: 12 });
  const n = w.nodes.find((n) => n.zone === host.name && n.kind === "branch")!;
  guest.x = n.x;
  guest.y = n.y;
  command(w, guest, { op: "go", key: n.kind, x: n.x, y: n.y });
  command(w, guest, { op: "use" });
  w.drops.push({
    id: w.nextDrop++,
    kind: "wood",
    amount: 3,
    source: "tree",
    x: n.x,
    y: n.y,
    zone: n.zone,
  });
  command(w, guest, { op: "pickup" });
  assert.equal(n.ready, 0);
  assert.equal(guest.wood, 0);
  assert.equal(host.storage.wood, 12);
  host.x = n.x;
  host.y = n.y;
  host.wood = 1;
  command(w, host, {
    op: "dropStack",
    key: "wood",
    i: host.bag.findIndex((s) => s?.id === "wood"),
    y: 1,
  });
  command(w, guest, { op: "pickup" });
  assert.equal(guest.wood, 1);
  const tree = w.nodes.find((n) => n.zone === host.name && n.kind === "tree")!;
  command(w, guest, { op: "go", x: tree.x, y: tree.y });
  assert.ok(guest.target);
  command(w, guest, { op: "home" });
  assert.equal(guest.zone, host.name, "a legacy command cannot teleport a visitor");
});

test("a human must approve wood sales, and acceptance is atomic and single-use", () => {
  const { w, host, guest } = party();
  host.buildings.push({ ...site("crate", 0, 0), uid: host.nextSite++ });
  host.storage.wood = 18;
  syncStorage(host);
  guest.gold = 50;
  command(w, guest, { op: "trade", i: 0 });
  assert.equal(guest.tradeWith, 0);
  assert.equal(host.storage.wood, 18);
  command(w, host, { op: "declineTrade", i: 2 });
  assert.equal(guest.tradeWith, undefined);
  command(w, guest, { op: "trade", i: 0 });
  command(w, guest, { op: "cancelTrade" });
  command(w, host, { op: "acceptTrade", i: 2 });
  assert.equal(guest.gold, 50);
  command(w, guest, { op: "trade", i: 0 });
  guest.gold = 0;
  command(w, host, { op: "acceptTrade", i: 2 });
  assert.equal(host.storage.wood, 18);
  guest.gold = 50;
  command(w, host, { op: "acceptTrade", i: 2 });
  command(w, host, { op: "acceptTrade", i: 2 });
  assert.deepEqual(
    [guest.wood, host.storage.wood, guest.gold, host.gold],
    [10, 8, 40, 10],
  );
  command(w, guest, { op: "gift", i: 0 });
  assert.deepEqual([guest.gold, host.gold], [30, 20]);
  command(w, guest, { op: "trade", i: 0 });
  setPresence(w, new Set([2]));
  assert.equal(guest.tradeWith, undefined);
  command(w, guest, { op: "gift", i: 0 });
  assert.deepEqual([guest.gold, host.gold], [30, 20]);
});

test("player raids require an enabled world and online target, AI raids cannot attack offline players", () => {
  const { w, host, guest } = party();
  host.buildings.push({ ...site("tent", 120, 0), uid: host.nextSite++ });
  host.wallHP = 50;
  host.wall = 1;
  guest.food = 20;
  w.players[1].food = 20;
  command(w, guest, { op: "attack", i: 0 });
  assert.equal(guest.food, 20);
  assert.equal(host.raidAt, 0);
  w.pvp = true;
  setPresence(w, new Set([2]));
  command(w, guest, { op: "attack", i: 0 });
  command(w, w.players[1], { op: "attack", i: 0 });
  assert.equal(host.raidAt, 0);
  setPresence(w, new Set([0, 2]));
  command(w, guest, { op: "attack", i: 0 });
  assert.equal(host.raidAt, 400);
  assert.equal(guest.food, 5);
});

test("disconnect cancels targeting and shared chest access, no ghost can fight or earn loot", () => {
  const { w, host, guest } = party();
  travel(host, "Outskirts");
  travel(guest, "Outskirts");
  host.target = { x: 30, y: 40 };
  host.harvest = 4;
  host.focus = "tree";
  host.openChest = "cache-trail";
  host.sleepVote = "nap";
  const m = mob(host.zone, "wolf", 0, 60);
  m.threat = {
    target: 0,
    at: 3,
    x: 0,
    y: 60,
    origin: { x: 0, y: 60 },
    move: "Slam",
  };
  m.contributors = [0];
  w.mobs.push(m);
  setPresence(w, new Set([2]));
  assert.equal(host.openChest, "");
  assert.equal(host.target, null);
  assert.equal(host.sleepVote, "");
  assert.equal(host.harvest, -1);
  assert.equal(m.threat, undefined);
  hitMob(w, m, 1000, guest);
  assert.ok(w.drops.length);
  assert.ok(w.drops.every((d) => d.owner === guest.id));
  command(w, host, { op: "go", x: 90, y: 110 });
  assert.equal(host.target, null);
  w.t = daylightTicks;
  setPresence(w, new Set([0, 2]));
  assert.equal(host.invulnerable, w.t + 60);
  advance(w, 2, 0, 2);
  assert.equal(host.invulnerable - w.t, 58);
});
