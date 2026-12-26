import { indexRecipes, type Formula } from "./recipe-index";
import { plans, type Player, type Kind, type Site } from "./world";
import {
  available,
  materialName,
  materials,
  isMaterial,
  space,
  atHome,
} from "./inventory";
import { toolSlots, isTool, type Item } from "./equipment";
import {
  assemblyCost,
  componentRecipes,
  cords,
  toolNames,
  isComponent,
} from "./axe-model";
import { assemblyLock, componentLock } from "./tools";
import {
  campRecipes,
  campReason,
  cookingFire,
  isCampCraft,
} from "./camp-cooking";
import {
  industryRecipes,
  orderCost,
  manualOnly,
  industryReason,
  generalCraft,
} from "./industry";
import { isWorks, works } from "./works";
import { knowsRecipe } from "./unlocks";
import { arrowParts } from "./workshop-parts";
import { knowsPart } from "./gear";
import { arrowReason } from "./tutorial";
import { carriedWheels } from "./cart";
import { plankYield, sawCost, sawReason } from "./woodworking";
import { atStation } from "./craft-site";
import {
  furnitureCost,
  furnishReason,
  price,
  unlock,
  type Cost,
} from "./construction";
import { furnishings, roomArt } from "./rooms";
import {
  lampKinds,
  lampPlans,
  lightCostReason,
  isLampKind,
  fuelLimit,
  nightFuel,
} from "./lighting";
import {
  isRegion,
  publicAsset,
  publicKinds,
  publicStages,
  publicTitle,
} from "./public-works";
import {
  goods,
  goodKeys,
  projects,
  projectKeys,
  partNames,
  provinces,
  sources,
  type Good,
  type Project,
} from "./field-data";
import { regions, valley } from "./geography";
import { availableGood, patternCost } from "./regional";
import { townLevel } from "./town";
import { surfaces } from "./paths";
import { cobbleUnlocked } from "./path-build";

type Family =
  | "hand"
  | "component"
  | "station"
  | "camp"
  | "rack"
  | "plan"
  | "room"
  | "lighting"
  | "region"
  | "set"
  | "public"
  | "road"
  | "saw";
export type Entry = Formula & {
  family: Family;
  key: string;
  amount: number;
  site?: Kind;
  slot?: number;
  sprite?: string;
  item?: Item;
  methods: string[];
  skill: string;
  note: string;
};
export const labels: Record<string, string> = Object.fromEntries(
  materials.map((k) => [k, materialName(k)]),
);
Object.assign(labels, goods);
export const acquisition: Record<string, string> = {
  wood: "Pick up branches or chop a tree with an axe.",
  stone: "Gather loose pebbles or mine a rock with a pickaxe.",
  fiber: "Gather grass by hand in your clearing.",
  branch: "Pick up a fallen branch in your clearing.",
  pebble: "Pick up a loose pebble in your clearing.",
  flintStone: "Look for flint nodules on gravel beside the river.",
  hide: "Hunt a boar and dress the carcass for hides.",
  rawSinew: "Dress a hunted boar and collect the sinew.",
  rawMeat: "Dress hunted game for raw meat.",
  flightFeather:
    "Pluck a hunted bird. Moss also gives one feather after the rescue.",
  treeResin: "Equip a working axe and inspect amber beads on standing pines.",
  ore: "Mine ironstone in the highlands with a pickaxe.",
  copperOre: "Mine copper with a pickaxe in western Willowfen.",
  tinOre: "Mine tin farther east in Willowfen.",
  reed: "Gather reeds near the water.",
  fern: "Gather ferns under the trees.",
  bone: "Collect bones while dressing game.",
  antler: "Dress a hunted buck and collect the antlers.",
  food: "Gather mushrooms or collect food from your town.",
};
for (const k of goodKeys) {
  const zone = regions.find((z) => provinces[z].goods.includes(k));
  if (zone)
    acquisition[k] =
      valley[zone].name + " · " + (sources[k] ?? provinces[zone].clue);
}
const verbs: Record<string, string> = {
  axe: "chop cut tree woodcutting logs",
  pickaxe: "mine ore stone mining",
  hammer: "build repair construction",
  spear: "hunt hunting melee",
  club: "melee",
  flail: "melee",
  bow: "archery ranged arrows",
  arrow: "ammunition archery bow ranged hunting",
  arrowShaft: "arrows bow archery",
  arrowPoint: "arrows bow points archery",
  fletching: "arrows bow feathers archery",
  binding: "cord rope weave",
  basket: "carry forage",
  plank: "split timber lumber saw",
  food: "cook meal hunger",
  flake: "knap flint",
  plantCord: "twist rope binding",
  sinewCord: "twist rope binding",
  huntingKnife: "dress hunt meat butcher",
};
function counts(keys: readonly string[]) {
  const inputs: Record<string, number> = {};
  for (const k of keys) inputs[k] = (inputs[k] ?? 0) + 1;
  return inputs;
}
function relatedSkill(output: string, category: string, group: string) {
  if (output === "axe" || group === "Woodworking") return "Logging";
  if (output === "pickaxe" || output === "crystalpick") return "Mining";
  if (group === "Ammunition" || output === "bow" || output === "longbow")
    return "Archery";
  if (output === "huntingKnife" || group === "Tanning") return "Hunting";
  if (output === "basket") return "Foraging";
  if (group === "Transport" || output === "rucksack") return "Carrying";
  if (category === "Weapons" || category === "Equipment") return "Combat";
  return "Processing";
}
function groupFor(id: string) {
  return ["spear", "bow", "flail", "club"].includes(id)
    ? "Weapons"
    : isTool(id)
      ? "Tools"
      : "Equipment";
}

