import test from "node:test";
import assert from "node:assert/strict";
import { world, site, command, tick } from "./world.ts";
import {
  gearReason,
  gearStats,
  knowsPart,
  partCost,
  repairCost,
  salvageValue,
  smithArt,
  validGear,
  upgradeLimit,
} from "./gear.ts";
import { recipeGoal, recipeTarget } from "./craft-guide.ts";
import { collect } from "./exchange-fixture.ts";
import { serviceFor, needsPractice } from "./stations.ts";
import {workingEnds} from "./smith-patterns.ts";
import { smithOutput, smithRecipes, smithReason } from "./smith.ts";
import { maxUses } from "./tools.ts";
import { encodeRun, decodeRun, preset } from "./playtest.ts";
import { catalog } from "./equipment.ts";

test("Every slot gets three distinct, deterministic tiers without touching the loot stream", () => {
  const p = world(9, true).players[0],
    seed = p.lootSeed;
  const progression = new Map<string, number[]>();
  for (const [key, r] of Object.entries(smithRecipes)) {
    const b = { ...site(r.kind, 0, 0), level: r.level };
    assert.equal(smithReason(p, b, key), "");
    assert.ok(smithReason(p, { ...b, level: b.level - 1 }, key));
    assert.ok(smithReason(p, { ...b, kind: "bench" }, key));
    const s = smithOutput(p, b, key),
      g = s.gear!;
    assert.ok(validGear(g), key);
    assert.equal(serviceFor(g), b.kind);
    assert.equal(g.material, r.material);
    assert.equal(r.heat, r.level > 1);
    assert.equal(smithArt(g), r.art);
    assert.equal(g.requiredLevel, r.level);
    const slot = catalog[g.id].slot;
    const tiers = progression.get(slot) ?? [];
    tiers[g.level - 1] = gearStats(g)[g.base.stat];
    progression.set(slot, tiers);
    const [[part, n]] = Object.entries(salvageValue(g));
    const component=Object.keys(r.cost).find(k=>Object.hasOwn(workingEnds,k));
    const stock=component ? workingEnds[component as keyof typeof workingEnds]!.cost : r.cost;
    assert.ok(Object.keys(stock).includes(part) && n===1,key);
    if (s.tool) s.tool.hp--;
    else g.durability!--;
    const cost = repairCost(g, s.tool);
    assert.equal(cost[part as keyof typeof cost], 1);
    assert.ok(!validGear({ ...g, material: "junk" }));
    assert.ok(!validGear({ ...g, upgrade: upgradeLimit(g) + 1 }));
  }
  assert.equal(p.lootSeed, seed);
  assert.equal(progression.size, 9);
  for (const [a, b, c] of progression.values()) assert.ok(a < b && b < c);
});

test("First gear unlocks Reed’s optional spare. Stone upgrades cannot bypass a metal station", () => {
  const w = world(28, true),
    p = w.players[0];
  p.customized = true;
  p.questHistory.patrol = 1;
  const b = { ...site("haft", p.x, p.y), uid: p.nextSite++ };
  const bench = { ...site("bench", p.x, p.y), uid: p.nextSite++ };
  p.buildings.push(b, bench);
  p.activeWorkshop = bench.uid;
  command(w, p, { op: "practice" });
  assert.ok(!("practice" in p.questHistory));
  assert.ok(!knowsPart(p, "fitting"));
  p.activeWorkshop = b.uid;
  p.stoneEdge=1;
  p.binding = 1;
  p.wood = 2;
  command(w, p, { op: "industryQueue", key: "copperAxe", i: 1, y: b.uid });
  command(w, p, { op: "craftHeld", i: 1 });
  assert.equal(b.industry?.queue.length ?? 0, 0);
  command(w, p, { op: "industryQueue", key: "stoneAxe", i: 1, y: b.uid });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 150; i++) tick(w);
  assert.equal(p.wood + p.stoneEdge + p.binding, 0);
  collect(w, "axe");
  const i = p.bag.findIndex((s) => s?.gear?.material === "stone");
  const g = p.bag[i]!.gear!;
  assert.ok("firstGear" in p.questHistory);
  p.binding = 3;
  p.stone = 3;
  p.plank = 3;
  p.fiber = 3;
  command(w, p, { op: "upgradeGear", key: g.uid, i });
  command(w, p, { op: "upgradeTool", key: "axe", i });
  assert.equal(g.upgrade, 0);
  assert.equal(p.bag[i]?.tool?.reinforced, false);
  assert.equal(p.stone, 3);
  b.level = 2;
  assert.ok(knowsPart(p, "fitting"));
  assert.deepEqual(partCost(p, "fitting"), { copper: 1, wood: 1 });
  p.activeWorkshop = bench.uid;
  assert.ok(needsPractice(p));
  command(w, p, { op: "practice" });
  assert.ok("practice" in p.questHistory);
});

test("A saved bronze hammer requires the selected local tier for repairs, upgrades and salvage", () => {
  const run = preset("repair-lesson"),
    p = run.world.players[0];
  const siteId = p.nextSite++;
  const b = { ...site("haft", p.x + 96, p.y), level: 3, uid: siteId };
  p.buildings.push(b);
  const stack = smithOutput(p, b, "bronzeHammer");
  stack.tool!.hp--;
  const key = stack.gear!.uid;
  const i = p.bag.push(stack) - 1;
  p.binding = 3;
  p.bronze = 3;
  const w = decodeRun(encodeRun(run)).world,
    q = w.players[0];
  q.activeWorkshop = siteId;
  const local = q.buildings.find((b) => b.uid === siteId)!;
  const item = q.bag[i]!;
  assert.equal(item.gear?.material, "bronze");
  local.level = 2;
  for (const op of ["repairGear", "upgradeGear", "salvageGear"]) {
    const c = { op, key, i, x: 1 };
    assert.match(gearReason(q, c), /Tier 3/);
    command(w, q, c);
  }
  assert.equal(q.bronze, 3);
  assert.equal(item.tool!.hp, maxUses("hammer") - 1);
  local.level = 3;
  command(w,q,{op:"putWork",key,i,x:siteId});
  command(w, q, { op: "repairGear", key, i:-2 });
  assert.equal(item.tool!.hp, maxUses("hammer"));
  command(w, q, { op: "upgradeGear", key, i:-2 });
  assert.equal(item.gear!.upgrade, 1);
  assert.equal(q.bronze, 1);
  command(w, q, { op: "salvageGear", key, i:-2, x: 1 });
  command(w, q, { op: "salvageGear", key, i:-2, x: 1 });
  assert.equal(q.bronze, 2);
  assert.ok(!q.bag.some((s) => s?.gear?.uid === key));
});

test("Guided crafting leads from Willowfen ore to alloy to the selected pattern", () => {
  const p = world(2, true).players[0];
  const target = recipeTarget("bronzeAxe", p)!;
  assert.equal(target.action, "industryQueue:bronzeAxe");
  const guide = () => recipeGoal(p, target);
  assert.ok(guide().gather.includes("tinOre"));
  p.tinOre = 2;
  assert.equal(guide().hint, "furnace");
  p.tin = 1;
  assert.ok(guide().gather.includes("copperOre"));
  p.copper = 8;
  assert.ok(!/Alloy/.test(guide().tip));
  p.copper = 9;
  assert.match(guide().tip, /Alloy/);
  p.bronze = 2;
  p.binding = 1;
  p.plank = 1;
  assert.equal(guide().hint, "haft");
  for (const key of ["copper", "tin", "bronze", "charcoal"])
    assert.ok(recipeTarget(key, p));
});
