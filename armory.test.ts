import { openContainer, syncStorage } from "./storage.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  armoryCommand,
  basketReason,
  issueBasket,
  kitShortage,
  issueKits,
  grantSpear,
  grantWorkerTool,
  grantKit,
  issueReason,
  kitLevel,
  kitRecipes,
  kitStats,
  kitAppearance,
  restoreArmory,
  stock,
  tickArmory,
  toolType,
  validArmory,
  weaponType,
  wearKit,
  type ArmoryItem,
  type KitId,
} from "./armory.ts";
import {
  command,
  restoreWorld,
  site,
  tick,
  world,
  type Player,
} from "./world.ts";
import {
  assignWorker,
  setPriorities,
  ensureResidents,
  loseResident,
  type Job,
} from "./residents.ts";
import { rollGear } from "./gear.ts";
import { gearStack } from "./treasure.ts";
import { capacity } from "./inventory.ts";

function fixture(...jobs: Job[]) {
  const w = world(),
    p = w.players[0];
  p.tutorial.legacy = true;
  w.players = [p];
  p.customized = true;
  p.workers = jobs.length;
  ensureResidents(p);
  jobs.forEach((job, i) => (p.residents[i].job = job));
  const act = (op: string, key = "", i = -1) => command(w, p, { op, key, i });
  return { w, p, crew: p.residents, act };
}
function spare(p: Player, id: KitId) {
  const item: ArmoryItem = {
    id,
    hp: kitRecipes[id].hp,
    uid: "k-" + p.id + "-" + p.armorySerial++,
    locked: false,
  };
  p.armory.push(item);
  return item;
}

test("town orders reserve real stock, pause when a station is lost and refund a cancellation once", () => {
  const { w, p, act } = fixture();
  Object.assign(p.storage, { wood: 6, fiber: 6, leather: 1, reed: 3, fern: 2,bowStave:1,bowstring:1 });
  p.wood = 10;
  act("kitCraft", "bow");
  assert.equal(p.orders.length, 0);
  act("kitCraft", "basket");
  assert.equal(p.storage.reed, 3);
  assert.equal(p.orders.length, 0);
  p.buildings.push(site("weaver", 180, 0), site("bench", 0, 0));
  act("kitCraft", "bow");
  act("kitCraft", "basket");
  assert.deepEqual(
    [
      p.storage.wood,
      p.storage.fiber,
      p.storage.leather,
      p.wood,
      p.storage.reed,
      p.storage.fern,
    ],
    [6, 6, 0, 10, 0, 0],
  );
  act("cancelKit", "", 1);
  act("cancelKit", "", 1);
  assert.deepEqual(
    [p.storage.wood, p.storage.fiber, p.storage.reed, p.storage.fern],
    [6, 6, 3, 2],
  );
  tick(w);
  assert.equal(p.orders[0].remaining, 119);
  p.buildings.pop();
  for (let i = 0; i < 10; i++) tick(w);
  assert.equal(p.orders[0].remaining, 119);
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = loaded.players[0];
  q.buildings.push(site("bench", 0, 0));
  for (let i = 0; i < 118; i++) tick(loaded);
  assert.equal(q.armory.length, 0);
  tick(loaded);
  assert.deepEqual(q.armory, [
    { id: "bow", hp: 90, uid: "k-0-1", locked: false },
  ]);
  assert.equal(q.orders.length, 0);
  assert.equal(q.buildings.find(b => b.kind === "bench")?.workXP, 6);
  assert.equal(q.buildings.find(b => b.kind === "weaver")?.workXP, undefined);
  assert.ok(validArmory(q));
});

