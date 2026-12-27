// What opens each building, job, recipe, station and quest. The game's locks,
// the recipe catalog, the path guide and the Atlas all read these tables, so a
// new gate belongs here and nowhere else. Material costs stay with their recipes.
import { housing } from "./construction.ts";
import type { Tool } from "./equipment.ts";
import type { QuestId } from "./quest-rewards.ts";
import { townLevel } from "./town.ts";
import { arrowParts, isForgePart } from "./workshop-parts.ts";
import type { Kind, Player } from "./world.ts";

// Flags describe the kind of save. Nothing a player does can change them.
type Flag = "legacy" | "story" | "bot" | "campaign" | "sandbox" | "oldSmith";
export type Need =
  | { quest: QuestId }
  | { built: Kind; tier?: number }
  // In town, or with `working` also assigned to a workplace.
  | { person: string; working?: true }
  | { home: string } // Not away as a companion.
  | { pattern: string }
  | { townLevel: number }
  | { residents: number }
  | { beds: number } // Resident beds, taken or free.
  | { openBed: true }
  | { furniture: string }
  | { made: Tool }
  | { delivery: true } // Pip's first.
  | { wall: true }
  | { lamp: true }
  | { flag: Flag }
  | { any: Need[] }
  | { all: Need[] };
// `say` is what a workshop answers. `book` is the longer catalog sentence.
export type Gate = { need: Need; say: string; book?: string };

const quest = (id: QuestId): Need => ({ quest: id });
const built = (kind: Kind, tier?: number): Need => ({ built: kind, ...(tier && { tier }) });
const any = (...needs: Need[]): Need => ({ any: needs });
const all = (...needs: Need[]): Need => ({ all: needs });
const legacy: Need = { flag: "legacy" }, bot: Need = { flag: "bot" };
const exempt = (need: Need) => any(bot, legacy, need);
const open = all();
const gate = (need: Need, say: string, book?: string): Gate => ({ need, say, ...(book && { book }) });
const patrolled = any(legacy, quest("patrol"));

export function met(p: Player, need: Need): boolean {
  if ("quest" in need) return p.questHistory[need.quest] !== undefined || need.quest==="farm" && (p.fields?.established||p.buildings.some(b=>b.kind==="farm"&&!b.shed));
  if ("built" in need)
    return p.buildings.some((b) => b.kind === need.built && b.level >= (need.tier ?? 1));
  if ("person" in need) {
    const t = p.tutorial;
    switch (need.person) {
      case "fern": return p.workers > 0;
      case "reed": return t.guardId >= 0;
      case "moss": return t.mossId >= 0;
      case "fletcher": return t.fletcherId >= 0;
    }
    return p.specialists.includes(need.person) || (!need.working && p.recruits.includes(need.person));
  }
  if ("home" in need) return !p.residents.some((r) => r.specialty === need.home && r.companion);
  if ("pattern" in need) return p.recipes.some((k) => k === need.pattern);
  if ("townLevel" in need) return townLevel(p) >= need.townLevel;
  if ("residents" in need) return p.residents.length >= need.residents;
  if ("beds" in need) return housing(p) >= need.beds;
  if ("openBed" in need) return housing(p) > p.residents.length;
  if ("furniture" in need) {
    const [kind, index] = need.furniture.split("-");
    return p.buildings.some((b) => b.kind === kind && (!b.placed || b.placed.some((f) => f.index === Number(index))));
  }
  if ("made" in need) return !!p.crafted[need.made];
  if ("delivery" in need) return p.farmDelivery;
  if ("wall" in need) return p.wallHP > 0;
  if ("lamp" in need) return p.lighting.next > 1;
  if ("any" in need) return need.any.some((n) => met(p, n));
  if ("all" in need) return need.all.every((n) => met(p, n));
  switch (need.flag) {
    case "legacy": return p.tutorial.legacy;
    case "story": return !p.tutorial.legacy;
    case "bot": return p.bot;
    case "campaign": return !!p.campaign;
    case "sandbox": return !p.campaign;
    // Older worlds with an established smith can finish their Ember lesson.
    case "oldSmith": return !p.campaign || (!("firstGear" in p.questHistory) && p.specialists.includes("forge"));
  }
}
export const closed = (p: Player, gates: readonly Gate[] = []) => gates.find((g) => !met(p, g.need));
export const locked = (p: Player, gates?: readonly Gate[]) => closed(p, gates)?.say ?? "";