export function makeBook() {
  const rows: Entry[] = [];
  function add(
    family: Family,
    key: string,
    name: string,
    category: string,
    group: string,
    station: string,
    cost: Cost | Record<string, number>,
    extra: Partial<Entry> = {},
  ) {
    const output = extra.output ?? key;
    const row: Entry = {
      family,
      key,
      id: family + "-" + key,
      name,
      category,
      group,
      station,
      inputs: { ...cost },
      output,
      amount: 1,
      tier: 1,
      skill: relatedSkill(output, category, group),
      note: "",
      methods: ["Hand"],
      tags: "",
      ...extra,
    };
    row.tags = [
      row.skill,
      verbs[output],
      row.tags,
      row.note,
      ...Object.keys(row.inputs).map((k) => verbs[k]),
    ].join(" ");
    rows.push(row);
  }
  for (const key of toolSlots)
    add(
      "hand",
      key,
      toolNames[key],
      groupFor(key),
      "Hand tools",
      "By hand",
      assemblyCost("plantCord", undefined, key),
      {
        item: key,
        note: "Choose a cord on the assembly screen. Recovered parts reduce the cost.",
      },
    );
  for (const [key, r] of Object.entries(componentRecipes))
    add(
      "component",
      key,
      r.name,
      "Components",
      key.endsWith("Cord") ? "Bindings" : "Hand tools",
      "By hand",
      r.cost,
    );
  for (const [key, r] of Object.entries(campRecipes))
    add(
      "camp",
      key,
      r.name,
      key === "food" ? "Cooking" : "Fieldcraft",
      "Camp supplies",
      key === "food" ? "Campfire" : "By hand",
      r.cost,
      {
        amount: r.amount,
        sprite: key === "food" ? "campfire" : "flint-knife",
        note:
          key === "food"
            ? "Roast meat beside a lit campfire."
            : "Knife uses are measured in sharpness.",
      },
    );
  for (const [key, r] of Object.entries(industryRecipes)) {
    if (!Object.hasOwn(plans, r.kind)) throw Error("Unknown station " + r.kind);
    const site = r.kind as Kind;
    const station = plans[site][0];
    const group =
      key === "arrow" || Object.hasOwn(arrowParts, key)
        ? "Ammunition"
        : site === "wagonshop"
          ? "Transport"
          : key === "basket"
            ? "Gathering"
            : key === "plank"
              ? "Woodworking"
              : key === "binding"
                ? "Bindings"
                : site === "furnace" || site === "kiln"
                  ? "Smelting"
                  : isMaterial(r.id)
                    ? "Parts"
                    : groupFor(r.id) === "Equipment"
                      ? "Armor"
                      : groupFor(r.id) === "Weapons"
                        ? r.id === "bow"
                          ? "Ranged"
                          : "Melee"
                        : "Work tools";
    const category = ["Ammunition", "Transport", "Gathering"].includes(group)
      ? "Supplies"
      : ["Smelting", "Woodworking"].includes(group)
        ? "Processing"
        : isMaterial(r.id)
          ? "Components"
          : groupFor(r.id);
    const tierName = isWorks(site) ? works[site][r.level - 1] : station;
    if (!tierName) throw Error("Invalid tier " + key);
    add("station", key, r.name, category, group, station, r.cost, {
      site,
      output: r.id,
      amount: r.amount,
      sprite: r.art,
      item: isMaterial(r.id) ? undefined : r.id,
      tier: r.level,
      inputs: key === "handcart" ? { ...r.cost, wheel: 2 } : r.cost,
      methods: manualOnly(key)
        ? ["Workstation"]
        : [
            "Workstation",
            ...(generalCraft(r) || isWorks(site) ? ["Resident"] : []),
          ],
      tags: tierName + " " + (r.material ?? ""),
      note: r.heat
        ? "Keep the hearth fueled while working."
        : key === "arrow"
          ? "Make and collect each part before assembly."
          : "",
    });
  }
  add(
    "rack",
    "leather",
    "Leather",
    "Processing",
    "Tanning",
    "Tanning rack",
    { hide: 1 },
    { site: "rack", methods: ["Workstation"] },
  );
  add(
    "rack",
    "driedSinew",
    "Dried sinew",
    "Processing",
    "Tanning",
    "Tanning rack",
    { rawSinew: 1 },
    { site: "rack", methods: ["Workstation"] },
  );
  add(
    "saw",
    "saw",
    "Bronze saw",
    "Tools",
    "Upgrades",
    "Trestle Bench",
    sawCost,
    {
      site: "bench",
      sprite: "bronze-bench",
      methods: ["Workstation"],
      note: "Install with a hammer to double plank yield.",
    },
  );
  for (const key of Object.keys(plans) as Kind[]) {
    const [name, , , note] = plans[key];
    add(
      "plan",
      key,
      name,
      "Construction",
      ["tent", "house", "storehouse", "crate"].includes(key)
        ? "Housing and storage"
        : "Town buildings",
      "Build",
      price(key),
      { sprite: roomArt(key), note, methods: ["Construction"] },
    );
    for (const [slot, label] of (furnishings[key] ?? []).entries()) {
      if (key === "tent" && slot === 1) continue;
      add(
        "room",
        key + "-" + slot,
        label,
        "Construction",
        "Furniture",
        name,
        furnitureCost(key, slot),
        {
          site: key,
          slot,
          sprite: roomArt(key + "-" + slot),
          methods: ["Construction"],
          note: "Open Build inside the " + name + ".",
        },
      );
    }
  }
  for (const key of publicKinds) {
    const cost: Record<string, number> = {};
    for (const stage of publicStages[key])
      for (const [k, n] of Object.entries(stage.cost))
        cost[k] = (cost[k] ?? 0) + n;
    add(
      "public",
      key,
      publicTitle[key],
      "Construction",
      "Regional sites",
      "Regional Build",
      cost,
      {
        sprite: publicAsset[key],
        methods: ["Construction"],
        note: "Open Build outside in a shared region.",
      },
    );
  }
  for (const key of lampKinds) {
    const lamp = lampPlans[key];
    add(
      "lighting",
      key,
      lamp.label,
      "Construction",
      "Lighting",
      "Lighting",
      key === "moonlamp" ? { ...lamp.cost, resin: 1, moonstone: 1 } : lamp.cost,
      { sprite: key, methods: ["Construction"] },
    );
  }
  add(
    "lighting",
    "makeTorch",
    "Hand torch",
    "Fieldcraft",
    "Lighting",
    "Lighting",
    { wood: 1, fiber: 1 },
    { sprite: "torch" },
  );
  add(
    "lighting",
    "makeOil",
    "Lamp oil",
    "Fieldcraft",
    "Lighting",
    "Lighting",
    { food: 1, fiber: 1 },
    { sprite: "oil", amount: 2 },
  );
  for (const key of ["dirt", "cobble"] as const)
    add(
      "road",
      key,
      key === "dirt" ? "Dirt path" : "Cobblestone path",
      "Construction",
      "Paths",
      "Paths",
      key === "dirt" ? {} : { stone: surfaces.cobble.stone },
      {
        sprite: "avatar-hammer",
        methods: ["Construction"],
        note: "Cost per path cell. Drag to lay a path.",
      },
    );
  for (const key of projectKeys) {
    const [name, note, goodsNeeded] = projects[key];
    add(
      "region",
      key,
      name,
      key === "provision" ? "Cooking" : "Fieldcraft",
      "Expedition supplies",
      "Regional workshop",
      counts(goodsNeeded),
      {
        note,
        sprite:
          key === "provision" ? "flour" : key === "stocks" ? "heartwood" : key,
      },
    );
  }
  for (const zone of regions) {
    const def = provinces[zone];
    def.pieces.forEach((_, slot) =>
      add(
        "set",
        zone + "-" + slot,
        def.set + " " + partNames[slot],
        "Equipment",
        "Regional sets",
        "Tailoring",
        counts(patternCost(zone, slot)),
        {
          slot,
          tier: def.level,
          sprite: def.prefix + "-" + ["hat", "body", "gloves", "boots"][slot],
          tags: valley[zone].name,
        },
      ),
    );
  }
  const result = indexRecipes(rows, labels, acquisition);
  return { rows, ...result };
}

