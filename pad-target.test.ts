import test from "node:test";
import assert from "node:assert/strict";
import { preset } from "./playtest.ts";
import {
  choosePadTarget,
  padSelection,
  samePick,
  padPrompt,
  combatPick,
} from "./pad-target.ts";
import { animals, huntable } from "./field-data.ts";
import { command, interactionReach } from "./world.ts";
import { ranges } from "./archery.ts";

const hit = (k: string, x: number, y = 0) => ({ k, a: { x, y } });
test("nearest focus, stable ties, directional override and travel by the painted post", () => {
  const w = preset("explore").world,
    p = w.players[0];
  p.x = p.y = 0;
  const left = hit("branch", -45),
    right = hit("branch", 75);
  const list = [right, left];
  assert.equal(choosePadTarget(p, list), left);
  assert.equal(choosePadTarget(p, list, left, 1, 0), right);
  assert.equal(choosePadTarget(p, list, right, 0, 0, 0, false, true), right);
  right.a.x = 48;
  assert.equal(choosePadTarget(p, list, right), right);
  assert.equal(samePick(left, right), false);
  const door = { ...hit("Outskirts", 100), post: { x: 20, y: 0 } };
  assert.equal(choosePadTarget(p, [...list, door]), door);
  assert.match(padPrompt(w, p, door), /Travel · Maplewilds/);
  assert.equal(
    choosePadTarget(p, [
      { k: "branch", a: Object.assign(left.a, { ready: 400 }) },
    ]),
    undefined,
  );
});
test("Auto previews melee or a real shot, ranged prioritizes a shot and excludes targets past the weapon limit", () => {
  const w = preset("deer-hunt").world,
    p = w.players[0];
  const close = hit("enemy-0", interactionReach),
    far = hit("enemy-1", ranges.bow);
  const grass = hit("grass", 20);
  assert.equal(choosePadTarget(p, [far, grass]), far);
  assert.match(padPrompt(w, p, close), /^Shoot/);
  assert.equal(choosePadTarget(p, [hit("enemy-2", 321)]), undefined);
  command(w, p, { op: "readyWeapon", key: "auto" });
  assert.equal(p.weaponMode, "auto");
  assert.match(padPrompt(w, p, close), /^Attack/);
  assert.match(padPrompt(w, p, far), /^Shoot/);
  assert.equal(choosePadTarget(p, [far, grass]), grass);
  const post = hit("waystation", -10);
  assert.equal(choosePadTarget(p, [close, post]), close);
  assert.equal(choosePadTarget(p, [close, post], close, -1, 0), post);
  assert.equal(choosePadTarget(p, [far, grass], undefined, 0, 0, 0, true), far);
  assert.equal(choosePadTarget(p, [close, far], close, 0, 0, -1, true), far);
  p.arrow = 0;
  assert.equal(choosePadTarget(p, [far]), undefined);
  p.arrow = 1;
  p.weaponMode = "melee";
  assert.equal(choosePadTarget(p, [far]), undefined);
});
test("hunting respects physical throw range and non-quarry stay observations", () => {
  const w = preset("small-game").world,
    p = w.players[0];
  p.x = p.y = 0;
  const rabbit = hit("animal0", ranges.pebble);
  assert.equal(choosePadTarget(p, [rabbit]), rabbit);
  assert.match(padPrompt(w, p, rabbit), /^Throw pebble/);
  rabbit.a.x++;
  assert.equal(choosePadTarget(p, [rabbit]), undefined);
  for (const [i, animal] of animals.entries())
    assert.equal(combatPick("wild-" + i), huntable(animal.id));
});
test("an enemy moving to a different index retains its lock, a replacement never inherits it", () => {
  const enemy = (i: number, networkId: number) => ({
    k: "enemy-" + i,
    a: { x: 45, y: 0, networkId },
  });
  assert.equal(samePick(enemy(1, 21), enemy(0, 21)), true);
  assert.equal(samePick(enemy(1, 21), enemy(1, 35)), false);
});

test("bumpers wrap in both directions across distinct interactions, including repeated art and identical resource names", () => {
  const p = preset("duel").world.players[0];
  p.x = p.y = 0;
  const west = hit("tree", -75),
    north = hit("tree", 0, -55),
    east = hit("enemy-0", 90),
    gate = hit("Outside", 0, 100);
  const hits = [gate, west, east, north, hit("tree", 0, -55)];
  let pick = west;
  for (const [i, expected] of [north, east, gate, west].entries()) {
    const selection = padSelection(p, hits.reverse(), pick, {
      cycle: 1,
      used: true,
    });
    assert.equal(selection.count, 4);
    assert.equal(selection.index, (i + 1) % 4);
    assert.ok(selection.target && samePick(selection.target, expected));
    pick = selection.target;
  }
  assert.equal(padSelection(p, hits, west, { cycle: -1 }).target, gate);
  assert.equal(padSelection(p, [], west, { cycle: -1 }).count, 0);
});
test("a used tree stays preferred until replaced, depleted, explicitly overridden or left behind", () => {
  const p = preset("explore").world.players[0];
  p.x = p.y = 0;
  const near = hit("rock", -15),
    tree = hit("tree", 220);
  const targets = [near, tree];
  assert.equal(padSelection(p, targets, tree).target, near);
  assert.equal(padSelection(p, targets, tree, { used: true }).target, tree);
  assert.equal(
    padSelection(p, targets, tree, { used: true, dx: -1 }).target,
    near,
  );
  assert.equal(padSelection(p, [near], tree, { used: true }).target, near);
  tree.a.x++;
  assert.equal(padSelection(p, targets, tree, { used: true }).target, near);
  tree.a.x = 55;
  Object.assign(tree.a, { ready: 50 });
  assert.equal(padSelection(p, targets, tree, { used: true }).target, near);
  assert.equal(
    samePick(
      { k: "rack", a: Object.assign({ x: 1, y: 1 }, { uid: 4 }) },
      { k: "rack", a: Object.assign({ x: 1, y: 1 }, { uid: 5 }) },
    ),
    false,
  );
});
test("preferred combat targets lose priority on lost ammunition or when they move out of range", () => {
  const p = preset("deer-hunt").world.players[0];
  const mob = hit("enemy-0", 320),
    plant = hit("grass", 8);
  p.weaponMode = "auto";
  const choose = () =>
    padSelection(p, [plant, mob], mob, { used: true }).target;
  assert.equal(choose(), mob);
  mob.a.x++;
  assert.equal(choose(), plant);
  mob.a.x = 250;
  p.arrow = 0;
  assert.equal(choose(), plant);
});