test("storage, manual locks, returning and reclaiming preserve ordinary tool condition", () => {
  const {
    p,
    crew: [r],
    act,
  } = fixture("guard");
  const tool = { hp: 17, reinforced: true };
  p.bag.push({ id: "spear", tool, amount: 1 });
  act("stashItem", "axe", 0);
  assert.equal(stock(p).length, 0);
  p.zone = "Deepwood";
  act("stashItem", "spear", 0);
  assert.equal(stock(p).length, 0);
  p.zone = p.name;
  act("stashItem", "spear", 0);
  act("stashItem", "spear", 0);
  const [{ key }] = stock(p);
  assert.ok(key);
  assert.equal(p.bag[0], null);
  act("lockStock", key);
  act("issue", key, r.id);
  issueKits(p);
  assert.equal(weaponType(r), undefined);
  act("lockStock", key);
  act("issue", key, r.id);
  assert.equal(weaponType(r), "spear");
  assert.equal(r.kitLocks.weapon, true);
  assert.equal(stock(p).length, 0);
  wearKit(r, "weapon");
  assert.equal(tool.hp, 16);
  act("returnKit", "weapon", r.id);
  assert.equal(stock(p).length, 0);
  act("lockKit", "weapon", r.id);
  act("returnKit", "weapon", r.id);
  issueKits(p);
  assert.equal(weaponType(r), undefined);
  p.wood = 20 * capacity(p);
  act("reclaim", key);
  assert.equal(stock(p).length, 1);
  p.wood = 0;
  act("reclaim", key);
  act("reclaim", key);
  assert.equal(stock(p).length, 0);
  assert.deepEqual(p.bag[0], {
    id: "spear",
    amount: 1,
    tool: { hp: 16, reinforced: true },
  });
});

test("generated weapons honor training, keep rolls and effects, and return once on departure", () => {
  const {
    w,
    p,
    crew: [r],
    act,
  } = fixture("guard");
  const gear = rollGear(p, 2, "rare", "Cave", { id: "spear" });
  gear.requiredSkills = { combat: 2 };
  gear.sockets[0] = "ruby";
  const stack = gearStack(gear);
  p.bag.push(stack);
  act("stashItem", "axe", 0);
  assert.equal(p.bag[0], stack);
  act("stashItem", gear.id, 0);
  assert.match(issueReason(r, stack), /level 2/);
  r.skills.wood = 600;
  assert.equal(kitLevel(r), 2);
  assert.match(issueReason(r, stack), /combat 2/);
  act("issue", gear.uid, r.id);
  issueKits(p);
  assert.equal(weaponType(r), undefined);
  r.skills.guard = 600;
  issueKits(p);
  assert.equal(weaponType(r), "spear");
  assert.equal(kitStats(r).damage, 9 + gear.base.value + 1);
  wearKit(r, "weapon");
  assert.equal(stack.tool!.hp, 79);
  act("lockKit", "weapon", r.id);
  const restored = restoreWorld(JSON.parse(JSON.stringify(w))).players[0];
  assert.ok(validArmory(restored));
  const person = restored.residents[0];
  assert.deepEqual(person.kit.weapon, stack);
  loseResident(restored, person, 200);
  loseResident(restored, person, 201);
  assert.deepEqual(restored.gearChest, [stack]);
  assert.ok(validArmory(restored));
});

test("working armor and set bonuses stop on break, unlocked slots replace worn equipment", () => {
  const {
    p,
    crew: [r],
  } = fixture("guard");
  const hat = rollGear(p, 1, "common", "Trial", {
    id: "beret",
    set: "Iron Sentinel",
  });
  const armor = rollGear(p, 1, "common", "Trial", {
    id: "mail",
    set: "Iron Sentinel",
  });
  armor.durability = 1;
  p.gearChest.push(gearStack(hat), gearStack(armor));
  issueKits(p);
  const protection = kitStats(r).armor;
  assert.ok(protection >= 7);
  assert.equal(kitAppearance(r).body, "mail");
  wearKit(r, "armor");
  assert.equal(armor.durability, 0);
  assert.ok(protection - kitStats(r).armor >= 7);
  issueKits(p);
  assert.equal(p.gearChest[0].gear?.uid, armor.uid);
  const spear = spare(p, "ironSpear");
  spear.hp = 1;
  spare(p, "woodenSpear");
  issueKits(p);
  assert.equal(weaponType(r), "ironSpear");
  wearKit(r, "weapon");
  assert.equal(weaponType(r), undefined);
  issueKits(p);
  assert.equal(weaponType(r), "woodenSpear");
  assert.equal(p.armory[0], spear);
});

test("archer keeps a physical fallback after primary militia issue and returns it with arrows on reassignment", () => {
  const {
    p,
    crew: [a, b, c],
  } = fixture("archer", "guard", "wood");
  c.militia = true;
  spare(p, "reinforcedBow");
  spare(p, "ironSpear");
  spare(p, "woodenSpear");
  issueKits(p);
  assert.equal(weaponType(a), "reinforcedBow");
  assert.equal(weaponType(a, true), undefined);
  assert.equal(weaponType(b), "ironSpear");
  assert.equal(weaponType(c), "woodenSpear");
  const spareSpear = spare(p, "woodenSpear");
  issueKits(p);
  assert.equal(weaponType(a, true), "woodenSpear");
  assert.equal(kitStats(a, true).range, 105);
  assert.equal(kitStats(a).range, 340);
  wearKit(a, "backup");
  assert.equal(spareSpear.hp, 44);
  a.quiver = 11;
  assignWorker(p, "food", a.id);
  assert.equal(p.arrows, 11);
  assert.equal(a.kit.weapon, undefined);
  assert.equal(a.kit.backup, undefined);
  assert.equal(p.armory.length, 2);
  assert.ok(validArmory(p));
});

