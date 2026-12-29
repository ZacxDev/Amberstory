import { recordCraft } from "./rival-activity.ts";
import {isFern} from "./civilian-state.ts";
import {weapons} from "./kit-weapons.ts";
import { bowCost } from "./workshop-parts.ts";
import { wearCondition,headTool,toolNames } from "./axe-model.ts";
import {isHaftWeapon} from "./weapons.ts";
import { awardStation, stationStep } from "./station-xp.ts";
import { basketCost } from "./weaving-data.ts";
import { awardTown } from "./town.ts";
import {
  currentContainer,
  storageRoom,
  syncStorage,
} from "./storage.ts";
import { kitUnlocked } from "./unlocks.ts";
import {
  armor,
  catalog,
  isTool,
  type Condition,
  type Equipped,
  type Item,
} from "./equipment.ts";
import { bonuses, gearStats, validGear } from "./gear.ts";
import {
  atHome,
  firstFree,
  isMaterial,
  space,
  type Stack,
} from "./inventory.ts";
import { hammerFactor, maxUses, validCondition, workerTool } from "./tools.ts";
import { note, type Player, type Command, type World } from "./world.ts";
import type { Resident, Job } from "./residents.ts";
import type { Cost } from "./construction.ts";
import type { Skill } from "./progression.ts";

type Recipe = {
  name: string;
  cost: Cost;
  ticks: number;
  hp: number;
  station?: "bench" | "forge" | "weaver";
};
const catalogRecipes = {
  woodenSpear: {
    name: "Wooden spear",
    cost: { spearShaft: 1, plantCord: 1 },
    ticks: 80,
    hp: 45,
  },
  ironSpear: {
    name: "Iron spear",
    cost: { spearShaft: 1, ironPoint: 1, binding: 1 },
    ticks: 160,
    hp: 160,
    station: "forge",
  },
  bow: {
    name: "Bow",
    cost: bowCost,
    ticks: 120,
    hp: 90,
    station: "bench",
  },
  reinforcedBow: {
    name: "Reinforced bow",
    cost: { ...bowCost, bowPlate: 1 },
    ticks: 200,
    hp: 160,
    station: "forge",
  },
  basket: {
    name: "Gathering basket",
    cost: basketCost,
    station: "weaver",
    ticks: 80,
    hp: 100,
  },
  hoe: {
    name: "Hoe",
    cost: { wood: 2, flake: 1, plantCord: 1 },
    ticks: 100,
    hp: 120,
    station: "bench",
  },
  sickle: {
    name: "Sickle",
    cost: { wood: 1, flake: 1, plantCord: 1 },
    ticks: 100,
    hp: 90,
    station: "bench",
  },
  fletcherKnife: {
    name: "Fletcher’s knife",
    cost: { wood: 1, flake: 1, plantCord: 1 },
    ticks: 80,
    hp: 100,
    station: "bench",
  },
} satisfies Record<string, Recipe>;
export type KitId = keyof typeof catalogRecipes;
export const kitRecipes: Record<KitId, Recipe> = catalogRecipes;
export type ArmoryItem = {
  id: KitId;
  uid: string;
  hp: number;
  locked: boolean;
};
type StockStack = Stack & { stockUid?: string; stockLocked?: boolean };
export type KitItem = StockStack | ArmoryItem;
export const kitSlots = [
  "weapon",
  "backup",
  "tool",
  "hat",
  "accessory",
  "body",
  "pants",
  "boots",
  "gloves",
] as const;
export type KitSlot = (typeof kitSlots)[number];
const workBoost = {
  axe: 20,
  pickaxe: 20,
  hammer: 20,
  basket: 25,
  hoe: 20,
  sickle: 30,
  fletcherKnife: 30,
};
type Weapon = keyof typeof weapons;
type WorkTool = keyof typeof workBoost;
// Pre-component orders already paid stone and fiber. Refund exactly that
// on cancellation, even if the player loaded the order from an older slot.
const previousCosts: Partial<Record<KitId, Cost>> = {
  woodenSpear:{wood:2,fiber:1},ironSpear:{wood:2,ore:2,leather:1},
  bow:{wood:3,fiber:3,leather:1},reinforcedBow:{plank:2,ore:1,fiber:3,leather:2},
  hoe: { wood: 2, stone: 2, fiber: 1 },
  sickle: { wood: 1, stone: 2, fiber: 1 },
  fletcherKnife: { wood: 1, stone: 1, fiber: 1 },
};
type Order = { id: KitId; remaining: number; prepared?: true };
export function armoryState() {
  return {
    autoIssue: true,
    armory: [] as ArmoryItem[],
    armorySerial: 1,
    orders: [] as Order[],
  };
}
export function kitState() {
  return {
    kit: {} as Partial<Record<KitSlot, KitItem>>,
    kitLocks: {} as Partial<Record<KitSlot, boolean>>,
  };
}
const made = (item: KitItem): item is ArmoryItem => "uid" in item;
const isKitId = (id: string): id is KitId => Object.hasOwn(kitRecipes, id);
const isWeapon = (id: string): id is Weapon => Object.hasOwn(weapons, id);
const isWorkTool = (id: string): id is WorkTool => Object.hasOwn(workBoost, id);
const isBow = (id: string) => id === "bow" || id === "reinforcedBow";
const serial = (p: Player) => "k-" + p.id + "-" + p.armorySerial++;
// The plain bow earned from Moss belongs to the player, not the issue pool.
const playerBow = (item: KitItem) =>
  !made(item) && item.id === "bow" && !item.gear;
