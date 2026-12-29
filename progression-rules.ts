import { crossbarCost } from "./tanning.ts";
// The progression rules every recipe must keep, worked out from the live tables.
// progression-invariants.test.ts enforces them and the Atlas reports them.
import { kitRecipes } from "./armory.ts";
import { assemblyCost, componentRecipes, cords } from "./axe-model.ts";
import { campRecipes } from "./camp-cooking.ts";
import { stages } from "./construction.ts";
import { toolSlots } from "./equipment.ts";
import { craftedGear, forgeItems, forgeRecipes, rarities, rollGear, salvageValue } from "./gear.ts";
import { industryRecipes, manualOnly } from "./industry.ts";
import { isMaterial } from "./inventory.ts";
import { smithRecipes } from "./smith-patterns.ts";
import { requiredTool } from "./tools.ts";
import { buildQuests, questIds } from "./quest-rewards.ts";
import { catalogGates, contactRules, kitGates, planGates, questRules, tierGates, type Gate, type Need } from "./unlock-rules.ts";
import { isWorks, works, type WorksKind } from "./works.ts";
import { plans, type Kind, type Player } from "./world.ts";

// Facts are "m:" materials, "t:" working tools and "s:" stations at a tier.
// Gates add "q:" finished quests, "p:" people in town and "w:" people at work.
// Quantities are ignored. The quantity walk covers those along the main route.
export type Rule = { id: string; needs: string[]; makes: string; gates?: Need[] };
export type Amounts = Record<string, number | undefined>;
const inputs = (cost: object) =>
  Object.entries(cost).filter(([, n]) => n).map(([k]) => "m:" + k);
// Read the tables on every call, so a changed recipe is never missed.
export function progressionRules() {
  const rules: Rule[] = [];
  const rule = (id: string, needs: string[], makes: string, gates: readonly Gate[] = []) =>
    rules.push({ id, needs, makes, ...(gates.length && { gates: gates.map((g) => g.need) }) });
  for (const [k, r] of Object.entries(industryRecipes))
    rule(k, [...inputs(r.cost), `s:${r.kind}:${r.level}`],
      (isMaterial(r.id) ? "m:" : "t:") + r.id, catalogGates(k, r.kind, manualOnly(k)));
  for (const [k, r] of Object.entries(componentRecipes))
    rule("hand:" + k, inputs(r.cost), "m:" + k);
  for (const [k, r] of Object.entries(campRecipes))
    rule("camp:" + k, inputs(r.cost), "m:" + k);
  for (const t of toolSlots)
    for (const cord of cords)
      rule(`assemble:${t}:${cord}`, inputs(assemblyCost(cord, undefined, t)), "t:" + t);
  for (const [k, r] of Object.entries(kitRecipes))
    rule("kit:" + k, [...inputs(r.cost), ...(r.station ? [`s:${r.station}:1`] : [])], "k:" + k, [kitGates[k]]);
  rule("rackCrossbar", [...inputs(crossbarCost), "s:rack:1"], "m:rackCrossbar");
  rule("tan", ["m:hide", "s:rack:1"], "m:leather");
  rule("dry", ["m:rawSinew", "s:rack:1"], "m:driedSinew");
  for (const k of Object.keys(plans) as Kind[]) {
    const tiers = isWorks(k) ? works[k as WorksKind].length : 1;
    for (let level = 0; level < tiers; level++)
      rule(`build:${k}:${level + 1}`,
        [...stages(k, level).flatMap((s) => inputs(s.cost)), "t:hammer",
          ...(level ? [`s:${k}:${level}`] : [])],
        `s:${k}:${level + 1}`, level ? tierGates[k]?.[level + 1] : planGates[k]);
  }
  for (const kind of ["ore", "copperOre", "tinOre"] as const)
    rule("mine:" + kind, ["t:" + requiredTool(kind)], "m:" + kind);
  return rules;
}
const wild = ["wood", "stone", "fiber", "reed", "fern", "flintStone", "food", "treeResin",
  "hide", "rawSinew", "rawMeat","flightFeather"].map((k) => "m:" + k);

