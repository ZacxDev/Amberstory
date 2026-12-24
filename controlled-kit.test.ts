import assert from "node:assert/strict";
import test from "node:test";
import { world, command, swingWeapon } from "./world.ts";
import { ensureResidents } from "./residents.ts";
import { ammo, hasBow, canShoot, rangedHit } from "./archery.ts";
import { equippedMelee } from "./weapons.ts";
import { validArmory, issueKits } from "./armory.ts";

function squad() {
  const w = world(205, true),
    p = w.players[0];
  p.workers = 1;
  p.customized = true;
  ensureResidents(p);
  const r = p.residents[0];
  r.job = "archer";
  r.quiver = 1;
  const bow = {
    id: "reinforcedBow",
    hp: 2,
    locked: false,
    uid: "k-0-" + p.armorySerial++,
  } as const;
  r.kit.weapon = { ...bow };
  r.kit.backup = {
    id: "woodenSpear",
    hp: 1,
    locked: false,
    uid: "k-0-" + p.armorySerial++,
  };
  command(w, p, { op: "switchCharacter", i: r.id });
  return { w, p, r, bow: r.kit.weapon, spear: r.kit.backup };
}
test("resident fires a physical issued bow from quiver then pack and retains its condition", () => {
  const { w, p, r, bow } = squad();
  assert.equal(p.controlledCharacterId, r.id);
  assert.equal(hasBow(p), true);
  assert.equal(p.equipped.ranged, undefined);
  assert.ok(validArmory(p));
  const target = { x: p.x + 150, y: p.y, kind: "wolf" };
  assert.equal(ammo(p), 1);
  assert.ok(rangedHit(w, p, target) > 0);
  assert.equal(r.quiver, 0);
  assert.equal(bow.hp, 1);
  assert.equal(canShoot(p), false);
  w.t = p.cool;
  assert.equal(rangedHit(w, p, target), 0);
  p.arrow = 2;
  assert.ok(rangedHit(w, p, target) > 0);
  assert.equal(bow.hp, 0);
  assert.equal(ammo(p), 1);
  assert.equal(canShoot(p), false);
  assert.equal(p.weaponXP.bow, 2);
  assert.equal(p.skills.archery, 2);
  issueKits(p);
  assert.equal(r.kit.weapon, bow);
  command(w, p, { op: "switchCharacter", i: p.founder!.id });
  assert.equal(hasBow(p), false);
  assert.equal(r.kit.weapon, bow);
  assert.equal(r.personal?.find((s) => s?.id === "arrow")?.amount, 1);
  assert.ok(validArmory(p));
});
test("resident melee fallback uses the original backup until it breaks", () => {
  const { w, p, r, spear } = squad();
  assert.equal(equippedMelee(p), "spear");
  assert.ok(swingWeapon(w, p, { x: p.x + 5, y: p.y, kind: "wolf" }) > 0);
  assert.equal(spear.hp, 0);
  assert.equal(equippedMelee(p), undefined);
  assert.equal(p.weaponXP.spear, 1);
  assert.equal(p.toolCondition.spear, undefined);
  assert.equal(r.kit.backup, spear);
});

test("a borrowed priority tool retains wear across control without displacing locked gear", () => {
  const w = world(314, true),
    p = w.players[0];
  p.workers = 1;
  p.customized = true;
  ensureResidents(p);
  const r = p.residents[0];
  r.job = "wood";
  r.priorities = ["wood", "food"];
  r.kitLocks.tool = true;
  const basket = (r.kit.tool = {
    id: "basket",
    uid: "k-0-" + p.armorySerial++,
    locked: false,
    hp: 9,
  });
  r.priorityTool = {
    id: "axe",
    stockUid: "k-0-" + p.armorySerial++,
    tool: { hp: 20, reinforced: false },
    amount: 1,
  };
  assert.ok(validArmory(p));
  command(w, p, { op: "switchCharacter", i: r.id });
  assert.equal(r.priorityTool, undefined);
  assert.equal(r.kit.tool, basket);
  command(w, p, { op: "selectMelee", key: "axe" });
  swingWeapon(w, p, { x: p.x + 5, y: p.y, kind: "wolf" });
  assert.equal(p.toolCondition.axe?.hp, 19);
  command(w, p, { op: "switchCharacter", i: p.founder!.id });
  assert.equal(r.kit.tool, basket);
  assert.equal(r.kitLocks.tool, true);
  assert.ok(validArmory(p));
  const borrowed = p.residents[0].priorityTool;
  assert.equal(borrowed && "tool" in borrowed && borrowed.tool?.hp, 19);
});