const working = (item: KitItem) =>
  made(item)
    ? item.hp > 0
    : !isMaterial(item.id) &&
      item.gear?.durability !== 0 &&
      (!isTool(item.id) || !!item.tool?.hp);
export function brokenEquipment(r: Resident) {
  return [r.priorityTool, ...kitSlots.map(slot => r.kit[slot])]
    .find(item => item && !working(item));
}

export function brokenWeaponDamage(r: Resident) {
  for (const item of [r.kit.weapon, r.kit.backup]) {
    if (item && !working(item) && isWeapon(item.id)) return weapons[item.id].damage;
  }
  return 0;
}

export const stockLocked = (item: KitItem) =>
  made(item) ? item.locked : (item.gear?.locked ?? item.stockLocked ?? false);
export const stockItemKey = (item: KitItem) =>
  made(item) ? item.uid : (item.gear?.uid ?? item.stockUid ?? "");

export function restoreArmory(p: Player) {
  p.gearChest ??= [];
  // Keep deliberately protected legacy stock until the owner releases it.
  if (p.autoIssue === undefined)
    for (const item of p.gearChest) if (item.gear) item.gear.locked = true;
  p.armory ??= [];
  p.orders ??= [];
  p.autoIssue ??= true;
  p.armorySerial ??= 1;
  for (const r of p.residents ?? []) {
    r.kit ??= {};
    r.kitLocks ??= {};
  }
}
export function stock(p: Player) {
  return [...p.gearChest, ...p.armory].map((item: KitItem) => ({
    item,
    key: stockItemKey(item),
  }));
}
export function kitName(item: KitItem) {
  if (made(item)) return kitRecipes[item.id].name;
  if (item.gear) return item.gear.name;
  if (item.tool?.parts) return toolNames[headTool[item.tool.parts.head.id]];
  if (item.id === "spear") return "Hunting spear";
  return isMaterial(item.id) ? item.id : catalog[item.id].name;
}
export function kitLife(item: KitItem) {
  if (made(item)) return item.hp + " / " + kitRecipes[item.id].hp;
  if (isTool(item.id) && item.tool)
    return item.tool.hp + " / " + maxUses(item.id, item.tool);
  return item.gear?.maxDurability
    ? item.gear.durability + " / " + item.gear.maxDurability
    : "";
}
export function kitSlot(item: KitItem, r?: Resident): KitSlot {
  if (isHaftWeapon(item.id)) return "weapon";
  if (isWeapon(item.id))
    return r?.job === "archer" && !isBow(item.id) ? "backup" : "weapon";
  if (made(item) || isTool(item.id) || isMaterial(item.id)) return "tool";
  return catalog[item.id].slot as KitSlot;
}
export function kitDescription(item: KitItem) {
  if (isWeapon(item.id)) {
    const { damage, range } = weapons[item.id];
    return damage + " damage · " + range + " reach";
  }
  if (item.id === "hammer" && !made(item))
    return (
      "Hammer power · " +
      Number(hammerFactor(item.gear, item.tool).toFixed(2)) +
      "×"
    );
  if (isWorkTool(item.id))
    return (
      "+" +
      workBoost[item.id] +
      "% work rate" +
      (item.id === "basket"
        ? " · Carry 1 more food per trip"
        : item.id === "sickle"
          ? " · +1 fiber"
          : "")
    );
  return !made(item) && !isMaterial(item.id)
    ? catalog[item.id].armor + " armor"
    : "";
}
export function kitRequirements(item: KitItem) {
  if (made(item) || !item.gear) return "";
  return [
    "Lv " + item.gear.requiredLevel,
    ...Object.entries(item.gear.requiredSkills).map(
      ([skill, lv]) => skill + " " + lv,
    ),
  ].join(" · ");
}
export function kitLevel(r: Resident) {
  return (
    1 + Math.floor(Object.values(r.skills).reduce((a, b) => a + b, 0) / 600)
  );
}
const training: Record<Skill, string[]> = {
  logging: ["wood", "plank"],
  mining: ["stone"],
  foraging: ["food", "farm", "fiber"],
  leadership: [],
  beekeeping: [], // No resident apiary job yet.
  combat: ["guard", "archer"],
  archery: ["archer"],
  throwing: ["throwing"],
  hunting: ["hunting"], processing: ["processing"],
  looting: ["food", "fiber"],
  carrying: ["wood", "stone", "food", "farm", "fiber", "build"],
  fitness: [
    "guard",
    "archer",
    "build",
    "wood",
    "stone",
    "farm",
    "food",
    "fletcher",
  ],
};
function qualification(r: Resident, item: KitItem) {
  if (made(item) || !item.gear) return "";
  const g = item.gear;
  if (kitLevel(r) < g.requiredLevel)
    return "Requires resident level " + g.requiredLevel;
  for (const [key, need] of Object.entries(g.requiredSkills)) {
    const xp = Math.max(
      ...training[key as Skill].map((job) => r.skills[job] ?? 0),
    );
    if (Math.min(5, 1 + Math.floor(xp / 600)) < need)
      return "Requires " + key + " " + need;
  }
  return "";
}
function toolFor(r: Resident) {
  switch (r.specialty || r.job) {
    case "wood":
    case "plank":
      return ["axe"];
    case "stone":
      return ["pickaxe"];
    case "craft":
    case "repair":
    case "build":
      return ["hammer"];
    case "food":
      return ["basket"];
    case "farm":
      return ["sickle", "hoe"];
    case "fiber":
      return ["sickle"];
    case "fletcher":
      return ["fletcherKnife"];
    default:
      return [];
  }
}
function fieldTools(r:Resident):string[] {
  return (r.fieldJobs??[]).map(k => k==="wood" ? "axe" : ["copperOre","tinOre","ore","stone"].includes(k) ? "pickaxe" : k==="food" ? "basket" : k==="fiber" ? "sickle" : "");
}
function fitsRole(r: Resident, item: KitItem, slot: KitSlot) {
  if (r.companion) {
    if (slot === "tool") return fieldTools(r).includes(item.id);
    if (slot === "weapon" || slot === "backup") return !!r.fieldJobs?.includes("defend") && isWeapon(item.id) && (slot==="weapon" || !isBow(item.id));
    return true;
  }
  if (isHaftWeapon(item.id)) return false;
  if (slot === "backup")
    return (r.job === "archer" || r.job === "guard" || r.militia) && isWeapon(item.id) && !isBow(item.id);
  if (slot === "weapon")
    return (
      isWeapon(item.id) &&
      (r.job === "archer"
        ? isBow(item.id)
        : (r.job === "guard" || r.militia) && !isBow(item.id))
    );
  if (slot === "tool") return toolFor(r).includes(item.id);
  return true;
}
export function issueReason(r: Resident, item: KitItem) {
  if (r.controlled) return "Use your active inventory";
  const slot = kitSlot(item, r);
  if (playerBow(item)) return "Keep Moss’s bow for yourself";
  if (stockLocked(item)) return "Unlock the item first";
  if (!working(item)) return "Repair this item first";
  if (r.kitLocks[slot]) return "Unlock the " + slot + " slot first";
  if (
    !fitsRole(r, item, slot) &&
    !r.priorities?.some((job) => fitsRole({ ...r, job }, item, slot))
  )
    return "Not used in this role";
  return qualification(r, item);
}
export function weaponType(r: Resident, backup = false): Weapon | undefined {
  const slot = backup ? "backup" : "weapon";
  const item = r.kit?.[slot];
  return item && working(item) && fitsRole(r, item, slot) && isWeapon(item.id)
    ? item.id
    : undefined;
}
// A dry bow and a broken weapon are equally unusable in melee. A real
// backup wins over fists, including when the main slot is empty.
export function defenseWeapon(r: Resident) {
  const main = weaponType(r);
  const ranged = !!main && isBow(main);
  if (main && (!ranged || r.quiver > 0))
    return { ranged, backup: false, unarmed: false };
  const backup = !!weaponType(r, true);
  return { ranged: false, backup, unarmed: !backup };
}