// Quests and people as rules of their own, so a lock that nothing opens shows.
// Patterns come from treasure and town levels from work, neither of which runs out.
function gateRules(list: Rule[]) {
  const out: Rule[] = [], named = new Set<string>();
  const rule = (id: string, needs: string[], makes: string) => out.push({ id, needs, makes });
  function facts(need: Need): string[] | undefined {
    if ("quest" in need) return ["q:" + need.quest];
    if ("built" in need) return [`s:${need.built}:${need.tier ?? 1}`];
    if ("person" in need) {
      if (["fern", "reed", "moss"].includes(need.person)) return ["q:" + need.person];
      if (need.person === "fletcher") return ["q:moss", "q:arrowDelivery"];
      return [(need.working ? "w:" : "p:") + need.person];
    }
    if ("made" in need) return ["t:" + need.made];
    if ("delivery" in need) return ["q:harvest"];
    if ("beds" in need) return ["q:bedroll"];
    if ("openBed" in need) return ["s:tent:1", "m:leather"];
    if ("furniture" in need) return [`s:${need.furniture.split("-")[0]}:1`];
    if ("residents" in need) return ["q:fletcher"];
    if ("lamp" in need) return ["m:wood", "m:stone"];
    if ("townLevel" in need) return ["q:fern"];
    if ("pattern" in need || "home" in need) return [];
    if ("wall" in need) return ["m:stone"];
    if ("flag" in need) return need.flag === "story" || need.flag === "campaign" ? [] : undefined;
    if ("all" in need) {
      const parts = need.all.map(facts);
      return parts.every((f) => f) ? parts.flatMap((f) => f!) : undefined;
    }
    const name = "any:" + JSON.stringify(need.any);
    if (!named.has(name)) {
      named.add(name);
      need.any.forEach((n, i) => {
        const f = facts(n);
        if (f) rule(name + i, f, name);
      });
    }
    return [name];
  }
  const all = (needs: readonly Need[]) => needs.flatMap((n) => facts(n) ?? ["never"]);
  for (const id of questIds) {
    const kinds = (Object.keys(buildQuests) as Kind[]).filter((k) => buildQuests[k] === id);
    const { needs, cost } = questRules[id];
    const base = [...all(needs), ...(cost ? inputs(cost) : [])];
    for (const k of kinds.length ? kinds : [""]) rule(`quest:${id}:${k}`, k ? [`s:${k}:1`] : base, "q:" + id);
  }
  for (const [key, c] of Object.entries(contactRules)) {
    if (key === "reed") continue;
    rule("invite:" + key, [...all([c.meet, ...c.needs]), "m:food", c.home ? "s:house:1" : "s:tent:1"], "p:" + key);
    if (key === "flint") for (const k of Object.keys(works)) rule("assign:flint:" + k, ["p:flint", `s:${k}:1`], "w:flint");
    else rule("assign:" + key, ["p:" + key, `s:${key}:1`], "w:" + key);
  }
  return [...list.map((r) => (r.gates ? { ...r, needs: [...r.needs, ...all(r.gates)] } : r)), ...out];
}

// The graph the closure below walks: the wild start and every rule, gates
// included. ground/export.ts hands it to Tangent's checker unchanged.
export const progressionGraph = (plain = progressionRules()) => ({ start: [...wild], rules: gateRules(plain) });

export function closure(plain: Rule[]) {
  const { start, rules: list } = progressionGraph(plain);
  const facts = new Set(start), done = new Set<string>();
  for (let size = -1; size !== done.size; ) {
    size = done.size;
    for (const r of list)
      if (!done.has(r.id) && r.needs.every((k) => facts.has(k))) {
        done.add(r.id);
        facts.add(r.makes);
      }
  }
  return { facts, blocked: list.filter((r) => !done.has(r.id) && !r.id.startsWith("any:")).map((r) => r.id) };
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
