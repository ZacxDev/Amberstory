import { travel as moveFixture } from "./world.ts";
import { test } from "node:test";
import assert from "node:assert/strict";
import { world, command, site, restoreWorld, tick } from "./world.ts";
import {
  containers,
  containerRoom,
  currentContainer,
  syncStorage,
  storageRoom,
} from "./storage.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { completeQuest } from "./quest-rewards.ts";
import { gearStack } from "./treasure.ts";
import { rollGear } from "./gear.ts";
import { spend } from "./inventory.ts";
import { foodForecast } from "./needs.ts";
import { upgradeReason, unlock } from "./construction.ts";
import { objective } from "./journal.ts";

test("the first bed belongs to the player, its pouch requires a local visit, and a second bedroll admits Fern", () => {
  const w = preset("bedroll").world,
    p = w.players[0];
  const b = p.buildings.find((b) => b.kind === "tent")!;
  assert.equal(containers(p)[0].capacity, 6);
  assert.equal(objective(p, w.t).reward, "bedroll");
  command(w, p, { op: "storeAll" });
  assert.equal(p.storage.food, 0);
  command(w, p, { op: "go", key: "tent", x: b.x, y: b.y });
  assert.equal(p.roomId, b.uid);
  const pouch = b.placed![1];
  p.x = pouch.x;
  p.y = pouch.y;
  command(w, p, { op: "use" });
  assert.ok(currentContainer(p));
  command(w, p, { op: "storeAll" });
  assert.equal(p.storage.food, 3);
  assert.equal(p.food, 0);
  command(w, p, { op: "furnish", key: "0-0", i: -1, x: -48, y: 72 });
  assert.equal(p.storage.fiber, 0);
  assert.ok("bedroll" in p.questHistory);
  assert.equal(p.townXP, 65);
  moveFixture(p, p.name);
  command(w, p, { op: "take", i: 1, key: "food", x: -1, y: 3 });
  assert.equal(p.food, 0);
  Object.assign(p, { x: 344, y: 180 });
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 1);
  assert.equal(p.townXP, 110);
  assert.equal(unlock(p, "crate"), "");
  assert.equal(p.storage.food, 5);
  assert.deepEqual(p.foodLog.spent, [3]);
  assert.equal(foodForecast(p).daily, 2);
});

test("individual shelves preserve exact positions, stacks and tool condition over save and reload", () => {
  const run = preset("storage"),
    w = run.world,
    p = w.players[0];
  const id = p.openStorage;
  command(w, p, { op: "store", key: "wood", i: 0, x: 5, y: 6 });
  command(w, p, { op: "stashItem", key: "axe", i: 3, x: 4 });
  assert.equal(p.bins[id][5]?.amount, 6);
  assert.equal(p.storage.wood, 18);
  assert.equal(p.wood, 2);
  const key = p.bins[id][4]!.stockKey!;
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  assert.equal(q.bins[id][4]?.stockKey, key);
  const other = q.buildings.find((b) => b.kind === "storehouse")!.placed![1];
  q.x = other.x;
  q.y = other.y;
  command(saved, q, { op: "use" });
  assert.notEqual(q.openStorage, id);
  command(saved, q, { op: "takeItem", i: 4, key, x: -1 });
  command(saved, q, { op: "take", i: 5, key: "wood", x: -1 });
  assert.equal(q.gearChest.length, 1);
  assert.equal(q.wood, 2);
  command(saved, q, { op: "store", key: "wood", i: 0, x: 3 });
  assert.equal(currentContainer(q)?.slots[3]?.amount, 2);
  const old = restoreWorld(JSON.parse(JSON.stringify(saved))),
    r = old.players[0];
  assert.equal(r.bins[id][5]?.amount, 6);
  r.x = -288;
  r.y = 68;
  command(old, r, { op: "use" });
  command(old, r, { op: "takeItem", key, i: 4, x: -1 });
  assert.equal(r.gearChest.length, 0);
  assert.equal(r.bag.find((s) => s?.id === "axe")?.tool?.hp, 100);
  command(old, r, { op: "take", key: "wood", i: 5, x: -1, y: 3 });
  assert.equal(r.wood, 3);
  assert.equal(r.storage.wood, 17);
  assert.equal(r.bins[id][5]?.amount, 3);
});

test("full containers accept only matching partials, retain rewards and release them when slots open", () => {
  const w = world(37, true),
    p = w.players[0];
  p.buildings = [{ ...site("crate", 0, 65), uid: 1 }];
  p.storage.wood = 199;
  p.wood = 5;
  p.food = 7;
  command(w, p, { op: "go", key: "crate", x: 0, y: 65 });
  command(w, p, { op: "storeAll" });
  assert.equal(p.storage.wood, 200);
  assert.equal(p.wood, 4);
  assert.equal(p.food, 7);
  assert.equal(storageRoom(p, "food"), 0);
  completeQuest(w, p, "fern");
  syncStorage(p);
  assert.equal(p.pending.food, 5);
  assert.equal(p.storage.food, 0);
  assert.ok(spend(p, { wood: 20 }));
  syncStorage(p);
  assert.equal(p.storage.food, 5);
  assert.equal(p.pending.food, 0);
  assert.equal(containerRoom(currentContainer(p)!, "food"), 15);
  p.buildings = [];
  tick(w);
  assert.equal(p.pending.food, 5);
  assert.equal(p.pending.wood, 180);
  assert.equal(p.openStorage, "");
  p.buildings.push({ ...site("crate", 0, 65), uid: 2 });
  tick(w);
  assert.equal(p.storage.wood, 180);
  assert.equal(p.storage.food, 5);
  assert.equal(p.pending.wood, 0);
});

