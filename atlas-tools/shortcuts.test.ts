// The game skips work when nothing has changed since the last tick. These check
// that it notices when something has.
import assert from "node:assert/strict";
import test from "node:test";
import { maxStack } from "../inventory.ts";
import { preset } from "../playtest.ts";
import { waypoint } from "../resident-routing.ts";
import { syncStorage } from "../storage.ts";

const town = () => preset("town").world.players[0];
const slots = (p: ReturnType<typeof town>) => Object.values(p.bins).flat();

test("goods waiting for space move in as soon as there is some", () => {
  const p = town();
  syncStorage(p);
  assert.ok(slots(p).includes(null));
  p.pending.stone += 3;
  syncStorage(p);
  assert.equal(p.pending.stone, 0, "an empty slot was free");

  p.storage.wood += 5000;
  syncStorage(p);
  const waiting = p.pending.wood;
  assert.ok(waiting > 0 && !slots(p).includes(null));
  const before = structuredClone(p.bins);
  syncStorage(p);
  assert.equal(p.pending.wood, waiting);
  assert.deepEqual(p.bins, before);

  // Leave part of one stack free, with nothing waiting, and then add more.
  p.pending.wood = 0;
  p.storage.wood -= 5;
  syncStorage(p);
  assert.ok(slots(p).some((s) => s?.id === "wood" && s.amount === maxStack("wood") - 5));
  p.pending.wood = 3;
  syncStorage(p);
  assert.equal(p.pending.wood, 0, "a stack had room");
});

test("shelves follow the totals, the equipment and the buildings", () => {
  const p = town();
  syncStorage(p);
  p.storage.food--;
  syncStorage(p);
  const shelved = () => slots(p).reduce((n, s) => n + (s?.id === "food" ? s.amount : 0), 0);
  assert.equal(shelved(), p.storage.food);
  p.gearChest.push({ id: "axe", amount: 1, stockUid: "k-0-9999" } as (typeof p.gearChest)[number]);
  syncStorage(p);
  assert.ok(slots(p).some((s) => s?.stockKey === "k-0-9999"));
  p.gearChest.pop();
  syncStorage(p);
  assert.ok(!slots(p).some((s) => s?.stockKey === "k-0-9999"));
  const store = p.buildings.find((b) => b.kind === "storehouse")!;
  p.buildings.splice(p.buildings.indexOf(store), 1);
  syncStorage(p);
  assert.ok(!Object.keys(p.bins).some((id) => id.startsWith(store.uid + "-")));
  // An empty crate leaves no goods behind to notice.
  const crate = { ...p.buildings[0], kind: "crate" as const, uid: 9999, placed: undefined };
  p.buildings.push(crate);
  p.pending.food = 0;
  syncStorage(p);
  for (const s of p.bins["9999--1"]) if (s) p.storage[s.id as "food"] -= s.amount;
  p.bins["9999--1"].fill(null);
  syncStorage(p);
  assert.ok(p.bins["9999--1"].every((s) => !s));
  p.buildings.pop();
  syncStorage(p);
  assert.ok(!p.bins["9999--1"]);
});

test("a walker with no way through tries again once the way is clear", () => {
  const p = town();
  const farm = p.buildings.find((b) => b.kind === "farm")!;
  // Behind another building, so that even an open way leads around it.
  const between = p.buildings.find((b) => b.kind === "house")!;
  const stuck = () => {
    const walker = {
      x: between.x + (between.x - farm.x) * 0.2,
      y: between.y + (between.y - farm.y) * 0.2,
    };
    // The spot that the farm's own walls enclose, rather than the farm.
    const goal = { x: farm.x, y: farm.y };
    const way = (to = { ...goal }) => waypoint(p, walker, to);
    for (let i = 0; i < 3; i++) assert.equal(way(), undefined);
    return way;
  };
  assert.ok(stuck()(farm), "the farm itself can be reached");
  let way = stuck();
  farm.x += 200;
  assert.ok(way(), "the farm moved away");
  farm.x -= 200;
  way = stuck();
  p.buildings.splice(p.buildings.indexOf(farm), 1);
  assert.ok(way(), "the farm is gone");
});
