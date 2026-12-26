import assert from "node:assert/strict";
import test from "node:test";
import { command, site, swingWeapon, world } from "./world.ts";
import {
  accuracy,
  canShoot,
  rangedHit,
  rangedWeapon,
  readyWeapon,
  toggleWeapon,
  recoverThrow,
  validThrows,
} from "./archery.ts";
import { ensureResidents } from "./residents.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { withTools } from "./tool-fixture.ts";
import { smithOutput } from "./smith.ts";
import { firstFree } from "./inventory.ts";
import { validArmory } from "./armory.ts";

test("switching chooses the occupied ranged slot before a throwable spear", () => {
  const w = world(75),
    p = w.players[0];
  withTools(p);
  toggleWeapon(w, p);
  assert.equal(rangedWeapon(p), "spear");
  toggleWeapon(w, p);
  assert.equal(canShoot(p), false);
  assert.equal(p.equipped.spear, "spear");
  p.equipped.ranged = "bow";
  p.readyThrow = null;
  p.arrow = 2;
  toggleWeapon(w, p);
  assert.equal(rangedWeapon(p), "bow");
  p.aimSeed = 1;
  assert.ok(rangedHit(w, p, { kind: "wolf", x: p.x + 150, y: p.y }) > 0);
  assert.equal(p.arrow, 1);
  assert.equal(p.skills.archery, 1);
  assert.equal(p.skills.throwing, 0);
  assert.deepEqual(w.throws.map(d=>d.kind), ["arrow"]);
});
test("a missed forged spear retains its exact gear and wear through recovery and save", () => {
  const run = preset("smelting"),
    w = run.world,
    p = w.players[0];
  const stack = smithOutput(
    p,
    { ...site("haft", 0, 0), level: 3 },
    "stoneSpear",
  );
  const i = firstFree(p);
  p.bag[i] = stack;
  command(w, p, { op: "equip", key: "spear", i });
  assert.equal(p.wornGear.spear?.uid, stack.gear!.uid);
  const before = p.toolCondition.spear!.hp;
  readyWeapon(w, p, "spear");
  p.aimSeed = 1900;
  const target = { kind: "boar", x: p.x + 185, y: p.y };
  assert.equal(rangedHit(w, p, target), 0);
  assert.equal(p.skills.throwing, 0);
  assert.equal(p.equipped.spear, undefined);
  assert.equal(p.wornGear.spear, undefined);
  assert.equal(p.toolCondition.spear, undefined);
  const drop = w.throws[0];
  assert.ok(drop);
  assert.equal(drop.tool?.hp, before - 1);
  assert.equal(drop.gear?.uid, stack.gear!.uid);
  assert.equal(recoverThrow(w, p, drop.id), false);
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  saved.t += 6;
  q.x = drop.x;
  q.y = drop.y;
  assert.ok(recoverThrow(saved, q, drop.id));
  assert.equal(recoverThrow(saved, q, drop.id), false);
  assert.equal(q.wornGear.spear?.uid, stack.gear!.uid);
  assert.equal(q.toolCondition.spear?.hp, before - 1);
  saved.throws.push(drop);
  assert.equal(validThrows(saved), false);
});
for (const id of ["branch", "pebble"] as const)
  test(
    id + " works in both modes, consumes one per throw and only trains on hits",
    () => {
      const w = world(117),
        p = w.players[0];
      p[id] = 2;
      const target = { x: p.x + 80, y: p.y, kind: "boar" };
      readyWeapon(w, p, id + "Melee");
      assert.ok(swingWeapon(w, p, target) <= 4);
      assert.equal(p[id], 2);
      toggleWeapon(w, p);
      assert.equal(rangedWeapon(p), id);
      w.t = p.cool;
      p.aimSeed = 1;
      assert.ok(rangedHit(w, p, target) > 0);
      assert.equal(p[id], 1);
      assert.equal(p.skills.throwing, 1);
      assert.equal(p.weaponXP.spear, 0);
      assert.equal(p.skills.archery, 0);
      assert.equal(canShoot(p), true);
      w.t = p.cool;
      p.aimSeed = 1900;
      assert.equal(rangedHit(w, p, target), 0);
      assert.equal(p[id], 0);
      assert.equal(p.weaponMode, "melee");
      assert.equal(p.skills.throwing, 1);
      assert.equal(w.throws.length, 2);
      assert.ok(validThrows(w));
      w.t += 6;
      assert.ok(recoverThrow(w, p, w.throws[0].id));
      assert.equal(p[id], 1);
    },
  );
