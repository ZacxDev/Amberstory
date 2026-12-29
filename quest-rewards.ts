import {isFern} from "./civilian-state.ts";
import type { Player, World, Kind } from "./world.ts";
import type { Skill } from "./progression.ts";
import { roomFor, addStack, space, type Material } from "./inventory.ts";
import { toolSlots } from "./equipment.ts";
import { toolHeads,fromFlake,recovered } from "./axe-model.ts";

type Reward = {
  title: string;
  xp: number;
  gold?: number;
  supplies?: Partial<Record<Material, number>>;
  skill?: [Skill, number];
  unlock?: "Ore repair" | "Ember blade" | "Warden’s plume";
};

// Stable IDs are independent of tracker wording, subtasks and current gear.
export const quests = {
  gather_axe: { title: "Gather your bearings", xp: 5 },
  craft_axe: { title: "Craft your axe", xp: 5 },
  equip_axe: { title: "Equip your axe", xp: 5 },
  tree: { title: "Chop your first tree", xp: 10, skill: ["logging", 3] },
  gather_pickaxe: { title: "Gather for your pickaxe", xp: 5 },
  craft_pickaxe: { title: "Craft your pickaxe", xp: 8 },
  equip_pickaxe: { title: "Equip your pickaxe", xp: 5 },
  rock: { title: "Mine your first rock", xp: 10, skill: ["mining", 3] },
  gather_hammer: { title: "Gather for your hammer", xp: 5 },
  craft_hammer: { title: "Craft your hammer", xp: 10 },
  equip_hammer: { title: "Equip your hammer", xp: 5 },
  clear: { title: "Clear a space", xp: 12 },
  rack: { title: "Build a tanning rack", xp: 15, supplies: { wood: 2 } },
  gather_spear: { title: "Gather for your spear", xp: 8 },
  craft_spear: { title: "Craft your spear", xp: 12 },
  equip_spear: { title: "Equip your spear", xp: 5 },
  hunt: { title: "Hunt a boar", xp: 20, skill: ["combat", 5] },
  hides: { title: "Collect the hides", xp: 8 },
  leather: { title: "Tan your hides", xp: 15 },
  wagonshop: { title: "Build the wagon workshop", xp: 35 },
  wheel: { title: "A pair of wheels", xp: 20 },
  handcart: { title: "Assemble a handcart", xp: 40 },
  haul: { title: "Bring a chest home", xp: 60, skill: ["carrying", 15] },
  bedroll: { title: "A bedroll for Fern", xp: 15 },
  storehouse: { title: "Build a storehouse", xp: 45 },
  tent: { title: "Build your first tent", xp: 25, gold: 10 },
  fern: { title: "Welcome Fern", xp: 25, supplies: { food: 5 } },
  job: { title: "Give Fern a job", xp: 10 },
  weaver: { title: "Build a weaving station", xp: 15 },
  basketCraft: { title: "Weave a gathering basket", xp: 15 },
  basketGift: { title: "A basket for Fern", xp: 20 },
  forage: { title: "First food delivery", xp: 15 },
  explore: { title: "Explore the Maplewilds", xp: 25, gold: 10 },
  secondHome: { title: "Shelter for Reed", xp: 20 },
  reed: { title: "Welcome Reed", xp: 20 },
  patrol: { title: "First patrol", xp: 30 },
  rescue: {
    title: "Rescue Moss",
    xp: 50,
    gold: 15,
    supplies: { wood: 6, leather: 2 },
  },
  equip_bow: { title: "String your bow", xp: 5 },
  volley: { title: "First volley", xp: 25 },
  arrowCraft: { title: "Craft ten arrows", xp: 15 },
  arrowDelivery: { title: "Supply the town", xp: 30 },
  moss: { title: "Welcome Moss", xp: 25 },
  fletcher: { title: "Train a fletcher", xp: 35 },
  practice: { title: "Reed’s spare spear", xp: 5 },
  repair: { title: "Repair a weapon", xp: 15 },
  salvage: { title: "Recover useful parts", xp: 20 },
  enhance: { title: "An upgrade with Ember", xp: 40 },
  jeweler: { title: "Build a jeweler’s bench", xp: 45 },
  inlay: { title: "Set your first gem", xp: 50 },
  bench: { title: "A better workshop", xp: 25 },
  firstPlanks: { title: "First planks", xp: 10 },
  bronzeSaw: { title: "A bronze saw", xp: 20 },
  firstShop: { title: "Tools of the trade", xp: 20, supplies: {fiber:2} },
  firstGear: { title: "Ready for the wilds", xp: 30, gold:8 },
  copperFind: { title: "A glint of copper", xp:20,skill:["mining",5] },
  furnace: { title: "Fire and stone", xp:25 },
  kiln: { title: "A longer burn", xp:15 },
  firstCoal: { title: "Black embers", xp:15 },
  firstCopper: { title: "First pour", xp:30 },
  flint: { title: "Keeper of the flame", xp:25 },
  copperGear: { title: "The Copper Age", xp:40 },
  firstTin: { title: "Pale seams", xp:25 },
  firstBronze: { title: "Stronger together", xp:45 },
  bronzeGear: { title: "The Bronze Age", xp:60,gold:20 },
  house: { title: "Build your cottage", xp: 30 },
  bed: { title: "Make a bed", xp: 15 },
  pip: { title: "Recruit Pip", xp: 30 },
  farm: { title: "Establish a farm", xp: 40, supplies: { wood: 4, food: 2 } },
  produce: { title: "Set up the farm", xp: 20 },
  farmer: { title: "Assign Pip", xp: 20 },
  harvest: { title: "First harvest", xp: 35, skill: ["foraging", 5] },
  hearth: { title: "Furnish a hearth", xp: 20 },
  ember: { title: "Recruit Ember", xp: 50, unlock: "Ore repair" },
  forge: { title: "Build a forge", xp: 50 },
  smith: { title: "Assign Ember", xp: 30 },
  visit: { title: "Visit the blacksmith", xp: 40 },
  ore: { title: "Gather ironstone", xp: 60, skill: ["mining", 5] },
  blade: {
    title: "Forge the Ember Blade",
    xp: 100,
    gold: 30,
    unlock: "Ember blade",
  },
  defense: { title: "Defend your town", xp: 150, unlock: "Warden’s plume" },
} satisfies Record<string, Reward>;
export type QuestId = keyof typeof quests;
export type History = Partial<Record<QuestId, number>>;
export const buildQuests: Partial<Record<Kind, QuestId>> = {
  rack: "rack",
  weaver: "weaver",
  tent: "tent",
  storehouse: "storehouse",
  wagonshop: "wagonshop",
  bench: "bench",
  haft:"firstShop", leatherworks:"firstShop", furnace:"furnace", kiln:"kiln",
  jeweler: "jeweler",
  house: "house",
  farm: "farm",
  forge: "forge",
};
// Ember's blade takes two bars, each from a bloom of two ironstone.
export const bladeCost = { ironBar: 2 } as const;
export const questIds = Object.keys(quests) as QuestId[];