test("worker kits support every role, consume uses, and honor the automatic issue switch", () => {
  const { p, crew, act } = fixture(
    "food",
    "farm",
    "farm",
    "fletcher",
    "wood",
    "stone",
    "build",
  );
  act("autoIssue");
  const basket = spare(p, "basket");
  for (const id of ["hoe", "sickle", "fletcherKnife"] as const) spare(p, id);
  for (const id of ["axe", "pickaxe", "hammer"] as const) {
    const i =
      p.bag.push({ id, tool: { hp: 50, reinforced: false }, amount: 1 }) - 1;
    act("stashItem", id, i);
  }
  issueKits(p);
  assert.equal(crew[0].kit.tool, undefined);
  act("autoIssue");
  assert.deepEqual(crew.map(toolType), [
    "basket",
    "sickle",
    "hoe",
    "fletcherKnife",
    "axe",
    "pickaxe",
    "hammer",
  ]);
  for (const r of crew) {
    assert.ok(kitStats(r).work > 1);
    wearKit(r, "tool");
  }
  assert.equal(basket.hp, 99);
  assert.ok(validArmory(p));
  act("returnKit", "tool", 0);
  act("repairKit", basket.uid);
  assert.equal(basket.hp, 99);
  p.storage.wood = p.storage.fiber = 1;
  act("repairKit", basket.uid);
  assert.equal(basket.hp, 100);
  assert.equal(p.storage.wood + p.storage.fiber, 0);
});

test("legacy stashes are protected, and malformed orders and duplicate item identities are rejected", () => {
  const {
    p,
    crew: [r],
  } = fixture("guard");
  p.gearChest.push(
    gearStack(rollGear(p, 1, "rare", "Old save", { id: "spear" })),
  );
  const old = JSON.parse(JSON.stringify(p));
  delete old.autoIssue;
  delete old.armory;
  delete old.orders;
  delete old.armorySerial;
  delete old.residents[0].kit;
  delete old.residents[0].kitLocks;
  restoreArmory(old);
  issueKits(old);
  assert.equal(old.gearChest.length, 1);
  assert.ok(old.gearChest[0].gear.locked);
  assert.ok(validArmory(old));
  const spear = spare(p, "woodenSpear");
  assert.ok(validArmory(p));
  r.kit.weapon = { ...spear };
  assert.equal(validArmory(p), false);
  r.kit = {};
  r.kit.tool = p.armory.pop();
  assert.equal(validArmory(p), false);
  r.kit = {};
  p.orders.push({ id: "bow", remaining: 121 });
  assert.equal(validArmory(p), false);
});
test("200 workers receive distinct equipment without duplicating stock across rebalances", () => {
  const { p, crew } = fixture(...Array<Job>(200).fill("food"));
  for (let i = 0; i < 210; i++) spare(p, "basket");
  for (let i = 0; i < 5; i++) issueKits(p);
  assert.equal(p.armory.length, 10);
  assert.equal(crew.filter((r) => toolType(r) === "basket").length, 200);
  assert.ok(validArmory(p));
});

test("recipe gates protect real materials; a player's quest bow never enters automatic or manual issue", () => {
  const {
    p,
    act,
    crew: [archer],
  } = fixture("archer");
  p.tutorial.legacy = false;
  Object.assign(p.storage, {
    wood: 30,
    stone: 15,
    ore: 12,
    fiber: 20,
    plank: 10,
    leather: 20,
  });
  p.buildings.push(site("forge", 0, 40), site("bench", -175, -120));
  const before = { ...p.storage };
  for (const key of ["basket", "bow", "reinforcedBow", "ironSpear"])
    act("kitCraft", key);
  assert.deepEqual(p.storage, before);
  assert.equal(p.orders.length, 0);
  p.bag.push({ id: "bow", amount: 1 });
  act("stashItem", "bow", 0);
  assert.equal(p.bag[0]?.id, "bow");
  assert.equal(stock(p).length, 0);
  const bow = p.bag[0]!;
  p.bag[0] = null;
  p.gearChest.push(bow);
  issueKits(p);
  assert.equal(archer.kit.weapon, undefined);
  assert.match(issueReason(archer, bow), /Moss/);
  assert.equal(p.gearChest[0], bow);
});

