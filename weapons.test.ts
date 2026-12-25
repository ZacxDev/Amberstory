import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  mob,
  restoreWorld,
  site,
  swingWeapon,
  tick,
  world,
} from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { bonuses, wearGear } from "./gear.ts";
import { rangedHit } from "./archery.ts";
import { smithOutput } from "./smith.ts";
import { attack as attackBoar } from "./wildlife.ts";
import { playerActivity } from "./activity.ts";
import { firstFree } from "./inventory.ts";
import {
  damageMultiplier,
  equippedMelee,
  proficiency,
  validWeapons,
  weaponDamage,
} from "./weapons.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";

test("Family proficiency has bounded, diminishing returns and keeps Combat and Archery additive", () => {
  const p = world().players[0];
  for (const [id, curve] of [
    ["club", [90, 102, 109, 120]],
    ["spear", [80, 100, 112, 127]],
    ["flail", [35, 100, 122, 148]],
  ] as const) {
    assert.deepEqual(
      [1, 5, 10, 50].map((level) =>
        Math.round(100 * damageMultiplier(id, level)),
      ),
      curve,
    );
    assert.equal(damageMultiplier(id, 5000), damageMultiplier(id, 50));
    for (const [hits, level] of [
      [0, 1],
      [4, 2],
      [22, 5],
      [72, 10],
      [1372, 50],
    ]) {
      p.weaponXP[id] = hits;
      assert.equal(proficiency(p, id).level, level);
      assert.equal(proficiency(p, id).current, 0);
    }
  }
  const old = weaponDamage(p, "flail");
  p.skills.combat = 100;
  assert.equal(weaponDamage(p, "flail", 4) - old, 10);
  p.skills.archery = 50;
  assert.equal(weaponDamage(p, "bow"), 12);
});
test("Spear, club and flail share one slot and preserve wear, UID and family through swaps and reload", () => {
  const run = preset("smelting"),
    w = run.world,
    p = w.players[0];
  p.xp = 1000;
  withTools(p);
  const bench = { ...site("haft", 0, 0), level: 3 };
  const club = smithOutput(p, bench, "stoneClub");
  const i = firstFree(p);
  p.bag[i] = club;
  p.toolCondition.spear!.hp = 51;
  command(w, p, { op: "equip", key: "club", i });
  assert.equal(equippedMelee(p), "club");
  assert.ok(!Object.hasOwn(p.toolCondition, "spear"));
  assert.equal(p.bag[i]?.tool?.hp, 51);
  const m = mob(p.zone, "wolf", p.x + 25, p.y);
  w.mobs = [m];
  m.threat = {
    origin: { x: 5, y: 0 },
    move: "Pounce",
    x: 0,
    y: 0,
    at: 10,
    target: p.id,
  };
  const before = club.gear!.durability!;
  command(w, p, { op: "use" });
  assert.equal(m.threat.at, 14);
  assert.equal(p.weaponXP.club, 1);
  wearGear(p);
  assert.equal(club.gear!.durability, before - 1);
  command(w, p, { op: "equip", key: "spear", i });
  assert.equal(p.toolCondition.spear?.hp, 51);
  assert.equal(p.bag[i]?.gear?.uid, club.gear!.uid);
  assert.equal(p.bag[i]?.tool, undefined);
  const j = firstFree(p);
  p.bag[j] = smithOutput(p, bench, "bronzeClub");
  command(w, p, { op: "equip", key: "club", i: j });
  assert.equal(p.wornGear.spear?.material, "bronze");
  assert.equal(proficiency(p, "club").current, 1);
  p.bag[i] = smithOutput(p, bench, "copperFlail");
  command(w, p, { op: "equip", key: "flail", i });
  assert.equal(equippedMelee(p), "flail");
  assert.equal(p.weaponXP.flail, 0);
  const saved = decodeRun(encodeRun(run)).world.players[0];
  assert.equal(saved.wornGear.spear?.uid, p.wornGear.spear?.uid);
  assert.deepEqual(saved.weaponXP, p.weaponXP);
});
test("Belt attacks train and wear only the selected tool, with normal harvesting and no spear parry", () => {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  withTools(p);
  for (const id of ["axe", "hammer", "pickaxe"] as const) {
    command(w, p, { op: "selectMelee", key: id });
    const old = p.toolCondition[id]!.hp;
    swingWeapon(w, p, w.boars[0]);
    assert.equal(p.action, id);
    assert.equal(playerActivity(p, w.t), "Melee");
    assert.equal(p.weaponXP[id], 1);
    assert.equal(p.toolCondition[id]!.hp, old - 1);
    assert.equal(p.toolCondition.spear!.hp, 80);
    assert.equal(bonuses(p).parry, 0);
  }
  command(w, p, { op: "selectMelee", key: "ranged" });
  assert.equal(p.meleeSlot, "pickaxe");
  p.cool = p.anim = 0;
  const tree = w.nodes.find((s) => s.kind === "tree" && s.zone === p.zone)!;
  Object.assign(p, { x: tree.x, y: tree.y });
  command(w, p, { op: "go", key: "tree", x: tree.x, y: tree.y });
  tick(w);
  assert.equal(p.action, "axe");
  assert.equal(p.weaponXP.axe, 1);
  assert.equal(p.meleeSlot, "pickaxe");
});
test("Boar melee and bow train on actual hits only. Broken weapons cannot train.", () => {
  const w = world(),
    p = w.players[0],
    b = w.boars[0];
  p.customized = true;
  withTools(p, ["axe"]);
  command(w, p, { op: "selectMelee", key: "axe" });
  p.toolCondition.axe!.hp = 1;
  attackBoar(w, p, b);
  assert.equal(p.weaponXP.axe, 1);
  assert.equal(equippedMelee(p), undefined);
  p.cool = 0;
  attackBoar(w, p, b);
  assert.equal(p.weaponXP.axe, 1);
  p.equipped.ranged = "bow";
  command(w, p, { op: "readyWeapon", key: "bow" });
  p.aimSeed = 1;
  p.arrow = 2;
  const target = { x: p.x + 200, y: p.y, kind: "slime" };
  assert.ok(rangedHit(w, p, target) > 0);
  assert.equal(rangedHit(w, p, target), 0);
  assert.equal(p.weaponXP.bow, 1);
  assert.equal(p.skills.archery, 1);
});
test("Legacy players start at zero without changing existing Combat XP, and invalid XP is rejected", () => {
  const w = world();
  w.players[0].skills.combat = 142;
  for (const p of w.players) {
    Reflect.deleteProperty(p, "weaponXP");
    Reflect.deleteProperty(p, "meleeSlot");
  }
  const p = restoreWorld(w).players[0];
  assert.equal(p.skills.combat, 142);
  assert.ok(validWeapons(p));
  assert.equal(p.weaponXP.spear, 0);
  assert.equal(p.meleeSlot, "spear");
  p.weaponXP.club = -1;
  assert.equal(validWeapons(p), false);
});