export function prize(id: QuestId): Reward {
  return quests[id];
}
export function rewardText(id: QuestId) {
  const { xp, gold, supplies, skill, unlock } = prize(id);
  const items = ["+" + xp + " XP"];
  if (gold) items.push("+" + gold + " gold");
  if (skill) items.push("+" + skill[1] + " " + skill[0] + " XP");
  if (supplies)
    for (const [k, n] of Object.entries(supplies))
      items.push("+" + n + " " + k);
  if (id === "rescue") items.push("Bow", "20 arrows", "Arrow recipe");

  if (id === "practice") items.push("Worn training spear");
  if (id === "salvage") items.push("Keen, Sturdy and Thrifty recipes");
  if (id === "blade")
    items.push("Swift, Fierce and Heavy recipes", "Jeweler’s bench");
  if (id === "jeweler") items.push("Amber");
  if (id === "reed") items.push("Equipped spear");
  if (id === "harvest") items.push("Basic weapon recipes");
  if (unlock)
    items.push(
      unlock === "Ore repair"
        ? "Ore repair recipe"
        : unlock === "Warden’s plume"
          ? "Warden’s plume (+1 armor)"
          : unlock,
    );
  return items.join(" · ");
}

export function completeQuest(w: World, p: Player, id: QuestId | undefined) {
  if (!id || p.bot || Object.hasOwn(p.questHistory, id)) return;
  p.questHistory[id] = w.t;
  const { xp, gold, skill, supplies, unlock } = prize(id);
  p.xp += xp;
  if (id === "jeweler") p.gems.amber++;
  if (gold) p.gold += gold;
  if (skill) p.skills[skill[0]] += skill[1];
  if (supplies)
    for (const key of Object.keys(supplies) as Material[])
      if (
        p.campaign &&
        !Object.keys(p.bins).length &&
        roomFor(p, key) >= supplies[key]!
      )
        addStack(p, key, supplies[key]!);
      else p.storage[key] += supplies[key]!;
  if (unlock === "Warden’s plume") {
    if (space(p)) addStack(p, "wardenPin", 1);
    else p.storedPin = true;
  }
}

