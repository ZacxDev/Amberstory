import {stationSite} from "./stations.ts";
import {gearStack} from "./treasure.ts";
import { collect } from "./exchange-fixture.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { availableToolIndex, toolError } from "./tools.ts";
import {
  world,
  site,
  command,
  tick,
  restoreWorld,
  type Player,
} from "./world.ts";
import { catalog, isTool, type Item } from "./equipment.ts";
import {
  bonuses,
  equipReason,
  gearCommand,
  gearReason,
  gearStats,
  compatibleGem,
  improvement,
  improvementRecipes,
  gems,
  randomLoot,
  rarities,
  rollGear,
  setCounts,
  shopCost,
  uniqueBonus,
  validGear,
  wearGear,
  type Gear,
} from "./gear.ts";

function fixture() {
  const w = world(),
    p = w.players[0];
  w.players = [p];
  p.customized = true;
  p.lootSeed = 312673;
  return { w, p };
}
function stash(p: Player, g: Gear) {
  p.bag.push(gearStack(g));
}
function wear(p: Player, g: Gear) {
  const slot = catalog[g.id].slot;
  p.wornGear[slot] = g;
  p.equipped[slot] = g.id;
}
test("tier bounds, distinct modifiers, item IDs and rolls survive a serialized stream", () => {
  const { p } = fixture();
  const ranges = [
    [0, 0],
    [0, 1],
    [1, 1],
    [1, 2],
    [2, 3],
    [3, 3],
  ];
  const ids = new Set<string>();
  for (const [tier, rarity] of rarities.entries()) {
    const seen = new Set<number>();
    for (let n = 0; n < 80; n++) {
      const copy = JSON.parse(JSON.stringify(p));
      const g = rollGear(p, 8, rarity, "Deepwood");
      assert.deepEqual(g, rollGear(copy, 8, rarity, "Deepwood"));
      assert.equal(p.lootSeed, copy.lootSeed);
      assert.ok(validGear(g));
      assert.equal(g.level, 8);
      assert.equal(g.requiredLevel, 8);
      assert.equal(g.source, "Deepwood");
      assert.ok(!ids.has(g.uid));
      ids.add(g.uid);
      seen.add(g.mods.length);
      assert.equal(
        new Set([g.base, ...g.mods].map((m) => m.stat)).size,
        g.mods.length + 1,
      );
      assert.ok(
        g.sockets.length >= ranges[tier][0] &&
          g.sockets.length <= ranges[tier][1],
      );
      assert.equal(g.durability === undefined, isTool(g.id));
    }
    assert.deepEqual(seen, new Set([tier, tier + 1]));
  }
  for (let i = 0; i < 500; i++) {
    const u = randomLoot(p);
    assert.ok(u >= 0 && u < 1);
  }
});
test("higher-level items scale and require player and skill levels separately", () => {
  const { p } = fixture();
  const low = rollGear(p, 1, "common", "Camp", { id: "axe" });
  const high = rollGear(p, 5, "epic", "Deepwood", { id: "axe" });
  assert.ok(high.base.value > low.base.value);
  high.requiredSkills = { logging: 3, carrying: 2 };
  assert.match(equipReason(p, high), /level 5/);
  p.xp = 1000;
  assert.match(equipReason(p, high), /logging/);
  p.skills.logging = 100;
  assert.match(equipReason(p, high), /carrying/);
  p.skills.carrying = 50;
  assert.equal(equipReason(p, high), "");
  for (const invalid of [
    { id: "wood" },
    { mods: [null] },
    { requiredSkills: { combat: -1 } },
    { sockets: ["obsidian"] },
    { durability: 1 },
    { locked: 1 },
    { unique: "invented" },
    { name: "<b>" },
  ]) {
    assert.equal(validGear({ ...high, ...invalid }), false);
  }
});
test("unique powers and two- and four-piece sets grant real bonuses only on working gear", () => {
  const { p } = fixture();
  const slots: Item[] = ["beret", "mitts", "hikers", "trail"];
  for (const [set, first, second] of [
    ["Deepwood Hunter", "beastDamage", "critDamage"],
    ["Iron Sentinel", "armor", "knockbackResist"],
    ["Timberland Pioneer", "gathering", "extraYield"],
    ["Merchant's Fortune", "gold", "trade"],
  ] as const) {
    p.wornGear = {};
    for (const [i, id] of slots.entries()) {
      const g = rollGear(p, 1, "common", "Set trial", { id, set });
      g.mods = [];
      wear(p, g);
      assert.equal(setCounts(p)[set], i + 1);
      const totals = bonuses(p);
      assert.equal(totals[first] > 0, i >= 1);
      assert.equal(
        totals[second] >
          (second === "knockbackResist" && i === 3 ? g.base.value : 0),
        i >= 3,
      );
    }
    p.wornGear.hat!.durability = 1;
    wearGear(p);
    assert.equal(setCounts(p)[set], 3);
  }
  const g = rollGear(p, 5, "legendary", "Deepwood", {
    unique: true,
    id: "hammer",
  });
  const power = uniqueBonus(g)!;
  const ordinary = gearStats({ ...g, unique: undefined });
  assert.equal(gearStats(g)[power.stat], ordinary[power.stat] + power.value);
  p.wornGear = {};
  wear(p, g);
  p.toolCondition.hammer = { hp: 1, reinforced: false };
  assert.ok(bonuses(p).buildSpeed > 0);
  p.toolCondition.hammer.hp = 0;
  assert.equal(bonuses(p).buildSpeed, 0);
});
test("bounded bonuses keep high-level gear and shop discounts within limits", () => {
  const { p } = fixture();
  for (const id of ["mail", "beret", "mitts", "hikers", "greaves"] as const) {
    const g = rollGear(p, 30, "mythic", "Hoard", { id, set: "Iron Sentinel" });
    g.mods = [
      { stat: "trade", value: 15 },
      { stat: "damage", value: 10 },
      { stat: "crit", value: 20 },
      { stat: "armor", value: 4 },
      { stat: "speed", value: 15 },
    ];
    wear(p, g);
  }
  const total = bonuses(p);
  assert.equal(total.damage, 24);
  assert.equal(total.crit, 45);
  assert.equal(total.speed, 35);
  assert.equal(total.armor, 8);
  assert.equal(total.trade, 25);
  assert.equal(shopCost(p, 100), 75);
  assert.equal(shopCost(p, 0), 0);
});
function bench(p: Player) {
  p.zone = p.name;
  p.questHistory.patrol = 0;
  const b = site("bench", p.x, p.y);
  p.buildings.push(b);
  return b;
}
function forge(p: Player) {
  p.buildings.push(site("forge", 180, 65));
  p.specialists.push("forge");
  p.zone = p.name + "/forge";
}
test("physical part recipes recheck patrol, proximity, pack room and resources before spending", () => {
  const { w, p } = fixture();
  const b = bench(p);
  delete p.questHistory.patrol;
  const c = { op: "craftPart", key: "binding" };
  p.storage.fiber = 2;
  command(w, p, c);
  assert.equal(p.craft, null);
  p.questHistory.patrol = 0;
  command(w, p, { ...c, key: "toString" });
  assert.equal(p.craft, null);
  command(w, p, c);
  command(w, p, {op:"craftHeld",i:1});
  for (let n = 0; n < 79; n++) tick(w);
  p.x += 280;
  tick(w);
  assert.equal(p.binding, 0);
  assert.equal(p.storage.fiber, 2);
  p.x = b.x;
  p.storage.fiber = 1;
  tick(w);
  assert.equal(p.binding, 0);
  p.storage.fiber = 2;
  p.wood = 480;
  tick(w);
  assert.equal(p.binding, 0);
  const bIndex = p.buildings.indexOf(b);
  const pickup = {
    op: "collectCraft",
    key: "binding",
    i: 0,
    x: -1,
    y: b.uid || -(bIndex + 1),
  };
  command(w, p, pickup);
  assert.equal(b.finished?.[0]?.id, "binding");
  p.wood = 2;
  collect(w, "binding");
  assert.equal(p.storage.fiber, 0);
  assert.equal(p.binding, 1);
  p.stone = 2;
  p.ore = 1;
  for (const key of ["spearhead", "fitting"]) {
    command(w, p, { ...c, key });
    command(w, p, {op:"craftHeld",i:1});
    for (let n = 0; n < 80; n++) tick(w);
    collect(w, key as "spearhead" | "fitting");
  }
  assert.equal(p.wood + p.ore + p.stone, 0);
  assert.equal(p.spearhead, 1);
  assert.equal(p.fitting, 1);
});
test("workbench repairs pack tools, recovers components once and teaches a deterministic improvement", () => {
  const { w, p } = fixture();
  bench(p);
  const g = rollGear(p, 3, "rare", "Reed’s practice spear", { id: "spear" });
  stash(p, g);
  const condition = { hp: 60, reinforced: false };
  p.bag[0]!.tool = condition;
  command(w,p,{op:"putWork",key:g.uid,i:0});
  const repair = { op: "repairGear", key: g.uid, i: -2 };
  p.storage.binding = 2;
  gearCommand(w, p, { ...repair, op: "salvageGear", x: 1 });
  assert.equal(stationSite(p)!.workItem?.gear?.uid, g.uid);
  gearCommand(w, p, repair);
  gearCommand(w, p, repair);
  assert.equal(condition.hp, 80);
  assert.equal(p.storage.binding, 1);
  assert.ok(Object.hasOwn(p.questHistory, "repair"));
  const salvage = { ...repair, op: "salvageGear", x: 1 };
  gearCommand(w, p, { ...salvage, x: 0 });
  assert.equal(p.spearhead, 0);
  gearCommand(w, p, salvage);
  gearCommand(w, p, salvage);
  assert.equal(p.spearhead, 3);
  assert.ok(Object.hasOwn(p.questHistory, "salvage"));
  const next = rollGear(p, 3, "rare", "Camp", { id: "spear" });
  next.mods = [
    { stat: "preserve", value: 2 },
    { stat: "knockback", value: 1 },
  ];
  stash(p, next);
  command(w,p,{op:"putWork",key:next.uid,i:p.bag.length-1});
  const c = {
    op: "improveGear",
    key: next.uid,
    i: -2,
    x: 1,
    y: 2,
  };
  const seed = p.lootSeed;
  assert.equal(gearCommand(w, p, { ...c, op: "rerollGear" }), false);
  for (const bad of [
    { x: 0.5 },
    { x: 10 },
    { y: 2.1 },
    { y: 88 },
    { key: "stale" },
  ])
    gearCommand(w, p, { ...c, ...bad });
  assert.equal(p.spearhead, 3);
  assert.equal(p.storage.binding, 1);
  assert.equal(gearReason(p, c), "");
  gearCommand(w, p, c);
  assert.deepEqual(next.mods, [
    { stat: "preserve", value: 2 },
    improvement(next, 0),
  ]);
  assert.equal(p.spearhead, 2);
  assert.equal(p.storage.binding, 0);
  assert.equal(p.lootSeed, seed);
  p.storage.binding = 1;
  gearCommand(w, p, { ...c, x: 0 });
  assert.equal(p.storage.binding, 1);
  assert.equal(p.spearhead, 2);
});
test("jeweler checks blade, gem and distance; recovered sockets go back once", () => {
  const { w, p } = fixture();
  const g = rollGear(p, 3, "rare", "Camp", { id: "spear" });
  stash(p, g);
  const gem = gems.find((a) => compatibleGem(g, a))!;
  const socket = { op: "socketGear", i: -2, key: g.uid, x: gems.indexOf(gem) };
  p.gems[gem] = 2;
  p.buildings.push(site("jeweler", p.x, p.y));
  gearCommand(w, p, socket);
  assert.equal(p.gems[gem], 2);
  p.questHistory.blade = 0;
  p.x += 240;
  gearCommand(w, p, socket);
  assert.equal(p.gems[gem], 2);
  p.x -= 240;
  command(w,p,{op:"putWork",key:g.uid,i:0});
  gearCommand(w, p, socket);
  gearCommand(w, p, socket);
  assert.equal(p.gems[gem], 1);
  assert.deepEqual(g.sockets, [gem]);
  assert.ok(Object.hasOwn(p.questHistory, "inlay"));
  command(w,p,{op:"takeWork",key:g.uid});
  p.x += 240;
  bench(p);
  command(w,p,{op:"putWork",key:g.uid,i:0});
  const salvage = { ...socket, op: "salvageGear", x: 1 };
  gearCommand(w, p, salvage);
  gearCommand(w, p, salvage);
  assert.equal(p.gems[gem], 2);
  assert.equal(p.questHistory.salvage, undefined);
});
test("chest preserves tool condition and item identity; equipped repairs respect wear", () => {
  const { w, p } = fixture();
  const g = rollGear(p, 1, "uncommon", "Trial", { id: "axe" });
  stash(p, g);
  const stack = p.bag[0]!;
  stack.tool = { hp: 17, reinforced: true };
  const store = { op: "stashGear", key: g.uid, i: 0 };
  p.zone = "Deepwood";
  gearCommand(w, p, store);
  assert.equal(p.gearChest.length, 0);
  p.zone = p.name;
  gearCommand(w, p, store);
  assert.equal(p.bag[0], null);
  assert.equal(p.gearChest[0].gear?.uid, g.uid);
  assert.ok(!g.locked);
  gearCommand(w, p, { ...store, op: "takeGear" });
  assert.equal(p.gearChest.length, 0);
  assert.ok(!g.locked);
  assert.equal(p.bag[0], stack);
  const hat = rollGear(p, 1, "rare", "Camp", { id: "beret" });
  wear(p, hat);
  hat.durability = hat.maxDurability! - 41;
  bench(p);
  p.storage.binding = 3;
  command(w,p,{op:"putWork",key:hat.uid,i:-1});
  gearCommand(w, p, { op: "repairGear", i: -2, key: hat.uid });
  assert.equal(hat.durability, hat.maxDurability);
  assert.equal(p.storage.binding, 1);
});
test("forge patterns use the shared idle clock and revalidate before spending", () => {
  const { w, p } = fixture();
  forge(p);
  Object.assign(p.storage, { ironBar: 2, leather: 2, fiber: 3 });
  command(w, p, { op: "craftGear", key: "mail" });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(p.craft, null);
  p.recipes.push("mail");
  command(w, p, { op: "craftGear", key: "mail" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let n = 0; n < 79; n++) tick(w);
  assert.equal(p.storage.ironBar, 2);
  p.storage.ironBar = 0;
  for (let n = 0; n < 3; n++) tick(w);
  assert.equal(p.storage.leather, 2);
  p.storage.ironBar = 2;
  p.zone = p.name;
  tick(w);
  assert.equal(p.storage.ironBar, 2);
  p.zone = p.name + "/forge";
  tick(w);
  assert.equal(p.storage.ironBar + p.storage.leather, 0);
  collect(w, "mail");
  assert.equal(p.bag[0]?.gear?.rarity, "rare");
  assert.equal(p.bag[0]?.id, "mail");
  assert.ok(validGear(p.bag[0]?.gear));
  assert.equal(equipReason(p, p.bag[0].gear), "");
  assert.equal(p.craft, null);
  p.storage.leather = 1;
  command(w, p, { op: "craftGear", key: "beret" });
  command(w, p, { op: "craftHeld", i: 1 });
  tick(w);
  command(w, p, { op: "cancelCraft" });
  assert.equal(p.storage.fiber, 3);
  assert.equal(p.craft, null);
});

test("locked-by-level tools never hide the starter recipe or bypass equip requirements", () => {
  const { w, p } = fixture();
  const g = rollGear(p, 6, "rare", "Deepwood", { id: "axe" });
  g.requiredSkills = { logging: 2 };
  p.bag[0] = {
    id: "axe",
    tool: { hp: 12, reinforced: false },
    amount: 1,
    gear: g,
  };
  assert.equal(availableToolIndex(p, "axe"), -1);
  assert.match(toolError(p, "axe"), /craft/);
  command(w, p, { op: "equip", key: "axe", i: 0 });
  assert.equal(p.equipped.axe, undefined);
  p.xp = 2000;
  command(w, p, { op: "equip", key: "axe", i: 0 });
  assert.equal(p.equipped.axe, undefined);
  p.bag[1] = { id: "axe", tool: { hp: 100, reinforced: false }, amount: 1 };
  assert.equal(availableToolIndex(p, "axe"), 1);
  p.skills.logging = 50;
  assert.equal(availableToolIndex(p, "axe"), 0);
  command(w, p, { op: "equip", key: "axe", i: 0 });
  assert.equal(p.wornGear.axe?.uid, g.uid);
  assert.equal(p.toolCondition.axe?.hp, 12);
  command(w, p, { op: "equip", key: "axe", i: 1 });
  assert.equal(p.wornGear.axe, undefined);
  assert.equal(p.bag[1]?.gear?.uid, g.uid);
  assert.equal(p.bag[1]?.tool?.hp, 12);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(saved.players[0].bag[1]?.gear, g);
  assert.deepEqual(
    rollGear(saved.players[0], 4, "epic", "Camp"),
    rollGear(p, 4, "epic", "Camp"),
  );
});

test("armor gains durability even at the protection cap and stops charging at +5", () => {
  const { w, p } = fixture();
  const body = rollGear(p, 5, "epic", "Forge", { id: "mail" });
  wear(p, body);
  const start = body.maxDurability!;
  wearGear(p);
  p.storage.fitting = 20;
  p.storage.binding = 10;
  forge(p);
  p.xp=5000;
  body.requiredSkills={};
  command(w,p,{op:"putWork",key:body.uid,i:-1});
  for (let i = 0; i < 6; i++)
    command(w, p, { op: "upgradeGear", key: body.uid, i: -2 });
  command(w,p,{op:"equipWork",key:body.uid});
  assert.equal(body.upgrade, 5);
  assert.equal(p.storage.fitting, 5);
  assert.equal(p.storage.binding, 5);
  assert.ok(Object.hasOwn(p.questHistory, "enhance"));
  assert.equal(bonuses(p).armor, 3);
  assert.equal(body.maxDurability, start + 50);
  assert.equal(body.durability, start + 49);
  assert.ok(validGear(body));
});

test("Ember teaches advanced improvements only after the blade and only charges for real changes", () => {
  const { w, p } = fixture();
  const g = rollGear(p, 4, "rare", "Camp", { id: "spear" });
  stash(p, g);
  g.mods = [
    { stat: "knockback", value: 1 },
    { stat: "preserve", value: 2 },
  ];
  const heavy = improvementRecipes.findIndex((r) => r.name === "Heavy");
  const c = { op: "improveGear", i: -2, x: 0, y: heavy + 2, key: g.uid };
  p.storage.spearhead = p.storage.binding = 3;
  forge(p);
  command(w,p,{op:"putWork",key:g.uid,i:0});
  command(w, p, c);
  assert.equal(g.mods[0].value, 1);
  p.questHistory.blade = 0;
  p.zone = p.name;
  command(w, p, c);
  assert.equal(g.mods[0].value, 1);
  p.zone = p.name + "/forge";
  command(w, p, c);
  assert.deepEqual(g.mods[0], improvement(g, heavy));
  command(w, p, c);
  command(w, p, { ...c, x: 1 });
  assert.equal(p.storage.binding, 2);
  assert.equal(p.storage.spearhead, 2);
  assert.ok(validGear(g));
});

test("generated tools use the workshop for maintenance, standard field repairs cannot bypass it", () => {
  const { w, p } = fixture();
  bench(p);
  const g = rollGear(p, 1, "uncommon", "Reed’s practice spear", {
    id: "spear",
  });
  wear(p, g);
  p.toolCondition.spear = { hp: 60, reinforced: false };
  Object.assign(p.storage, {
    stone: 10,
    ore: 10,
    fiber: 10,
    plank: 10,
    binding: 1,
  });
  for (const op of ["repairTool", "oreRepair", "upgradeTool"])
    command(w, p, { op, key: "spear" });
  assert.equal(p.toolCondition.spear.hp, 60);
  assert.equal(p.storage.stone, 10);
  command(w,p,{op:"putWork",key:g.uid,i:-1});
  command(w,p,{op:"repairGear",key:g.uid,i:-2});
  command(w,p,{op:"equipWork",key:g.uid});
  assert.equal(p.toolCondition.spear.hp, 80);
  assert.equal(p.storage.binding, 0);
});

test("workbench jobs survive a checkpoint and reject unknown recipes or invalid timers", () => {
  const run = preset("repair-lesson");
  const w = run.world,
    p = w.players[0];
  command(w, p, { op: "craftPart", key: "binding" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 40; i++) tick(w);
  assert.equal(p.craft?.elapsed, 40);
  const saved = decodeRun(encodeRun(run)).world;
  command(saved, saved.players[0], { op: "craftHeld", i: 1 });
  for (let i = 0; i < 40; i++) tick(saved);
  collect(saved, "binding");
  assert.equal(saved.players[0].binding, 1);
  for (const invalid of [
    { id: "mail-shirt" },
    { elapsed: 80 },
    { elapsed: -1 },
    { resumeAt: w.t + 10 },
    { station: -1 },
    { paused: 5 },
  ]) {
    const data = JSON.parse(encodeRun(run));
    Object.assign(data.world.players[0].craft, invalid);
    assert.throws(
      () => decodeRun(JSON.stringify(data)),
      /Invalid playtest inventory/,
    );
  }
});

test("Reed’s workbench lesson uses one spare from start to finish and leaves equipped gear intact", () => {
  const w = preset("repair-lesson").world,
    p = w.players[0];
  const weapon = structuredClone(p.toolCondition.spear);
  command(w, p, { op: "practice" });
  command(w, p, { op: "practice" });
  const isSpare = (s: Player["bag"][number]) =>
    s?.gear?.source === "Reed’s practice spear";
  assert.equal(p.bag.filter(isSpare).length, 1);
  const i = p.bag.findIndex(isSpare),
    key = p.bag[i]!.gear!.uid;
  command(w,p,{op:"putWork",key,i,x:stationSite(p)!.uid});
  command(w, p, { op: "salvageGear", i:-2, key, x: 1 });
  assert.equal(stationSite(p)!.workItem?.tool?.hp, 60);
  command(w, p, { op: "craftPart", key: "binding" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let n = 0; n < 80; n++) tick(w);
  collect(w, "binding");
  command(w, p, { op: "repairGear", i:-2, key });
  assert.equal(stationSite(p)!.workItem?.tool?.hp, 80);
  command(w, p, { op: "salvageGear", i:-2, key, x: 1 });
  command(w, p, { op: "practice" });
  assert.equal(p.bag.filter(isSpare).length, 0);
  assert.equal(p.spearhead, 2);
  assert.equal(p.binding, 0);
  assert.deepEqual(p.toolCondition.spear, weapon);
  for (const id of ["practice", "repair", "salvage"])
    assert.ok(Object.hasOwn(p.questHistory, id));
});