export function defenseStats(r: Resident, choice = defenseWeapon(r)) {
  if (!choice.unarmed) return kitStats(r, choice.backup);
  // No weapon modifiers (in particular, no ranged crit or attack speed).
  const empty = { ...r, kit: { ...r.kit, weapon: undefined, backup: undefined } };
  return {
    ...kitStats(empty),
    damage: brokenWeaponDamage(r) || weapons.woodenSpear.damage,
    range: 44,
  };
}

export function hammerProblem(r: Resident, item: KitItem) {
  if (item.id !== "hammer") return "Not a hammer";
  if (stockLocked(item)) return "Unlock the hammer first";
  if (!working(item)) return "Repair the hammer first";
  return qualification(r, item);
}
export function personalHammer(r: Resident) {
  return (
    r.personal?.find((s) => s?.id === "hammer" && !hammerProblem(r, s)) ??
    undefined
  );
}
export function readyAxe(p: Player,r: Resident) {
  return toolType({...r, job:"plank"})==="axe" || (p.autoIssue && p.gearChest.some(s=>
    s.id==="axe" && working(s) && !stockLocked(s) && !qualification(r,s)));
}
export function readyHammer(p: Player, r: Resident) {
  return (
    personalHammer(r) ??
    [r.body?.gear?.hammer, r.priorityTool, r.kit?.tool].find(
      (s) => s?.id === "hammer" && working(s),
    ) ??
    (p.autoIssue &&
    (!r.kitLocks.tool ||
      !!(
        r.priorities &&
        r.kit.tool &&
        r.kit.tool.id !== "hammer" &&
        !stockLocked(r.kit.tool)
      ))
      ? p.gearChest.find((s) => s.id === "hammer" && !hammerProblem(r, s))
      : undefined)
  );
}
export function activeTool(r: Resident) {
  // Use the actual personal piece. Never copy wear into a second kit or
  // return an equipped founder tool to the settlement's lending pool.
  if (r.body?.gear) {
    const roles = r.companion ? fieldTools(r) : toolFor(r);
    for (const role of roles) {
      if (role !== "axe" && role !== "pickaxe" && role !== "hammer") continue;
      const item = r.body.gear[role];
      if (item && working(item)) return item;
    }
  }
  if (r.companion) return r.priorityTool ?? r.kit.tool;
  if (r.job === "build" || r.job === "repair" || r.job === "craft") {
    const own = personalHammer(r);
    if (own) return own;
  }
  return r.priorityTool && fitsRole(r, r.priorityTool, "tool")
    ? r.priorityTool
    : r.kit?.tool;
}
export function toolType(r: Resident): WorkTool | undefined {
  const item = activeTool(r);
  return item &&
    working(item) &&
    fitsRole(r, item, "tool") &&
    isWorkTool(item.id)
    ? item.id
    : undefined;
}
export function builderFactor(r: Resident) {
  const item = activeTool(r);
  return item && item.id === "hammer" && !made(item) && working(item)
    ? hammerFactor(item.gear, item.tool)
    : 0;
}
export function kitShortage(r: Resident, p?: Player) {
  if (r.companion) return "";
  if (r.job === "craft") return "";
  if (r.job === "plank" && !workerTool("plank", p)) return "";
  if ((r.job === "archer" || r.job === "guard" || r.militia) && !weaponType(r))
    return r.job === "archer" ? "Needs bow" : "Needs spear";
  if (r.job === "archer" && !weaponType(r, true)) return "No backup spear";
  if (
    !toolType(r) &&
    (r.job === "wood" || r.job === "stone" || r.job === "build" || r.job === "repair")
  )
    return "Needs " + toolFor(r)[0];
  const tools = toolFor(r);
  if (tools[0] === "basket") return "";
  return tools.length && !toolType(r)
    ? "No " +
        tools
          .map((id) => (isKitId(id) ? kitRecipes[id].name.toLowerCase() : id))
          .join(" or ")
    : "";
}
function loadout(r: Resident, backup: boolean) {
  const equipped: Equipped = {},
    wornGear: Player["wornGear"] = {},
    toolCondition: Player["toolCondition"] = {};
  for (const slot of kitSlots) {
    const item = slot === "tool" ? activeTool(r) : r.kit?.[slot];
    if (
      !item ||
      made(item) ||
      isMaterial(item.id) ||
      !working(item) ||
      !fitsRole(r, item, slot)
    )
      continue;
    if (slot === (backup ? "weapon" : "backup")) continue;
    const id = item.id;
    const key = catalog[id].slot;
    equipped[key] = id;
    if (item.gear) wornGear[key] = item.gear;
    if (isTool(id)) toolCondition[id] = item.tool;
  }
  return { equipped, wornGear, toolCondition };
}
export function kitAppearance(r: Resident) {
  return loadout(r, false).equipped;
}
// Pathfinding and work rates ask for these on every tick. Most early
// residents have no equipment, so avoid assembling an empty loadout per call.
let unarmed: ReturnType<typeof calculateStats> | undefined;
export function kitStats(r: Resident, backup = false) {
  if ((!r.kit || !Object.keys(r.kit).length) && !activeTool(r))
    return (unarmed ??= Object.freeze(calculateStats(r, false)));
  return calculateStats(r, backup);
}
function calculateStats(r: Resident, backup: boolean) {
  const weapon = weaponType(r, backup),
    tool = toolType(r);
  const equipment = loadout(r, backup);
  const mods = bonuses(equipment);
  return {
    ...mods,
    armor: armor(equipment.equipped) + mods.armor,
    damage: weapon ? weapons[weapon].damage + mods.damage : 0,
    range: weapon ? weapons[weapon].range : 0,
    work:
      tool === "hammer"
        ? 1 + (workBoost.hammer + mods.buildSpeed) / 100
        : 1 + ((tool ? workBoost[tool] : 0) + mods.gathering) / 100,
  };
}
export function wearKit(
  r: Resident,
  part: "weapon" | "backup" | "tool" | "armor",
) {
  for (const slot of kitSlots) {
    if (
      part === "armor"
        ? ["tool", "weapon", "backup"].includes(slot)
        : slot !== part
    )
      continue;
    const item = slot === "tool" ? activeTool(r) : r.kit?.[slot];
    if (!item || !working(item) || !fitsRole(r, item, slot)) continue;
    if (made(item)) item.hp--;
    else if (item.tool) wearCondition(item.tool);
    else if (item.gear?.durability) item.gear.durability--;
  }
}