test("a controlled resident recovers an issued spear once without producing a personal tool", () => {
  const w = world(443, true),
    p = w.players[0];
  p.workers = 1;
  p.customized = true;
  ensureResidents(p);
  const r = p.residents[0];
  const item = {
    id: "woodenSpear",
    uid: "k-0-" + p.armorySerial++,
    hp: 2,
    locked: false,
  } as const;
  r.kit.weapon = item;
  command(w, p, { op: "switchCharacter", i: r.id });
  assert.equal(p.controlledCharacterId, r.id);
  readyWeapon(w, p, "spear");
  p.aimSeed = 1;
  assert.ok(rangedHit(w, p, { kind: "wolf", x: p.x + 135, y: p.y }) > 0);
  assert.equal(r.kit.weapon, undefined);
  assert.ok(validThrows(w));
  const d = w.throws[0];
  w.t += 6;
  p.x = d.x;
  p.y = d.y;
  assert.ok(recoverThrow(w, p, d.id));
  assert.equal(item.hp, 1);
  assert.equal(r.kit.weapon, item);
  assert.equal(p.equipped.spear, undefined);
  assert.ok(validArmory(p));
});
for (const id of ["spear", "bow"] as const)
  test(
    id + " hits become stronger, faster and more accurate with training",
    () => {
      function attempt(xp: number) {
        const w = world(),
          p = w.players[0];
        withTools(p);
        p.arrow = 3;
        p.equipped.ranged = "bow";
        p.skills[id === "bow" ? "archery" : "throwing"] = xp;
        readyWeapon(w, p, id);
        const target = { x: p.x + 180, y: p.y, kind: "wolf" };
        const chance = accuracy(p, target, true);
        assert.ok(chance < accuracy(p, { x: p.x + 60, y: p.y }));
        p.aimSeed = 1;
        return { chance, damage: rangedHit(w, p, target), cool: p.cool - w.t };
      }
      const novice = attempt(0),
        trained = attempt(500);
      assert.ok(novice.chance < trained.chance);
      assert.ok(novice.cool > trained.cool);
      assert.ok(novice.damage < trained.damage);
    },
  );
test("a resident's borrowed tool returns with one stock identity through a control change", () => {
  const w = world(443, true),
    p = w.players[0];
  p.workers = 2;
  p.customized = true;
  ensureResidents(p);
  const r = p.residents[1];
  const uid = "k-0-" + p.armorySerial++;
  r.kit.weapon = {
    id: "spear",
    stockUid: uid,
    amount: 1,
    tool: { hp: 12, reinforced: false },
  };
  command(w, p, { op: "switchCharacter", i: r.id });
  assert.equal(p.controlledCharacterId, r.id);
  readyWeapon(w, p, "spear");
  p.aimSeed = 1;
  assert.ok(rangedHit(w, p, { kind: "wolf", x: p.x + 135, y: p.y }) > 0);
  assert.ok(validThrows(w));
  const d = w.throws[0];
  assert.equal(d.stockUid, uid);
  assert.equal(p.equipped.spear, undefined);
  assert.equal(r.kit.weapon, undefined);
  w.t += 6;
  p.x = d.x;
  p.y = d.y;
  assert.ok(recoverThrow(w, p, d.id));
  assert.equal(p.issueKeys?.spear, uid);
  assert.equal(p.toolCondition.spear?.hp, 11);
  command(w, p, { op: "switchCharacter", i: p.founder!.id });
  assert.ok(validArmory(p));
  assert.equal(p.residents[1].kit.weapon?.id, "spear");
  assert.equal(p.gearChest.length, 0);
  assert.equal(p.armory.length, 0);
  assert.equal(w.throws.length, 0);
});

