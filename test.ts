import {starterPlot} from "./atlas-tools/starter-plot.ts";
import { travel as moveFixture } from "./world.ts";
import { collect } from "./exchange-fixture.ts";
import { handYield } from "./tools.ts";
import { withTools, continueHarvest } from "./tool-fixture.ts";
import { needed,duration,stages } from "./construction.ts";
import { tanTicks } from "./tanning.ts";
import { objective } from "./journal.ts";
import { capacity, load, materials } from "./inventory.ts";
import { drain } from "./feedback.ts";
import assert from "node:assert/strict";
import test from "node:test";
import {
  world,
  isBuildable,
  resources,
  swingTicks,
  restoreWorld,
  tick,
  command,
  player,
  site,
  score,
  interactions,
} from "./world.ts";
import { specialists, stations, hostSpot } from "./rooms.ts";
function game(prepared = false) {
  const w = world(),
    p = w.players[0];
  if (prepared) withTools(p);
  const run = (count: number) => {
    for (let i = 0; i < count; i++) tick(w);
  };
  function go(key: string, x: number, y: number) {
    command(w, p, { op: "go", key, x, y });
    for (let step = 0; step < 300 && (p.target || p.harvest >= 0); step++) {
      continueHarvest(w,p);
      tick(w);
    }
  }
  return { w, p, run, go };
}
function complete(w: ReturnType<typeof world>, p: ReturnType<typeof player>) {
  const j = p.projects[0];
  assert.ok(j);
  p.customized=true;
  if(p.toolCondition.hammer!.hp*10<duration(j)*stages(j.kind).length)p.bag.push({id:"hammer",amount:1,tool:{hp:150,reinforced:false}});
  command(w, p, { op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
  const deadline=300+duration(j)*stages(j.kind).length;
  for (let n = 0; n < deadline && p.projects.includes(j); n++) {
    if (p.toolCondition.hammer?.hp===0) {
      const i=p.bag.findIndex(s=>s?.id==="hammer"&&s.tool?.hp);
      assert.ok(i>=0,"Builder needs a spare");
      command(w,p,{op:"equip",key:"hammer",i});
    }
    if (!p.target) {
      for (const key of materials) {
        const qty = Math.min(p.storage[key], needed(j, key) - p[key], 20);
        if (qty > 0) command(w, p, { op: "take", key, x: -1, y: qty });
      }
      command(w, p, { op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
    }
    tick(w);
  }
  assert.ok(!p.projects.includes(j), JSON.stringify(j));
  while (w.t < p.cool) tick(w);
}
test("clear land, hunt, tan leather, raise a tent, build a cottage and employ a farmer", () => {
  const { w, p, run, go } = game(true);
  assert.equal(objective(p, w.t).title, "Clear a space");
  run(150);
  assert.equal(
    p.buildings.length + p.wood + p.gold + p.food + p.stone + p.workers,
    0,
  );
  const pickHarvest = () => {
    for (const d of [...w.drops]) command(w, p, { op:"pickup", i:d.id });
  };
  go("tree", -177, 112);
  assert.equal(p.wood, 0);
  pickHarvest();
  go("tree", -305, -20);
  pickHarvest();
  go("rock", -383, 185);
  pickHarvest();
  assert.equal(p.wood, 12);
  assert.equal(p.stone, 6);
  assert.equal(objective(p, w.t).title, "Build a tanning rack");
  command(w, p, { op: "build", key: "rack", x: 0, y: -80 });
  assert.equal(p.buildings.length, 0);
  complete(w, p);
  assert.equal(objective(p, w.t).title, "Hunt a boar");
  // Recover enough for three spear thrusts and a full skinning job.
  for(let i=0;i<120 && p.stamina<60;i++)tick(w);
  assert.ok(p.stamina>=60);
  const boar = w.boars[0];
  go("boar-0", boar.x, boar.y);
  for (let i = 0; i < 60 && boar.hp; i++) {
    command(w, p, { op: "use" });
    run(1);
  }
  command(w, p, { op: "pickup" });
  command(w,p,{op:"processCarcass",key:"hide",i:p.activeCarcass});
  run(84);
  assert.equal(p.hide, 2);
  run(15);
  go("rack", 0, -80);
  assert.equal(p.hide, 2);
  for (let n = 0; n < 2; n++) {
    command(w, p, {
      op: "tan",
      key: "load",
      i: p.activeRack,
      x: p.bag.findIndex((s) => s?.id === "hide"),
    });
    run(tanTicks);
    command(w, p, { op: "tan", key: "collect", i: p.activeRack });
  }
  assert.equal(p.leather, 2);
  command(w, p, { op: "build", key: "tent", x: 0, y: 130 });
  complete(w, p);
  assert.equal(p.leather, 0);
  run(100);
  go("herb", 186, 196);
  command(w, p, { op: "pickup" });
  assert.equal(p.food, 4, "Pollinated herbs yield one extra food");
  go("settler", 344, 180);
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 1);
  run(100);
  assert.equal(p.storage.wood, 2);
  assert.equal(objective(p, w.t).title, "Give Fern a job");
  command(w, p, { op: "job", key: "food" });
  for (let j = 0; j < 1200 && p.storage.food < 6; j++) run(1);
  assert.ok(p.storage.food >= 6);
  assert.equal(p.food, 1);
  command(w, p, { op: "take", key: "food", y: 6, x: -1 });
  assert.equal(objective(p, w.t).title, "Explore the Maplewilds");
  // Resume at the cottage milestone. tutorial.test.ts covers Reed through Ivy.
  Object.assign(p.questHistory, { explore: w.t, patrol: w.t, fletcher: w.t });
  Object.assign(p.storage, { wood: 40, stone: 15, leather: 1 });
  command(w, p, { op: "build", key: "bench", x: -305, y: -20 });
  complete(w, p);
  for (let j = 0; j < 3; j++) {
    go("bench", -305, -20);
    command(w, p, { op: "saw" });
    command(w, p, { op: "craftHeld", i: 1 });
    run(100);
    collect(w,"plank");
  }
  assert.equal(p.plank, 6);
  command(w, p, { op: "build", key: "house", x: -383, y: 185 });
  complete(w, p);
  assert.equal(objective(p, w.t).title, "Establish a farm");
  go("house", -383, 185);
  assert.equal(interactions(w, p).length, 0);
  command(w, p, { op: "furnish", key: "0-0", x: -300, y: 48 });
  assert.equal(interactions(w, p)[0].label, "Bed");
  moveFixture(p, p.name);
  assert.equal(objective(p, w.t).title, "Establish a farm");
  command(w, p, { op: "job", key: "wood" });
  run(240);
  Object.assign(p.storage, { wood: 20, stone: 7, plank: 6, food: 3 });
  assert.equal(objective(p, w.t).title, "Establish a farm");
  Object.assign(p.storage,{plantCord:1,flake:2});
  const cells=starterPlot(w,p);
  for(const key of ["hoe","plan:barley","work"])command(w,p,{op:"field",key,cells});
  for(let j=0;j<1200&&!p.fields.established;j++)run(1);
  assert.ok(p.fields.established);
  assert.equal(objective(p, w.t).title, "Recruit Pip");
  go("Outskirts", 465, 166);
  go("Crossroads", 380, 210);
  go("meetfarm", 172, 68);
  command(w, p, { op: "recruit", key: "farm" });
  assert.deepEqual(p.recruits, ["farm"]);
  moveFixture(p, p.name);
  assert.equal(objective(p,w.t).title,"Set up the farm");
  command(w,p,{op:"field",key:"plan:barley,peas,fallow",cells});
  assert.equal(objective(p, w.t).title, "Assign Pip");
  command(w, p, { op: "assign", key: "farm" });
  assert.equal(objective(p, w.t).title, "First harvest");
  const stored = p.storage.food;
  command(w, p, { op: "go", key: "Outskirts", x: 465, y: 166 });
  for (let i = 0; i < 3600 && !p.farmDelivery; i++) run(1);
  assert.ok(p.fields.harvested.barley>0);
  assert.equal(p.storage.food, stored + p.fields.harvested.barley);
  assert.equal(p.food, 1, "The extra herb meal remains after recruiting Pip");
  assert.ok(p.farmDelivery);
});
test("recruit a smith, enter forge, interact, travel, gather and craft", () => {
  const { w, p, run, go } = game(true);
  p.questHistory.fletcher = 1;
  p.buildings.push(site("forge", 237, -55), site("house", -290, 200));
  p.recruits.push("farm");
  p.food = 6;
  p.stone = 3;
  command(w, p, { op: "recruit", key: "forge" });
  assert.deepEqual(p.recruits, ["farm"]);
  go("Outskirts", 465, 166);
  w.mobs = [];
  go("meetforge", 210, 106);
  command(w, p, { op: "recruit", key: "forge" });
  assert.deepEqual(p.recruits, ["farm", "forge"]);
  moveFixture(p, p.name);
  command(w, p, { op: "assign", key: "forge" });
  assert.deepEqual(p.specialists, ["forge"]);
  for (let i = 0; i < 800 && p.residents.some(r=>r.escort); i++) run(1);
  go("forge", 237, -55);
  assert.equal(p.zone, "Amberfall/forge");
  go("item0", stations[0].x, stations[0].y);
  assert.equal(p.interaction, "workshop");
  command(w, p, { op: "hone" });
  assert.ok(p.sharp > w.t);
  go("talk", hostSpot.x, hostSpot.y);
  assert.equal(p.interaction, "talk");
  command(w, p, { op: "quest" });
  assert.equal(p.quest, 1);
  go("Outside", 0, 296);
  assert.equal(p.zone, p.name);
  go("Outskirts", 465, 166);
  go("Deepwood", 460, -120);
  assert.equal(p.zone, "Deepwood");
  for (const n of w.nodes.filter(
    (n) => n.zone === p.zone && n.kind === "ore",
  )) {
    if (p.ore >= 4) break;
    if (n.ready) continue;
    go(n.kind, n.x, n.y);
    command(w, p, { op: "pickup" });
    run(13);
  }
  assert.ok(p.ore >= 4);
  // Smelting and hammering are covered in metalwork.test.ts.
  Object.assign(p, { ore: 0, ironBar: 2 });
  moveFixture(p, p.name);
  go("forge", 237, -55);
  go("talk", hostSpot.x, hostSpot.y);
  command(w, p, { op: "quest" });
  assert.equal(p.quest, 2);
  assert.equal(p.ironBar, 0);
});
test("each indoor specialist needs a workplace and grants a local host", () => {
  const { w, p } = game();
  w.mobs = []; // isolate arrival and service from escort combat
  w.players = [p];
  p.workers = 1;
  p.questHistory.fletcher = 1;
  p.questHistory.patrol = 1;
  p.buildings.push(site("bench", 300, 120));
  for (const n of specialists) {
    if (n.kind === "flint") continue; // Shared outdoor stations are covered in mining.test.ts.
    Object.assign(p, { x: n.x, y: n.y, zone: n.zone, food: 6 });
    const homes = p.buildings.filter((b) => b.kind === "house");
    p.buildings = p.buildings.filter((b) => b.kind !== "house");
    command(w, p, { op: "recruit", key: n.kind });
    assert.equal(p.food, 6);
    assert.ok(!p.recruits.includes(n.kind));
    p.buildings.push(...homes, site("house", -275, -80));
    if (n.kind === "farm") p.buildings.push(site("farm", 50, 150));
    if (n.kind === "tower") p.wallHP = 90;
    command(w, p, { op: "recruit", key: n.kind });
    assert.equal(p.food, 0);
    p.zone = p.name;
    if (n.kind === "farm") p.buildings.pop();
    command(w, p, { op: "assign", key: n.kind });
    assert.ok(!p.specialists.includes(n.kind));
    p.buildings.push(site(n.kind, 0, 0));
    command(w, p, { op: "assign", key: n.kind });
    p.zone = p.name + "/" + n.kind;
    assert.equal(interactions(w,p).length,3);
    const recruit = p.residents.find(r=>r.specialty===n.kind)!;
    for (let i = 0; i < 1000 && recruit.escort; i++) tick(w);
    assert.equal(interactions(w, p).length, 4);
  }
});
test("death charges once and blocks play until explicit respawn", () => {
  const { w, p, run } = game();
  Object.assign(p, {
    hp: 1,
    x: 250,
    y: 50,
    zone: "Deepwood",
    food: 20,
    gold: 30,
    ore: 8,
    wood: 100,
  });
  run(10);
  assert.ok(p.dead);
  assert.deepEqual([p.food, p.gold, p.ore, p.wood], [13, 15, 4, 65]);
  command(w, p, { op: "home" });
  command(w, p, { op: "eat" });
  run(90);
  assert.equal(p.hp, 0);
  assert.equal(p.zone, "Deepwood");
  command(w, p, { op: "respawn" });
  assert.equal(p.hp, 70);
  assert.equal(p.zone, p.name);
});
test("wall upgrades, warning, monster raid and defense completion", () => {
  const { w, p, run } = game();
  p.buildings.push(site("house", 0, 0));
  p.wood = 100;
  p.stone = 80;
  p.quest = 2;
  command(w, p, { op: "wall" });
  command(w, p, { op: "wall" });
  assert.equal(p.wallHP, 180);
  command(w, p, { op: "raid" });
  assert.equal(p.raidAt, 400);
  run(399);
  assert.ok(!p.underAttack);
  run(1);
  assert.ok(p.underAttack);
  assert.ok(
    w.mobs.filter((a) => a.zone === p.name).every((m) => m.kind !== "npc3"),
  );
  run(65);
  assert.ok(p.wallHP < 180);
  assert.equal(p.health, 100);
  p.buildings.push({ ...site("tower", 315, 90), level: 3 });
  run(1100);
  assert.equal(p.defenses, 1);
  assert.equal(p.quest, 3);
});
test("town attacks send guards only after notice, pacts prevent them", () => {
  const { w, p, run } = game(),
    ai = w.players[1],
    start = score(ai);
  p.buildings.push(site("house", 0, 0));
  p.wall = 1;
  p.wallHP = 90;
  p.gold = 10;
  command(w, p, { op: "gift", i: 1 });
  command(w, p, { op: "pact", i: 1 });
  command(w, ai, { op: "attack", i: 0 });
  assert.equal(p.raidAt, 0);
  ai.pacts[0] = p.pacts[1] = 0;
  command(w, ai, { op: "attack", i: 0 });
  assert.equal(p.attacker, ai.name);
  run(399);
  const guards = () =>
    w.mobs.filter((m) => m.zone === p.name && m.kind === "npc3");
  assert.equal(guards().length, 0);
  run(1);
  assert.equal(guards().length, 1);
  run(300);
  assert.equal(guards().length, 4);
  run(1100);
  assert.ok(score(ai) > start);
});
test("two players contend for one node and own separate buildings", () => {
  const { w, p } = game(true),
    q = player(2);
  withTools(q);
  w.players.push(q);
  w.mobs = [];
  const n = w.nodes.find((n) => n.kind === "ore")!;
  for (const a of [p, q]) {
    a.zone = n.zone;
    a.x = n.x;
    a.y = n.y;
    command(w, a, { op: "use" });
  }
  assert.equal(p.ore + q.ore, 0);
  assert.equal(n.hits, 2);
  for (let i = 0; i < 5; i++) {
    for (let j = 0; j < swingTicks; j++) tick(w);
    for (const a of [p, q]) command(w, a, { op: "use" });
  }
  assert.equal(p.ore + q.ore, 0);
  assert.equal(p.skills.mining, 6);
  assert.equal(q.skills.mining, 9);
  assert.equal(w.drops.length, 1);
  const id = w.drops[0].id;
  command(w, p, { op: "pickup", i: id });
  command(w, q, { op: "pickup", i: id });
  assert.equal(w.drops.length, 0);
  assert.equal(p.ore + q.ore, 1);
  moveFixture(p, p.name);
  p.wood = 25;
  p.stone = 15;
  p.plank = 8;
  p.buildings.push(site("bench", 0, -80));
  command(w, p, { op: "build", key: "tower", x: 0, y: 130 });
  complete(w, p);
  assert.equal(p.buildings.length, 2);
  assert.equal(q.buildings.length, 0);
});
test("strikes award player and skill XP, with a finishing bonus and one drop", () => {
  for (const kind of Object.keys(resources)) {
    if (handYield(kind)) continue;
    const { w, p, run } = game(true);
    w.players = [p];
    w.mobs = [];
    const n = w.nodes.find((n) => n.kind === kind)!;
    w.nodes = [n];
    Object.assign(p, { x: n.x, y: n.y, zone: n.zone });
    const count = resources[n.kind].hits;
    for (let i = 1; i <= count; i++) {
      const previousDrop = w.drops.length;
      command(w, p, { op: "use" });
      command(w, p, { op: "use" });
      assert.equal(n.hits, i);
      assert.deepEqual(drain(w), [
        {
          type: "harvest",
          node: 0,
          ...(i === count || w.drops.length > previousDrop ? {drop:w.drops.at(-1)!.id} : {}),
          swing: {player:p.id, start:w.t, end:p.anim, direction:1},
          x: n.x,
          y: n.y,
          zone: n.zone,
          source: n.kind,
          final: i === count,
        },
      ]);
      assert.equal(p.wood + p.food + p.ore + p.stone, 0);
      if (i === count) assert.equal(w.drops.length, n.loose ? 2 : 1);
      else if (w.drops.length) {
        assert.ok(kind === "tree" || kind === "rock");
        assert.equal(w.drops.length, 1);
        assert.ok([1, 2].includes(w.drops[0].amount));
      }
      assert.equal(p.xp, i + (i === count ? 3 : 0));
      assert.equal(
        Object.values(p.skills).reduce((a, b) => a + b, 0),
        i + (i === count ? 3 : 0),
      );
      run(swingTicks);
    }
    assert.ok(n.ready);
  }
});
test("moving cancels work, save and reload retain partial progress", () => {
  const { w, p, run } = game(true);
  const n = w.nodes.find((a) => a.zone === p.zone && a.kind === "rock")!;
  Object.assign(p, { x: n.x, y: n.y });
  command(w, p, { op: "go", key: n.kind, x: n.x, y: n.y });
  run(12);
  continueHarvest(w,p);
  run(1);
  assert.equal(n.hits, 2);
  command(w, p, { op: "go", x: 0, y: 0 });
  run(90);
  assert.equal(n.hits, 2);
  assert.equal(p.stone, 0);
  const reload = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.equal(reload.nodes[w.nodes.indexOf(n)].hits, 2);
});
test("wild herbs renew on the fourth calendar day even while players are present",()=>{
  const {w,p}=game();
  const n=w.nodes.find(n=>n.kind==="herb"&&n.zone==="Outskirts")!;
  w.players=[p]; w.nodes=[n];
  Object.assign(p,{x:n.x,y:n.y,zone:n.zone});
  command(w,p,{op:"use"});
  assert.equal(n.ready,w.t+4*36000);
  w.t=n.ready-2;
  tick(w);
  assert.equal(n.hits,1);
  tick(w);
  assert.equal(n.hits,0);
  assert.equal(n.ready,0);
});
import { dryRoots, onLand, treeDepth } from "./terrain.ts";
import { formatEvent } from "./event-log.ts";
test("all outdoor trees have reachable, dry roots and depth follows their feet", () => {
  const w = world();
  const trunks = w.nodes.filter((n) => n.kind === "tree");
  assert.ok(trunks.length > 100);
  for (const n of trunks) {
    assert.ok(dryRoots(n.x, n.y, n.height ?? 146));
    assert.deepEqual(onLand(n.x, n.y), { x: n.x, y: n.y });
  }
  assert.ok(treeDepth(332) > treeDepth(331));
});
test("every formerly decorative tree can be targeted from the center of its map", () => {
  const { w, p } = game(true);
  w.players = [p];
  w.mobs = [];
  // Isolate movement and harvesting from raids and monster spawns.
  for (const n of w.nodes.filter((n) => n.height)) {
    withTools(p, ["axe"]);
    Object.assign(p, {
      x: 0,
      y: 65,
      zone: n.zone,
      rest:100,hunger: 100,
      hungerTicks: 0,
      harvest: -1,
      cool: 0,
      target: null,
    });
    command(w, p, { op: "go", key: "tree", x: n.x, y: n.y });
    for (let step = 0; step < 250 && (p.target || p.harvest >= 0); step++) {
      w.mobs = [];
      continueHarvest(w,p);
      tick(w);
    }
    assert.ok(n.ready, JSON.stringify(n));
  }
});
test("old saves keep progress while gaining the new forest", () => {
  const saved = world();
  saved.nodes = saved.nodes.filter((n) => !n.height);
  saved.nodes[0].hits = 3;
  const restored = restoreWorld(saved);
  assert.equal(restored.nodes[0].hits, 3);
  assert.equal(restored.nodes.length, world().nodes.length);
  assert.equal(restoreWorld(restored).nodes.length, world().nodes.length);
});
test("diagnostic records only keep the supported game fields", () => {
  const e = JSON.parse(
    formatEvent({
      event: "click",
      session: "ab",
      cx: 22,
      cy: 19,
      target: "tree",
      url: "skip",
      room: "skip",
      key: "skip",
    }),
  );
  assert.equal(e.target, "tree");
  assert.equal(e.cx, 22);
  assert.ok(!("key" in e || "url" in e || "room" in e));
});

import { playerProgress, skillProgress } from "./progression.ts";
test("levels roll over without losing overflow; upgrading old saves preserves skill levels", () => {
  assert.deepEqual(playerProgress(50), {
    level: 2,
    current: 0,
    required: 75,
    percent: 0,
  });
  assert.equal(playerProgress(124).level, 2);
  assert.equal(playerProgress(127).current, 2);
  assert.equal(skillProgress(51).level, 2);
  const old = JSON.parse(JSON.stringify(world()));
  delete old.drops;
  delete old.nextDrop;
  delete old.players[0].xp;
  old.players[0].skills.logging = 7;
  const restored = restoreWorld(old);
  assert.equal(skillProgress(restored.players[0].skills.logging).level, 2);
  assert.equal(restoreWorld(restored).players[0].skills.logging, 70);
  assert.equal(restored.drops.length, 0);
});
test("drops survive reload and scene changes, and distant clicks require walking to the stack", () => {
  const { w, p, go } = game(true);
  go("tree", -177, 112);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  const a = saved.players[0],
    d = saved.drops[0];
  assert.equal(a.skills.logging, 9);
  assert.equal(a.wood, 0);
  a.zone = "Outskirts";
  command(saved, a, { op: "pickup", i: d.id });
  assert.equal(a.wood, 0);
  a.zone = a.name;
  a.x = 400;
  command(saved, a, { op: "pickup", i: d.id });
  assert.equal(a.wood, 0);
  for (const stack of [...saved.drops]) {
    const before: number = a.wood;
    const amount = stack.amount;
    command(saved, a, { op: "go", key: "loot-" + stack.id, x: stack.x, y: stack.y });
    for (let i = 0; i < 100; i++) tick(saved);
    assert.equal(a.wood, before + amount);
  }
  assert.equal(a.wood, 6);
  assert.equal(a.xp, 10);
  assert.equal(saved.drops.length, 0);
});
test("only successful actions grant player XP", () => {
  const { w, p } = game(true);
  command(w, p, { op: "build", key: "house", x: 0, y: -80 });
  command(w, p, { op: "pickup" });
  assert.equal(p.xp, 0);
  p.wood = 12;
  p.stone = 6;
  command(w, p, { op: "build", key: "rack", x: 0, y: -80 });
  assert.equal(p.xp, 0);
  complete(w, p);
  assert.equal(p.xp, 8 + 15);
});
test("a shared drop produces one pickup cue and no replay on reload", () => {
  const { w, p } = game();
  w.drops.push({
    x: p.x,
    y: p.y,
    id: 1,
    kind: "wood",
    source: "tree",
    amount: 6,
    zone: p.zone,
  });
  command(w, p, { op: "pickup", i: 1 });
  command(w, p, { op: "pickup", i: 1 });
  assert.deepEqual(drain(restoreWorld(JSON.parse(JSON.stringify(w)))), []);
  assert.deepEqual(drain(w), [
    {
      type: "pickup",
      x: p.x,
      y: p.y,
      zone: p.zone,
      player: p.id,
      source: "tree",
    },
  ]);
  assert.deepEqual(drain(w), []);
});
test("combat cues capture a lethal hit before the creature disappears", () => {
  const { w, p, run } = game();
  const wolf = w.mobs[0];
  Object.assign(p, { x: wolf.x, y: wolf.y, zone: wolf.zone });
  run(1);
  assert.equal(drain(w)[0].type, "hurt");
  wolf.hp = 1;
  command(w, p, { op: "use" });
  assert.ok(!w.mobs.includes(wolf));
  assert.deepEqual(
    drain(w).filter((e) => e.type === "combat"),
    [
      {
        type: "combat",
        x: wolf.x,
        y: wolf.y,
        zone: wolf.zone,
        source: "wolf",
        damage: 1,
        player: p.id,
        final: true,
      },
    ],
  );
});
test("partial pickup preserves the remainder and set-down items cannot farm XP", () => {
  const { w, p } = game();
  p.wood = 460;
  p.stone = 19;
  w.drops.push({
    id: w.nextDrop++,
    x: p.x,
    y: p.y,
    zone: p.zone,
    kind: "stone",
    source: "rock",
    amount: 6,
  });
  command(w, p, { op: "pickup" });
  assert.equal(load(p), 24);
  assert.equal(w.drops[0].amount, 5);
  command(w, p, { op: "pickup" });
  assert.equal(p.xp, 1);
  command(w, p, { op: "storeAll" });
  assert.equal(p.wood, 460);
  command(w, p, { op: "dropStack", key: "stone", i: 23, y: 6 });
  command(w, p, { op: "pickup", i: 1 });
  command(w, p, { op: "pickup", i: 2 });
  assert.equal(p.stone, 20);
  assert.equal(p.wood, 460);
  assert.equal(p.skills.carrying, 6);
  assert.equal(p.xp, 1);
  assert.equal(w.drops[0].amount, 5);
});
test("storage is personal, home-only and supports equipment and construction above capacity", () => {
  const { w, p } = game(true);
  const q = player(2);
  w.players.push(q);
  p.buildings.push(site("house", 0, -80));
  Object.assign(p.storage, { wood: 100, stone: 30, food: 16 });
  p.zone = q.name;
  for (const op of ["take", "pack"]) command(w, p, { op, key: "food" });
  assert.equal(load(p), 0);
  assert.equal(p.pack, 0);
  p.zone = p.name;
  command(w, p, { op: "take", key: "food", y: 1 });
  assert.equal(p.food, 1);
  command(w, p, { op: "storeAll" });
  command(w, p, { op: "take", key: "wood" });
  assert.equal(load(p), 1);
  assert.equal(p.wood, 20);
  command(w, p, { op: "storeAll" });
  p.buildings.push(site("bench", 200, 100));
  p.storage.plank = 8;
  command(w, p, { op: "build", key: "forge", x: 0, y: 130 });
  complete(w, p);
  assert.equal(p.storage.wood, 65);
  assert.equal(p.storage.stone, 5);
  command(w, p, { op: "pack" });
  assert.equal(capacity(p), 24);
  assert.equal(p.storage.wood, 65);
  assert.equal(p.storage.food, 16);
  p.pack = 1;
  assert.equal(capacity(p), 48);
  p.pack = 2;
  assert.equal(capacity(p), 84);
  p.skills.carrying = 49;
  w.drops.push({
    id: 1,
    x: p.x,
    y: p.y,
    zone: p.zone,
    kind: "food",
    source: "herb",
    amount: 3,
  });
  command(w, p, { op: "pickup" });
  assert.equal(capacity(p), 85);
  assert.equal(q.storage.wood, 0);
});
test("legacy saves keep total materials, assignments and quest progress across reloads", () => {
  const { w, p } = game();
  p.buildings.push(site("house", 0, -80));
  Object.assign(p, {
    wood: 50,
    stone: 41,
    food: 8,
    ore: 12,
    workers: 1,
    job: "stone",
    quest: 1,
  });
  const old = JSON.parse(JSON.stringify(w));
  for (const key of [
    "bag",
    "storage",
    "pack",
    "cleared",
    "recruits",
    "farmDelivery",
  ])
    delete old.players[0][key];
  delete old.players[0].skills.carrying;
  const a = restoreWorld(restoreWorld(old)).players[0];
  assert.equal(load(a), 3);
  for (const k of materials) assert.equal(a[k] + a.storage[k], p[k]);
  assert.equal(a.job, "stone");
  assert.equal(objective(a, 0).title, "Iron from the fire");
});
test("clearing a site permits construction and prevents regrowth under buildings", () => {
  const { w, p, go, run } = game(true);
  const tree = w.nodes.find((n) => n.zone === p.name && n.x === -177)!;
  assert.ok(!isBuildable(w, p, tree));
  go("tree", tree.x, tree.y);
  assert.ok(isBuildable(w, p, tree));
  p.wood = 12;
  p.stone = 6;
  command(w, p, { op: "build", key: "rack", x: tree.x, y: tree.y });
  assert.equal(p.projects.length, 1);
  p.zone = "Outskirts";
  tree.ready = w.t + 1;
  run(2);
  assert.ok(tree.ready);
});
test("stored materials survive player death and cannot pay for food in the wild", () => {
  const { w, p, run } = game();
  p.buildings.push(site("house", 0, -80));
  Object.assign(p.storage, { wood: 75, stone: 10, food: 6, ore: 4 });
  const saved = { ...p.storage };
  Object.assign(p, { zone: "Deepwood", x: 250, y: 50, hp: 1 });
  command(w, p, { op: "eat" });
  assert.equal(p.hp, 1);
  run(2);
  assert.ok(p.dead);
  assert.deepEqual(p.storage, saved);
  command(w, p, { op: "respawn" });
  command(w, p, { op: "eat" });
  assert.equal(p.storage.food, 2);
  assert.equal(p.hp, 100);
});
test("failed costs and invalid sites leave both inventories intact", () => {
  const { w, p } = game(true);
  p.buildings.push(site("house", 0, -80));
  p.buildings.push(site("bench", 200, 100));
  Object.assign(p.storage, { wood: 11, stone: 5, food: 3, plank: 6 });
  Object.assign(p, { wood: 6, stone: 3 });
  const before = { ...p.storage };
  command(w, p, { op: "pack" });
  command(w, p, { op: "build", key: "farm", x: 0, y: -80 });
  command(w, p, { op: "take", key: "food", y: -3 });
  assert.deepEqual(p.storage, before);
  assert.equal(load(p), 2);
  assert.equal(p.pack, 0);
  command(w, p, { op: "build", key: "farm", x: 0, y: 130 });
  complete(w, p);
  assert.equal(p.wood + p.stone, 0);
  assert.equal(p.storage.wood, 2, "A shed alone does not award the planting quest");
  assert.equal(p.storage.stone, 3);
});

import { fitness, rollTicks, jumpTicks } from "./movement.ts";
import { encodeLook } from "./appearance.ts";
test("roll covers a bounded distance, dodges briefly and cannot chain", () => {
  const { w, p, run } = game();
  command(w, p, { op: "roll", x: -1 });
  assert.ok(p.invulnerable > w.t);
  command(w, p, { op: "jump" });
  run(rollTicks);
  const end = p.x;
  assert.ok(end < -150 && end > -200);
  assert.ok(p.invulnerable <= w.t);
  for (let i = 0; i < 60; i++) {
    command(w, p, { op: "roll", x: 1 });
    run(1);
  }
  assert.equal(p.x, end);
  assert.equal(p.skills.fitness, 1);
  assert.deepEqual(
    drain(w).map((e) => e.type),
    ["roll"],
  );
  run(1);
  command(w, p, { op: "roll", x: 1 });
  run(rollTicks);
  assert.ok(Math.abs(p.x) < 0.001);
  assert.equal(p.skills.fitness, 2);
});
test("jump preserves movement, respects recovery and trains both abilities", () => {
  const { w, p, run } = game();
  const base = fitness(p);
  p.skills.fitness = 49;
  command(w, p, { op: "go", x: 270, y: 65 });
  command(w, p, { op: "jump" });
  run(jumpTicks);
  assert.equal(p.x, 10 * jumpTicks);
  command(w, p, { op: "jump" });
  assert.equal(p.skills.fitness, 50);
  assert.ok(fitness(p).height > base.height);
  assert.ok(fitness(p).rollDelay < base.rollDelay);
  assert.ok(fitness(p).jumpDelay < base.jumpDelay);
  p.skills.fitness = 50000;
  assert.equal(fitness(p).rollDelay, 50);
  assert.equal(fitness(p).jumpDelay, 20);
});
test("rolling respects boundaries and cancels harvesting", () => {
  const { w, p, run } = game(true);
  p.x = 920;
  p.harvest = 2;
  command(w, p, { op: "roll", x: 1 });
  run(rollTicks);
  assert.equal(p.x, 925);
  assert.equal(p.harvest, -1);
  run(70);
  p.buildings.push(site("house", 0, -80));
  p.zone = p.name + "/house";
  p.x = -450;
  p.y = 90;
  command(w, p, { op: "roll", x: -1 });
  run(rollTicks);
  assert.equal(p.x, -458);
});
test("appearance and Fitness migrate, validate and persist with motion cooldowns", () => {
  const legacy = JSON.parse(JSON.stringify(world()));
  const old = legacy.players[0];
  delete old.look;
  delete old.customized;
  delete old.skills.fitness;
  delete old.motion;
  const w = restoreWorld(legacy),
    p = w.players[0];
  assert.equal(p.skills.fitness, 0);
  assert.equal(p.customized, false);
  for (const key of ["999999", "", "001", "abc123"])
    command(w, p, { op: "look", key });
  assert.equal(p.customized, false);
  command(w, p, { op: "look", key: "352321" });
  command(w, p, { op: "jump" });
  const save = restoreWorld(JSON.parse(JSON.stringify(w))).players[0];
  assert.equal(encodeLook(save.look), "3523210");
  assert.ok(save.customized);
  assert.equal(save.skills.fitness, 1);
  assert.equal(save.motion.jumpReady, 30);
});

import { armor, catalog, starter } from "./equipment.ts";
import { choices, defaultLook } from "./appearance.ts";
test("starting sets are clothing, equipped only once and swappable in a full pack", () => {
  for (let outfit = 0; outfit < choices.outfit.length; outfit++) {
    assert.equal(armor(starter({ ...defaultLook(), outfit })), 0);
  }
  const { w, p } = game();
  command(w, p, { op: "look", key: "0000121" });
  assert.equal(p.equipped.hat, "beret");
  assert.equal(p.equipped.body, "sailor");
  assert.equal(p.equipped.accessory, "feather");
  command(w, p, { op: "unequip", key: "beret" });
  command(w, p, { op: "look", key: "1234000" });
  assert.equal(p.equipped.hat, undefined);
  assert.deepEqual(p.bag[0], { id: "beret", amount: 1 });
  p.wood = 460;
  command(w, p, { op: "unequip", key: "sailor" });
  assert.equal(p.equipped.body, "sailor");
  command(w, p, { op: "equip", key: "mail", i: 0 });
  assert.equal(p.equipped.body, "sailor");
  p.bag[0] = { id: "scout", amount: 1 };
  command(w, p, { op: "equip", key: "scout", i: 0 });
  assert.deepEqual(p.bag[0], { id: "sailor", amount: 1 });
  assert.equal(p.equipped.body, "scout");
  assert.equal(load(p), capacity(p));
});
test("gear drops persist and can be collected by just one nearby player without XP", () => {
  const { w, p } = game();
  const q = player(2);
  w.players.push(q);
  command(w, p, { op: "look", key: "0000000" });
  command(w, p, { op: "dropStack", y: 1, key: "beanie" });
  command(w, p, { op: "dropStack", y: 1, key: "beanie" });
  assert.equal(w.drops.length, 1);
  const copy = restoreWorld(JSON.parse(JSON.stringify(w)));
  const [owner, , other] = copy.players;
  const pickup = { op: "pickup", i: copy.drops[0].id };
  command(copy, other, pickup);
  assert.equal(load(other), 0);
  other.zone = owner.name;
  other.wood = 480;
  command(copy, other, pickup);
  assert.equal(copy.drops.length, 1);
  other.wood = 0;
  command(copy, other, pickup);
  command(copy, owner, pickup);
  assert.equal(copy.drops.length, 0);
  assert.deepEqual(other.bag[0], { id: "beanie", amount: 1 });
  assert.deepEqual(owner.bag, []);
  assert.equal(other.xp + other.skills.carrying, 0);
  assert.equal(owner.equipped.hat, undefined);
});
test("retired outfitter cannot spend gold and owned armor still reduces damage", () => {
  const { w, p, run } = game();
  command(w, p, { op: "look", key: "0000000" });
  p.gold = 50;
  command(w, p, { op: "outfit", key: "beret" });
  assert.equal(p.gold, 50);
  p.buildings.push(site("house", 0, -80));
  command(w, p, { op: "outfit", key: "mail" });
  assert.equal(p.gold, 50);
  p.buildings.push(site("forge", 0, 130));
  command(w, p, { op: "outfit", key: "mail" });
  assert.equal(p.gold, 50);
  assert.equal(load(p), 0);
  p.bag[0] = { id: "mail", amount: 1 };
  command(w, p, { op: "equip", key: "mail", i: 0 });
  assert.equal(armor(p.equipped), 2);
  assert.deepEqual(p.bag[0], { id: "scout", amount: 1 });
  command(w, p, { op: "dropStack", y: 1, key: "scout", i: 0 });
  assert.equal(load(p), 0);
  assert.equal(w.drops[0].source, "scout");
  Object.assign(p, { zone: "Deepwood", x: 250, y: 50 });
  run(1);
  assert.equal(p.hp, 87);
});
test("legacy outfits migrate once and a saved empty slot stays empty", () => {
  const old = JSON.parse(JSON.stringify(world()));
  const p = old.players[0];
  delete p.bag;
  delete p.equipped;
  delete p.look.hat;
  p.customized = true;
  p.look.outfit = 3;
  const w = restoreWorld(old);
  assert.equal(w.players[0].equipped.body, "plum");
  command(w, w.players[0], { op: "unequip", key: "plum" });
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(saved.players[0].bag[0], { id: "plum", amount: 1 });
  assert.equal(saved.players[0].equipped.body, undefined);
});
test("mixed slots split, move, swap and merge to the limit across reloads", () => {
  const { p, w } = game();
  p.wood = 29;
  p.stone = 4;
  const act = (op: string, i: number, x: number, y = 0) =>
    command(w, p, { op, key: "wood", i, x, y });
  act("split", 0, 0, 6);
  act("moveStack", 3, 22);
  act("moveStack", 22, 2);
  assert.deepEqual(p.bag[22], { id: "stone", amount: 4 });
  act("moveStack", 1, 0);
  assert.deepEqual(p.bag[0], { id: "wood", amount: 20 });
  assert.deepEqual(p.bag[1], { id: "wood", amount: 3 });
  assert.equal(p.wood, 29);
  const copy = restoreWorld(JSON.parse(JSON.stringify(w))).players[0];
  assert.deepEqual(
    copy.bag,
    Array.from(p.bag, (s) => s ?? null),
  );
  assert.equal(copy.wood, 29);
  assert.equal(copy.stone, 4);
  assert.equal(load(copy), 4);
});
test("invalid slot actions and splits in a full bag preserve supplies", () => {
  const { p, w } = game();
  p.wood = 479;
  const before = JSON.stringify(p.bag);
  for (const y of [-1, 0, 0.5, 21, NaN, Infinity]) {
    for (const op of ["dropStack", "split"])
      command(w, p, { op, i: 0, key: "wood", y });
  }
  for (const x of [-1, 24, 999, 1.5])
    command(w, p, { op: "moveStack", i: 0, key: "wood", x });
  command(w, p, { op: "split", key: "wood", i: 0, y: 3 });
  command(w, p, { op: "dropStack", key: "food", i: 0, y: 1 });
  assert.equal(JSON.stringify(p.bag), before);
  assert.equal(w.drops.length, 0);
});
test("old material counters and gear migrate once and storage transfers target specific slots", () => {
  const raw = JSON.parse(JSON.stringify(world()));
  Object.assign(raw.players[0], { bag: ["beret", "scout"], food: 42 });
  const w = restoreWorld(restoreWorld(raw)),
    p = w.players[0];
  assert.equal(load(p), 5);
  assert.equal(p.food, 42);
  assert.deepEqual(p.bag[0], { id: "beret", amount: 1 });
  p.buildings.push(site("house", 0, -80));
  command(w, p, { op: "store", key: "food", i: 3 });
  assert.equal(p.storage.food, 20);
  assert.equal(p.bag[3], null);
  command(w, p, { op: "take", key: "food", x: 0 });
  assert.equal(p.storage.food, 20);
  command(w, p, { op: "take", key: "food", x: 4 });
  assert.equal(p.bag[4]?.amount, 20);
  assert.equal(p.storage.food, 2);
  assert.equal(p.food, 40);
});
test("repeated deposit clicks never step toward the target or accelerate strikes", () => {
  for (const kind of Object.keys(resources)) {
    const { w, p, run } = game(true);
    const n = w.nodes.find((n) => n.kind === kind)!;
    w.players = [p];
    w.mobs = [];
    const x = n.x + 80,
      y = n.y;
    Object.assign(p, { zone: n.zone, x, y, target: { x: 0, y: 0 } });
    const click = { op: "go", key: kind, x: n.x, y: n.y };
    for (let i = 0; i <= swingTicks; i++) {
      command(w, p, click);
      assert.equal(p.target, null);
      run(1);
      assert.deepEqual([p.x, p.y], [x, y]);
      assert.equal(
        n.hits,
        Math.min(resources[n.kind].hits, i < swingTicks ? 1 : 2),
      );
    }
  }
});
test("walking up to a distant tree stops once and re-clicks keep the same footing", () => {
  const { w, p, run } = game(true);
  const click = { op: "go", key: "tree", x: -177, y: 112 };
  command(w, p, click);
  assert.ok(p.target);
  for (let i = 0; i < 40 && p.target; i++) run(1);
  assert.ok(p.harvest >= 0);
  const { x, y } = p;
  for (let i = 0; i < 20; i++) {
    command(w, p, click);
    run(1);
    assert.deepEqual([p.x, p.y], [x, y]);
  }
});

test("monster and rival raids require housing and working defenses before warning", () => {
  const { w, p, run } = game();
  const ai = w.players[1];
  const food = ai.food + ai.storage.food;
  p.buildings.push(site("rack", 0, 0));
  p.wall = 1;
  p.wallHP = 90;
  p.nextRaid = 1;
  run(1);
  command(w, p, { op: "raid" });
  command(w, ai, { op: "attack", i: 0 });
  assert.equal(ai.food + ai.storage.food, food);
  assert.equal(p.raidAt, 0);
  assert.equal(p.nextRaid, 0);
  p.buildings.push(site("tent", 0, -145));
  p.wallHP = 0;
  command(w, p, { op: "raid" });
  run(1);
  assert.equal(p.raidAt, 0);
  assert.equal(p.nextRaid, 0);
  p.buildings.push(site("tower", 320, 120));
  run(1);
  assert.equal(p.nextRaid, w.t + 36000);
  p.nextRaid = w.t + 1;
  run(1);
  assert.equal(p.raidAt, w.t + 400);
  assert.equal(p.attacker, "Monsters");
});

test("staggered waves survive reload, use separate routes and reward only the final clear", () => {
  const { w, p, run } = game();
  w.players = [p];
  p.buildings.push(site("tent", 0, 0));
  p.wall = 1;
  p.wallHP = 90;
  command(w, p, { op: "raid" });
  run(400);
  const first = w.mobs.filter((m) => m.zone === p.name);
  assert.equal(first.length, 1);
  w.mobs = w.mobs.filter((m) => m.zone !== p.name);
  run(59);
  assert.equal(p.defenses, 0);
  assert.ok(p.underAttack);
  assert.equal(p.assault.incoming.length, 5);
  const copy = restoreWorld(JSON.parse(JSON.stringify(w)));
  const owner = copy.players[0];
  const routes = new Set([first[0].route]);
  const waves = new Set([owner.assault.wave]);
  let last = 400;
  for (let i = 0; i < 600; i++) {
    tick(copy);
    const arrivals = copy.mobs.filter((m) => m.zone === owner.name);
    if (!arrivals.length) continue;
    assert.equal(arrivals.length, 1);
    assert.ok(copy.t - last >= 60);
    last = copy.t;
    routes.add(arrivals[0].route);
    waves.add(owner.assault.wave);
    assert.equal(owner.defenses, 0);
    copy.mobs = copy.mobs.filter((m) => m.zone !== owner.name);
  }
  assert.equal(routes.size, 6);
  assert.equal(waves.size, 3);
  assert.equal(owner.defenses, 1);
  assert.equal(owner.gold, 20);
  assert.ok(!owner.underAttack);
});

test("repair uses home supplies, a breach destroys buildings and defeat grants recovery time", () => {
  const { w, p, run } = game(true);
  w.players = [p];
  p.buildings.push(site("tent", 0, -80), site("crate", 250, 80));
  p.workers = 1;
  p.storage.wood = 103;
  p.storage.leather = 20;
  p.gold = 100;
  p.buildings[0].raidDamage = 25;
  const mend = { op: "repairSite", key: "tent", i: 0 };
  p.zone = "Crossroads";
  command(w, p, mend);
  assert.equal(p.storage.wood, 103);
  p.zone = p.name;
  p.x=0;
  p.y=-50;
  const hammer=p.toolCondition.hammer!.hp;
  command(w, p, mend);
  assert.equal(p.toolCondition.hammer!.hp,hammer-1);
  assert.equal(p.storage.wood, 100);
  assert.equal(p.buildings[0].raidDamage, 0);
  p.zone = "Crossroads";
  p.wall = 1;
  p.wallHP = 1;
  command(w, p, { op: "raid" });
  for (let i = 0; i < 1800 && !p.shield; i++) run(1);
  assert.equal(p.health, 50);
  assert.equal(p.wallHP, 0);
  assert.equal(p.buildings.length, 0);
  assert.equal(p.assault.destroyed.length, 2);
  assert.match(p.assault.report, /Town overrun/);
  assert.equal(p.workers, 1);
  assert.equal(p.residents.length, 1);
  assert.equal(p.residents[0].hp,0);
  assert.equal(p.storage.wood, 65);
  assert.equal(p.storage.leather, 13);
  assert.equal(p.gold, 100);
  assert.equal(p.assault.incoming.length, 0);
  assert.equal(
    w.mobs.some((m) => m.zone === p.name),
    false,
  );
  assert.equal(p.shield, w.t + 2400);
  p.wallHP = 90;
  p.buildings.push(site("tent", 0, 0));
  command(w, p, { op: "raid" });
  assert.equal(p.raidAt, 0);
  run(1);
  assert.ok(p.nextRaid > p.shield);
});
test("holding Space at the gate between raid groups keeps the defender in town until explicit travel", () => {
  const { w, p, run } = game();
  w.players = [p];
  p.buildings.push(site("tent", 0, 0));
  p.wall = 1;
  p.wallHP = 90;
  command(w, p, { op: "raid" });
  run(400);
  w.mobs = w.mobs.filter((m) => m.zone !== p.name);
  p.x = 465;
  p.y = 166;
  run(1);
  command(w, p, { op: "use" });
  assert.equal(p.zone, p.name);
  command(w, p, { op: "go", key: "Outskirts", x: 465, y: 166 });
  run(1);
  assert.equal(p.zone, "Outskirts");
});