function store(p: Player, item: KitItem) {
  if (made(item)) p.armory.push(item);
  else {
    if (!item.gear && !item.stockUid) item.stockUid = serial(p);
    p.gearChest.push(item);
  }
}
// Tutorial gifts carry the same identity and durability as crafted stock.
function freshKit(p: Player, id: KitId): ArmoryItem {
  return { id, uid: serial(p), hp: kitRecipes[id].hp, locked: false };
}
export function grantKit(p: Player, id: KitId) {
  const item = freshKit(p, id);
  p.armory.push(item);
  issueKits(p);
  return item;
}
// The personal weaving command owns the pack debit; this converts it to
// one protected tool on the explicitly selected resident.
export function basketReason(p: Player, r: Resident) {
  if (p.dead || !atHome(p)) return "Return to town";
  if (!p.residents.includes(r) || r.companion || r.specialty || r.job !== "food")
    return "Select a forager";
  if (
    !p.tutorial.legacy &&
    !("explore" in p.questHistory) &&
    !("basketGift" in p.questHistory)
  ) {
    if (!isFern(p,r)) return "Give the first basket to Fern";
    if (!("basketCraft" in p.questHistory)) return "Weave Fern’s first basket";
  }
  const old = r.kit.tool;
  if (old?.id === "basket" && working(old))
    return "Already has a working basket";
  if (old?.id !== "basket" && (r.kitLocks.tool || (old && stockLocked(old))))
    return "Unlock the tool slot first";
  if (!p.basket) return "Carry a basket in your pack";
  return "";
}
export function issueBasket(p: Player, r: Resident) {
  if (basketReason(p, r)) return false;
  if (r.kit.tool) store(p, r.kit.tool);
  r.kit.tool = freshKit(p, "basket");
  r.kitLocks.tool = true;
  return true;
}

