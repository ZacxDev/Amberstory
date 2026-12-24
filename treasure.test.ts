import { test } from "node:test";
import assert from "node:assert/strict";
import {
  command,
  world,
  player,
  mob,
  tick,
  restoreWorld,
  hurtPlayer,
  swingWeapon,
  site,
} from "./world.ts";
import {
  treasures,
  openTreasure,
  refillTicks,
  monsterLoot,
  gearStack,
} from "./treasure.ts";
import { rollGear, bonuses, validGear } from "./gear.ts";
import { drain } from "./feedback.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { capacity } from "./inventory.ts";
import { activeChest, isSpecial, lootChance, type Chest } from "./chests.ts";

const key = "cache-trail";
function gearIn(chest: Chest) {
  const stack = chest.slots.find((s) => s && !isSpecial(s) && s.gear);
  assert.ok(stack && !isSpecial(stack) && stack.gear);
  assert.ok(validGear(stack.gear));
  return stack.gear;
}

test("shared chests are rolled at creation, guarded by reach, and grant only one discovery", () => {
  const run = preset("loot"),
    w = run.world,
    p = w.players[0],
    q = player(2, false, 5174);
  assert.equal(w.chests.length, 4);
  const chest = w.chests.find((c) => c.key === key)!;
  const g = gearIn(chest);
  assert.equal(g.source, "Outskirts · Trail chest");
  assert.ok(g.level >= 2 && g.level <= 6);
  const open = () => openTreasure(w, p, key);
  const seed = p.lootSeed,
    gold = p.gold;
  p.x = 0;
  open();
  p.x = -300;
  p.roomId = 3;
  open();
  p.roomId = 0;
  p.dead = true;
  open();
  p.dead = false;
  assert.equal(p.lootSeed, seed);
  assert.equal(chest.open, false);
  assert.equal(p.skills.looting, 0);
  const copy = decodeRun(encodeRun(run));
  open();
  open();
  openTreasure(copy.world, copy.world.players[0], key);
  assert.deepEqual(copy.world.chests, w.chests);
  assert.equal(p.skills.looting, 10);
  assert.equal(drain(w).filter((e) => e.type === "latch").length, 2);
  assert.equal(activeChest(w, p), chest);
  assert.equal(w.drops.length, 0);
  assert.equal(p.gold, gold);
  assert.equal(treasures(p, w).find((c) => c.key === key)?.art, "trail-open");
  w.players.push(q);
  Object.assign(q, { zone: p.zone, x: p.x, y: p.y });
  openTreasure(w, q, key);
  assert.equal(q.skills.looting, 0);
  assert.equal(activeChest(w, q), chest);
  for (const hero of [q, p]) command(w, hero, { op: "takeLoot", key, i: 2 });
  assert.equal(q.bag[0]?.gear?.uid, g.uid);
  assert.equal(p.bag.length, 0);
  assert.equal(chest.slots[2], null);
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(loaded.chests, w.chests);
  assert.equal(loaded.players[2].bag[0]?.gear?.uid, g.uid);
});
test("a supply cache refills on simulation time only and guarded treasure exceeds the local range", () => {
  const { world: w } = preset("loot"),
    p = w.players[0];
  for (const [zone, high] of [
    ["Outskirts", 6],
    ["Deepwood", 12],
  ] as const) {
    p.zone = zone;
    const cache = treasures(p, w).find((s) => s.kind === "cache")!;
    Object.assign(p, { x: cache.x, y: cache.y });
    openTreasure(w, p, cache.key);
    w.t += refillTicks - 1;
    assert.ok(!treasures(p, w).some((s) => s.key === cache.key));
    w.t++;
    assert.ok(treasures(p, w).some((s) => s.key === cache.key));
    const refreshed = treasures(p, w).find((s) => s.key === cache.key)!;
    Object.assign(p, { x: refreshed.x, y: refreshed.y });
    openTreasure(w, p, cache.key);
    openTreasure(w, p, cache.key);
    const chest = treasures(p, w).find((s) => s.guarded)!;
    Object.assign(p, { x: chest.x, y: chest.y });
    const before = p.lootSeed;
    openTreasure(w, p, chest.key);
    assert.equal(p.lootSeed, before);
    assert.equal(p.opened[chest.key], undefined);
    w.mobs = w.mobs.filter((m) => m.guard !== chest.key);
    openTreasure(w, p, chest.key);
    const opened = activeChest(w, p)!;
    const gear = gearIn(opened);
    assert.ok(gear.level > high);
    assert.ok(!["common", "uncommon"].includes(gear.rarity));
    assert.equal(opened.open, true);
    assert.equal(p.skills.looting, zone === "Outskirts" ? 30 : 60);
  }
});

