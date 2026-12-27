import assert from "node:assert/strict";
import test from "node:test";
import { industryRecipes } from "./industry.ts";
import {
  DeadEnd, freshWorld, mainProgression, rawBill, walker, yieldOf, type Amounts,
} from "./progression-quantities.ts";
import { foundryCost } from "./works.ts";

// The walk itself fails with DeadEnd if a gate stays shut or a material has no
// source left. The lists below are today's shortages. Change them on purpose.
// A wait is in game days, 30 real minutes each. A price buys whole lots.
// The walk teleports, so it outruns grass that has regrown by then in real play.
// What matters is that home and the Maplewilds together last through bronze.

test("a thrifty player reaches the Ember blade, short only of fiber", () => {
  const { rows, delays, days } = mainProgression();
  assert.deepEqual(delays, [
    { step: "storehouse", item: "fiber", short: 2, relief: 2 },
    { step: "storehouse", item: "fiber", short: 2, wait: 2, gold: 6 },
    { step: "Ember blade", item: "fiber", short: 2, wait: 2, gold: 6 },
  ]);
  // Grass needs two days, so nothing above relied on regrowth.
  assert.ok(days < 2, String(days));

  // Everything up to the furnace is within the home region.
  const furnace = rows.findIndex((r) => r.step === "furnace");
  assert.ok(furnace > 10);
  for (const { step, need, home } of rows.slice(0, furnace + 1))
    for (const [k, n] of Object.entries(need))
      assert.ok(home[k as keyof Amounts]! >= n, step + " needs " + n + " " + k + " at home");

  // Two tents take all four hides at home, and Reed takes 15 of the 20 gold.
  const row = (step: string) => rows.find((r) => r.step === step)!;
  assert.deepEqual([row("first tent").home.hide, row("second tent").home.hide], [4, 2]);
  assert.deepEqual([row("second tent").gold, row("Reed").gold], [10, 5]);
});

test("the most fiber-hungry gear choice costs more, but never strands the player", () => {
  const { delays } = mainProgression({
    first: "wildwoodBody", copper: "copperBody", bronze: "bronzeBody",
  });
  assert.deepEqual(delays, [
    { step: "Moss", item: "fiber", short: 1, relief: 1 },
    { step: "arrows", item: "fiber", short: 1, wait: 2, gold: 6 },
    { step: "Ember", item: "fiber", short: 1, wait: 2, gold: 6 },
  ]);
});

test("Willowfen's veins against the metal bill of every gear pattern", () => {
  const w = freshWorld();
  const vein = (kind: string) =>
    w.nodes.filter((n) => n.kind === kind).reduce((sum, n) => sum + yieldOf(n), 0);
  assert.deepEqual([vein("copperOre"), vein("tinOre")], [36, 18]);
  // Both workshop upgrades, the alloy furnace and one copper and bronze piece.
  const bills: Record<string, number[]> = {};
  for (const [key, r] of Object.entries(industryRecipes)) {
    if (r.material !== "copper") continue;
    const kind = r.kind as "haft" | "leatherworks", cost: Amounts = {};
    for (const part of [foundryCost(kind, 1), foundryCost(kind, 2), foundryCost("furnace", 1),
      r.cost, industryRecipes[key.replace("copper", "bronze")].cost])
      for (const [k, n] of Object.entries(part))
        cost[k as keyof Amounts] = (cost[k as keyof Amounts] ?? 0) + n;
    const { copperOre = 0, tinOre = 0 } = rawBill(cost);
    bills[key.slice(6)] = [copperOre, tinOre];
  }
  // One batch of bronze covers both upgrades and any piece, with copper to spare.
  assert.deepEqual(bills, {
    Spear: [26, 2], Hat: [26, 2], Gloves: [26, 2],
    Axe: [28, 2], Pickaxe: [28, 2], Club: [28, 2], Flail: [28, 2],
    Pants: [28, 2], Boots: [28, 2],
    Hammer: [30, 2], Body: [30, 2],
  });
});

test("wasting every flint nodule before the first axe still leaves a way out", () => {
  const w = freshWorld(), g = walker(w), { p } = g;
  // Knives take flint, wood and fiber. Dropping one allows the next.
  g.run("knives", [], () => {
    for (let i = 0; i < 5; i++) {
      g.want({ flintStone: 1, wood: 1, fiber: 1 });
      g.at(p.name, { x: 0, y: 65 });
      g.act({ op: "campCraft", key: "huntingKnife" });
      assert.ok(p.craft, p.notice);
      g.work(200, () => !p.craft, "knife");
      g.act({ op: "campCraft", key: "huntingKnife" });
      assert.equal(p.craft, null);
      assert.equal(p.notice, "Use the knife in your pack first");
      const at = p.bag.findIndex((s) => s?.id === "huntingKnife");
      g.act({ op: "dropStack", key: "huntingKnife", i: at, y: p.huntingKnife });
    }
  });
  assert.equal(g.supply("flintStone", p.name), 0);
  assert.equal(g.supply("flintStone"), 25);
  // Spear points have no limit at all, and need an axe to be of any use.
  g.run("spear points", [], () => g.want({ spearPoint: 25 }));
  assert.equal(g.supply("flintStone"), 0);
  assert.equal(p.gold, 0);

  // Home reeds and ferns, picked by hand, pay for one lot of flint.
  g.run("sell plants", [], () => {
    for (const k of ["reed", "reed", "fern", "fern", "fern"] as const) g.sell(k);
  });
  assert.equal(p.gold, 12);
  assert.equal(g.delays.length, 0);
  g.run("late axe", ["craft_axe", "equip_axe"], () => g.assemble("axe"));
  assert.equal(g.delays.length, 1);
  const { wait, ...bought } = g.delays[0];
  assert.deepEqual(bought, { step: "late axe", item: "flintStone", short: 1, gold: 12 });
  assert.ok(wait! >= 180 && wait! <= 360, String(wait));
  assert.deepEqual([p.gold, p.flintStone], [0, 2]);
});

test("control: a world without pines is reported as a hard dead end", () => {
  const w = freshWorld();
  w.nodes.forEach((n, i) => {
    if (n.kind === "tree" && i % 11 === 3) n.kind = "rock";
  });
  assert.throws(() => mainProgression(undefined, w), (e) =>
    e instanceof DeadEnd && /^spear: 1 treeResin short, with no source/.test(e.message));
});
