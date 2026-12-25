import {setPresence} from "./multiplayer.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { command, restoreWorld, world, tick, site, player } from "./world.ts";
import { objective, questTargets } from "./journal.ts";
import { handYield, toolError, maxUses } from "./tools.ts";
import { withTools } from "./tool-fixture.ts";
import { toolSlots } from "./equipment.ts";
import { capacity, load } from "./inventory.ts";
import { drain } from "./feedback.ts";
import { ensureResidents } from "./residents.ts";

test("a new character gathers by hand, learns recipes and manually equips the first tool", () => {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  const goal = () => objective(p, w.t);
  assert.equal(goal().title, "Gather your bearings");
  for (const k of toolSlots) assert.equal(p.equipped[k], undefined);
  command(w, p, { op: "craftTool", key: "axe" });
  assert.equal(load(p), 0);
  for (const kind of ["flintStone", "branch", "grass", "grass"]) {
    const k = handYield(kind)!;
    const targets = questTargets(w, p, goal().gather, true);
    const n = w.nodes.find((n) => targets.has(n) && n.kind === kind)!;
    assert.ok(n);
    command(w, p, { op: "go", key: kind, x: n.x, y: n.y });
    for (let i = 0; i < 80 && !n.ready; i++) tick(w);
    assert.ok(p[k] >= 1);
    assert.equal(w.drops.length, 0);
    assert.equal(n.hits, 1);
    assert.ok(n.ready);
  }
  for (const key of ["flake", "axeHead", "plantCord"] as const) {
    command(w,p,{op:"makeComponent",key});
    for (let i = 0; i < 100 && p.craft; i++) tick(w);
    assert.equal(p[key],1);
  }
  assert.equal(goal().title, "Craft your axe");
  command(w, p, { op: "craftTool", key: "axe" });
  for (let i = 0; i < 100 && p.craft; i++) tick(w);
  assert.equal(p.wood + p.fiber + p.stone, 0);
  assert.equal(p.crafted.axe, true);
  assert.equal(goal().title, "Equip your axe");
  assert.ok(toolError(p, "axe"));
  command(w, p, { op: "equip", key: "axe", i: 0 });
  assert.equal(toolError(p, "axe"), "");
  assert.equal(goal().title, "Chop your first tree");
  w.t = Math.max(...w.nodes.map((n) => n.ready)) - 1;
  tick(w);
  assert.ok(
    w.nodes.filter((n) => n.kind !== "flintStone" && handYield(n.kind)).every((n) => n.ready === 0),
  );
});
test("no tools means no tree, rock, ore, hammer or boar damage", () => {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  for (const kind of ["tree", "rock", "ore"]) {
    const n = w.nodes.find((n) => n.kind === kind)!;
    Object.assign(p, { zone: n.zone, x: n.x, y: n.y });
    command(w, p, { op: "go", key: kind, x: n.x, y: n.y });
    tick(w);
    command(w, p, { op: "use" });
    assert.equal(n.hits, 0);
    assert.equal(p.harvest, -1);
  }
  Object.assign(p, { zone: p.name, x: 0, y: 120, wood: 6, stone: 2 });
  command(w, p, { op: "build", key: "rack", x: 0, y: 130 });
  command(w, p, { op: "supply", i: 1 });
  command(w, p, { op: "use" });
  assert.equal(p.projects[0].progress, 0);
  const b = w.boars[0];
  Object.assign(p, { x: b.x, y: b.y });
  command(w, p, { op: "go", key: "boar-0" });
  tick(w);
  assert.equal(b.target, -1);
  assert.equal(b.hp, 30);
  assert.equal(p.xp, 0);
});
test("worn tools stop a live harvest, survive drops and repair or reinforce only at valid costs", () => {
  let w = world(),
    p = w.players[0];
  p.customized = true;
  withTools(p, ["axe"]);
  const n = w.nodes.find((n) => n.kind === "tree")!;
  Object.assign(p, { x: n.x, y: n.y });
  p.toolCondition.axe!.hp = 1;
  command(w, p, { op: "go", key: "tree", x: n.x, y: n.y });
  for (let i = 0; i < 45; i++) tick(w);
  assert.equal(n.hits, 1);
  assert.equal(p.harvest, -1);
  assert.equal(p.toolCondition.axe!.hp, 0);
  assert.equal(p.equipped.axe, "axe");
  command(w, p, { op: "repairTool", key: "axe" });
  assert.equal(p.toolCondition.axe!.hp, 0);
  command(w, p, { op: "dropStack", key: "axe", i: -1, y: 1 });
  w = restoreWorld(JSON.parse(JSON.stringify(w)));
  p = w.players[0];
  assert.equal(p.equipped.axe, undefined);
  command(w, p, { op: "pickup" });
  command(w, p, { op: "equip", key: "axe", i: 0 });
  assert.equal(p.toolCondition.axe!.hp, 0);
  Object.assign(p, { stone: 4, fiber: 2, plank: 2 });
  command(w, p, { op: "repairTool", key: "axe" });
  assert.equal(p.toolCondition.axe!.hp, 100);
  p.buildings.push(site("bench", 375, 65));
  command(w, p, { op: "upgradeTool", key: "axe" });
  assert.equal(p.toolCondition.axe!.reinforced, false);
  assert.equal(p.stone, 3);
  p.x = 375;
  p.y = 65;
  command(w,p,{op:"putWork",key:"axe",i:-1});
  command(w,p,{op:"upgradeTool",key:"axe",i:-2});
  command(w,p,{op:"equipWork",key:"axe"});
  assert.equal(p.toolCondition.axe!.hp, 200);
  assert.equal(maxUses("axe", p.toolCondition.axe), 200);
  assert.equal(p.stone + p.fiber + p.plank, 0);
  command(w, p, { op: "unequip", key: "axe", x: 2 });
  assert.equal(p.bag[2]?.tool?.reinforced, true);
});
test("wood production needs a physical axe even after the player has crafted one", () => {
  const w = world(),
    p = w.players[0],
    q = player(2);
  w.players.push(q);
  Object.assign(p, {
    customized: true,
    workers: 1,
    wood: 1,
    plantCord: 1,
    axeHead: 1,
  });
  p.buildings.push(site("tent", 0, -110));
  ensureResidents(p);
  command(w, p, { op: "job", key: "wood" });
  assert.equal(p.residents[0].job, "idle");
  p.questHistory.forage = 1;
  command(w, p, { op: "craftTool", key: "axe" });
  for (let i = 0; i < 80; i++) tick(w);
  command(w, p, { op: "job", key: "wood" });
  assert.equal(p.residents[0].job, "wood");
  command(w, p, { op: "dropStack", key: "axe", i: 0, y: 1 });
  Object.assign(q, { zone: p.name, x: p.x, y: p.y, customized: true });
  command(w, q, { op: "pickup" });
  command(w, q, { op: "equip", key: "axe", i: 0 });
  assert.equal(q.equipped.axe, "axe");
  assert.equal(q.crafted.axe, false);
  for (let i = 0; i < 500; i++) tick(w);
  assert.equal(p.storage.wood, 0);
  assert.equal(p.residents[0].status, "Needs axe");
  Object.assign(p, { wood: 1, plantCord: 1, axeHead: 1 });
  command(w, p, { op: "craftTool", key: "axe" });
  for (let i = 0; i < 80; i++) tick(w);
  command(w, p, { op: "stashItem", key: "axe", i: 0 });
  for (let i = 0; i < 500 && !p.storage.wood; i++) tick(w);
  assert.equal(p.storage.wood, 6);
  assert.equal(q.toolCondition.axe!.hp, 100);
});
test("crafts never delete ingredients for lack of space or sell free equipment", () => {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  p.buildings.push(site("tent", 0, -90));
  command(w, p, { op: "outfit", key: "spear" });
  assert.equal(load(p), 0);
  p.wood = 20 * (capacity(p) - 2);
  p.hammerHead = 2;
  p.plantCord = 2;
  command(w, p, { op: "craftTool", key: "hammer" });
  assert.equal(p.hammerHead + p.plantCord, 4);
  assert.equal(p.crafted.hammer, false);
  p.plantCord = 1;
  command(w, p, { op: "craftTool", key: "hammer" });
  for (let i = 0; i < 80; i++) tick(w);
  assert.equal(load(p), capacity(p));
  assert.equal(p.crafted.hammer, true);
  assert.equal(p.hammerHead, 1);
});