const trestle = gate(any(bot, built("bench")), "Build a workbench");
const workshop = gate(all(built("bench"), patrolled), "Complete Reed’s patrol and build a Trestle Bench");
const hearth = gate(any(quest("firstGear"), quest("salvage")), "Craft your first tool or armor at a workshop");
export const planGates: Record<Kind, Gate[]> = {
  rack: [],
  tent: [gate(built("rack"), "Build a tanning rack")],
  bench: [gate(any({ beds: 1 }, built("house")), "Build a tent")],
  weaver: [gate({ person: "fern" }, "Welcome Fern first")],
  haft: [workshop],
  leatherworks: [workshop],
  furnace: [workshop, hearth],
  kiln: [workshop, hearth],
  jeweler: [gate(quest("blade"), "Forge the Ember blade first")],
  wagonshop: [gate(all({ flag: "campaign" }, built("storehouse")), "Complete a storehouse first")],
  crate: [gate(any({ flag: "sandbox" }, { townLevel: 2 }), "Reach town level 2")],
  storehouse: [gate(quest("fletcher"), "Assign a fletcher first")],
  farm: [gate(any(quest("patrol"), bot, built("bench")), "Build a workbench")],
  house: [trestle],
  tower: [trestle],
  market: [trestle],
  forge: [trestle],
  hall: [trestle],
};
// Raising a storehouse. Other tiers only cost materials.
export const tierGates: Partial<Record<Kind, Record<number, Gate[]>>> = {
  storehouse: {
    2: [gate({ townLevel: 4 }, "Reach town level 4")],
    3: [gate({ townLevel: 6 }, "Reach town level 6")],
  },
};
export const roomGates: Record<string, Gate[]> = {
  "storehouse-1": [gate({ townLevel: 3 }, "Reach town level 3")],
};
export const cobbleGate = gate(built("bench"), "Build a Trestle Bench");
export const sawGate = gate(quest("firstBronze"), "Cast bronze first");
export const rescueNeed = all({ flag: "story" }, quest("patrol"), built("bench"));
export const practiceNeed = all(quest("patrol"),
  any({ flag: "sandbox" }, quest("firstGear"), quest("rescue"), quest("practice"), quest("repair")));

const benchwork = all(quest("patrol"), built("bench"));
export const jobGates: Record<string, Gate> = {
  idle: gate(open, ""),
  food: gate(open, ""),
  lamp: gate(exempt({ lamp: true }), "Lamplighter · Light your first fixture"),
  wood: gate(exempt(quest("forage")), "Wood, Stone and Build · Wait for Fern’s first food delivery"),
  stone: gate(exempt(quest("forage")), "Stone · Wait for Fern’s first food delivery"),
  repair: gate(exempt(quest("forage")), "Repair · Wait for Fern’s first food delivery"),
  build: gate(exempt(quest("forage")), "Build · Wait for Fern’s first food delivery"),
  leather: gate(exempt(all(quest("forage"), built("rack"))), "Tanning · Wait for Fern’s first food delivery and build a tanning rack"),
  guard: gate(exempt({ person: "reed" }), "Spearman · Meet Reed in the Maplewilds"),
  craft: gate(exempt(any(built("weaver"), built("wagonshop"), benchwork)), "Crafting · Build a weaving station"),
  plank: gate(exempt(benchwork), "Planks · Finish Reed’s patrol and build a workbench"),
  fiber: gate(exempt(benchwork), "Fiber and Planks · Finish Reed’s patrol and build a workbench"),
  archer: gate(exempt(quest("rescue")), "Archer · Rescue Moss in the Maplewilds"),
  fletcher: gate(exempt(all(quest("arrowDelivery"), { person: "fletcher" })), "Fletcher · Store 10 crafted arrows and welcome the next settler"),
  farm: gate(exempt(all(quest("fletcher"), quest("farm"))), "Farmer · Plant four cells and welcome a fletcher"),
};
// A job also needs somewhere to work.
export const workplaces: Record<string, Kind> = { plank: "bench", fletcher: "bench", leather: "rack", farm: "farm" };

const harvest = any({ delivery: true }, quest("harvest"));
const forged = all(harvest, any(quest("ember"), { person: "forge" }), built("forge"));
const farmKit = gate(exempt(harvest), "Bows and wooden spears · Receive your first farm delivery", "Wait for the first farm delivery.");
const forgeKit = gate(exempt(forged), "Iron spears and reinforced bows · Recruit Ember and build a forge");
export const kitGates: Record<string, Gate> = {
  woodenSpear: farmKit,
  bow: farmKit,
  ironSpear: forgeKit,
  reinforcedBow: forgeKit,
  basket: gate(exempt(any(quest("basketGift"), quest("explore"))), "Basket orders · Give Fern your first basket"),
  sickle: gate(jobGates.fiber.need, "Sickle · Complete Reed’s patrol and build a workbench"),
  hoe: gate(exempt(built("bench")), "Hoe · Build a Trestle Bench"),
  fletcherKnife: gate(jobGates.fletcher.need, "Fletcher’s knife · Train a fletcher"),
};

