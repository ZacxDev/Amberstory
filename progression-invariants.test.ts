import assert from "node:assert/strict";
import test from "node:test";
import { dens, goodKeys, patches, projects, provinces, sources, specialties } from "./field-data.ts";
import { forgeItems, rarities, rollGear, salvageValue } from "./gear.ts";
import { industryRecipes, recipeReason, retireBenchForging } from "./industry.ts";
import { lots } from "./market.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { blockedRecipes, closure, gained, metalFaults, progressionRules, smeltingFaults, without } from "./progression-rules.ts";
import { questIds } from "./quest-rewards.ts";
import { contactRules, questRules } from "./unlock-rules.ts";
import { resources } from "./resource-calendar.ts";
import { smithRecipes } from "./smith-patterns.ts";
import { handYield } from "./tools.ts";
import { command, site, tick } from "./world.ts";

test("every recipe and workshop tier can be reached from bare hands", () => {
  assert.ok(progressionRules().length > 120);
  assert.deepEqual(blockedRecipes(), []);
  // Control: the same walk must notice a missing pickaxe.
  const stuck = without((r) => r.makes === "t:pickaxe").blocked;
  for (const id of ["mine:copperOre", "bronze", "ironPoint", "build:haft:3"])
    assert.ok(stuck.includes(id), id);
});

test("quests and people count: a lock that nothing opens is noticed", () => {
  const { facts, blocked } = closure(progressionRules());
  assert.deepEqual(blocked, []);
  for (const id of questIds) assert.ok(facts.has("q:" + id), id);
  // Controls. Without Reed's patrol there are no workshops, and without Ember no iron.
  const never = { any: [] };
  const stuck = () => closure(progressionRules()).blocked;
  const patrol = questRules.patrol, ember = contactRules.forge;
  try {
    questRules.patrol = { ...patrol, needs: [never] };
    const without = stuck();
    for (const id of ["build:haft:1", "bronzeAxe", "copper", "arrow", "ironBar", "quest:rescue:"]) assert.ok(without.includes(id), id);
    for (const id of ["build:tent:1", "basket", "assemble:axe:plantCord"]) assert.ok(!without.includes(id), id);
  } finally {
    questRules.patrol = patrol;
  }
  try {
    contactRules.forge = { ...ember, meet: never };
    const without = stuck();
    for (const id of ["ironBar", "ironPoint", "build:jeweler:1", "quest:blade:"]) assert.ok(without.includes(id), id);
    for (const id of ["bronzeAxe", "ironBloom", "arrow"]) assert.ok(!without.includes(id), id);
  } finally {
    contactRules.forge = ember;
  }
});

test("metal follows smelting: furnace before copper, tin before bronze, bronze and charcoal before iron", () => {
  assert.deepEqual(smeltingFaults(), []);
  // Controls: each source of truth is really consulted.
  const cold = without((r) => r.id.startsWith("build:furnace")).facts;
  assert.ok(cold.has("m:copperOre") && !cold.has("m:copper"));
  const broken: [string, object, string[]][] = [
    ["ironBar", { kind: "bench" }, ["ironBar can be made without a forge"]],
    ["ironBar", { kind: "bench", cost: { ore: 2 } }, ["iron can be made before bronze",
      "ironBar can be made without a forge",
      "ironBar uses raw ore outside a furnace"]],
    ["ironBloom", { level: 1 }, ["iron can be made before bronze"]],
    ["ironBloom", { cost: { ore: 2 } }, ["iron can be smelted without charcoal"]],
  ];
  for (const [key, change, faults] of broken) {
    const recipe = industryRecipes[key];
    industryRecipes[key] = { ...recipe, ...change };
    try {
      assert.deepEqual(smeltingFaults(), faults, key);
    } finally {
      industryRecipes[key] = recipe;
    }
  }
});

test("no recipe or salvage creates metal", () => {
  assert.deepEqual(gained({ bronze: 11 }, { copper: 9, tin: 1 }), ["copper", "tin"]);
  assert.deepEqual(gained({ fitting: 3 }, { ore: 1, leather: 1 }), ["copper"]);
  assert.equal(Object.keys(smithRecipes).length, 33);
  const p = preset("build").world.players[0];
  assert.deepEqual(metalFaults(p), []);
  const { bronze } = industryRecipes;
  industryRecipes.bronze = { ...bronze, amount: 11 };
  try {
    assert.ok(metalFaults(p).includes("bronze creates tin"));
  } finally {
    industryRecipes.bronze = bronze;
  }
});