test("shared hand gathering awards one item, waits for space, and needs no trip out of town", () => {
  const w = world(),
    p = w.players[0],
    q = player(2);
  w.players.push(q);
  const grass = w.nodes.find((n) => n.zone === p.zone && n.kind === "grass")!;
  const gather = { op: "go", key: "grass", x: grass.x, y: grass.y };
  for (const a of [p, q])
    Object.assign(a, { zone: p.zone, x: grass.x, y: grass.y });
  p.wood = capacity(p) * 20;
  command(w, p, gather);
  tick(w);
  assert.equal(grass.ready, 0);
  assert.equal(p.fiber, 0);
  p.wood -= 20;
  command(w, p, gather);
  command(w, q, gather);
  tick(w);
  assert.equal(p.fiber + q.fiber, 1);
  assert.equal(p.xp + q.xp, 1);
  assert.equal(grass.ready, w.t + 72000);
  w.t = grass.ready - 1;
  tick(w);
  assert.equal(grass.ready, 0);
});
test("a swing costs one use, cooldown costs none, and an unequipped axe cancels continuous work", () => {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  withTools(p, ["axe"]);
  const tree = w.nodes.find((n) => n.zone === p.zone && n.kind === "tree")!;
  Object.assign(p, { x: tree.x, y: tree.y });
  p.toolCondition.axe!.hp = 21;
  command(w, p, { op: "go", key: "tree", x: p.x, y: p.y });
  tick(w);
  assert.match(p.notice, /20%/);
  command(w, p, { op: "use" });
  assert.equal(p.toolCondition.axe!.hp, 20);
  command(w, p, { op: "unequip", key: "axe", x: 1 });
  for (let i = 0; i < 20; i++) tick(w);
  assert.equal(tree.hits, 1);
  assert.equal(p.bag[1]?.tool?.hp, 20);
  assert.equal(p.harvest, -1);
  assert.equal(p.crafted.axe, true);
});