test("engagement holds a living foe beyond strike distance, without enlarging acquisition or taking over movement", () => {
  const w = preset("duel").world;
  const p = w.players[0];
  const target = w.mobs.find(m => m.zone === p.zone)!;
  const foe = {k: "enemy-0", a:target};
  const alternate = hit("rock", p.x+5,p.y);
  const targets = [alternate,foe];
  p.weaponMode="melee";
  target.x=p.x+175;
  target.y=p.y;
  assert.equal(padSelection(p,targets).target,alternate);
  assert.equal(padSelection(p,targets,foe,{engaged:true}).target,foe);
  assert.equal(padSelection(p,targets,foe,{engaged:true,cycle:1}).target,alternate);
  const hp=target.hp;
  command(w,p,{op:"go",key:foe.k,x:p.x+5,y:p.y,movingUse:true});
  assert.equal(p.target,null);
  assert.equal(p.focus,"");
  assert.equal(target.hp,hp);
  target.x=p.x+321;
  assert.equal(padSelection(p,targets,foe,{engaged:true}).target,alternate);
  target.x=p.x+80;
  target.hp=0;
  assert.equal(padSelection(p,targets,foe,{engaged:true}).target,alternate);
});

test("boar targeting remains sticky across knockback and an out-of-reach press never chases",()=>{
  const w=preset("explore").world;
  const p=w.players[0];
  const b=w.boars[0];
  Object.assign(b,{zone:p.zone,x:p.x+175,y:p.y});
  p.weaponMode="melee";
  const target={k:"boar-0",a:b};
  assert.equal(padSelection(p,[target],target,{engaged:true}).target,target);
  command(w,p,{op:"go",key:target.k,x:b.x,y:b.y,movingUse:true});
  assert.equal(p.target,null);
  assert.equal(p.focus,"");
  assert.equal(b.target,-1);
});

test("unarmed boars stay in the bumper cycle without stealing focus or taking damage", () => {
  const w = preset("explore").world, p = w.players[0], b = w.boars[0];
  delete p.equipped.spear;
  delete p.toolCondition.spear;
  const boar = {k:"boar-0", a:b}, branch = hit("branch",p.x+45,p.y);
  Object.assign(b,{x:p.x+9, y:p.y});
  const list = [boar, branch];
  assert.equal(padSelection(p,list).target,branch);
  for(const cycle of [-1,1]) {
    const pick=padSelection(p,list,branch,{cycle});
    assert.equal(pick.count,2);
    assert.equal(pick.target,boar);
    assert.equal(padSelection(p,list,boar,{pinned:true}).target,boar);
    assert.equal(padSelection(p,list,boar,{cycle}).target,branch);
  }
  assert.equal(padSelection(p,list,undefined,{combatOnly:true}).target,boar);
  assert.equal(padSelection(p,list,undefined,{dx:1}).target,boar);
  assert.match(padPrompt(w,p,boar), /Boar.*melee weapon/);
  const hp=b.hp;
  command(w,p,{op:"go",key:boar.k,x:b.x,y:b.y,movingUse:true});
  assert.equal(b.hp,hp);
  assert.equal(b.target,-1);
  assert.equal(p.target,null);
  b.x=p.x+interactionReach+1;
  assert.equal(padSelection(p,[boar]).count,0);
  b.x=p.x+9;
  b.hp=0;
  assert.equal(padSelection(p,[boar]).count,0);
});

test("a close boar distinguishes Auto with only a bow from a usable ranged or melee attack", () => {
  const w = preset("deer-hunt").world, p = w.players[0];
  const boar = hit("boar-0", p.x + 40, p.y);
  p.weaponMode = "auto";
  assert.match(padPrompt(w,p,boar), /^Hunt/);
  delete p.equipped[p.meleeSlot];
  delete p.toolCondition[p.meleeSlot];
  p.readyMelee = null;
  assert.match(padPrompt(w,p,boar), /Switch to ranged/);
  p.weaponMode = "ranged";
  assert.match(padPrompt(w,p,boar), /^Shoot/);
});