test("two contributors get independent rewards, exact damage includes armor and capped last hit", () => {
  const w = world(92),
    p = w.players[0],
    q = player(2, false, 92);
  w.players.push(q);
  const wolf = mob("Deepwood", "wolf", 250, 50);
  w.mobs = [wolf];
  assert.equal(wolf.level, 9);
  p.equipped.body = "mail";
  for (const a of [p, q])
    Object.assign(a, { x: 250, y: 50, zone: "Deepwood", dryFinds: 4 });
  tick(w);
  assert.equal(p.hp, 87);
  const incoming = drain(w).find((i) => i.type === "hurt");
  assert.equal(incoming?.damage, 13);
  assert.equal(incoming?.player, p.id);
  wolf.hp = 11;
  command(w, p, { op: "use" });
  command(w, q, { op: "use" });
  assert.deepEqual(
    drain(w)
      .filter((e) => e.type === "combat")
      .map((e) => [e.player, e.damage, e.final]),
    [
      [0, 10, false],
      [2, 1, true],
    ],
  );
  assert.deepEqual(
    w.drops.filter((d) => d.kind === "gear").map((d) => d.owner),
    [0, 2],
  );
  assert.ok(p.gold > 0 && q.gold > 0);
  assert.equal(w.mobs.length, 0);
});
test("personal gear survives a full pack, transfer, reload, and death without duplicating", () => {
  const run = preset("loot"),
    w = run.world,
    p = w.players[0];
  p.wood = 20 * capacity(p);
  p.dryFinds = 4;
  monsterLoot(w, p, { kind: "wolf", zone: p.zone, x: p.x, y: p.y, level: 5 });
  const drop = w.drops.find((d) => d.kind === "gear")!;
  assert.ok(drop.kind === "gear" && drop.gear);
  command(w, p, { op: "pickup", i: drop.id });
  assert.ok(w.drops.includes(drop));
  p.wood -= 20;
  command(w, p, { op: "pickup", i: drop.id });
  const uid = drop.gear.uid;
  const i = p.bag.findIndex((s) => s?.gear?.uid === uid);
  assert.ok(i >= 0);
  command(w, p, { op: "dropStack", i, key: drop.source, y: 1 });
  const publicDrop = w.drops.find(
    (d) => d.kind === "gear" && d.gear?.uid === uid,
  )!;
  assert.equal(publicDrop.owner, undefined);
  const q = player(2);
  Object.assign(q, { zone: publicDrop.zone, x: publicDrop.x, y: publicDrop.y });
  w.players.push(q);
  command(w, q, { op: "pickup", i: publicDrop.id });
  command(w, p, { op: "pickup", i: publicDrop.id });
  hurtPlayer(q, 1000);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.equal(saved.players[2].bag[0]?.gear?.uid, uid);
  assert.ok(!saved.players[0].bag.some((s) => s?.gear?.uid === uid));
  assert.ok(saved.players[2].dead);
});