test("three held seconds assemble once, with work beats, interruption and save recovery", () => {
  let w = world(),
    p = w.players[0];
  Object.assign(p, { customized: true, wood: 1, axeHead: 1, plantCord: 1 });
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) tick(w);
  };
  const sounds = () =>
    drain(w)
      .filter((e) => e.type === "craft")
      .map((e) => e.final);
  command(w, p, { op: "craftTool", key: "axe" });
  advance(20);
  assert.deepEqual(sounds(), [false]);
  assert.equal(p.crafted.axe, false);
  assert.equal(p.wood, 1);
  assert.equal(objective(p, w.t).hint, undefined);
  command(w, p, { op: "craftTool", key: "hammer" });
  assert.equal(p.craft?.id, "axe");
  command(w, p, { op: "go", x: 400, y: 65 });
  advance(10);
  assert.ok(p.x > 0);
  assert.equal(p.craft?.elapsed, 20);
  command(w, p, { op: "stop" });
  command(w, p, { op: "jump" });
  advance(7);
  assert.equal(p.craft?.elapsed, 20);
  assert.deepEqual(sounds(), []);
  w = restoreWorld(JSON.parse(JSON.stringify(w)));
  p = w.players[0];
  assert.equal(p.craft?.elapsed, 20);
  advance(20);
  assert.equal(p.craft?.elapsed, 20);
  command(w,p,{op:"holdComponent",key:"axe"});
  for (let i = 0; i < 100 && p.craft && p.craft.elapsed < 59; i++) tick(w);
  assert.equal(p.craft?.elapsed, 59);
  assert.deepEqual(sounds(), [false, false, false]);
  p.plantCord = 0;
  advance(5);
  assert.equal(p.craft?.elapsed, 59);
  assert.equal(p.wood, 1);
  p.plantCord = 1;
  tick(w, new Set([1]));
  setPresence(w,new Set([0]));
  assert.equal(p.craft?.elapsed, 59);
  command(w,p,{op:"holdComponent",key:"axe"});
  tick(w, new Set([0]));
  assert.equal(p.craft, null);
  assert.equal(p.wood + p.axeHead + p.plantCord, 0);
  assert.equal(p.crafted.axe, true);
  assert.deepEqual(sounds(), [true]);
  advance(90);
  assert.deepEqual(sounds(), []);
  assert.equal(p.bag.filter((s) => s?.id === "axe").length, 1);
});

test("cancelling a craft leaves every ingredient intact", () => {
  const w = world(),
    p = w.players[0];
  Object.assign(p, { customized: true, wood: 1, hammerHead: 1, plantCord: 1 });
  command(w, p, { op: "craftTool", key: "hammer" });
  assert.equal(p.craft?.id,"hammer");
  tick(w);
  command(w, p, { op: "cancelCraft" });
  for (let i = 0; i < 100; i++) tick(w);
  assert.equal(p.craft, null);
  assert.equal(p.crafted.hammer, false);
  assert.equal(p.wood + p.hammerHead + p.plantCord, 3);
});