// How a recipe becomes known, apart from finding its pattern.
const rescueMoss = "Complete Reed’s patrol, build a Trestle Bench and rescue Moss in the northwest Maplewilds.";
const arrows = gate(any(legacy, quest("rescue")), "Arrows · Rescue Moss in the Maplewilds", rescueMoss);
const taught: Record<string, Gate> = {
  basket: gate({ person: "fern" }, "Gathering basket · Welcome Fern"),
  arrow: arrows,
  oreRepair: gate(quest("ember"), "Recruit Ember first"),
  ...Object.fromEntries(["axe", "pickaxe", "hammer", "spear", "beret"].map((k) => [k, gate(open, "")])),
};
export function knowledge(id: string): Gate {
  if (Object.hasOwn(taught, id)) return taught[id];
  // Ember and the forge itself are the gate for these.
  if (isForgePart(id)) return taught.beret;
  const found: Need = { pattern: id };
  const say = "Find this pattern in treasure";
  return Object.hasOwn(kitGates, id)
    ? gate(any(found, kitGates[id].need), kitGates[id].say, kitGates[id].book ?? say + ".")
    : gate(found, say, say + ".");
}

export const serviceGates: Partial<Record<Kind, Gate[]>> = {
  bench: [gate(quest("patrol"), "Complete First patrol")],
  forge: [
    gate({ home: "forge" }, "Bring Ember home first"),
    gate({ person: "forge", working: true }, "Recruit Ember", "Recruit Ember to work the forge."),
  ],
  jeweler: [gate(quest("blade"), "Complete Ember blade")],
};
const partGate = gate(any({ flag: "oldSmith" }, built("haft", 2), built("leatherworks", 2)),
  "Upgrade the Hafting Bench or Leatherworker’s Frame to Tier 2");
export const partGates = (id: string): Gate[] =>
  id === "fitting" ? [partGate] : Object.hasOwn(arrowParts, id) ? [{ ...arrows, say: "Rescue Moss first" }] : [];

// Workshop recipes, in the order a workshop checks them. The workshop itself
// and its tier come with the recipe.
export function recipeGates(key: string, kind: string, manual: boolean): Gate[] {
  const gates = partGates(key);
  if (key === "fieldAxe") gates.push(gate({ made: "axe" }, "Make a flint axe by hand first"));
  if (manual) gates.push({ ...knowledge(key), say: "Learn this recipe first" });
  if (kind === "forge") gates.push(...serviceGates.forge!);
  if (kind === "bench") gates.push(gate(jobGates.plank.need, "Finish Reed’s patrol"));
  if (kind === "weaver") gates.push(gate({ person: "fern" }, "Welcome Fern", "Welcome Fern to your town."));
  return gates;
}
// The catalog looks for a missing workshop itself, and names the patrol before
// anything that comes after it.
export function catalogGates(key: string, kind: string, manual: boolean): Gate[] {
  const patrol = gate(patrolled, "Finish Reed’s patrol", "Finish Reed’s patrol.");
  const rest = recipeGates(key, kind, manual).filter((g) => g.need !== jobGates.plank.need && !("home" in g.need));
  return kind !== "bench" ? rest : key === "bow" ? [patrol, ...rest] : [...rest, patrol];
}

// Meeting someone, and what an invitation asks for besides food and gold.
// `home` is the kind of free bed.
type Contact = { zone: string; meet: Need; needs: Need[]; home?: "house" | "hearth"; food: number; gold?: number; quest?: QuestId };
const watch = any(legacy, quest("fletcher"));
export const contactRules: Record<string, Contact> = {
  reed: { zone: "Outskirts", meet: quest("forage"), needs: [], food: 10, gold: 15, quest: "reed" },
  farm: { zone: "Crossroads", meet: patrolled, needs: [quest("farm")], food: 6, quest: "pip" },
  forge: { zone: "Outskirts", meet: { person: "farm" }, needs: [watch, { person: "farm" }], home: "hearth", food: 6, quest: "ember" },
  market: { zone: "Crossroads", meet: { residents: 3 }, needs: [watch, { residents: 3 }], home: "house", food: 6 },
  tower: { zone: "Deepwood", meet: any({ wall: true }, built("tower")), needs: [watch, any({ wall: true }, built("tower"))], food: 6 },
  flint: { zone: "Willowfen", meet: open, needs: [], food: 6, quest: "flint" },
};