// Only evaluate collection goals after a real inventory gain or deposit finish.
export function gatheringQuests(w: World, p: Player) {
  if (p.bot) return;
  const count = (k: Material) => p[k] + p.storage[k];
  const tree = p.cleared.tree > 0 && count("wood") > 0;
  const rock = p.cleared.rock > 0 && count("stone") > 0;
  if (tree && !p.crafted.pickaxe) completeQuest(w, p, "tree");
  if (rock && !p.crafted.hammer) completeQuest(w, p, "rock");
  const rack = p.buildings.some((b) => b.kind === "rack");
  if (
    !rack &&
    p.cleared.tree >= 2 &&
    rock &&
    count("wood") >= 6 &&
    count("stone") >= 2
  )
    completeQuest(w, p, "clear");
  const tool = !p.crafted.axe
    ? "axe"
    : tree && !p.crafted.pickaxe
      ? "pickaxe"
      : rock && p.crafted.pickaxe && !p.crafted.hammer
        ? "hammer"
        : rack && !p.crafted.spear
          ? "spear"
          : undefined;
  if (tool && (tool !== "spear" || count("treeResin")) && (count("wood") || recovered(p,tool)?.handle) &&
      (count(toolHeads[tool]) || recovered(p,tool)?.head || (fromFlake(tool) ? count("flintStone")+count("flake") : count("stone") >= (tool==="pickaxe"?2:1))) &&
      (count("fiber")>=2 || count("plantCord")+count("sinewCord")+count("binding")))
    completeQuest(w, p, `gather_${tool}`);
  if(count("copperOre")>=2)completeQuest(w,p,"copperFind");
  if (p.quest === 1 && count("ore") >= 4) completeQuest(w, p, "ore");
}

// A negative tick records evidence of a pre-existing achievement, never a payout.
export function migrateQuests(p: Player) {
  p.storedPin ??= false;
  const existing = p.questHistory;
  p.questHistory ??= {};
  // Exploration was added after history. Include players who already met Pip
  // even if their save already contains the older quest catalog.
  if (
    (p.tutorial?.legacy && p.discoveries?.includes("Outskirts.meetfarm")) ||
    p.recruits.includes("farm") ||
    p.specialists.includes("farm")
  )
    p.questHistory.explore ??= -1;
  // Earlier campaigns gave Fern a basket as her first delivery reward.
  // Keep her equipment and avoid asking for a duplicate or granting new XP.
  if (
    p.questHistory.forage !== undefined &&
    p.questHistory.basketCraft === undefined &&
    p.residents.some((r) => isFern(p,r) && r.kit.tool?.id === "basket")
  )
    p.questHistory.basketGift ??= -1;
  if (existing) return;
  const mark = (...ids: QuestId[]) => {
    for (const id of ids) p.questHistory[id] = -1;
  };
  for (const k of toolSlots) {
    if (p.crafted[k]) mark(`gather_${k}`, `craft_${k}`);
    if (p.equipped[k] === k) mark(`equip_${k}`);
  }
  if (p.cleared.tree || p.crafted.pickaxe) mark("tree");
  if (p.cleared.rock || p.crafted.hammer) mark("rock");
  for (const b of p.buildings) {
    const id = buildQuests[b.kind as Kind];
    if (id) mark(id);
    if (b.kind === "rack") mark("clear");
    if (
      b.kind === "house" &&
      (!b.placed || b.placed.some((f) => f.index === 0))
    )
      mark("bed");
    if (
      b.kind === "house" &&
      (!b.placed || b.placed.some((f) => f.index === 1))
    )
      mark("hearth");
    if (b.kind === "farm" && (!b.placed || b.placed.some((f) => f.index === 2)))
      mark("produce");
  }
  if (p.hide + p.storage.hide || p.buildings.some((b) => b.batch||b.secondBatch))
    mark("hunt", "hides");
  if (
    p.leather + p.storage.leather ||
    p.buildings.some((b) => b.kind === "tent") ||
    p.workers
  )
    mark("hunt", "hides", "leather");
  if (p.workers) mark("fern");
  if (p.job) mark("job");
  if ([...p.recruits, ...p.specialists].includes("farm")) mark("pip");
  if ([...p.recruits, ...p.specialists].includes("forge")) mark("ember");
  if (p.specialists.includes("farm")) mark("farmer");
  if (p.specialists.includes("forge")) mark("smith");
  if (p.farmDelivery) mark("harvest");
  if (p.quest >= 1) mark("visit", "ember", "smith", "forge");
  if (p.quest >= 2) mark("ore", "blade");
  if (p.quest >= 3) mark("defense");
}