test("Only the selected belt weapon changes recovery, stagger, and rock damage", () => {
  for (const [id, recovery, push] of [
    ["axe", 11, 26],
    ["pickaxe", 10, 20],
    ["hammer", 12, 52],
  ] as const) {
    const w = world(52, true),
      p = w.players[0];
    p.customized = true;
    withTools(p);
    const enemy = mob(p.zone, "slime", p.x + 25, p.y);
    w.mobs = [enemy];
    command(w, p, { op: "selectMelee", key: id });
    const x = enemy.x;
    command(w, p, { op: "use" });
    assert.equal(p.cool - w.t, recovery);
    assert.equal(enemy.x - x, push);
    if (id === "hammer") assert.equal(enemy.cd, w.t + 3);
    const stone = swingWeapon(w, p, {
      kind: "slime",
      species: "golem",
      x: 40,
      y: 0,
    });
    const plain = swingWeapon(w, p, { kind: "slime", x: 40, y: 0 });
    assert.equal(stone - plain, id === "pickaxe" ? 5 : 0);
  }
});
test("Flail playtests compare equal weapons across training. Older checkpoints migrate without rewards.", () => {
  const rolls = ["flail-novice", "flail-master"].map((k) => {
    const run = preset(k as "flail-novice" | "flail-master");
    const w = decodeRun(encodeRun(run)).world,
      p = w.players[0];
    assert.equal(equippedMelee(p), "flail");
    assert.ok(p.bag.some((s) => s?.id === "club"));
    return swingWeapon(w, p, w.mobs.at(-1)!);
  });
  assert.ok(rolls[1] > rolls[0] * 2);
  const run = preset("flail-novice");
  Reflect.deleteProperty(run.world.players[0], "weaponXP");
  Reflect.deleteProperty(run.world.players[0], "meleeSlot");
  const q = decodeRun(encodeRun(run)).world.players[0];
  assert.equal(q.weaponXP.flail, 0);
  assert.equal(q.meleeSlot, "spear");
  run.world.players[0].weaponXP = { ...q.weaponXP, flail: -1 };
  assert.throws(() => decodeRun(encodeRun(run)), /weapon training/);
});