test("level-scaled gear affects combat, defense, trade and harvesting", () => {
  const w = world(42),
    p = w.players[0];
  const g = rollGear(p, 3, "epic", "Fixture", { id: "beret" });
  g.base = { stat: "damage", value: 4 };
  g.mods = [
    { stat: "armor", value: 2 },
    { stat: "trade", value: 20 },
    { stat: "gathering", value: 50 },
  ];
  p.equipped.hat = "beret";
  p.wornGear.hat = g;
  const d = g.durability!;
  assert.equal(swingWeapon(w, p, w.mobs[0]), 14);
  assert.equal(hurtPlayer(p, 9), 7);
  assert.equal(g.durability, d - 1);
  p.buildings.push(site("tent", 0, 140));
  p.customized = true;
  p.gold = 20;
  command(w, p, { op: "outfit", key: "scout" });
  assert.equal(p.gold, 14);
  p.cool = 0;
  const rock = w.nodes.find((n) => n.kind === "rock" && n.zone === p.zone)!;
  p.equipped.pickaxe = "pickaxe";
  p.toolCondition.pickaxe = { hp: 100, reinforced: false };
  Object.assign(p, { x: rock.x, y: rock.y });
  command(w, p, { op: "go", key: rock.kind, x: rock.x, y: rock.y });
  tick(w);
  assert.equal(p.cool - w.t, 8);
  g.durability = 0;
  assert.equal(bonuses(p).damage, 0);
});
test("monster and loot state migrate without healing wounds or changing an old equipped tool", () => {
  const raw = JSON.parse(JSON.stringify(preset("loot").world));
  const p = raw.players[0];
  delete p.wornGear;
  delete p.opened;
  delete p.gems;
  delete p.gearChest;
  delete p.lootSeed;
  delete p.gearSerial;
  for (const m of [...raw.mobs, ...raw.boars]) {
    delete m.level;
    delete m.guard;
  }
  raw.mobs[0].hp = 12;
  const saved = restoreWorld(raw);
  assert.equal(saved.mobs[0].hp, 12);
  assert.equal(saved.mobs[0].level, 9);
  assert.equal(saved.boars[0].level, 1);
  assert.equal(saved.players[0].equipped.spear, "spear");
  assert.deepEqual(saved.players[0].gearChest, []);
  assert.ok(treasures(saved.players[0], saved).some((s) => s.guarded));
});
test("generated equipment cannot be duplicated through an imported checkpoint", () => {
  const run = preset("gear"),
    p = run.world.players[0];
  p.gearChest.push(p.bag[0]!);
  assert.throws(() => decodeRun(encodeRun(run)));
});
test("bad luck cannot starve a run of gear and a rare result resets the counter", () => {
  const { world: w } = preset("loot"),
    p = w.players[0];
  p.dryGear = 5;
  p.dryFinds = 4;
  monsterLoot(w, p, w.mobs[2]);
  const d = w.drops.at(-1)!;
  assert.ok(
    d.kind === "gear" &&
      d.gear &&
      !["common", "uncommon"].includes(d.gear.rarity),
  );
  assert.equal(p.dryFinds, 0);
  assert.equal(p.dryGear, 0);
});

test("chest slots preserve partial stacks, retain overflow and reject stale or distant requests", () => {
  const { world: w } = preset("loot"),
    p = w.players[0];
  openTreasure(w, p, key);
  const chest = activeChest(w, p)!;
  chest.slots[6] = { id: "stone", amount: 17 };
  p.wood = (capacity(p) - 1) * 20;
  p.stone = 19;
  const take = { op: "takeLoot", key, i: 6, x: -1 };
  for (const y of [-1, 0.5, 18]) command(w, p, { ...take, y });
  assert.equal(p.stone, 19);
  command(w, p, take);
  assert.equal(p.stone, 20);
  assert.equal(chest.slots[6]?.amount, 16);
  const uid = gearIn(chest).uid;
  command(w, p, { op: "takeAllLoot", key });
  assert.equal(gearIn(chest).uid, uid);
  assert.equal(chest.slots[6]?.amount, 16);
  const put = { op: "putLoot", key, i: 0, x: 8, y: 6 };
  command(w, p, put);
  assert.equal(chest.slots[8]?.amount, 6);
  assert.equal(p.wood, (capacity(p) - 1) * 20 - 6);
  command(w, p, { op: "moveLoot", key, i: 8, x: 9, y: 2 });
  assert.equal(chest.slots[9]?.amount, 2);
  assert.equal(chest.slots[8]?.amount, 4);
  const before = JSON.stringify(chest);
  p.x = 400;
  command(w, p, { op: "takeAllLoot", key });
  command(w, p, put);
  assert.equal(JSON.stringify(chest), before);
  tick(w);
  p.x = -300;
  command(w, p, put);
  assert.equal(JSON.stringify(chest), before);
});