test("unique gear counts once and cannot be taken remotely or duplicated after storage loss", () => {
  const run = preset("storage"),
    w = run.world,
    p = w.players[0];
  const item = gearStack(rollGear(p, 3, "rare", "Test", { id: "mail" }));
  const i = p.bag.push(item) - 1,
    uid = item.gear!.uid;
  command(w, p, { op: "stashGear", key: uid, i });
  assert.ok(currentContainer(p)!.slots.some((s) => s?.stockKey === uid));
  moveFixture(p, p.name);
  command(w, p, { op: "takeGear", key: uid, i: 0 });
  assert.equal(p.gearChest.length, 1);
  p.buildings = [];
  syncStorage(p);
  assert.equal(p.bins.overflow[0]?.stockKey, uid);
  p.buildings.push({ ...site("crate", 0, 65), uid: 19 });
  syncStorage(p);
  assert.deepEqual(
    containers(p).flatMap((c) => c.slots.filter((s) => s?.stockKey === uid))
      .length,
    1,
  );
  assert.equal(
    decodeRun(encodeRun(run)).world.players[0].gearChest[0].gear?.uid,
    uid,
  );
});

test("shelf upgrades and furnishing give physical space without awarding XP for moving", () => {
  const w = preset("storage").world,
    p = w.players[0],
    b = p.buildings.find((b) => b.kind === "storehouse")!;
  assert.match(upgradeReason(p, b), /level 4/);
  p.townXP = 1400;
  assert.equal(upgradeReason(p, b), "");
  const before = storageRoom(p, "gear");
  b.level = 2;
  syncStorage(p);
  assert.equal(storageRoom(p, "gear"), before + 16);
  p.plank = 3;
  p.wood = 2;
  command(w, p, { op: "furnish", key: "0-0", i: -1, x: 0, y: 72 });
  assert.equal(storageRoom(p, "gear"), before + 40);
  assert.equal(p.townXP, 1415);
  command(w, p, { op: "furnish", key: "0-1", i: 2, x: -24, y: 72 });
  assert.equal(p.townXP, 1415);
  assert.equal(containers(p).filter((c) => c.uid === b.uid).length, 3);
});

test("rearranging slots within a shelf keeps the town total and merges at twenty", () => {
  const w = preset("storage").world,
    p = w.players[0];
  command(w, p, { op: "store", key: "wood", i: 0, x: 5, y: 7 });
  command(w, p, { op: "moveStored", key: "wood", i: 5, x: 0 });
  const shelf = currentContainer(p)!;
  assert.equal(shelf.slots[0]?.amount, 19);
  assert.equal(shelf.slots[5], null);
  command(w, p, { op: "moveStored", key: "wood", i: 0, x: 1 });
  assert.equal(shelf.slots[0]?.id, "food");
  assert.equal(shelf.slots[1]?.id, "wood");
  assert.equal(p.storage.wood, 19);
  assert.equal(p.storage.food, 10);
});

test("the player’s occupied bed counts as shelter for a raid, but is unavailable to a recruit", () => {
  const w = preset("bedroll").world,
    p = w.players[0];
  p.wall = 1;
  p.wallHP = 90;
  command(w, p, { op: "raid" });
  assert.ok(p.raidAt > w.t);
  assert.equal(p.workers, 0);
});

test("quick stack only fills matching material stacks in the visited container", () => {
  const w = world(37, true),
    p = w.players[0];
  p.buildings = [{ ...site("crate", 0, 65), uid: 1 }];
  p.storage.wood = 19;
  p.storage.stone = 18;
  p.wood = 5;
  p.stone = 6;
  p.ore = 3;
  const item = gearStack(rollGear(p, 3, "rare", "Test", { id: "mail" }));
  p.bag.push(item);
  command(w, p, { op: "quickStack" });
  assert.equal(p.wood, 5);
  command(w, p, { op: "go", key: "crate", x: 0, y: 65 });
  command(w, p, { op: "quickStack" });
  command(w, p, { op: "quickStack" });
  assert.deepEqual([p.wood, p.stone, p.ore], [4, 4, 3]);
  assert.deepEqual([p.storage.wood, p.storage.stone, p.storage.ore], [20, 20, 0]);
  assert.equal(currentContainer(p)!.slots.filter(Boolean).length, 2);
  assert.ok(p.bag.includes(item));
});
