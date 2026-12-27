import { travel as moveFixture } from "./world.ts";
import { collect } from "./exchange-fixture.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { command, site, mob, tick, world } from "./world.ts";
import { objective } from "./journal.ts";
import { jobUnlocked, kitUnlocked, knowsRecipe } from "./unlocks.ts";
import { gate, visitor } from "./recruitment.ts";
import { mossCamp, rescueVictory } from "./tutorial.ts";
import { capacity } from "./inventory.ts";

test("Reed brings one real spear and his first completed patrol points to the bench", () => {
  const { world: w } = preset("reed"),
    p = w.players[0];
  assert.equal(visitor(p, w.t), undefined);
  command(w, p, { op: "go", key: "meetreed", x: -170, y: -80 });
  command(w, p, { op: "recruit", key: "reed" });
  assert.equal(p.food, 0);
  moveFixture(p, p.name);
  const reed = p.residents[1];
  assert.equal(reed.kit.weapon?.id, "woodenSpear");
  assert.equal(p.gold, 5);
  assert.equal(objective(p, w.t).hint, "assign-guard");
  command(w, p, { op: "job", i: reed.id, key: "guard" });
  assert.equal(p.questHistory.patrol, undefined);
  for (let i = 0; i < 500 && !("patrol" in p.questHistory); i++) tick(w);
  assert.ok("patrol" in p.questHistory);
  assert.equal(objective(p, w.t).plan, "bench");
  assert.equal(visitor(p, w.t), undefined);
});