function matchesOutput(r: Entry, stack: NonNullable<Site["finished"]>[number]) {
  if (!stack || stack.id !== r.output) return false;
  const material = industryRecipes[r.key]?.material;
  return !material || stack.gear?.material === material;
}
export const stationFor = (p: Player, r: Entry) => {
  if (!r.site) return;
  const sites = p.buildings.filter((b) => b.kind === r.site);
  return (
    sites.find((b) => b.finished?.some((s) => matchesOutput(r, s))) ??
    sites.find(
      (b) => b.level >= r.tier && atStation(p, b) && b.uid === p.activeWorkshop,
    ) ??
    sites.find((b) => b.level >= r.tier && atStation(p, b)) ??
    sites.sort((a, b) => b.level - a.level)[0]
  );
};
export const held = (p: Player, k: string) =>
  isMaterial(k) ? available(p, k) : availableGood(p, k as Good);
export function inputsFor(
  p: Player,
  r: Entry,
  cord = cords.find((k) => available(p, k)) ?? "plantCord",
) {
  if (r.family === "hand" && isTool(r.key)) return assemblyCost(cord, p, r.key);
  if (r.family === "station" && r.key !== "handcart")
    return orderCost(p, r.key);
  return r.inputs;
}
export function stock(p: Player, r: Entry, k: string, site?: Site) {
  if (k === "wheel" && r.key === "handcart")
    return Math.max(
      carriedWheels(p),
      site?.finished?.filter((s) => s?.id === "wheel").length ?? 0,
    );
  if (
    (r.family === "public" || r.family === "road" || r.family === "rack") &&
    isMaterial(k)
  )
    return p[k];
  return held(p, k);
}
export const statusNames = {
  ready: "Craftable now",
  materials: "Missing materials",
  station: "Missing station",
  locked: "Locked",
  blocked: "Action needed",
  pickup: "Ready to collect",
};
export type Status = keyof typeof statusNames;
export function inspectRecipe(
  p: Player,
  r: Entry,
  cord?: (typeof cords)[number],
) {
  const site = stationFor(p, r),
    inputs: Record<string, number> = inputsFor(p, r, cord);
  const keys = Object.keys(inputs),
    missing = keys.filter((k) => stock(p, r, k, site) < inputs[k]);
  const amount = r.key === "plank" && site ? plankYield(site) : r.amount;
  const state = (status: Status, reason: string) => ({
    status,
    reason,
    missing,
    inputs,
    amount,
    site,
    total: keys.length,
    ready: keys.length - missing.length,
  });
  const lock = (s: string) => state("locked", s);
  const block = (s: string) => state("blocked", s);
  const need = (s: string) => state("station", s);
  const key = r.key;
  let issue = "";
  if (r.family === "station") {
    if (site?.finished?.some((s) => matchesOutput(r, s)))
      return state("pickup", "Collect the finished item from the tray.");
    if (
      (key === "arrow" || Object.hasOwn(arrowParts, key)) &&
      !knowsRecipe(p, "arrow")
    )
      return lock(
        "Complete Reed’s patrol, build a Trestle Bench and rescue Moss in the northwest Maplewilds.",
      );
    if (key === "basket" && !p.workers)
      return lock("Welcome Fern to your town.");
    if (key === "fieldAxe" && !p.crafted.axe)
      return lock("Make a flint axe by hand first.");
    if (key === "fitting" && !knowsPart(p, key))
      return lock(
        "Upgrade the Hafting Bench or Leatherworker’s Frame to Tier 2.",
      );
    if (
      r.site === "bench" &&
      !p.tutorial.legacy &&
      !("patrol" in p.questHistory)
    )
      return lock("Finish Reed’s patrol.");
    if (manualOnly(key) && !knowsRecipe(p, key))
      return lock(
        key === "bow"
          ? "Wait for the first farm delivery."
          : "Find this pattern in treasure.",
      );
    if (r.site === "forge" && !p.specialists.includes("forge"))
      return lock("Recruit Ember to work the forge.");
  }
  if (r.site) {
    if (!site)
      return need(
        "Requires " +
          plans[r.site][0] +
          ". " +
          (unlock(p, r.site) || "Open Build to place the plan."),
      );
    if (r.family !== "room" && site.level < r.tier)
      return need("Upgrade " + r.station + " to Tier " + r.tier + ".");
  }
  switch (r.family) {
    case "hand":
      if (isTool(key))
        issue = assemblyLock(
          p,
          cord ?? cords.find((k) => available(p, k)) ?? "plantCord",
          key,
        );
      break;
    case "component":
      if (isComponent(key)) issue = componentLock(p, key);
      break;
    case "camp":
      if (key === "food" && !cookingFire(p)) return need(campReason(p, "food"));
      if (isCampCraft(key)) issue = campReason(p, key);
      break;
    case "station":
      if (site) {
        if (!atStation(p, site)) issue = "Visit " + r.station + " to begin.";
        else if (
          industryRecipes[key].heat &&
          !site.industry?.heat &&
          !site.industry?.autoFuel
        )
          issue = "Light the hearth or enable automatic fueling.";
        else if (key === "bow" || key === "arrow") issue = arrowReason(p, key);
        else issue = industryReason(p, site, key);
      }
      break;
    case "saw":
      issue = sawReason(p);
      break;
    case "rack":
      if (site?.batch) issue = "Finish the batch on the rack first.";
      else if (site && !atStation(p, site)) issue = "Visit the tanning rack.";
      break;
    case "plan": {
      const reason = unlock(p, key as Kind);
      if (reason) return lock(reason);
      if (p.zone !== p.name) issue = "Build outdoors in your own clearing.";
      else if (
        p.buildings.length +
          p.rubble.length +
          p.projects.filter((j) => !j.upgrade).length >=
        24
      )
        issue = "Town building limit reached.";
      break;
    }
    case "room":
      if (r.site === "storehouse" && r.slot === 1 && townLevel(p) < 3)
        return lock("Reach town level 3.");
      if (site)
        issue =
          p.zone !== p.name + "/" + site.kind
            ? "Open Build inside the " + r.station + "."
            : furnishReason(p, site, r.slot!);
      break;
    case "public":
      if (key === "bridge" && p.zone !== "Crossroads")
        issue = "Open Build in King’s Crossing.";
      else if (!isRegion(p.zone) && p.zone !== p.name)
        issue = "Open Build in a shared region.";
      break;
    case "lighting":
      if (isLampKind(key)) issue = lightCostReason(p, key);
      if (key === "makeTorch" && p.lighting.torch > fuelLimit - nightFuel)
        issue = "Torch holder full.";
      break;
    case "road":
      if (p.zone !== p.name && !isRegion(p.zone))
        issue = "Stand outside to lay paths.";
      if (key === "cobble" && !cobbleUnlocked(p))
        return need("Build a Trestle Bench.");
      break;
    case "region":
      if (
        !["tonic", "provision"].includes(key) &&
        p.field.crafted[key as Project]
      )
        return block("Already made for this explorer.");
      if (!atHome(p)) issue = "Return home to make this.";
      break;
    case "set":
      if (!atHome(p)) issue = "Tailor equipment at home.";
      else if (!space(p)) issue = "Free a pack slot.";
      break;
  }
  if (missing.length)
    return state(
      "materials",
      "Still needed · " +
        missing
          .map((k) => labels[k] + " ×" + (inputs[k] - stock(p, r, k, site)))
          .join(", "),
    );
  return issue ? block(issue) : state("ready", "All ingredients available.");
}
export type Readiness = ReturnType<typeof inspectRecipe>;