export function grantWorkerTool(p: Player, id: "axe" | "pickaxe" | "hammer", tool: Condition = { hp: maxUses(id), reinforced: false }) {
  const item: StockStack = {
    id,
    amount: 1,
    tool,
  };
  store(p, item);
  issueKits(p);
  return item;
}
function starterWeapon(p: Player, r: Resident, id: "woodenSpear" | "bow") {
  if (r.kit.weapon) store(p, r.kit.weapon);
  r.kit.weapon = freshKit(p, id);
  r.kitLocks.weapon = true;
}
export function grantSpear(p: Player, r: Resident) {
  starterWeapon(p, r, "woodenSpear");
}
export function grantBow(p: Player, r: Resident) {
  starterWeapon(p, r, "bow");
}
function remove(p: Player, item: KitItem) {
  if (made(item)) p.armory.splice(p.armory.indexOf(item), 1);
  else p.gearChest.splice(p.gearChest.indexOf(item), 1);
}
export function returnPriorityTool(p: Player, r: Resident) {
  if (!r.priorityTool) return;
  store(p, r.priorityTool);
  delete r.priorityTool;
}

export function releaseKit(p: Player, r: Resident) {
  returnPriorityTool(p, r);
  for (const item of Object.values(r.kit ?? {})) if (item) store(p, item);
  Object.assign(r, kitState());
}

function rating(item: KitItem) {
  const g = made(item) ? undefined : item.gear;
  const mods = g ? gearStats(g) : undefined;
  if (isWeapon(item.id)) return weapons[item.id].damage + (mods?.damage ?? 0);
  if (item.id === "hammer" && !made(item))
    return hammerFactor(g, item.tool) * (100 + (mods?.buildSpeed ?? 0));
  if (isWorkTool(item.id)) return workBoost[item.id] + (mods?.gathering ?? 0);
  return (
    (made(item) || isMaterial(item.id) ? 0 : catalog[item.id].armor) +
    (mods?.armor ?? 0) +
    (g ? 1 : 0)
  );
}
// Called only after a job has work. Borrow from free stock, never from
// another resident. A locked basket stays with its owner during building.
export function preparePriorityKit(p: Player, r: Resident, job: Job, tool = workerTool(job,p)) {
  const armed = job === "archer" || job === "guard";
  if (!tool && !armed) return true;
  const candidate = { ...r, job };
  if (job === "archer" && !(r.quiver || (!p.underAttack && p.arrows)))
    return !!weaponType(candidate, true);
  if (armed ? weaponType(candidate) : toolType(candidate) === tool) return true;
  if (!p.autoIssue) return false;
  const slot = armed ? "weapon" : "tool";
  const current = r.kit[slot];
  const borrow =
    slot === "tool" &&
    r.kitLocks.tool &&
    current &&
    !fitsRole(candidate, current, slot);
  if ((r.kitLocks[slot] && !borrow) || (current && stockLocked(current)))
    return false;
  let best: KitItem | undefined;
  for (const item of [...p.gearChest, ...p.armory]) {
    if (
      !fitsRole(candidate, item, slot) ||
      playerBow(item) ||
      !working(item) ||
      stockLocked(item) ||
      qualification(r, item)
    )
      continue;
    if (!best || rating(item) > rating(best)) best = item;
  }
  if (!best) return false;
  remove(p, best);
  if (borrow) {
    returnPriorityTool(p, r);
    r.priorityTool = best;
  } else {
    if (current) store(p, current);
    r.kit[slot] = best;
  }
  return true;
}

function rank(r: Resident) {
  return r.job === "guard" || r.job === "archer" ? 0 : r.militia ? 1 : 2;
}

