// The progression rules every recipe must keep, worked out from the live tables.
// progression-invariants.test.ts enforces them and the Atlas reports them.
import { kitRecipes } from "./armory.ts";
import { assemblyCost, componentRecipes, cords } from "./axe-model.ts";
import { campRecipes } from "./camp-cooking.ts";
import { stages } from "./construction.ts";
import { toolSlots } from "./equipment.ts";
import { craftedGear, forgeItems, forgeRecipes, rarities, rollGear, salvageValue } from "./gear.ts";
import { industryRecipes } from "./industry.ts";
import { isMaterial } from "./inventory.ts";
import { smithRecipes } from "./smith-patterns.ts";
import { requiredTool } from "./tools.ts";
import { isWorks, works, type WorksKind } from "./works.ts";
import { plans, type Kind, type Player } from "./world.ts";

// Facts are "m:" materials, "t:" working tools and "s:" stations at a tier.
// Quest gates count as granted and quantities are ignored. The quantity walk
// covers those along the main route.
export type Rule = { id: string; needs: string[]; makes: string };
export type Amounts = Record<string, number | undefined>;
const inputs = (cost: object) =>
  Object.entries(cost).filter(([, n]) => n).map(([k]) => "m:" + k);
// Read the tables on every call, so a changed recipe is never missed.
export function progressionRules() {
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
  return rules;
}
const wild = ["wood", "stone", "fiber", "reed", "fern", "flintStone", "food", "treeResin",
  "hide", "rawSinew", "rawMeat","flightFeather"].map((k) => "m:" + k);

export function closure(list: Rule[]) {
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
export const without = (skip: (r: Rule) => boolean) => closure(progressionRules().filter((r) => !skip(r)));

// Metal units, with two ore to an ingot and bronze as nine copper to one tin.
export function metal(cost: Amounts): { copper: number; tin: number; ore: number } {
  const sum = { copper: 0, tin: 0, ore: 0 };
  for (const [k, n = 0] of Object.entries(cost)) {
    if (k === "copperOre") sum.copper += n / 2;
    else if (k === "tinOre") sum.tin += n / 2;
    else if (k === "copper" || k === "tin" || k === "ore") sum[k] += n;
    else if (k === "bronze") (sum.copper += 0.9 * n), (sum.tin += 0.1 * n);
    else {
      const made = Object.values(industryRecipes).find((r) => r.id === k && isMaterial(k));
      if (!made) continue;
      const part = metal(made.cost);
      for (const m of ["copper", "tin", "ore"] as const) sum[m] += (n * part[m]) / made.amount;
    }
  }
  return sum;
}
export function gained(out: Amounts, cost: Amounts) {
  const a = metal(out), b = metal(cost);
  return (["copper", "tin", "ore"] as const).filter((k) => a[k] > b[k] + 1e-9);
}

// Each of these returns readable violations. An empty list means the rule holds.
export const blockedRecipes = () => closure(progressionRules()).blocked;
export function smeltingFaults() {
  const out: string[] = [];
  const cold = without((r) => r.id.startsWith("build:furnace")).facts;
  for (const k of ["copper", "tin", "bronze", "fitting", "ironBloom"])
    if (cold.has("m:" + k)) out.push(k + " can be made without a furnace");
  if (without((r) => r.id === "mine:tinOre").facts.has("m:bronze"))
    out.push("bronze can be made without tin");
  if (without((r) => r.id === "bronze").facts.has("m:ironBar"))
    out.push("iron can be made before bronze");
  if (without((r) => r.id === "charcoal").facts.has("m:ironBloom"))
    out.push("iron can be smelted without charcoal");
  const unforged = without((r) => r.id === "build:forge:1").facts;
  for (const k of ["ironBar", "ironPoint", "bowPlate"])
    if (unforged.has("m:" + k)) out.push(k + " can be made without a forge");
  for (const [k, r] of Object.entries(industryRecipes))
    if ((r.cost.ore || r.cost.copperOre || r.cost.tinOre) &&
        !(r.kind === "furnace" && r.heat))
      out.push(k + " uses raw ore outside a furnace");
  return out;
}
export function metalFaults(p: Player) {
  const out: string[] = [];
  const check = (name: string, made: Amounts, cost: Amounts) => {
    for (const m of gained(made, cost)) out.push(name + " creates " + m);
  };
  for (const k of ["copper", "tin", "bronze", "ironBloom", "ironBar"]) {
    const r = industryRecipes[k];
    check(k, { [r.id]: r.amount }, r.cost);
  }
  for (const [k, r] of Object.entries(smithRecipes))
    check("salvaging " + k, salvageValue(craftedGear(p, r.id, r.material)), r.cost);
  for (const id of forgeItems)
    for (const rarity of rarities)
      check(`salvaging a ${rarity} forged ${id}`,
        salvageValue(rollGear(p, 1, rarity, "Town forge", { id })), forgeRecipes[id]);
  return out;
}
