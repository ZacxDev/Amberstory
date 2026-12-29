import { villagers } from "../atlas-links.ts";
import { production } from "./production.ts";
import { campRecipes } from "../camp-cooking.ts";
import { attack } from "../wildlife.ts";
import { command, tick } from "../world.ts";
import { workingEnds } from "../smith-patterns.ts";
import { benchParts, isForgePart } from "../workshop-parts.ts";
import {
  domains,
  systems,
  themes,
  upstream,
  words,
  owner,
  presetGroups,
  presetThemes,
  type Domain,
} from "./domains.ts";
import { scan } from "./scan.ts";
import { plans, type Kind } from "../world.ts";
import { chapters } from "../chapters.ts";
import { questIds, prize, buildQuests } from "../quest-rewards.ts";
import { lampPlans } from "../lighting.ts";
import { contacts, furnishings } from "../rooms.ts";
import { stages, unlock, furnitureCost } from "../construction.ts";
import {
  preset,
  exercise,
  scenarios,
  scenarioGroups,
  type Scenario,
} from "../playtest.ts";
import { objective } from "../journal.ts";
import { skillNames, skillStep, growingSkills } from "../progression.ts";
import {
  weaponFamilies,
  weaponNames,
  swingProfile,
  weaponBase,
} from "../weapons.ts";
import { terrainSurfaces } from "../terrain.ts";
import { surfaces } from "../paths.ts";
import { materials, materialName, isMaterial } from "../inventory.ts";
import { toolSlots, catalog, itemsList } from "../equipment.ts";
import { handYield, requiredTool, workerTool } from "../tools.ts";
import {
  assemblyCost,
  componentRecipes,
  cords,
  toolNames,
  assemblyTicks,
  assembleTool,
} from "../axe-model.ts";
import { kitRecipes } from "../armory.ts";
import { industryRecipes, manualOnly } from "../industry.ts";
import { contactRules, jobGates, kitGates, planGates, questRules, questsIn, recipeGates, type Gate, type Need } from "../unlock-rules.ts";
import { flintDays, resources } from "../resource-calendar.ts";
import { animals, goods, provinces, projects, beasts, dens } from "../field-data.ts";
import { regions, trails, valley } from "../geography.ts";
import { workerJobs } from "../residents.ts";
import { jobUnlocked, kitUnlocked } from "../unlocks.ts";
import { lots } from "../market.ts";
import { fieldLabels } from "../party.ts";
import { crossbarCost, crossbarRefund, dryTicks, tanTicks } from "../tanning.ts";
import { riskBand } from "../night-risk.ts";
import { rarities, gems, gemStats } from "../gear.ts";