test("Ember's gear salvages into one of its own ingredients, found gear is unchanged", () => {
  const p = preset("build").world.players[0];
  const expected = { beret: "leather", mail: "ironBar", gauntlets: "ironBar", greaves: "ironBar", sabatons: "ironBar" };
  assert.deepEqual(Object.keys(expected).sort(), [...forgeItems].sort());
  for (const id of forgeItems)
    for (const rarity of rarities) {
      const forged = salvageValue(rollGear(p, 1, rarity, "Town forge", { id }));
      assert.deepEqual(forged, { [expected[id]]: 1 }, id);
    }
  assert.deepEqual(salvageValue(rollGear(p, 1, "rare", "Camp", { id: "mail" })), { fitting: 3 });
});

test("regional goods have one home, a source and a use", () => {
  for (const g of goodKeys) {
    const homes = Object.entries(provinces).filter(([, v]) => v.goods.includes(g));
    assert.equal(homes.length, 1, g);
    const patch = patches[g];
    if (patch) assert.equal(patch[0], homes[0][0], g);
    const dropped = dens.some((d) => specialties[d.id] === g);
    assert.ok(patch || dropped || sources[g] === "Market Day contracts", g);
    assert.ok(Object.values(projects).some((v) => (v[2] as readonly string[]).includes(g)), g);
  }
});

test("no recipe depends on a deposit that never comes back", () => {
  // Flint has no fixed term. Its random return is tested in river-deposits.
  const gone = Object.entries(resources).filter(([k, r]) => !r.days && k !== "flintStone");
  assert.deepEqual(gone, []);
  assert.equal(handYield("flintStone"), "flintStone");
  assert.deepEqual(lots.flintStone, { amount: 3, buy: 12, sell: 4 });
});

test("iron points are made at Ember's forge and refused at the bench", () => {
  const w = preset("bench-upgrade").world, p = w.players[0];
  const bench = p.buildings.find((b) => b.kind === "bench") ?? site("bench", 0, 80);
  assert.equal(recipeReason(p, bench, "ironPoint"), "Choose a recipe for this station");
  let forge = p.buildings.find((b) => b.kind === "forge");
  if (!forge) p.buildings.push((forge = { ...site("forge", 150, 50), uid: p.nextSite++ }));
  forge.finished = undefined;
  p.craft = null;
  p.customized = true;
  if (!p.specialists.includes("forge")) p.specialists.push("forge");
  Object.assign(p, { zone: p.name + "/forge", roomId: forge.uid, target: null });
  p.storage.ironBar = 1;
  const before = p.storage.ironPoint + p.ironPoint;
  command(w, p, { op: "craftPart", key: "ironPoint" });
  const started = p.craft as { id: string } | null;
  assert.equal(started?.id, "ironPoint", p.notice);
  for (let i = 0; i < 200 && p.craft; i++) {
    command(w, p, { op: "craftHeld", i: 1 });
    tick(w);
  }
  const tray = forge.finished as ({ id: string } | null)[] | undefined;
  assert.equal(tray?.[0]?.id, "ironPoint", p.notice);
  assert.equal(p.storage.ironPoint + p.ironPoint, before);
});

test("old saves drop bench orders for iron parts and keep the rest", () => {
  const run = preset("bench-upgrade"), p = run.world.players[0];
  const bench = p.buildings.find((b) => b.kind === "bench")!;
  const order = (key: string) =>
    ({ key, mode: "quantity" as const, count: 2, delegate: false, elapsed: 0 });
  bench.industry = { queue: [order("ironPoint"), order("binding"), order("bowPlate")],
    heat: 0, fuel: "wood", autoFuel: false, reserve: 0, paused: false, manual: false };
  bench.finished = Array(6).fill(null);
  bench.finished[0] = { id: "ironPoint", amount: 1 };
  const loaded = decodeRun(encodeRun(run)).world.players[0].buildings.find((b) => b.kind === "bench")!;
  assert.deepEqual(loaded.industry!.queue.map((o) => o.key), ["binding"]);
  assert.equal(loaded.finished![0]!.id, "ironPoint");

  // A resident's fetched ore goes back to the town.
  const ore = p.storage.ore;
  bench.industry.queue = [{ ...order("ironPoint"), delegate: true,
    load: { worker: p.residents[0]?.id ?? 1, items: { ore: 2 } } }];
  retireBenchForging(p);
  assert.equal(p.storage.ore, ore + 2);
  assert.equal(bench.industry.queue.length, 0);
});