test("Reed's spear stays pinned while unassigned and becomes usable on guard duty", () => {
  const {
    p,
    crew: [r],
  } = fixture("idle");
  grantSpear(p, r);
  const spear = r.kit.weapon;
  assert.equal(spear?.id, "woodenSpear");
  assert.equal(r.kitLocks.weapon, true);
  issueKits(p);
  assert.equal(r.kit.weapon, spear);
  assert.equal(weaponType(r), undefined);
  assignWorker(p, "guard", r.id);
  assert.equal(weaponType(r), "woodenSpear");
  assert.equal(r.kit.weapon, spear);
  assert.equal(p.armory.length, 0);
  assert.ok(validArmory(p));
});

test("campaign deposits and withdrawals require the actual container and an available slot", () => {
  const { w, p, act } = fixture();
  p.campaign = true;
  p.buildings.push(
    { ...site("crate", -25, 65), uid: 1 },
    { ...site("crate", 25, 65), uid: 2 },
  );
  syncStorage(p);
  p.bag.push({ id: "beret", amount: 1 });
  act("stashItem", "beret", 0);
  assert.equal(p.bag[0]?.id, "beret");
  openContainer(w, p, 2, -1);
  act("stashItem", "beret", 0);
  assert.equal(p.bag[0], null);
  const [{ key }] = stock(p);
  assert.equal(p.bins["2--1"][0]?.stockKey, key);
  openContainer(w, p, 1, -1);
  act("reclaim", key);
  assert.equal(p.bag[0], null);
  openContainer(w, p, 2, -1);
  act("reclaim", key);
  assert.deepEqual(p.bag[0], { id: "beret", amount: 1 });
  p.storage.wood = 400;
  syncStorage(p);
  act("stashItem", "beret", 0);
  assert.equal(stock(p).length, 0);
  assert.deepEqual(p.bag[0], { id: "beret", amount: 1 });
});

test("a paid order holds its last tick at capacity and earns the appropriate town reward once", () => {
  const { w, p } = fixture();
  p.campaign = true;
  p.buildings.push(
    { ...site("crate", 0, 0), uid: 1 },
    { ...site("forge", -175, 0), uid: 2 },
    { ...site("weaver", 150, 0), uid: 3 },
  );
  p.storage.wood = 200;
  p.orders.push(
    { id: "basket", remaining: 1 },
    { id: "ironSpear", remaining: 1 },
  );
  for (let i = 0; i < 3; i++) tickArmory(w, p);
  assert.equal(p.orders[0].remaining, 1);
  assert.equal(p.armory.length, 0);
  assert.equal(p.townXP, 0);
  p.storage.wood -= 20;
  tickArmory(w, p);
  assert.equal(p.armory[0].id, "basket");
  assert.equal(p.townXP, 20);
  tickArmory(w, p);
  assert.equal(p.orders.length, 1);
  p.storage.wood -= 20;
  tickArmory(w, p);
  assert.equal(p.armory[1].id, "ironSpear");
  assert.equal(p.townXP, 90);
  assert.equal(p.orders.length, 0);
});

test("hand foraging has no shortage; woven baskets target Fern first and retain slot protection", () => {
  const {
    p,
    crew: [fern, second],
  } = fixture("food", "food");
  p.campaign = true;
  p.tutorial.legacy = false;
  assert.equal(kitShortage(fern), "");
  assert.ok(basketReason(p, fern));
  p.basket = 1;
  assert.equal(issueBasket(p, fern), false);
  p.questHistory.basketCraft = 10;
  assert.equal(issueBasket(p, second), false);
  assert.equal(issueBasket(p, fern), true);
  p.basket--;
  assert.equal(fern.kitLocks.tool, true);
  assert.equal(toolType(fern), "basket");
  assert.equal(second.kit.tool, undefined);
  const first = fern.kit.tool!;
  p.basket = 2;
  p.questHistory.basketGift = 11;
  assert.equal(issueBasket(p, fern), false);
  assert.equal(issueBasket(p, second), true);
  p.basket--;
  if ("hp" in first) first.hp = 0;
  assert.equal(toolType(fern), undefined);
  assert.equal(issueBasket(p, fern), true);
  p.basket--;
  assert.notEqual(first, fern.kit.tool);
  assert.equal(first, p.armory[0]);
  assert.equal(toolType(fern), "basket");
  assert.equal(p.basket, 0);
  assert.ok(validArmory(p));
});