test("a spear follows wounded deer across a checkpoint and stays recoverable where they fall", async () => {
  const { tick } = await import("./world.ts");
  const run = preset("deer-hunt"),
    w = run.world,
    p = w.players[0];
  const index = w.prey.findIndex((a) => a.zone === p.zone && a.buck);
  readyWeapon(w, p, "spear");
  command(w, p, { op: "go", key: "animal" + index });
  assert.deepEqual(w.throws[0].quarry, { group: "prey", index });
  for (let i = 0; i < 15; i++) tick(w);
  const saved = decodeRun(encodeRun(run)).world;
  const deer = saved.prey[index],
    weapon = saved.throws[0];
  assert.equal(weapon.x, deer.x);
  assert.notEqual(weapon.x, 190);
  deer.hp = 0;
  deer.until = saved.t + 500;
  tick(saved);
  assert.equal(weapon.quarry, undefined);
  const leader = saved.players[0];
  leader.x = weapon.x;
  leader.y = weapon.y;
  assert.ok(recoverThrow(saved, leader, weapon.id));
});

test("a fresh press fires at most one throwable, sorted by damage across reloads", () => {
  let run = preset("throw-chain");
  const hero = run.world.players[0];
  const uid = (material: string) =>
    hero.bag.find((s) => s?.gear?.material === material)!.gear!.uid;
  const bronze = uid("bronze"),
    stone = uid("stone");
  for (const [i, [kind, damage, identity, next]] of (
    [
      ["spear", 15, undefined, "spear"],
      ["spear", 18, bronze, "spear"],
      ["spear", 16, stone, "pebble"],
      ["pebble", 5, undefined, "pebble"],
      ["pebble", 5, undefined, "branch"],
      ["branch", 2, undefined, "branch"],
      ["branch", 2, undefined, null],
    ] as const
  ).entries()) {
    run = decodeRun(encodeRun(run));
    const w = run.world,
      p = w.players[0];
    p.aimSeed = 1;
    assert.equal(rangedHit(w, p, { x: 65, y: 0, kind: "slime" }), damage);
    const d = w.throws[i];
    assert.equal(d.kind, kind);
    assert.equal(d.gear?.uid, identity);
    assert.equal(p.readyThrow, next);
    assert.equal(p.weaponMode, next ? "ranged" : "melee");
    assert.equal(p.preferredDrop, w.throws[0].id);
    assert.equal(w.throws.length, i + 1);
    assert.ok(validThrows(w));
    w.t = p.cool;
  }
  const w = run.world,
    p = w.players[0];
  assert.ok(recoverThrow(w, p, w.throws[0].id));
  assert.equal(p.readyThrow, "spear");
  assert.equal(p.weaponMode, "ranged");
  assert.equal(p.preferredDrop, 0);
  assert.equal(p.toolCondition.spear!.hp, 79);
});
test("unusable spears and an unselected bow are skipped, manual choices survive recovery", () => {
  const run = preset("throw-chain"),
    w = run.world,
    p = w.players[0];
  p.equipped.ranged = "bow";
  p.arrow = 10;
  for (const item of p.bag) {
    if (item?.gear?.material === "bronze") item.gear.locked = true;
    if (item?.gear?.material === "stone") item.tool!.hp = 0;
  }
  p.bag.push(
    smithOutput(p, { ...site("haft", 0, 0), level: 3 }, "copperSpear"),
  );
  p.xp = 0;
  p.branch = 0;
  p.pebble = 1;
  rangedHit(w, p, { kind: "wolf", x: p.x + 60, y: p.y });
  assert.equal(p.readyThrow, "pebble");
  w.t = p.cool;
  rangedHit(w, p, { kind: "wolf", x: p.x + 60, y: p.y });
  assert.equal(p.weaponMode, "melee");
  assert.equal(p.arrow, 10);
  w.t = p.cool;
  readyWeapon(w, p, "bow");
  assert.ok(recoverThrow(w, p, w.throws[0].id));
  assert.equal(rangedWeapon(p), "bow");
  assert.equal(p.weaponMode, "ranged");
  readyWeapon(w, p, "spear");
  rangedHit(w, p, { kind: "wolf", x: p.x + 60, y: p.y });
  assert.equal(p.weaponMode, "ranged");
  assert.equal(rangedWeapon(p), "bow");
  assert.equal(p.arrow, 10);
});
test("spare appraisal uses the actual rolled spear even when a belt tool was active", async () => {
  const { rollGear } = await import("./gear.ts");
  const { gearStack } = await import("./treasure.ts");
  const run = preset("throw-chain"),
    w = run.world,
    p = w.players[0];
  p.xp = 100000;
  p.skills.combat = 1200;
  const rolled = gearStack(
    rollGear(p, 16, "rare", "Playtest", { id: "spear" }),
  );
  p.bag.push(rolled);
  p.meleeSlot = "axe";
  const before = rolled.tool!.hp;
  const target = { kind: "slime", x: p.x + 60, y: p.y };
  rangedHit(w, p, target);
  w.t = p.cool;
  p.aimSeed = 1;
  const damage = rangedHit(w, p, target);
  assert.ok(damage > 18);
  const d = w.throws[1];
  assert.equal(d.gear?.uid, rolled.gear!.uid);
  assert.equal(d.tool!.hp, before - 1);
  assert.ok(validThrows(w));
  assert.ok(!p.bag.some((s) => s?.gear?.uid === d.gear!.uid));
  assert.equal(p.meleeSlot, "axe");
  const saved = decodeRun(encodeRun(run)).world;
  assert.deepEqual(saved.throws[1].gear, d.gear);
});
test("a thrower's preferred drop survives control changes and cannot be picked up by another character", () => {
  const w = world(403, true),
    p = w.players[0];
  p.workers = 1;
  p.customized = true;
  ensureResidents(p);
  const r = p.residents[0];
  withTools(p, ["spear"]);
  p.pebble = 3;
  readyWeapon(w, p, "spear");
  p.aimSeed = 1;
  rangedHit(w, p, { kind: "slime", x: p.x + 45, y: p.y });
  const d = w.throws[0];
  w.t = p.cool;
  command(w, p, { op: "switchCharacter", i: r.id });
  assert.equal(p.preferredDrop, 0);
  p.x = d.x;
  p.y = d.y;
  assert.equal(recoverThrow(w, p, d.id), false);
  command(w, p, { op: "switchCharacter", i: p.founder!.id });
  assert.equal(p.preferredDrop, d.id);
  assert.ok(recoverThrow(w, p, d.id));
  assert.equal(p.readyThrow, "spear");
  assert.equal(p.weaponMode, "ranged");
  assert.equal(p.pebble, 3);
});
test("a saved preference must belong to a real retrievable item and its original actor", () => {
  const run = preset("throw-chain"),
    w = run.world,
    p = w.players[0];
  const target = { kind: "wolf", x: 70, y: 0 };
  rangedHit(w, p, target);
  assert.ok(validThrows(w));
  w.throws[0].resident = 7;
  assert.equal(validThrows(w), false);
  assert.throws(() => decodeRun(encodeRun(run)), /Invalid projectile/);
  delete w.throws[0].resident;
  w.throws.length = 0;
  assert.throws(() => decodeRun(encodeRun(run)), /Invalid projectile/);
});
test("holding an enemy cannot launch the next spare or fire after a mode switch", async () => {
  const { pinTarget } = await import("./held-target.ts");
  const { mob } = await import("./world.ts");
  const run = preset("throw-chain"),
    w = run.world,
    p = w.players[0];
  const enemy = mob(p.zone, "slime", 50, 0);
  w.mobs = [enemy];
  assert.equal(pinTarget(w, p, "enemy-0", enemy), undefined);
  assert.equal(pinTarget(w, p, "boar-0", w.boars[0]), undefined);
  toggleWeapon(w, p);
  const held = pinTarget(w, p, "enemy-0", enemy)!;
  assert.ok(held(w, p));
  toggleWeapon(w, p);
  assert.equal(held(w, p), undefined);
});
