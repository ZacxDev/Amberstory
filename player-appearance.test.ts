import assert from "node:assert/strict";
import test from "node:test";
import { command, type World } from "./world.ts";
import { worldPatch, applyWorldPatch, viewFor } from "./world-wire.ts";
import { craftedGear } from "./gear.ts";
import {
  playerAppearance,
  residentAppearance,
  residentProfile,
} from "./player-appearance.ts";
import { preset } from "./playtest.ts";
import { founderId } from "./character-control.ts";

test("A switched founder retains their own layered outfit, pack and tool parts without re-equipping starter clothes", () => {
  const w = preset("town").world,
    p = w.players[0],
    r = p.residents[0];
  delete p.equipped.hat;
  p.pack = 1;
  p.equipped.body = "mail";
  p.wornGear.body = craftedGear(p, "mail", "bronze");
  const before = playerAppearance(p);
  command(w, p, { op: "switchCharacter", i: r.id });
  const founder = p.founder!;
  const idle = residentAppearance(founder.sprite, p, founder);
  assert.equal(idle.look, p.look);
  assert.equal(idle.gear.equipped?.hat, undefined);
  assert.equal(idle.gear.worn?.body?.material, "bronze");
  assert.equal(idle.gear.pack, 1);
  assert.deepEqual(idle.gear.cords, before.gear.cords);
  assert.equal(playerAppearance(p).gear.worn?.body, undefined);
  command(w, p, { op: "switchCharacter", i: founderId });
  assert.deepEqual(playerAppearance(p).gear.equipped, before.gear.equipped);
  assert.equal(playerAppearance(p).gear.worn?.body?.material, "bronze");
});

test("Switching seats keeps resident equipment private while remote portraits update by delta", () => {
  const w = preset("town").world,
    p = w.players[0],
    r = p.residents[0];
  command(w, p, { op: "switchCharacter", i: r.id });
  p.equipped.body = "mail";
  const chest = craftedGear(p, "mail", "copper");
  p.wornGear.body = chest;
  p.pack = 2;
  p.arrow = 13;
  p.gold = 17847;
  const snapshot = () => JSON.parse(JSON.stringify(viewFor(w, 1))) as World;
  const initial = snapshot();
  command(w, p, { op: "switchCharacter", i: founderId });
  const after = snapshot();
  const patch = JSON.parse(JSON.stringify(worldPatch(initial, after)));
  const remote = applyWorldPatch(initial, patch).players[0],
    other = remote.residents[0];
  assert.equal(other.body, undefined);
  assert.deepEqual(other.personal, []);
  const visual = residentAppearance(other.sprite, remote, other).gear;
  assert.equal(visual.worn?.body?.material, "copper");
  assert.equal(visual.equipped?.body, "mail");
  assert.equal(visual.pack, 2);
  assert.equal(visual.arrows, 5);
  assert.equal(visual.wear?.body, 1);
  assert.ok(!JSON.stringify(visual).includes(chest.uid));
  assert.ok(!JSON.stringify(visual).includes("17847"));
  assert.equal(r.body!.gear.body!.gear?.uid, chest.uid);
  assert.equal(r.body!.gold, 17847);
  assert.equal(residentAppearance(r.sprite, p, r).gear.arrows, 13);
});

test("Issued bow, backup spear, quiver and uniform match before and during control", () => {
  const w = preset("town").world,
    p = w.players[0],
    r = p.residents[0];
  r.kit.weapon = { id: "reinforcedBow", uid: "k-0-42", hp: 50, locked: false };
  r.kit.backup = { id: "woodenSpear", uid: "k-0-43", hp: 30, locked: false };
  r.quiver = 8;
  const idle = residentAppearance(r.sprite, p, r);
  command(w, p, { op: "switchCharacter", i: r.id });
  const active = playerAppearance(p);
  for (const { look, gear } of [idle, active]) {
    assert.equal(look, residentProfile(r.sprite).look);
    assert.equal(gear.bow, "reinforcedBow");
    assert.equal(gear.melee, "woodenSpear");
    assert.equal(gear.arrows, 8);
    assert.equal(gear.wear?.ranged, 50 / 160);
    assert.equal(gear.equipped?.body, residentProfile(r.sprite).equipped.body);
  }
});