test("a carried basket material and an issued basket cannot be confused by storage or auto issue", () => {
  const {
    w,
    p,
    crew: [fern, reed],
    act,
  } = fixture("food", "food");
  p.campaign = true;
  p.tutorial.legacy = false;
  p.questHistory.basketCraft = 2;
  p.buildings.push({ ...site("crate", 0, 65), uid: 1 });
  p.basket = 2;
  assert.equal(p.bag.filter((s) => s?.id === "basket").length, 2);
  openContainer(w, p, 1, -1);
  act("stashItem", "basket", 0);
  assert.equal(stock(p).length, 0);
  assert.equal(p.basket, 2);
  act("giveBasket", "", reed.id);
  assert.equal(p.basket, 2);
  Object.assign(fern, { x: p.x, y: p.y });
  act("giveBasket", "", fern.id);
  act("giveBasket", "", fern.id);
  assert.equal(p.basket, 1);
  assert.equal(toolType(fern), "basket");
  assert.equal(toolType(reed), undefined);
  assert.ok(validArmory(p));
  act("store", "basket", 0);
  assert.equal(p.storage.basket, 1);
  assert.equal(p.basket, 0);
  act("lockKit", "tool", fern.id);
  act("returnKit", "tool", fern.id);
  assert.equal(p.armory.length, 1);
  assert.equal(p.storage.basket, 1);
  assert.ok(p.bins["1--1"].some((s) => s?.id === "basket" && s.stockKey));
  assert.ok(p.bins["1--1"].some((s) => s?.id === "basket" && !s.stockKey));
  issueKits(p);
  assert.equal(toolType(reed), "basket");
  assert.equal(toolType(fern), undefined);
  assert.equal(p.storage.basket, 1);
  assert.ok(validArmory(p));
});

test("priority tool loans keep unique identities across unlock, departure and checkpoint validation", () => {
  for (const departure of [false, true]) {
    const {
      p,
      crew: [r],
      act,
    } = fixture("food");
    p.buildings.push(site("tent", -100, 0));
    const basket = grantKit(p, "basket");
    r.kitLocks.tool = true;
    const hammer = grantWorkerTool(p, "hammer");
    p.projects.push({
      uid: 7,
      kind: "crate",
      progress: 0,
      stage: 0,
      paid: { wood: 6 },
      x: 140,
      y: 135,
    });
    setPriorities(p, r.id, ["build", "food"]);
    assert.equal(r.priorityTool, hammer);
    assert.equal(stock(p).length, 0);
    assert.ok(validArmory(p));
    p.gearChest.push(hammer);
    assert.equal(validArmory(p), false);
    p.gearChest.pop();
    if (departure) {
      loseResident(p, r, 1);
      assert.equal(stock(p).length, 2);
      assert.equal(p.armory[0], basket);
    } else {
      act("lockKit", "tool", r.id);
      assert.equal(stock(p).length, 1);
      assert.equal(r.kit.tool, basket);
    }
    assert.equal(r.priorityTool, undefined);
    assert.equal(p.gearChest[0], hammer);
    assert.ok(validArmory(p));
  }
});

test("farm and fletcher tools require prepared parts and refund the materials actually paid", () => {
  for (const id of ["hoe","sickle","fletcherKnife"] as const) {
    const {p,act} = fixture();
    p.buildings.push(site("bench",0,0));
    Object.assign(p.storage,{wood:2,stone:2,fiber:2});
    act("kitCraft",id);
    assert.equal(p.orders.length,0);
    p.storage.flake=1;
    act("kitCraft",id);
    assert.equal(p.orders.length,0);
    p.storage.plantCord=1;
    act("kitCraft",id);
    assert.equal(p.orders.length,1);
    assert.equal(p.storage.flake+p.storage.plantCord,0);
    act("cancelKit","",0);
    assert.deepEqual([p.storage.flake,p.storage.plantCord,p.storage.stone,p.storage.fiber],[1,1,2,2]);
    p.orders.push({id,remaining:35});
    act("cancelKit","",0);
    assert.deepEqual([p.storage.flake,p.storage.plantCord,p.storage.stone,p.storage.fiber],[1,1,id==="fletcherKnife"?3:4,3]);
  }
});