// Rebuild only the unlocked pool. A piece exists in one place at a time,
// and primary weapons always take precedence over archers' backups.
export function issueKits(p: Player) {
  if (!p.autoIssue || !p.residents.length) return;
  const crew = p.residents.filter((r) => !r.controlled && r.kit && !r.companion && r.hp > 0 && !r.wounded);
  if (
    !p.gearChest.length &&
    !p.armory.length &&
    !(p.arrows && p.residents.some(r => r.companion && r.escort?.zone === p.name)) &&
    !crew.some((r) => Object.keys(r.kit).length)
  )
    return;
  // Keep a broken weapon visible in its slot until a replacement actually
  // exists. Otherwise the empty slot loses its repair warning on issue.
  const awaiting: { resident: Resident; slot: "weapon" | "backup"; item: KitItem }[] = [];
  for (const r of crew) {
    for (const slot of kitSlots) {
      const item = r.kit[slot];
      if (!item || r.kitLocks[slot] || stockLocked(item)) continue;
      delete r.kit[slot];
      if ((slot === "weapon" || slot === "backup") && !working(item) && fitsRole(r, item, slot))
        awaiting.push({resident:r,slot,item});
      else store(p, item);
    }
  }
  const pools = new Map<string, KitItem[]>();
  const pieces = stock(p)
    .filter(
      ({ item }) => !isHaftWeapon(item.id) && !stockLocked(item) && !playerBow(item) && working(item),
    )
    .map(({ item, key }) => ({ item, key, score: rating(item) }))
    .sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
  for (const { item } of pieces) {
    const group = isBow(item.id)
      ? "bow"
      : isWorkTool(item.id)
        ? item.id
        : kitSlot(item);
    if (!pools.has(group)) pools.set(group, []);
    pools.get(group)!.push(item);
  }
  const used = new Set<KitItem>();
  function give(r: Resident, slot: KitSlot, group: string) {
    if (r.kit[slot] || r.kitLocks[slot]) return;
    const pool = pools.get(group);
    if (!pool) return;
    const i = pool.findIndex((item) => !qualification(r, item));
    if (i < 0) return;
    const [item] = pool.splice(i, 1);
    r.kit[slot] = item;
    used.add(item);
  }
  for (const r of crew.sort(
    (a, b) => rank(a) - rank(b) || kitLevel(b) - kitLevel(a) || a.id - b.id,
  )) {
    if (r.job === "archer") give(r, "weapon", "bow");
    else if (r.job === "guard" || r.militia) give(r, "weapon", "weapon");
    for (const tool of r.job === "craft" || (r.job === "plank" && !workerTool("plank", p)) ? [] : toolFor(r))
      if (tool !== "hammer" || !personalHammer(r)) give(r, "tool", tool);
    for (const slot of kitSlots)
      if (slot !== "weapon" && slot !== "backup" && slot !== "tool")
        give(r, slot, slot);
  }
  for (const r of crew) if (r.job === "archer") give(r, "backup", "weapon");
  for(const {resident,slot,item} of awaiting) {
    if(resident.kit[slot])store(p,item);
    else resident.kit[slot]=item;
  }
  p.gearChest = p.gearChest.filter((item) => !used.has(item));
  p.armory = p.armory.filter((item) => !used.has(item));
  // Replacements come only from free supplies after the town roster.
  // Companions abroad must rely entirely on what they carried out.
  for (const r of p.residents)
    if (!r.controlled && r.companion && r.hp && r.escort?.zone === p.name &&
        r.fieldJobs?.includes("defend") && (defenseWeapon(r).unarmed || !weaponType(r) ||
          (!r.quiver && p.arrows && isBow(weaponType(r)!))))
      outfitCompanion(p, r, true);
}