test("gear and unique specials stay in shared slots until claimed once, including duplicate patterns", () => {
  const run = preset("loot"),
    w = run.world,
    p = w.players[0];
  openTreasure(w, p, key);
  const chest = activeChest(w, p)!;
  const uid = gearIn(chest).uid;
  command(w, p, { op: "takeLoot", key, i: 2, x: 7 });
  assert.equal(p.bag[7]?.gear?.uid, uid);
  command(w, p, { op: "putLoot", key, i: 7, x: 6 });
  assert.equal(p.bag[7], null);
  command(w, p, { op: "moveLoot", key, i: 6, x: 11 });
  chest.slots[7] = { id: "gold", amount: 15 };
  chest.slots[8] = { id: "gem", gem: "ruby", amount: 1 };
  chest.slots[9] = { id: "recipe", recipe: "mail", amount: 1 };
  const gold = p.gold;
  p.recipes.push("mail");
  command(w, p, { op: "takeLoot", key, i: 7, y: 4 });
  assert.equal(p.gold, gold + 4);
  assert.equal(chest.slots[7]?.amount, 11);
  for (const i of [7, 8, 9, 7, 8, 9]) command(w, p, { op: "takeLoot", key, i });
  assert.equal(p.gold, gold + 15);
  assert.equal(p.gems.ruby, 1);
  assert.equal(chest.slots[9]?.id, "recipe");
  const copy = decodeRun(encodeRun(run));
  const q = copy.world.players[0],
    c = copy.world.chests.find((c) => c.key === key)!;
  assert.equal(gearIn(c).uid, uid);
  command(copy.world, q, { op: "takeLoot", key, i: 11 });
  assert.equal(q.bag.filter((s) => s?.gear?.uid === uid).length, 1);
  assert.equal(c.slots[11], null);
});

test("Looting bonus is capped and cannot be farmed by opening the same container", () => {
  const { world: w } = preset("loot"),
    p = w.players[0];
  const chest = w.chests.find((c) => c.key === key)!;
  const amount = chest.slots[1]!.amount;
  p.skills.looting = 50;
  assert.equal(lootChance(p), 5);
  p.skills.looting = 5000;
  assert.equal(lootChance(p), 50);
  p.lootSeed = 0;
  openTreasure(w, p, key);
  const seed = p.lootSeed;
  assert.equal(chest.slots[1]!.amount, amount + 1);
  for (let n = 0; n < 10; n++) openTreasure(w, p, key);
  assert.equal(p.lootSeed, seed);
  assert.equal(p.skills.looting, 5010);
  assert.equal(chest.slots[1]!.amount, amount + 1);
});

test("old claimed finds migrate empty without re-paying XP, unclaimed finds roll exactly once", () => {
  const old = JSON.parse(encodeRun(preset("loot")));
  delete old.world.chests;
  const p = old.world.players[0];
  delete p.skills.looting;
  delete p.openChest;
  p.opened[key] = -1;
  const campaign = restoreWorld(structuredClone(old.world));
  const w = decodeRun(JSON.stringify(old)).world;
  assert.deepEqual(campaign.chests, w.chests);
  const actor = w.players[0],
    before = actor.gearSerial;
  openTreasure(w, actor, key);
  assert.equal(actor.skills.looting, 0);
  assert.ok(activeChest(w, actor)!.slots.every((s) => !s));
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(loaded.chests, w.chests);
  assert.equal(loaded.players[0].gearSerial, before);
});

test("checkpoint import rejects duplicate chests, forged slots and equipment copied into another inventory", () => {
  const run = preset("loot"),
    w = run.world;
  const first = w.chests[0];
  w.chests.push(first);
  assert.throws(() => decodeRun(encodeRun(run)));
  w.chests.pop();
  const missing = w.chests.pop()!;
  assert.throws(() => decodeRun(encodeRun(run)));
  w.chests.push(missing);
  first.slots[9] = first.slots[2];
  assert.throws(() => decodeRun(encodeRun(run)));
  first.slots[9] = { id: "wood", amount: -1 };
  assert.throws(() => decodeRun(encodeRun(run)));
  first.slots[9] = null;
  w.players[0].bag.push(gearStack(gearIn(first)));
  assert.throws(() => decodeRun(encodeRun(run)));
});