test("Moss waits without housing, then arrows fund the next settler's first lesson", () => {
  const run = preset("archery"),
    w = run.world,
    p = w.players[0];
  const tent = p.buildings.splice(
    p.buildings.findLastIndex((b) => b.kind === "tent"),
    1,
  )[0];
  Object.assign(p, mossCamp);
  command(w, p, { op: "use" });
  assert.equal(p.interaction, "moss");
  command(w, p, { op: "inviteMoss" });
  assert.equal(p.workers, 2);
  p.buildings.push(tent);
  const before = [p.gold, p.storage.food];
  command(w, p, { op: "inviteMoss" });
  assert.equal(p.workers, 3);
  assert.deepEqual([p.gold, p.storage.food], before);
  command(w, p, {
    op: "equip",
    key: "bow",
    i: p.bag.findIndex((s) => s?.id === "bow"),
  });
  const target = mob(p.zone, "slime", p.x - 200, p.y);
  target.hp = 5;
  w.mobs.unshift(target);
  command(w, p, { op: "go", key: "enemy-0", x: target.x, y: target.y });
  assert.equal(p.arrow, 19);
  assert.equal(p.skills.archery, 1);
  assert.equal(p.skills.combat, 0);
  assert.equal(p.equipped.spear, "spear");
  assert.equal(objective(p, w.t).reward, "arrowCraft");
  command(w, p, { op: "deliverArrows" });
  assert.equal(p.arrow, 19);
  Object.assign(p, { x: 0, y: 65 });
  command(w, p, { op: "go", key: "crate", x: 0, y: 0 });
  command(w, p, { op: "deliverArrows" });
  assert.equal(p.tutorial.delivered, 0);
  command(w,p,{op:"craftArrows"});
  assert.equal(p.craft,null);
  const workbench=p.buildings.find(b=>b.kind==="bench")!;
  Object.assign(p,{x:workbench.x,y:workbench.y});
  for(const key of ["arrowShaft","arrowPoint","fletching"] as const){
    command(w,p,{op:"craftPart",key});
    command(w,p,{op:"craftHeld",i:1});
    for(let n=0;n<100;n++)tick(w);
    collect(w,key);
    assert.equal(p[key],1);
  }
  Object.assign(p,{x:0,y:65});
  command(w,p,{op:"craftArrows"});
  assert.equal(p.craft,null,"cannot assemble away from the bench");
  Object.assign(p,{x:workbench.x,y:workbench.y});
  command(w, p, { op: "craftArrows" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 50; i++) tick(w);
  assert.equal(p.arrow, 9);
  const copy = decodeRun(encodeRun(run)).world,
    hero = copy.players[0];
  command(copy, hero, { op:"craftHeld",i:1 });
  for (let i = 0; i < 55; i++) tick(copy);
  assert.equal(hero.arrow, 9);
  const bench = hero.buildings.find((b) => b.kind === "bench")!;
  Object.assign(hero, { x: bench.x, y: bench.y });
  collect(copy, "arrow");
  Object.assign(hero, { x: 0, y: 65 });
  command(copy, hero, { op: "go", key: "crate", x: 0, y: 0 });
  assert.equal(hero.arrow, 19);
  assert.equal(objective(hero, copy.t).reward, "arrowDelivery");
  command(copy, hero, { op: "deliverArrows" });
  assert.equal(hero.arrow, 9);
  assert.equal(hero.storage.arrow, hero.arrows);
  assert.equal(hero.questHistory.arrowDelivery, copy.t);
  hero.buildings.push(site("tent", 200, -130));
  Object.assign(hero, gate);
  copy.t = hero.arrival;
  command(copy, hero, { op: "welcome" });
  assert.equal(hero.workers, 4);
  assert.equal(objective(hero, copy.t).hint, "assign-fletcher");
  command(copy, hero, {
    op: "job",
    key: "fletcher",
    i: hero.tutorial.fletcherId,
  });
  tick(copy);
  assert.equal(hero.questHistory.fletcher, copy.t);
  assert.equal(jobUnlocked(hero, "fletcher"), true);
  assert.equal(kitUnlocked(hero, "bow"), false);
});

test("full packs preserve all rescue gifts once through a checkpoint", () => {
  const run = preset("rescue"),
    p = run.world.players[0];
  p.wood = capacity(p) * 20;
  p.rescue.phase = "saved";
  rescueVictory(run.world, p);
  assert.equal(p.tutorial.bowPending, true);
  assert.equal(p.tutorial.arrowsPending, 20);
  const w = decodeRun(encodeRun(run)).world,
    h = w.players[0];
  h.wood -= 40;
  command(w, h, { op: "claimGift" });
  rescueVictory(w, h);
  command(w, h, { op: "claimGift" });
  assert.equal(h.arrow, 20);
  assert.equal(h.tutorial.featherPending,true);
  h.wood-=20;
  command(w,h,{op:"claimGift"});command(w,h,{op:"claimGift"});
  assert.equal(h.flightFeather,1);
  assert.equal(h.tutorial.featherPending,false);
  assert.equal(h.bag.filter((s) => s?.id === "bow").length, 1);
});

test("near clicks switch to melee and blocked recipes stay locked until town milestones", () => {
  const w = world(),
    p = w.players[0];
  assert.equal(knowsRecipe(p, "arrow"), false);
  command(w, p, { op: "craftArrows" });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(p.craft, null);
  assert.equal(kitUnlocked(p, "woodenSpear"), false);
  p.farmDelivery = true;
  assert.ok(kitUnlocked(p, "woodenSpear"));
  assert.ok(kitUnlocked(p, "bow"));
  p.buildings.push(site("forge", 0, 0));
  assert.equal(kitUnlocked(p, "ironSpear"), false);
  p.questHistory.ember = 1;
  assert.ok(kitUnlocked(p, "ironSpear"));
  assert.ok(kitUnlocked(p, "reinforcedBow"));
  assert.equal(knowsRecipe(p, "mail"), false);
  p.equipped.ranged = "bow";
  p.arrow = 10;
  const enemy = mob(p.zone, "slime", p.x + 50, p.y);
  w.mobs.unshift(enemy);
  command(w, p, { op: "go", key: "enemy-0", x: enemy.x, y: enemy.y });
  assert.equal(p.skills.combat, 1);
  assert.equal(p.skills.archery, 0);
  assert.equal(p.arrow, 10);
});

test("occupied town trees and rocks renew on cooldown and leave worksites clear", () => {
  const w = world(),
    p = w.players[0];
  for (const kind of ["tree", "rock"]) {
    const n = w.nodes.find((n) => n.zone === p.zone && n.kind === kind)!;
    n.ready = w.t + 2;
    tick(w);
    assert.ok(n.ready);
    tick(w);
    assert.equal(n.ready, 0);
    p.buildings.push(site("tent", n.x, n.y));
    n.ready = w.t + 1;
    tick(w);
    assert.ok(n.ready);
  }
});