function legacyStorageReason(p: Player, i: number) {
  if (!atHome(p)) return "Return home";
  const stack = p.bag[i];
  if (!stack || isMaterial(stack.id) || stack.amount !== 1)
    return "Select equipment from your pack";
  if (playerBow(stack)) return "Keep Moss’s bow for yourself";
  if (p.campaign) return "Open town storage";
  return "";
}
// The town queue uses the first physical workshop of the requested type,
// just as its fletchers do. A replacement can resume a suspended order.
export function kitStation(p: Player, id: KitId) {
  const kind = kitRecipes[id].station;
  return kind ? p.buildings.find(b => b.kind === kind) : undefined;
}
function stationReason(p: Player, id: KitId) {
  const recipe = kitRecipes[id];
  if (recipe.station && !kitStation(p, id))
    return recipe.station === "weaver"
      ? "Build a weaving station"
      : recipe.station === "bench"
        ? "Build a workbench"
        : "Build a forge";
  return "";
}
export function craftReason(p: Player, id: string) {
  if (!atHome(p)) return "Return home";
  if (!isKitId(id)) return "Choose a recipe";
  if (!kitUnlocked(p, id)) return "Unlock this pattern first";
  if (p.orders.length >= 20) return "Production queue is full";
  const recipe: Recipe = kitRecipes[id];
  return (
    stationReason(p, id) ||
    (Object.entries(recipe.cost).some(
      ([k, n]) => p.storage[k as keyof Cost] < n,
    )
      ? ["hoe","sickle","fletcherKnife"].includes(id) ? "Store wood, a knapped flint flake and twisted plant cord"
        : previousCosts[id] ? "Make the parts at the Trestle Bench and put them in town storage." : "Gather the missing supplies in town storage"
      : "")
  );
}
function pay(p: Player, id: KitId, direction: 1 | -1, prepared = true) {
  const cost = prepared ? kitRecipes[id].cost : previousCosts[id] ?? kitRecipes[id].cost;
  for (const [k, n] of Object.entries(cost))
    p.storage[k as keyof Cost] += direction * n;
}
export function tickArmory(w: World, p: Player) {
  const job = p.orders[0];
  if (job && kitUnlocked(p, job.id)) {
    const recipe = kitRecipes[job.id];
    const station = kitStation(p, job.id);
    if (!recipe.station || station) {
      const step = stationStep(station, recipe.ticks - job.remaining);
      const minimum = job.remaining <= step && !storageRoom(p, "gear") ? 1 : 0;
      job.remaining = Math.max(minimum, job.remaining - step);
      if (!job.remaining) {
        p.orders.shift();
        awardStation(station, recipe.ticks);
        recordCraft(p);
        grantKit(p, job.id);
        syncStorage(p);
        awardTown(p, recipe.station === "forge" ? "forgeKit" : "kit");
        note(w, p, recipe.name + " ready");
        return;
      }
    }
  }
  if (w.t % 20 === 0) issueKits(p);
}
const operations = new Set([
  "autoIssue",
  "stashItem",
  "kitCraft",
  "cancelKit",
  "repairKit",
  "lockKit",
  "returnKit",
  "issue",
  "lockStock",
  "reclaim",
]);
export function armoryCommand(w: World, p: Player, c: Command): boolean {
  const { op, key = "", i = -1 } = c;
  if (!operations.has(op)) return false;
  const fail = (reason: string) => {
    note(w, p, reason);
    return true;
  };
  if (p.dead || !atHome(p)) return fail("Return home first");
  if (!Number.isInteger(i)) return fail("Select again");
  if (op === "autoIssue") {
    p.autoIssue = !p.autoIssue;
    issueKits(p);
    return true;
  }
  if (op === "stashItem") {
    const reason = legacyStorageReason(p, i);
    if (reason) return fail(reason);
    const stack = p.bag[i]!;
    if (key !== stack.id)
      return fail("Select the item again");
    p.bag[i] = null;
    store(p, stack);
    syncStorage(p, p.openStorage);
    note(w, p, kitName(stack) + " stored");
    return true;
  }
  if (op === "kitCraft") {
    const reason = craftReason(p, key);
    if (reason || !isKitId(key)) return fail(reason);
    pay(p, key, -1);
    p.orders.push({ id: key, remaining: kitRecipes[key].ticks, ...(previousCosts[key] && {prepared:true}) });
    return true;
  }
  if (op === "cancelKit") {
    if (!p.orders[i]) return fail("Select an order");
    const [job] = p.orders.splice(i, 1);
    pay(p, job.id, 1, job.prepared === true);
    syncStorage(p);
    return true;
  }
  const r = p.residents.find((a) => a.id === i);
  if (r?.controlled && ["issue","lockKit","returnKit"].includes(op)) return fail("Use your active inventory");
  if (r?.companion && r.escort?.zone!==p.name && ["issue","lockKit","returnKit"].includes(op)) return fail("Bring your companion home to change equipment");
  if (op === "lockKit" || op === "returnKit") {
    const slot = kitSlots.find((s) => s === key);
    if (!r || !slot) return fail("Choose a resident and slot");
    if (op === "lockKit") {
      if (slot === "tool") returnPriorityTool(p, r);
      r.kitLocks[slot] = !r.kitLocks[slot];
      return true;
    }
    const item = r.kit[slot];
    if (!item || stockLocked(item) || r.kitLocks[slot])
      return fail("Unlock the slot first");
    if (!storageRoom(p, "gear"))
      return fail("Free a slot in town storage first");
    delete r.kit[slot];
    r.kitLocks[slot] = true;
    store(p, item);
    syncStorage(p);
    return true;
  }
  const item = stock(p).find((s) => s.key === key && !!key)?.item;
  if (!item) return fail("Select the item again");
  if (op === "lockStock") {
    if (made(item)) item.locked = !item.locked;
    else if (item.gear) item.gear.locked = !item.gear.locked;
    else item.stockLocked = !item.stockLocked;
    return true;
  }
  if (stockLocked(item)) return fail("Unlock the item first");
  if (op === "repairKit") {
    if (!made(item) || item.hp >= kitRecipes[item.id].hp)
      return fail("Choose worn town equipment");
    if (p.storage.wood < 1 || p.storage.fiber < 1)
      return fail("Store 1 wood and 1 fiber");
    p.storage.wood--;
    p.storage.fiber--;
    item.hp = kitRecipes[item.id].hp;
  } else if (op === "reclaim") {
    if (made(item)) return fail("For residents only");
    if (
      p.campaign &&
      !currentContainer(p)?.slots.some((s) => s?.stockKey === key)
    )
      return fail("Open the container holding this item");
    if (!space(p)) return fail("Free a pack slot");
    remove(p, item);
    delete item.stockUid;
    delete item.stockLocked;
    p.bag[firstFree(p)] = item;
    syncStorage(p);
  } else if (op === "issue") {
    if (!r) return fail("Choose a resident");
    const reason = issueReason(r, item);
    if (reason) return fail(reason);
    const slot = kitSlot(item, r),
      previous = r.kit[slot];
    if (previous && stockLocked(previous))
      return fail("Unlock current item first");
    remove(p, item);
    if (previous) store(p, previous);
    r.kit[slot] = item;
    r.kitLocks[slot] = true;
  }
  return true;
}