// What has to come first for each quest. `line` names the part of the journal
// that gives its directions. Gathering for a tool can happen before the journal
// asks, so nothing waits for that.
type Line = "settlement" | "metals" | "practice" | "woodworking" | "bronze-saw" | "charcoal" | "keeper" | "wagon";
export type QuestRule = { needs: Need[]; line: Line; cost?: Record<string, number> };
const rule = (line: Line, ...needs: Need[]): QuestRule => ({ line, needs });
const after = (line: Line, id: QuestId, ...needs: Need[]) => rule(line, quest(id), ...needs);
const home = "settlement";
export const questRules: Record<QuestId, QuestRule> = {
  gather_axe: rule(home),
  craft_axe: rule(home),
  equip_axe: after(home, "craft_axe"),
  tree: after(home, "equip_axe"),
  gather_pickaxe: after(home, "tree"),
  craft_pickaxe: after(home, "tree"),
  equip_pickaxe: after(home, "craft_pickaxe"),
  rock: after(home, "equip_pickaxe"),
  gather_hammer: after(home, "rock"),
  craft_hammer: after(home, "rock"),
  equip_hammer: after(home, "craft_hammer"),
  clear: after(home, "equip_hammer"),
  rack: rule(home, { made: "hammer" }),
  gather_spear: rule(home, built("rack")),
  craft_spear: rule(home, built("rack")),
  equip_spear: after(home, "craft_spear"),
  hunt: after(home, "equip_spear"),
  hides: after(home, "hunt"),
  leather: after(home, "hides"),
  tent: rule(home, built("rack")),
  bedroll: rule(home, built("tent")),
  fern: after(home, "bedroll"),
  job: rule(home, { person: "fern" }),
  weaver: rule(home, { person: "fern" }),
  basketCraft: after(home, "job", built("weaver")),
  basketGift: after(home, "basketCraft"),
  forage: after(home, "job"),
  explore: after(home, "basketGift", quest("forage")),
  secondHome: after(home, "explore"),
  reed: after(home, "explore", { openBed: true }),
  patrol: rule(home, { person: "reed" }),
  bench: rule(home, quest("patrol")),
  rescue: rule(home, quest("patrol"), built("bench")),
  equip_bow: after(home, "rescue"),
  volley: after(home, "equip_bow"),
  moss: after(home, "volley", { openBed: true }),
  arrowCraft: rule(home, { person: "moss" }),
  arrowDelivery: after(home, "arrowCraft"),
  // The gate stays shut to settlers until Moss has moved in.
  fletcher: rule(home, { person: "moss" }, quest("arrowDelivery"), { person: "fletcher" }),
  storehouse: after(home, "fletcher"),
  farm: rule(home, built("bench")),
  pip: rule(home, quest("farm"), { openBed: true }),
  produce: rule(home, { person: "farm" }),
  farmer: rule(home, { person: "farm" }, quest("produce")),
  harvest: rule(home, { person: "farm", working: true }),
  house: rule(home, built("bench")),
  bed: rule(home, built("house")),
  hearth: rule(home, built("house")),
  ember: rule(home, quest("fletcher"), harvest, { furniture: "house-0" }, { furniture: "house-1" }),
  forge: rule(home, { person: "forge" }),
  smith: rule(home, { person: "forge" }, built("forge")),
  visit: rule(home, { person: "forge", working: true }),
  ore: after(home, "visit"),
  blade: { ...after(home, "ore"), cost: { ironBar: 2 } },
  enhance: after(home, "blade"),
  jeweler: after(home, "enhance"),
  inlay: rule(home, built("jeweler")),
  defense: after(home, "inlay"),
  firstShop: rule("metals", quest("patrol"), built("bench")),
  firstGear: rule("metals", any(built("haft"), built("leatherworks"))),
  copperFind: after("metals", "firstGear"),
  furnace: after("metals", "copperFind"),
  firstCopper: rule("metals", built("furnace")),
  copperGear: after("metals", "firstCopper"),
  firstTin: after("metals", "copperGear"),
  firstBronze: after("metals", "firstTin"),
  bronzeGear: after("metals", "firstBronze"),
  practice: rule("practice", quest("patrol"), built("bench"), quest("firstGear")),
  repair: after("practice", "practice"),
  salvage: after("practice", "repair"),
  firstPlanks: rule("woodworking", quest("patrol"), built("bench")),
  bronzeSaw: after("bronze-saw", "firstBronze", built("bench")),
  kiln: after("charcoal", "firstGear"),
  firstCoal: rule("charcoal", built("kiln")),
  flint: rule("keeper", { openBed: true }),
  wagonshop: rule("wagon", built("storehouse")),
  wheel: rule("wagon", built("wagonshop")),
  handcart: after("wagon", "wheel"),
  haul: after("wagon", "handcart"),
};

// Every quest that a need rests on, for the Atlas.
export function questsIn(need: Need): QuestId[] {
  if ("quest" in need) return [need.quest];
  if ("any" in need) return need.any.flatMap(questsIn);
  if ("all" in need) return need.all.flatMap(questsIn);
  return [];
}
