import assert from "node:assert/strict";
import test from "node:test";
import { metIn } from "../claims-export.ts";
import { claims } from "../claims.ts";
import { industryRecipes } from "../industry.ts";
import { claimView } from "./foundation.ts";
import { artDigest } from "./bake-thumbs.mjs";
import { extract } from "./graph.ts";
import { journey } from "./journey.ts";
import { thumbs } from "./thumbs.js";

const { nodes, edges } = await extract();
const view = claimView(nodes);
const trip = () => journey(nodes, edges, view.claims, view.byRecord);
const base = trip();
const stop = (claim: string, j = base) => j.stops.findIndex((s) => s.claims.includes(claim));
const title = (claim: string) => base.stops[stop(claim)]?.title;

test("every claim has exactly one place in the game", () => {
  const all = [...base.stops.flatMap((s) => s.claims), ...base.throughout];
  assert.deepEqual([...all].sort(), Object.keys(claims).sort());
  // These are about the wildlife as a whole, or metals not in the game yet.
  assert.deepEqual([...base.throughout].sort(),
    ["american-small-game", "cat-origins", "chicken-origins", "horse-origins", "planned-metals"]);
  // New content must find a stop too. Systems only group other records.
  const placed = new Set(base.stops.flatMap((s) => s.records));
  assert.deepEqual(Object.keys(view.byRecord).filter((r) => !placed.has(r) && !r.startsWith("system:")), []);
});

test("claims sit where the player first meets the thing", () => {
  assert.deepEqual(
    Object.fromEntries(["flint-axes", "hide-tents", "reed-and-fern-baskets", "copper-smelting", "copper-ore",
      "bronze-alloy", "bronze-casting", "yew-bow", "early-granaries", "smithing-blooms", "bloomery-iron"].map((c) => [c, title(c)])),
    {
      "flint-axes": "Axe", "hide-tents": "First tent", "reed-and-fern-baskets": "Weaver and basket",
      "copper-smelting": "Furnace", "copper-ore": "Copper", "bronze-alloy": "Tin",
      "bronze-casting": "Bronze workshop", "yew-bow": "Moss", "early-granaries": "Storehouse",
      "smithing-blooms": "Forge", "bloomery-iron": "Ember blade",
    },
  );
  const order = ["flint-knapping", "hide-tents", "stone-before-copper", "copper-smelting", "bronze-alloy", "bronze-casting", "bloomery-iron"].map((c) => stop(c));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  for (const [id, stops] of Object.entries(base.meets)) assert.equal(base.stops[stop(id)].id, stops[0], id);
});

test("every quest is on the way once, under its own chapter", () => {
  const quests = base.stops.flatMap((s) => s.quests);
  assert.equal(quests.length, new Set(quests).size);
  assert.deepEqual([...quests].sort(), nodes.filter((n) => n.kind === "quest").map((n) => n.id).sort());
  assert.equal(base.stops.find((s) => s.title === "Furnace")!.chapter, "From stone to bronze");
});

test("chapters that the route moves between share one part", () => {
  const part = (t: string) => base.stops.find((s) => s.title === t)!.part;
  assert.equal(part("Axe"), "A New Beginning");
  assert.equal(part("Storehouse"), "Building an Empire · The Harvest");
  assert.equal(part("Ember"), part("Farm"));
  // So no heading comes twice.
  const heads = base.stops.map((s) => s.part).filter((p, i, all) => p !== all[i - 1]);
  assert.equal(new Set(heads).size, heads.length);
});

test("stops say what they need and what they build", () => {
  const at = (t: string) => base.stops.find((s) => s.title === t)!;
  assert.deepEqual(at("Furnace").needs, { stone: 8, wood: 3 });
  assert.deepEqual(at("Furnace").builds, ["plan:furnace"]);
  assert.deepEqual(at("Copper gear").builds, []);
  for (const s of base.stops) assert.ok(s.quests.length || s.hint, s.title + " says nothing about what to do");
});

test("every picture has a small copy of the present sprite", () => {
  const used = new Set([...Object.values(base.pictures), ...base.stops.map((s) => s.picture)]);
  // Run node --import tsx atlas-tools/bake-thumbs.mjs after a change here.
  assert.deepEqual(Object.keys(thumbs).sort(), [...used].sort());
  assert.deepEqual(Object.entries(thumbs).filter(([name, [digest]]) => digest !== artDigest(name)).map(([name]) => name), []);
  // Everything a player gathers, makes or builds has one.
  assert.deepEqual(base.stops.flatMap((s) => s.records).filter((id) => /^(material|plan|kit):/.test(id) && !base.pictures[id]), []);
});

test("placement follows the live recipes", () => {
  // Control: a copper hammer that needed bronze could not be met before it.
  // The route makes a spear, so it still runs.
  const { copperHammer } = industryRecipes;
  const before = base.stops.findIndex((s) => s.records.includes("recipe:copperHammer"));
  industryRecipes.copperHammer = { ...copperHammer, cost: { ...copperHammer.cost, bronze: 1 } };
  try {
    const after = trip().stops.findIndex((s) => s.records.includes("recipe:copperHammer"));
    assert.equal(base.stops[before].title, "Copper workshop");
    assert.equal(base.stops[after].title, "Bronze");
  } finally {
    industryRecipes.copperHammer = copperHammer;
  }
});

test("the export names the stop, and leaves out claims about the whole game", () => {
  const met = metIn(base, (q) => nodes.find((n) => n.id === q)!.label);
  assert.deepEqual(met["copper-smelting"], { order: 14, stop: "Furnace", chapter: "From stone to bronze", quests: ["Fire and stone"] });
  assert.equal(met["horse-origins"], undefined);
  assert.equal(Object.keys(met).length, Object.keys(claims).length - 5);
});