type Depth = {
  progression: number;
  choices: number;
  dependencies: number;
  scaling: number;
};
type Coverage = {
  verified: number;
  quests: number;
  presets: number;
  tests: number;
  walkthroughs: number;
};
export type AtlasNode = {
  id: string;
  kind: string;
  label: string;
  description: string;
  group: string;
  source: string;
  details: Record<string, unknown>;
  depth?: Depth;
  coverage?: Coverage;
};
type Evidence = "declared" | "observed" | "annotated" | "inferred" | "verified";
export type AtlasEdge = {
  from: string;
  to: string;
  kind: string;
  evidence: Evidence;
  source: string;
};
export type Finding = {
  node: string;
  level: "error" | "warning" | "info";
  message: string;
};
export type Graph = {
  nodes: AtlasNode[];
  edges: AtlasEdge[];
  findings: Finding[];
  metrics: Record<string, number>;
};
type Measure = {
  id: string;
  title: string;
  description: string;
  source: string;
  system: string;
};
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
function human(k: string) {
  return k
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replaceAll("-", " ")
    .replace(/^./, (m) => m.toUpperCase());
}
const sys = (d: Domain) => "system:" + d;
const choiceKinds = new Set([
  "recipe",
  "plan",
  "job",
  "activity",
  "weapon",
  "lighting",
  "furnishing",
  "lot",
  "kit",
  "skill",
  "gem",
  "region",
  "surface",
  "project",
  "resource",
  "enemy",
  "item",
  "good",
  "command",
  "material",
]);
export async function extract(
  measurements: {
    curves?: Measure[];
    simulations?: Measure[];
    journeys?: { preset: string; quests: string[]; source: string }[];
  } = {},
  scanned = scan(),
): Promise<Graph> {
  const { files, locations, scaleCode, symbols, riskThresholds } = scanned;
  const nodes = new Map<string, AtlasNode>(),
    links = new Map<string, AtlasEdge>(),
    findings: Finding[] = [];
  const loc = (mod: string, key: string) =>
    locations.get(mod + ".ts#" + key) ??
    symbols.get(mod + ".ts#" + key.split(".")[0]) ??
    mod + ".ts:1";

  const groups = new Map<string, Domain>();
  const associations = new Map(systems.map((d) => [d, new Set<string>()]));
  const add = (
    d: Domain,
    id: string,
    label: string,
    src: string,
    description = "",
    details: object = {},
  ) => {
    if (nodes.has(id)) throw Error("Duplicate mechanics ID " + id);
    const node: AtlasNode = {
      id,
      kind: id.split(":")[0],
      label,
      description,
      group: domains[d][0],
      source: src,
      details: { ...details },
    };
    nodes.set(id, node);
    groups.set(id, d);
    associations.get(d)!.add(id);
    return node;
  };
  const link = (
    from: string,
    to: string,
    kind: string,
    evidence: Evidence,
    src: string,
  ) => {
    const key = [from, to, kind, evidence].join("|");
    if (!links.has(key))
      links.set(key, { from, to, kind, evidence, source: src });
  };
  const report = (
    node: string,
    message: string,
    level: Finding["level"] = "info",
  ) => findings.push({ node, message, level });
  const relate = (
    d: Domain,
    id: string,
    kind: string,
    ev: Evidence,
    src: string,
  ) => {
    associations.get(d)!.add(id);
    link(sys(d), id, kind, ev, src);
  };
  const annotations = "atlas-tools/domains.ts:1";
  for (const d of systems) {
    const [title, about, modules, scales] = domains[d];
    add(d, sys(d), title, annotations, about, {
      modules: words(modules),
      scaling: words(scales),
    });
    for (const upstreamDomain of upstream[d])
      link(sys(upstreamDomain), sys(d), "supports", "annotated", annotations);
    for (const q of themes[d] ?? [])
      relate(d, "quest:" + q, "introduced by", "annotated", annotations);
    for (const module of words(modules)) {
      const file = module + ".ts";
      if (!files.some((f) => f.file === file))
        throw Error("Missing annotated module " + file);
      add(d, "module:" + module, file, file + ":1", "Implementation module");
      relate(d, "module:" + module, "implemented by", "annotated", annotations);
    }
    for (const s of words(scales)) {
      const key = words(modules)
        .map((m) => m + ".ts#" + s)
        .find((k) => scaleCode.has(k));
      if (!key) throw Error("Missing scaling symbol " + s);
      const id = "rule:" + s;
      add(d, id, human(s), symbols.get(key)!, "Scaling rule", {
        symbol: s,
        implementation: scaleCode.get(key),
      });
      relate(d, id, "scales via", "annotated", annotations);
    }
  }
  for (const [type, list] of [
    ["curve", measurements.curves],
    ["simulation", measurements.simulations],
  ] as const) {
    for (const m of list ?? []) {
      const d = groups.get(m.system);
      if (!d) throw Error("Unknown measurement system " + m.system);
      add(d, m.id, m.title, m.source, m.description);
      relate(d, m.id, "measured by", "observed", m.source);
    }
  }
  const questGroup = (q: string) =>
    systems.find((d) => themes[d]?.some((k) => q === k)) ?? "progression";
  for (const q of questIds) {
    const r = prize(q),
      src = loc("quest-rewards", "quests." + q);
    const chapter = chapters.find((c) => c.ids.includes(q));
    add(questGroup(q), "quest:" + q, r.title, src, chapter?.steps[q] ?? "", {
      ...r,
      chapter: chapter?.title,
    });
    if (chapters.filter((c) => c.ids.includes(q)).length !== 1)
      report("quest:" + q, "Expected exactly one chapter.", "error");
    if (r.skill)
      link("quest:" + q, "skill:" + r.skill[0], "awards XP", "declared", src);
    for (const k of Object.keys(r.supplies ?? {}))
      link("quest:" + q, "material:" + k, "rewards", "declared", src);
  }
  for (const c of chapters) {
    const src = loc("chapters", "chapters"),
      id = "chapter:" + c.ids[0];
    add("progression", id, c.title, src, c.story, { quests: c.ids });
    c.ids.forEach((q, i) => {
      link(id, "quest:" + q, "contains", "declared", src);
      if (i)
        link(
          "quest:" + c.ids[i - 1],
          "quest:" + q,
          "listed before",
          "declared",
          src,
        );
    });
  }
  for (const k of skillNames)
    add(
      "progression",
      "skill:" + k,
      human(k),
      loc("progression", "skillNames"),
      "Player skill",
      k in growingSkills ? { firstLevelXP: skillStep, additionalXPPerLevel: growingSkills[k as keyof typeof growingSkills] } : { xpPerLevel: skillStep },
    );
  for (const k of weaponFamilies) {
    const src = loc("weapons", "weaponNames." + k);
    add("combat", "weapon:" + k, weaponNames[k], src, "Weapon proficiency", {
      base: weaponBase(k),
      ...swingProfile(k),
    });
    link(
      "weapon:" + k,
      "rule:damageMultiplier",
      "uses",
      "declared",
      loc("weapons", "proficiency"),
    );
    link(
      "skill:" + (k === "bow" ? "archery" : "combat"),
      "weapon:" + k,
      "adds damage",
      "declared",
      loc("weapons", "weaponDamage"),
    );
  }
  for (const k of materials)
    add(
      "equipment",
      "material:" + k,
      materialName(k),
      loc("inventory", "materials"),
      "Inventory material",
    );
  for (const k of itemsList) {
    add(
      "equipment",
      "item:" + k,
      catalog[k].name,
      loc("equipment", "catalog." + k),
      "Equipment",
      { ...catalog[k] },
    );
    if (weaponFamilies.some((id) => id === k))
      link(
        "item:" + k,
        "weapon:" + k,
        "trains",
        "declared",
        loc("weapons", "weaponFamilies"),
      );
  }
  for (const k of gems)
    add(
      "equipment",
      "gem:" + k,
      human(k),
      loc("gear", "gemStats." + k),
      "Socket modifier",
      gemStats[k],
    );
  for (const r of rarities)
    add("equipment", "rarity:" + r, human(r), loc("gear", "rarities"));
  for (const [k, r] of Object.entries(resources)) {
    const src = loc("resource-calendar", "resources." + k),
      id = "resource:" + k;
    const direct = handYield(k);
    const yieldKey =
      direct ??
      (k === "tree"
        ? "wood"
        : k === "rock"
          ? "stone"
          : k === "ore" || k === "copperOre" || k === "tinOre"
            ? k
            : "food");
    add(
      "gathering",
      id,
      r.label,
      src,
      k === "flintStone"
        ? `Returns irregularly after ${flintDays.least}–${flintDays.most} days`
        : r.days ? "Renewable resource" : "Finite deposit",
      r,
    );
    link(
      id,
      "material:" + yieldKey,
      "yields",
      direct ? "declared" : "annotated",
      direct ? loc("tools", "handYield") : loc("world", "strike"),
    );
    if (k==="branch" || k==="pebble")
      link(id,"material:"+k,"yields","annotated",loc("world","strike"));
    if (k==="tree") {
      const source=loc("pine-resin","tickResin");
      add("wildlife","resource:pineResin","Standing pine",source,"Inspect amber beads, loosen with an axe and gather on a leaf.");
      link("resource:pineResin","material:treeResin","yields","annotated",source);
    }
    const tool = requiredTool(k);
    if (tool)
      link(
        "item:" + tool,
        id,
        "harvests",
        "declared",
        loc("tools", "requiredTool"),
      );
  }
  for (const [k, s] of Object.entries(terrainSurfaces))
    add(
      "terrain",
      "surface:" + k,
      human(k),
      loc("terrain", "terrainSurfaces." + k),
      "Terrain rates",
      s,
    );
  for (const [k, s] of Object.entries(surfaces))
    add(
      "terrain",
      "surface:" + k,
      human(k),
      loc("paths", "surfaces." + k),
      "Path rates",
      s,
    );
  link(
    "surface:gravel",
    "resource:flintStone",
    "hosts",
    "annotated",
    loc("terrain", "terrainAt"),
  );
  for (const r of regions) {
    const src = loc("geography", "valley." + r),
      id = "region:" + r;
    add("travel", id, valley[r].name, src, valley[r].text, {
      levels: valley[r].level,
      province: provinces[r],
    });
    for (const t of trails[r])
      link(
        id,
        "region:" + (t.kind === "Home" ? "town" : t.kind),
        "exit",
        "declared",
        loc("geography", "trails." + r),
      );
    for (const k of provinces[r].goods)
      link(
        id,
        "good:" + k,
        "offers",
        "declared",
        loc("field-data", "provinces." + r),
      );
  }
  for (const [k, label] of Object.entries(goods))
    add(
      "gathering",
      "good:" + k,
      label,
      loc("field-data", "goods." + k),
      "Field satchel good",
    );
  for (const [k, [label, effect, inputs]] of Object.entries(projects)) {
    const src = loc("field-data", "projects." + k);
    add("equipment", "project:" + k, label, src, effect, { inputs });
    for (const input of inputs)
      link("good:" + input, "project:" + k, "requires", "declared", src);
  }
  for (const [k, r] of Object.entries(beasts)) {
    const src = loc("field-data", "beasts." + k),
      ds = dens.filter((t) => t.id === k);
    add(ds.length ? "wildlife" : "night", "enemy:" + k, r[0], src, r[2], {
      attack: r[1],
      dens: ds,
    });
    for (const den of ds)
      link(
        "region:" + den.zone,
        "enemy:" + k,
        "hosts",
        "declared",
        loc("field-data", "dens"),
      );
  }
  for (const [k, r] of Object.entries(lots)) {
    const src = loc("market", "lots." + k);
    add("trade", "lot:" + k, human(k), src, "Market lot", r);
    link("material:" + k, "lot:" + k, "traded as", "declared", src);
  }
  for (const [k, label] of Object.entries(fieldLabels))
    add("companions", "activity:" + k, label, loc("party", "fieldLabels." + k));
  for (const [k, [label, , , description]] of Object.entries(plans)) {
    const src = loc("world", "plans." + k),
      id = "plan:" + k,
      steps = stages(k as Kind);
    add("town", id, label, src, description, { steps });
    for (const step of steps)
      for (const [m, n] of Object.entries(step.cost))
        if (n)
          link(
            "material:" + m,
            id,
            "builds",
            "declared",
            loc("construction", "stages"),
          );
    const q = buildQuests[k as Kind];
    if (q)
      link(
        id,
        "quest:" + q,
        "completes",
        "declared",
        loc("quest-rewards", "buildQuests"),
      );
  }
  for (const [k, label] of Object.entries(workerJobs)) {
    add(
      "town",
      "job:" + k,
      label,
      loc("residents", "workerJobs." + k),
      "Resident role",
    );
    const tool = workerTool(k);
    if (tool)
      link(
        "item:" + tool,
        "job:" + k,
        "equips",
        "declared",
        loc("tools", "workerTool"),
      );
  }
  function inputs(id: string, src: string, cost: object) {
    for (const [key, n] of Object.entries(cost))
      if (n) link("material:" + key, id, "consumed by", "declared", src);
  }
  function recipe(
    k: string,
    d: Domain,
    name: string,
    output: string,
    src: string,
    cost: object,
    details: object,
    kind?: string,
  ) {
    const id = "recipe:" + k;
    add(
      d,
      id,
      name,
      src,
      kind ? "At " + plans[kind as Kind][0] : "Hand crafting",
      { cost, ...details, output },
    );
    inputs(id, src, cost);
    link(
      id,
      (isMaterial(output) ? "material:" : "item:") + output,
      "produces",
      "declared",
      src,
    );
    if (kind) link("plan:" + kind, id, "hosts", "declared", src);
  }
  for (const [site, options] of Object.entries(furnishings)) {
    options.forEach((label, index) => {
      const id = "furnishing:" + site + ":" + index,
        src = loc("rooms", "furnishings." + site);
      const cost = furnitureCost(site, index);
      add("town", id, label, src, plans[site as Kind][0], { cost });
      link("plan:" + site, id, "hosts", "declared", src);
      inputs(id, loc("construction", "furnitureCost"), cost);
    });
  }
  for (const [k, r] of Object.entries(lampPlans)) {
    const id = "lighting:" + k,
      src = loc("lighting", "lampPlans." + k);
    add("night", id, r.label, src, "Light coverage and fuel", r);
    inputs(id, src, r.cost);
    if (r.anchor && Object.hasOwn(plans, r.anchor))
      link("plan:" + r.anchor, id, "anchors", "declared", src);
  }
  const gold = loc("market", "lots");
  add("trade", "currency:gold", "Gold", gold, "Pay for goods, recruitment and upgrades. Earn gold through trade, quests and defense.");
  link("currency:gold","system:trade","used in","annotated",gold);
  const people = loc("residents","names");
  add("town","contact:founder","Founder",loc("founder","makeFounder"),"The starting character. Switch leaders to control a resident while the founder stays in the world.");
  link("contact:founder","system:town","leads","annotated",people);
  for (const name of villagers) {
    const key=name.toLowerCase(),id="contact:"+key;
    const role = key==="fern" ? "First settler. Give Fern a foraging job and a basket to improve the daily harvest."
      : key==="moss" ? "Rescue Moss in the Maplewilds. She brings a bow and teaches archery."
      : key==="ivy" ? "A settler who can train as a fletcher and make arrows for the watch."
      : "Settler. Assign priorities, provide a bed and meals, and issue the tools needed for each job.";
    add("town",id,name,people,role);
    link("region:town",id,"hosts","annotated",people);
    link(id,"quest:"+({fern:"fern",moss:"moss",ivy:"fletcher"}[key]??"job"),"related quest","annotated",people);
  }
  for(const a of animals){
    const src=loc("field-data","animals"),id="animal:"+a.id;
    add("wildlife",id,a.name,src,a.id==="bee"?"Pollinates flowers. Retreat from a disturbed hive.":a.rare?"Rare sighting. Observe for a first discovery reward.":a.hunt?"Hunt with a weapon or approach to observe.":"Approach to observe.",{region:a.zone,huntable:a.hunt,rare:!!a.rare});
    link("region:"+a.zone,id,"habitat","declared",src);
  }
  for(const [id,name] of [["rabbit","Rabbit"],["deer","Deer"]]){
    const src=loc("hunting","prey");
    add("wildlife","animal:"+id,name,src,"Wild game. Approach slowly and recover the carcass after a hunt.");
    link("animal:"+id,"material:rawMeat","yields","annotated",src);
  }
  for (const person of contacts) {
    const id = "contact:" + person.kind,
      src = loc("rooms", person.kind === "reed" ? "reed" : "specialists");
    add("town", id, person.name, src, person.bonus, person);
    link("region:" + person.zone, id, "hosts", "declared", src);
  }
  for (const [k, r] of Object.entries(componentRecipes))
    recipe(
      "hand:" + k,
      "crafting",
      r.name,
      k,
      loc("axe-model", "componentRecipes." + k),
      r.cost,
      { ticks: r.ticks },
    );
  for (const t of toolSlots)
    for (const cord of cords) {
      const k = "assemble:" + t + ":" + cord;
      recipe(
        k,
        "crafting",
        toolNames[t] + " · " + materialName(cord),
        t,
        loc("axe-model", "assemblyCost"),
        assemblyCost(cord, undefined, t),
        { ticks: assemblyTicks, uses: assembleTool(t, cord).hp, cord },
      );
      link(
        "recipe:" + k,
        "quest:craft_" + t,
        "completes",
        "declared",
        loc("tools", "tickCraft"),
      );
    }
  for (const [k, r] of Object.entries(industryRecipes)) {
    const { id, cost, name, kind, ...details } = r;
    const src =
      r.material || Object.hasOwn(workingEnds, k)
        ? loc("smith-patterns", "pattern")
        : Object.hasOwn(benchParts, k)
          ? loc("workshop-parts", "benchParts." + k)
          : isForgePart(k)
            ? loc("workshop-parts", "forgeParts." + k)
          : loc("industry", "industryRecipes." + k);
    recipe(k, "industry", name, id, src, cost, details, kind);
  }
  // Wheel slots are checked outside the ordinary cost record in cart.ts.
  // The cart journey independently verifies production and collection.
  const cart = nodes.get("recipe:handcart")!;
  cart.details.cost = { ...(cart.details.cost as object), wheel: 2 };
  link(
    "material:wheel",
    cart.id,
    "consumed by",
    "annotated",
    loc("cart", "workReason"),
  );

  // Observe a personal carcass independently of the quest tracker.
  const hunt = preset("build").world,
    hunter = hunt.players[0];
  const boar = hunt.boars.find((a) => a.zone === hunter.zone)!;
  Object.assign(boar, { x: hunter.x, y: hunter.y, hp: 1 });
  attack(hunt, hunter, boar);
  const drop = hunt.drops.find(
    (d) => d.kind === "hide" && d.carcass && d.owner === hunter.id,
  );
  if (!drop) throw Error("Missing boar harvest");
  const before = materials.map((k) => hunter[k]);
  command(hunt, hunter, { op: "pickup", i: drop.id });
  for(const key of ["hide","rawSinew","rawMeat","bone"]){
    command(hunt,hunter,{op:"processCarcass",i:drop.id,key});
    for(let t=0;t<160 && "processing" in drop && drop.processing;t++)tick(hunt);
  }
  const harvest = add(
    "wildlife",
    "resource:boar",
    "Boar carcass",
    loc("wildlife", "hitBoar"),
    "One home boar, 1 HP, local contributor, free pack slots.",
  );
  materials.forEach((k, i) => {
    const gained = hunter[k] - before[i];
    if (gained > 0) {
      harvest.details[k] = gained;
      link(
        harvest.id,
        "material:" + k,
        "yields",
        "observed",
        loc("carcass", "tickProcessing"),
      );
    }
  });
  for (const [id,name,outputs] of [
    ["buck","Buck",["hide","rawSinew","rawMeat","bone","antler"]],
    ["bird","Wild bird",["rawMeat","bone","flightFeather"]],
  ] as const) {
    const source = loc("carcass","parts");
    add("wildlife","resource:"+id,name+" carcass",source,"Harvest each portion separately.");
    for (const part of outputs) link("resource:"+id,"material:"+part,"yields","annotated",source);
  }
  for (const [output, spec] of Object.entries(campRecipes)) {
    const id = output === "food" ? "roastMeat" : output;
    const src = loc("camp-cooking", "campRecipes." + output);
    recipe(id, "wildlife", spec.name, output, src, spec.cost,
      { ticks: spec.ticks, amount: spec.amount,
        requirement: output === "food" ? "Fueled home campfire nearby" : "No knife in pack" });
    if (output === "food") link("lighting:campfire", "recipe:" + id, "hosts", "declared", src);
  }
  recipe("rackCrossbar", "industry", "Rack crossbar", "rackCrossbar",
    loc("tanning", "crossbarCost"), crossbarCost,
    {amount:1, ticks:1, slots:2, refund:crossbarRefund, requirement:"One command tick to craft. Install on one rack. Empty both slots before dismantling."}, "rack");
  recipe(
    "drySinew",
    "industry",
    "Dry sinew",
    "driedSinew",
    loc("tanning", "dryTicks"),
    { rawSinew: 1 },
    { ticks: dryTicks },
    "rack",
  );
  recipe(
    "tan",
    "industry",
    "Tan leather",
    "leather",
    loc("tanning", "tanTicks"),
    { hide: 1 },
    { ticks: tanTicks },
    "rack",
  );
  for (const [k, r] of Object.entries(kitRecipes)) {
    const src = loc("armory", "catalogRecipes." + k),
      id = "kit:" + k;
    add("military", id, r.name, src, "Town armory", r);
    inputs(id, src, r.cost);
    if (r.station) link("plan:" + r.station, id, "hosts", "declared", src);
  }
  // The same tables that lock these in the game.
  const unlocks = (to: string, needs: Need[], table: string) => {
    for (const q of new Set(needs.flatMap(questsIn)))
      if ("quest:" + q !== to) link("quest:" + q, to, "unlocks", "declared", loc("unlock-rules", table));
  };
  const needsOf = (gates: readonly Gate[] = []) => gates.map((g) => g.need);
  for (const k of Object.keys(planGates) as Kind[]) unlocks("plan:" + k, needsOf(planGates[k]), "planGates." + k);
  for (const [k, g] of Object.entries(jobGates)) unlocks("job:" + k, [g.need], "jobGates." + k);
  for (const [k, g] of Object.entries(kitGates)) unlocks("kit:" + k, [g.need], "kitGates." + k);
  for (const [k, r] of Object.entries(industryRecipes))
    unlocks("recipe:" + k, needsOf(recipeGates(k, r.kind, manualOnly(k))), "recipeGates");
  for (const q of questIds) unlocks("quest:" + q, questRules[q].needs, "questRules." + q);
  for (const [k, c] of Object.entries(contactRules)) unlocks("contact:" + k, [c.meet, ...c.needs], "contactRules." + k);
  if (!riskThresholds.length) throw Error("No night risk thresholds found");
  for (const score of riskThresholds) {
    const band = riskBand(score);
    add(
      "night",
      "risk:" + band.tier,
      band.label,
      loc("night-risk", "bands"),
      "Dusk risk band",
      band,
    );
  }
  const opened = new Set<string>();
  const presetLinks = new Map<string, Set<Domain>>();
  for (const id of Object.keys(scenarios) as Scenario[]) {
    const run = preset(id),
      w = run.world,
      p = w.players[0];
    const sandbox = exercise(run);
    const q = sandbox ?? objective(p, w.t, w.drops, w);
    const key = "preset:" + id,
      src = loc("playtest", "scenarios." + id);
    const title = scenarios[id][0];
    const category = Object.entries(scenarioGroups).find(([, ids]) =>
      (ids as readonly string[]).includes(id),
    )?.[0];
    if (!category || !Object.hasOwn(presetGroups, category))
      throw Error("Unmapped playtest category " + id);
    const d =
      presetThemes[id] ??
      (q.reward
        ? questGroup(q.reward)
        : presetGroups[category as keyof typeof presetGroups]);
    const details = {
      category,
      goal: q.title,
      tip: q.tip,
      focus: q.reward ?? null,
      overridesQuest: !!sandbox,
      region: p.zone,
      tick: w.t,
      unlockedJobs: Object.keys(workerJobs).filter((k) => jobUnlocked(p, k)),
      unlockedKits: Object.keys(kitRecipes).filter((k) => kitUnlocked(p, k)),
      unlockedPlans: (Object.keys(plans) as Kind[]).filter(
        (k) => !unlock(p, k),
      ),
    };
    add(d, key, title, src, scenarios[id][1], details);
    const set = new Set<Domain>([d]);
    presetLinks.set(id, set);
    relate(d, key, "has scenario", "annotated", annotations);
    if (q.reward) {
      opened.add(q.reward);
      link(key, "quest:" + q.reward, "starts at", "observed", src);
      for (const g of systems)
        if (associations.get(g)?.has("quest:" + q.reward)) set.add(g);
    }
    for (const k of q.gather)
      link(key, "material:" + k, "seeks", "observed", src);
    if (q.tool) link(key, "item:" + q.tool, "guides", "observed", src);
    // Remove one completed quest at a time in a disposable world. The result
    // identifies a local sensitivity, not a universally necessary prerequisite.
    const initial = [
      ...details.unlockedJobs.map((k) => "job:" + k),
      ...details.unlockedKits.map((k) => "kit:" + k),
      ...details.unlockedPlans.map((k) => "plan:" + k),
    ];
    for (const prior of questIds) {
      if (!Object.hasOwn(p.questHistory, prior)) continue;
      const actor = { ...p, questHistory: { ...p.questHistory } };
      delete actor.questHistory[prior];
      for (const target of initial) {
        const [kind, k] = target.split(":");
        if (
          kind === "job"
            ? jobUnlocked(actor, k)
            : kind === "kit"
              ? kitUnlocked(actor, k)
              : !unlock(actor, k as Kind)
        )
          continue;
        link("quest:" + prior, target, "enables in a preset", "observed", src);
      }
    }
  }
  const verified = new Set(measurements.journeys?.flatMap((j) => j.quests));
  for (const q of questIds)
    if (!opened.has(q) && !verified.has(q))
      report(
        "quest:" + q,
        "No direct preset opening or supplied verified trace. Other tests or later steps may still exercise this quest.",
      );
  for (const j of measurements.journeys ?? [])
    for (const q of j.quests)
      link(
        "preset:" + j.preset,
        "quest:" + q,
        "verifies",
        "verified",
        j.source,
      );
  const commands = new Map<string, Set<Domain>>();
  for (const f of files) {
    if (f.test || f.browser) continue;
    const d = owner.get(f.file);
    const module = "module:" + f.file.slice(0, -3);
    if (d)
      for (const [dep, src] of f.valueImports) {
        if (owner.has(dep))
          link(
            module,
            "module:" + dep.slice(0, -3),
            "imports",
            "inferred",
            src,
          );
      }
    for (const ref of f.refs) {
      if (ref.kind === "handles") {
        if (!d || ["", "close"].includes(ref.key)) continue;
        const id = "command:" + ref.key;
        if (!nodes.has(id))
          add(d, id, human(ref.key), ref.source, "Command dispatch branch");
        link(module, id, "handles", "inferred", ref.source);
        if (!commands.has(ref.key)) commands.set(ref.key, new Set());
        commands.get(ref.key)!.add(d);
      }
      if (!d) continue;
      if (ref.kind === "skill" && nodes.has("skill:" + ref.key))
        link(module, "skill:" + ref.key, "references", "inferred", ref.source);
      if (ref.kind === "awards" || ref.kind === "history") {
        const id = "quest:" + ref.key;
        if (!nodes.has(id)) continue;
        link(
          module,
          id,
          ref.kind === "awards" ? "award site" : "reads history",
          "inferred",
          ref.source,
        );
        if (ref.kind === "awards" && d !== "progression")
          associations.get(d)!.add(id);
      }
    }
  }
  for (const f of files) {
    if (!f.test && !f.browser) continue;
    const id = (f.test ? "test:" : "walkthrough:") + f.file,
      src = f.file + ":1";
    const scopes = new Set<Domain>();
    const relatedPresets: string[] = [];
    for (const mod of f.imports) {
      const d = owner.get(mod);
      if (d) {
        scopes.add(d);
        link(id, "module:" + mod.slice(0, -3), "imports", "inferred", src);
      }
    }
    const base = owner.get(
      f.file.replace(/(?:\.test\.ts|-preview\.mjs)$/, ".ts"),
    );
    if (base) scopes.add(base);
    for (const r of f.refs) {
      if (r.kind === "uses" && nodes.has("preset:" + r.key)) {
        relatedPresets.push(r.key);
        link(id, "preset:" + r.key, "uses", "inferred", r.source);
      }
      if (r.kind === "sends" && commands.has(r.key)) {
        link(id, "command:" + r.key, "invokes", "inferred", r.source);
        for (const d of commands.get(r.key)!) scopes.add(d);
      }
      if (r.kind === "history" && nodes.has("quest:" + r.key)) {
        scopes.add(questGroup(r.key));
        link(id, "quest:" + r.key, "references", "inferred", r.source);
      }
    }
    for (const key of relatedPresets) {
      const related = groups.get("preset:" + key);
      if (related) scopes.add(related);
    }
    const group =
      base ?? [...scopes].find((g) => g !== "progression") ?? "progression";
    add(
      group,
      id,
      f.file,
      src,
      f.test
        ? "Test source · execution status unknown"
        : "Browser walkthrough · execution status unknown",
      {
        assertionSites: f.assertions,
        testCallSites: f.cases,
        linkedSystems: [...scopes].sort(),
      },
    );
    if (!scopes.size) associations.get(group)!.delete(id);
    for (const d of scopes)
      relate(d, id, f.test ? "test source" : "browser source", "inferred", src);
    for (const key of relatedPresets)
      for (const d of scopes) presetLinks.get(key)!.add(d);
  }
  for (const [id, set] of presetLinks)
    for (const d of set)
      if (groups.get("preset:" + id) !== d)
        relate(
          d,
          "preset:" + id,
          "has scenario",
          "inferred",
          loc("playtest", "scenarios." + id),
        );
  let dataEdges = 0,
    moduleEdges = 0;
  for (const d of systems) {
    // Keep the conceptual overview separate from observed gameplay inputs and
    // implementation coupling. Cycles in the latter are real and allowed.
    const producers = new Set<string>(),
      imports = new Set<string>();
    for (const edge of links.values()) {
      const from = groups.get(edge.from),
        to = groups.get(edge.to);
      if (!from || !to || from === to) continue;
      if (
        d === from &&
        edge.from.startsWith("module:") &&
        edge.kind === "imports"
      ) {
        imports.add(domains[to][0]);
        moduleEdges++;
      }
      if (
        d === to &&
        ["declared", "observed"].includes(edge.evidence) &&
        [
          "harvests",
          "consumed by",
          "equips",
          "hosts",
          "produces",
          "awards XP",
          "rewards",
          "enables in a preset",
          "builds",
          "yields",
          "traded as",
          "adds damage",
        ].includes(edge.kind)
      ) {
        producers.add(domains[from][0]);
        dataEdges++;
      }
    }
    const ids = [...associations.get(d)!];
    const count = (prefix: string) =>
      ids.filter((id) => id.startsWith(prefix + ":")).length;
    const node = nodes.get(sys(d))!;
    node.details.ruleInputSystems = [...producers].sort();
    node.details.codeImportSystems = [...imports].sort();
    node.details.declaredInputCount = producers.size;
    node.details.codeImportCount = imports.size;
    node.depth = {
      progression: count("quest"),
      choices: ids.filter((id) => choiceKinds.has(id.split(":")[0])).length,
      dependencies: upstream[d].length,
      scaling: count("rule"),
    };
    node.coverage = {
      verified: ids.filter(
        (id) => id.startsWith("quest:") && verified.has(id.slice(6)),
      ).length,
      quests: ids.filter(
        (id) => id.startsWith("quest:") && opened.has(id.slice(6)),
      ).length,
      tests: count("test"),
      walkthroughs: count("walkthrough"),
      presets: ids.filter(
        (id) =>
          id.startsWith("preset:") && presetLinks.get(id.slice(7))?.has(d),
      ).length,
    };
    if (!node.coverage.tests)
      report(node.id, "No linked automated test source.", "warning");
    if (!node.coverage.walkthroughs)
      report(node.id, "No linked browser walkthrough.");
    if (!node.depth.progression)
      report(
        node.id,
        "No associated quest milestone. This may be intentional.",
      );
  }
  const edges = [...links.values()].sort((a, b) =>
    compare(
      [a.from, a.to, a.kind, a.evidence].join("|"),
      [b.from, b.to, b.kind, b.evidence].join("|"),
    ),
  );
  for (const e of edges)
    if (!nodes.has(e.from) || !nodes.has(e.to))
      throw Error("Dangling mechanics edge " + JSON.stringify(e));
  for (const k of materials) {
    const id = "material:" + k;
    if (
      !edges.some(
        (e) =>
          e.to === id && ["yields", "produces", "rewards"].includes(e.kind),
      )
    )
      report(
        id,
        "No source in mapped production rules. Check drops, trade or scripted grants.",
      );
    if (
      !edges.some(
        (e) => e.from === id && ["builds", "consumed by"].includes(e.kind),
      )
    )
      report(id, "No mapped recipe or construction sink. Check direct use.");
  }
  const all = [...nodes.values()].sort((a, b) => compare(a.id, b.id));
  production(all, findings);
  const metrics: Record<string, number> = {
    systems: systems.length,
    crossSystemRuleEdges: dataEdges,
    crossSystemImports: moduleEdges,
    nodes: all.length,
    edges: edges.length,
    quests: questIds.length,
    chapters: chapters.length,
    presets: presetLinks.size,
    openingQuests: opened.size,
    verifiedQuests: verified.size,
    skills: skillNames.length,
    weapons: weaponFamilies.length,
    materials: materials.length,
    workshopRecipes: Object.keys(industryRecipes).length,
    handComponents: Object.keys(componentRecipes).length,
    kitRecipes: Object.keys(kitRecipes).length,
    recipes: all.filter((n) => n.kind === "recipe").length,
    tests: files.filter((f) => f.test).length,
    walkthroughs: files.filter((f) => f.browser).length,
    findings: findings.length,
  };
  findings.sort((a, b) => compare(a.node + a.message, b.node + b.message));
  return { nodes: all, edges, findings, metrics };
}