// Check both physical stock and equipped items. The checkpoint decoder already
// checks chest rolls with its global ID registry, so only register resident rolls.
export function validArmory(
  p: Player,
  validInstance?: (id: string, g: unknown, tool?: Condition) => boolean,
) {
  if (
    typeof p.autoIssue !== "boolean" ||
    !Number.isSafeInteger(p.armorySerial) ||
    p.armorySerial < 1 ||
    !Array.isArray(p.orders) ||
    p.orders.length > 20 ||
    !Array.isArray(p.armory) ||
    !Array.isArray(p.gearChest) ||
    !p.orders.every(
      (job) =>
        job &&
        isKitId(job.id) &&
        (job.prepared === undefined || (job.prepared === true && !!previousCosts[job.id])) &&
        Number.isSafeInteger(job.remaining) &&
        job.remaining > 0 &&
        job.remaining <= kitRecipes[job.id].ticks,
    )
  )
    return false;
  const seen = new Set<string>();
  for (const item of p.bag) if (item?.gear) seen.add(item.gear.uid);
  for (const g of Object.values(p.wornGear)) if (g) seen.add(g.uid);
  function valid(item: KitItem, r?: Resident, slot?: KitSlot) {
    if (!item || typeof item !== "object") return false;
    const key = stockItemKey(item);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    if (made(item) || !item.gear) {
      const n = Number(key.split("-")[2]);
      if (
        !Number.isSafeInteger(n) ||
        n < 1 ||
        n >= p.armorySerial ||
        key !== "k-" + p.id + "-" + n
      )
        return false;
    }
    if (made(item)) {
      if (
        !isKitId(item.id) ||
        !Number.isSafeInteger(item.hp) ||
        item.hp < 0 ||
        item.hp > kitRecipes[item.id].hp ||
        typeof item.locked !== "boolean" ||
        "gear" in item ||
        "amount" in item
      )
        return false;
    } else {
      if (
        !Object.hasOwn(catalog, item.id) ||
        item.amount !== 1 ||
        (item.stockLocked !== undefined &&
          typeof item.stockLocked !== "boolean")
      )
        return false;
      if (isTool(item.id)) {
        if (!validCondition(item.id, item.tool, !!item.gear)) return false;
      } else if (item.tool !== undefined) return false;
      if (
        item.gear &&
        (!validGear(item.gear) ||
          item.gear.id !== item.id ||
          (r && validInstance && !validInstance(item.id, item.gear, item.tool)))
      )
        return false;
    }
    if (!r) return true;
    if (qualification(r, item) || stockLocked(item)) return false;
    return slot === "backup"
      ? isWeapon(item.id) && !isBow(item.id)
      : kitSlot(item) === slot;
  }
  if (
    !p.armory.every((item) => valid(item) && made(item)) ||
    !p.gearChest.every((item) => valid(item) && !made(item))
  )
    return false;
  return p.residents.every(
    (r) =>
      r.kit &&
      r.kitLocks &&
      !Array.isArray(r.kit) &&
      !Array.isArray(r.kitLocks) &&
      (r.priorityTool === undefined ||
        ((!!r.priorities || !!r.companion) &&
          !!r.kitLocks.tool &&
          !!r.kit.tool &&
          (r.companion ? isWorkTool(r.priorityTool.id) : r.priorityTool.id === workerTool(r.job) || (r.job==="craft" && r.priorityTool.id==="axe")) &&
          valid(r.priorityTool, r, "tool"))) &&
      Object.entries(r.kitLocks).every(
        ([slot, locked]) =>
          kitSlots.includes(slot as KitSlot) && typeof locked === "boolean",
      ) &&
      Object.entries(r.kit).every(
        ([slot, item]) =>
          item &&
          kitSlots.includes(slot as KitSlot) &&
          valid(item, r, slot as KitSlot),
      ),
  );
}

// Pick from free stock only while packing in town. Never strip a pinned
// item or let town auto-issue reach into a travelling party.
export function outfitCompanion(p: Player, r: Resident, weaponsOnly = false) {
  if (r.controlled || !r.companion || r.escort?.zone !== p.name || (!weaponsOnly && p.zone!==p.name)) return;
  if (!weaponsOnly) returnPriorityTool(p,r);
  function choose(slot:"tool"|"weapon"|"backup", accept:(id:string)=>boolean) {
    const old=r.kit[slot];
    const loan=slot==="tool" && old && r.kitLocks.tool && !accept(old.id);
    if((r.kitLocks[slot]&&!loan) || (old && (stockLocked(old)|| (working(old)&&accept(old.id)))))return;
    if(!p.autoIssue)return;
    const next=stock(p).map(s=>s.item).filter(item=>accept(item.id)&&working(item)&&!stockLocked(item)&&!playerBow(item)&&!qualification(r,item))
      .sort((a,b)=>rating(b)-rating(a))[0];
    if(!next)return;
    remove(p,next);
    if(loan){r.priorityTool=next;return}
    if(old)store(p,old);
    r.kit[slot]=next;
  }
  const tools=weaponsOnly ? [] : fieldTools(r).filter(Boolean);
  // Prioritize mandatory tools over optional foraging boosts.
  for(const id of [...tools].sort((a,b)=>Number(["axe","pickaxe"].includes(b))-Number(["axe","pickaxe"].includes(a)))){
    choose("tool",key=>key===id);
    if(toolType(r)===id)break;
  }
  if(!r.fieldJobs?.includes("defend")) return;
  choose("weapon",id=>isWeapon(id)&&(!isBow(id)||p.arrows+r.quiver>0));
  if(r.kit.weapon&&isBow(r.kit.weapon.id)){
    if (working(r.kit.weapon)) {
      const take=Math.min(30-r.quiver,p.arrows);
      r.quiver+=take;p.arrows-=take;
    }
    choose("backup",id=>isWeapon(id)&&!isBow(id));
  }
}
