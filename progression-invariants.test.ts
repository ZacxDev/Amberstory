import assert from "node:assert/strict";
import test from "node:test";
import { kitRecipes } from "./armory.ts";
import { assemblyCost, componentRecipes, cords } from "./axe-model.ts";
import { campRecipes } from "./camp-cooking.ts";
import { stages } from "./construction.ts";
import { toolSlots } from "./equipment.ts";
import { dens, goodKeys, patches, projects, provinces, sources, specialties } from "./field-data.ts";
import { craftedGear, forgeItems, rarities, rollGear, salvageValue } from "./gear.ts";
import { industryRecipes, recipeReason, retireBenchForging } from "./industry.ts";
import { isMaterial } from "./inventory.ts";
import { lots } from "./market.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { resources } from "./resource-calendar.ts";
import { smithRecipes } from "./smith-patterns.ts";
import { handYield, requiredTool } from "./tools.ts";
import { isWorks, works, type WorksKind } from "./works.ts";
import { command, plans, site, tick, type Kind } from "./world.ts";

// Facts are "m:" materials, "t:" working tools and "s:" stations at a tier.
// Quest gates count as granted and quantities are ignored. The Atlas health
// check covers bare ingredient cycles; this adds the stations and tools.
type Rule = { id: string; needs: string[]; makes: string };
type Amounts = Record<string, number | undefined>;
const inputs = (cost: object) =>
  Object.entries(cost).filter(([, n]) => n).map(([k]) => "m:" + k);
const rules: Rule[] = [];
const rule = (id: string, needs: string[], makes: string) =>
  rules.push({ id, needs, makes });
for (const [k, r] of Object.entries(industryRecipes))
  rule(k, [...inputs(r.cost), `s:${r.kind}:${r.level}`],
    (isMaterial(r.id) ? "m:" : "t:") + r.id);
for (const [k, r] of Object.entries(componentRecipes))
  rule("hand:" + k, inputs(r.cost), "m:" + k);
for (const [k, r] of Object.entries(campRecipes))
  rule("camp:" + k, inputs(r.cost), "m:" + k);
for (const t of toolSlots)
  for (const cord of cords)
    rule(`assemble:${t}:${cord}`, inputs(assemblyCost(cord, undefined, t)), "t:" + t);
for (const [k, r] of Object.entries(kitRecipes))
  rule("kit:" + k, [...inputs(r.cost), ...(r.station ? [`s:${r.station}:1`] : [])], "k:" + k);
rule("tan", ["m:hide", "s:rack:1"], "m:leather");
rule("dry", ["m:rawSinew", "s:rack:1"], "m:driedSinew");
for (const k of Object.keys(plans) as Kind[]) {
  const tiers = isWorks(k) ? works[k as WorksKind].length : 1;
  for (let level = 0; level < tiers; level++)
    rule(`build:${k}:${level + 1}`,
      [...stages(k, level).flatMap((s) => inputs(s.cost)), "t:hammer",
        ...(level ? [`s:${k}:${level}`] : [])],
      `s:${k}:${level + 1}`);
}
for (const kind of ["ore", "copperOre", "tinOre"] as const)
  rule("mine:" + kind, ["t:" + requiredTool(kind)], "m:" + kind);
const wild = ["wood", "stone", "fiber", "reed", "fern", "flintStone", "food", "treeResin",
  "hide", "rawSinew", "rawMeat"].map((k) => "m:" + k);

function closure(list: Rule[]) {
  const facts = new Set(wild), done = new Set<string>();
  for (let size = -1; size !== done.size; ) {
    size = done.size;
    for (const r of list)
      if (!done.has(r.id) && r.needs.every((k) => facts.has(k))) {
        done.add(r.id);
        facts.add(r.makes);
      }
  }
  return { facts, blocked: list.filter((r) => !done.has(r.id)).map((r) => r.id) };
}
const without = (skip: (r: Rule) => boolean) => closure(rules.filter((r) => !skip(r)));

test("every recipe and workshop tier can be reached from bare hands", () => {
  assert.ok(rules.length > 120, String(rules.length));
  assert.deepEqual(closure(rules).blocked, []);
  // Control: the same walk must notice a missing pickaxe.
  const stuck = without((r) => r.makes === "t:pickaxe").blocked;
  for (const id of ["mine:copperOre", "bronze", "ironPoint", "build:haft:3"])
    assert.ok(stuck.includes(id), id);
});

test("metal follows smelting: furnace before copper, tin before bronze, forge before iron", () => {
  const cold = without((r) => r.id.startsWith("build:furnace")).facts;
  for (const k of ["copper", "tin", "bronze", "fitting"]) assert.ok(!cold.has("m:" + k), k);
  assert.ok(!without((r) => r.id === "mine:tinOre").facts.has("m:bronze"));
  const unforged = without((r) => r.id === "build:forge:1").facts;
  for (const k of ["ironPoint", "bowPlate"]) assert.ok(!unforged.has("m:" + k), k);
  for (const [k, r] of Object.entries(industryRecipes))
    if (r.cost.ore || r.cost.copperOre || r.cost.tinOre)
      assert.ok(r.kind === "forge" || (r.kind === "furnace" && r.heat), k + " works ore cold");
});

// Metal units, with two ore to an ingot and bronze as three copper to one tin.
function metal(cost: Amounts): { copper: number; tin: number; ore: number } {
  const sum = { copper: 0, tin: 0, ore: 0 };
  for (const [k, n = 0] of Object.entries(cost)) {
    if (k === "copperOre") sum.copper += n / 2;
    else if (k === "tinOre") sum.tin += n / 2;
    else if (k === "copper" || k === "tin" || k === "ore") sum[k] += n;
    else if (k === "bronze") (sum.copper += 0.75 * n), (sum.tin += 0.25 * n);
    else {
      const made = Object.values(industryRecipes).find((r) => r.id === k && isMaterial(k));
      if (!made) continue;
      const part = metal(made.cost);
      for (const m of ["copper", "tin", "ore"] as const) sum[m] += (n * part[m]) / made.amount;
    }
  }
  return sum;
}
function gained(out: Amounts, cost: Amounts) {
  const a = metal(out), b = metal(cost);
  return (["copper", "tin", "ore"] as const).filter((k) => a[k] > b[k] + 1e-9);
}

test("no recipe or salvage creates metal", () => {
  assert.deepEqual(gained({ bronze: 5 }, { copper: 3, tin: 1 }), ["copper", "tin"]);
  assert.deepEqual(gained({ fitting: 3 }, { ore: 1, leather: 1 }), ["copper"]);
  for (const k of ["copper", "tin", "bronze"]) {
    const r = industryRecipes[k];
    assert.deepEqual(gained({ [r.id]: r.amount }, r.cost), [], k);
  }
  const p = preset("build").world.players[0];
  assert.equal(Object.keys(smithRecipes).length, 33);
  for (const [k, r] of Object.entries(smithRecipes))
    assert.deepEqual(gained(salvageValue(craftedGear(p, r.id, r.material)), r.cost), [], k);
});

test("Ember's gear salvages into one of its own ingredients, found gear is unchanged", () => {
  const p = preset("build").world.players[0];
  const expected = { beret: "leather", mail: "ore", gauntlets: "ore", greaves: "ore", sabatons: "ore" };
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
  p.storage.ore = 2;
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
