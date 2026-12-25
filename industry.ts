import { arrowCost,arrowParts,benchParts,bowCost,forgeParts,isForgePart,partNames } from "./workshop-parts.ts";
import { releaseUnattended, returnLoad, validLoad, type Load } from "./craft-supply.ts";
import { craftInterruption, holdLoom, loomHeld, releaseLoom } from "./active-craft.ts";
import { assemblyCost, assemblyTicks, flintAxe, validFlintAxe } from "./axe-model.ts";
import { maxUses, tickCraft, toolError } from "./tools.ts";
import { arrowReason, ownsBow } from "./tutorial.ts";
import { emit } from "./feedback.ts";
import { workingEnds,smithRecipes, type CraftedMaterial } from "./smith-patterns.ts";
import { basketCost } from "./weaving-data.ts";
import {
  forgeRecipes,
  type ForgeItem,
  isPart,knowsPart,
  partRecipes,
  partCost,
  stationReason,
} from "./gear.ts";
import { cartCost, wheelCost, carriedWheels, waitingWheels } from "./cart.ts";
import { awardTown } from "./town.ts";
import {
  activeTool,
  grantWorkerTool,
  readyAxe,
  wearKit,
  toolType,
  readyHammer,
} from "./armory.ts";
import { jobUnlocked, knowsRecipe } from "./unlocks.ts";
import { working } from "./activity.ts";
import { cuttingRate, plankYield } from "./woodworking.ts";
import { awardStation, stationStep } from "./station-xp.ts";
import { isWorks } from "./works.ts";
import { rates } from "./clock.ts";
import { atStation, outputSlots } from "./craft-site.ts";
import { stationAddress } from "./exchanges.ts";
import {
  addStack,
  available,
  isMaterial,
  maxStack,
  roomFor,
  spend,
  type Material,
  type Stack,
} from "./inventory.ts";
import { flintAssigned } from "./mining.ts";
import { completeQuest } from "./quest-rewards.ts";
import { workRate, type Resident } from "./residents.ts";
import { smithOutput, smithReason } from "./smith.ts";
import { containerRoom, containers, syncStorage } from "./storage.ts";
import {
  dist,
  note,
  type Command,
  type Player,
  type Site,
  type World,
} from "./world.ts";

export const fuelTicks = { wood: 600, charcoal: 2400 };
type Fuel = keyof typeof fuelTicks;
export type IndustryRecipe = {
  kind: string;
  name: string;
  id: Stack["id"];
  cost: Partial<Record<Material, number>>;
  ticks: number;
  level: number;
  amount: number;
  heat?: boolean;
  passive?: boolean;
  material?: CraftedMaterial;
  art?: string;
};
function forgePattern(id: ForgeItem, name: string): IndustryRecipe {
  return {
    kind: "forge",
    id,
    name,
    level: 1,
    ticks: 80,
    amount: 1,
    get cost() {
      return forgeRecipes[id];
    },
  };
}
export const industryRecipes: Record<string, IndustryRecipe> = {
  copper: {
    kind: "furnace",
    name: "Copper ingot",
    id: "copper",
    cost: { copperOre: 2 },
    ticks: 450,
    level: 1,
    amount: 1,
    heat: true,
    passive: true,
  },
  tin: {
    kind: "furnace",
    name: "Tin ingot",
    id: "tin",
    cost: { tinOre: 2 },
    ticks: 1200,
    level: 2,
    amount: 1,
    heat: true,
    passive: true,
  },
  bronze: {
    kind: "furnace",
    name: "Bronze ingot",
    id: "bronze",
    // Nine parts copper to one of tin, close to surviving early bronze.
    cost: { copper: 9, tin: 1 },
    ticks: 1800,
    level: 2,
    amount: 10,
    heat: true,
    passive: true,
  },
  // The charcoal in the charge turns the ore to iron. Wood or charcoal keeps it hot.
  ironBloom: {
    kind: "furnace",
    name: "Iron bloom",
    id: "ironBloom",
    cost: { ore: 2, charcoal: 1 },
    ticks: 1800,
    level: 3,
    amount: 1,
    heat: true,
    passive: true,
  },
  charcoal: {
    kind: "kiln",
    name: "Charcoal",
    id: "charcoal",
    cost: { wood: 4 },
    ticks: 1200,
    level: 1,
    amount: 2,
    passive: true,
  },
  fieldAxe: {
    kind: "bench",
    name: "Flint axe",
    id: "axe",
    cost: assemblyCost("plantCord"),
    ticks: assemblyTicks,
    level: 1,
    amount: 1,
  },
  plank: {
    kind: "bench",
    id: "plank",
    name: "Planks",
    ticks: 80,
    level: 1,
    amount: 2,
    cost: { wood: 4 },
  },
  fitting: {
    kind: "bench",
    id: "fitting",
    name: "Fitting",
    ticks: 80,
    level: 1,
    amount: 1,
    get cost() {
      return partRecipes.fitting;
    },
  },
  binding: {
    kind: "bench",
    id: "binding",
    name: "Binding",
    ticks: 80,
    level: 1,
    amount: 1,
    get cost() {
      return partRecipes.binding;
    },
  },
  spearhead: {
    kind: "bench",
    id: "spearhead",
    name: "Stone spearhead",
    ticks: 80,
    level: 1,
    amount: 1,
    get cost() {
      return partRecipes.spearhead;
    },
  },
  basket: {
    kind: "weaver",
    id: "basket",
    name: "Gathering basket",
    ticks: 80,
    level: 1,
    amount: 1,
    get cost() {
      return basketCost;
    },
  },
  wheel: {
    kind: "wagonshop",
    id: "wheel",
    name: "Wheel",
    ticks: 80,
    level: 1,
    amount: 1,
    get cost() {
      return wheelCost;
    },
  },
  handcart: {
    kind: "wagonshop",
    id: "handcart",
    name: "Handcart",
    ticks: 120,
    level: 1,
    amount: 1,
    get cost() {
      return cartCost;
    },
  },
  arrow: {
    kind: "bench",
    name: "Arrows",
    id: "arrow",
    amount: 10,
    ticks: 80,
    level: 1,
    cost: arrowCost,
  },
  bow: {
    kind: "bench",
    name: "Replacement bow",
    id: "bow",
    amount: 1,
    ticks: 80,
    level: 1,
    cost: bowCost,
  },
  beret: forgePattern("beret", "Beret"),
  mail: forgePattern("mail", "Mail"),
  gauntlets: forgePattern("gauntlets", "Gauntlets"),
  greaves: forgePattern("greaves", "Greaves"),
  sabatons: forgePattern("sabatons", "Sabatons"),
  ...Object.fromEntries(Object.entries(benchParts).map(([id,cost])=>[id,{id,kind:"bench",name:partNames[id as keyof typeof benchParts],cost,ticks:80,amount:1,level:1}])),
  ...Object.fromEntries(Object.entries(forgeParts).map(([id,cost])=>[id,{id,kind:"forge",name:partNames[id as keyof typeof forgeParts],cost,ticks:80,amount:1,level:1}])),
  ...workingEnds,
  ...smithRecipes,
};

export type IndustryOrder = {
  load?: Load;
  key: string;
  mode: "quantity" | "maintain" | "process";
  count: number;
  delegate: boolean;
  elapsed: number;
};
export type IndustryState = {
  queue: IndustryOrder[];
  heat: number;
  fuel: Fuel;
  autoFuel: boolean;
  reserve: number;
  paused: boolean;
  manual: boolean;
};
export function newIndustry(): IndustryState {
  return {
    queue: [],
    heat: 0,
    fuel: "wood",
    autoFuel: false,
    reserve: 0,
    paused: false,
    manual: false,
  };
}
export const queueLimit = 6;
// Iron points and bow plates were once bench orders. Drop those rows from old
// saves and hand back anything a resident had already fetched for them.
export function retireBenchForging(p: Player) {
  for (const b of [...p.buildings, ...(p.rubble ?? [])]) {
    const st = b.industry;
    if (b.kind !== "bench" || !st?.queue.some((o) => isForgePart(o.key)))
      continue;
    for (const o of st.queue) if (isForgePart(o.key)) returnLoad(p, o);
    st.queue = st.queue.filter((o) => !isForgePart(o.key));
    if (!st.queue.length) st.manual = false;
  }
}
// Bronze was once four ingots from three copper and one tin. A batch already in
// the fire holds that load, so hand it back and let it start again.
export function returnOldAlloy(p: Player) {
  // Saves from before the change have no mix recorded, or 3 while loading.
  if (p.alloyMix === 9) return;
  p.alloyMix = 9;
  for (const b of [...p.buildings, ...(p.rubble ?? [])]) {
    const o = b.industry?.queue[0];
    if (o?.key !== "bronze" || !o.elapsed) continue;
    p.storage.copper += 3;
    p.storage.tin += 1;
    o.elapsed = 0;
  }
}
export const manualOnly = (key: string) =>
  key === "bow" || key === "arrow" || industryRecipes[key]?.kind === "forge";
export const orderCost = (p: Player, key: string) =>
  key === "fitting" ? partCost(p, key) : industryRecipes[key].cost;
// A fitting changes price once the first gear is made, or while Ember is away.
// A save taken between that moment and the next tick may still hold the old one.
const loadLimit = (p: Player | undefined, key: string) =>
  key === "fitting"
    ? { ...partRecipes.fitting, ore: 1 }
    : p ? orderCost(p, key) : industryRecipes[key].cost;
const supportsQueue = (b: Site) =>
  isWorks(b.kind) || townWorkshop(b.kind) || b.kind === "forge";
function cartMade(p: Player) {
  return (
    p.cart.built ||
    p.handcart ||
    p.storage.handcart ||
    p.pending.handcart ||
    [...p.buildings,...(p.rubble??[])].some((b) => b.finished?.some((s) => s?.id === "handcart"))
  );
}

// Capacity describes how many more batches may be ordered. Inputs and output
// space are checked when work runs, never reserved while a row is waiting.
export function queueCapacity(
  p: Player,
  b: Site,
  key: string,
  delegate = false,
  index?: number,
) {
  const queue = b.industry?.queue ?? [];
  const last = queue.at(-1);
  const merge =
    index === undefined &&
    last?.mode === "quantity" &&
    last.key === key &&
    last.delegate === delegate;
  if (index === undefined && queue.length >= queueLimit && !merge) return 0;
  if (key === "wheel" || key === "handcart" || key === "bow") {
    if (key !== "bow" && cartMade(p)) return 0;
    let limit = key === "wheel" ? 2 - carriedWheels(p) - waitingWheels(p) : 1;
    if (key === "wheel" && p.cart.job === "wheel") limit -= p.cart.batches ?? 1;
    if (key === "handcart" && p.cart.job === "cart") return 0;
    if (key === "bow" && (p.craft?.id === "bow" || ownsBow(p))) return 0;
    for (const station of p.buildings)
      station.industry?.queue.forEach((o, i) => {
        if (o.key === key && !(station === b && i === index)) limit -= o.count;
      });
    return Math.max(0, limit);
  }
  return 99 - (merge ? last.count : 0);
}
export const townWorkshop = (kind: string) =>
  ["weaver", "bench", "wagonshop"].includes(kind);
export const generalCraft = (r: IndustryRecipe) =>
  townWorkshop(r.kind) || (r.kind==="haft" && r.level===1) || r.material === "stone" || r.material === "wildwood";
export const needsCraftHammer = (r: IndustryRecipe) =>
  r.kind === "haft" || r.kind === "wagonshop" || r.id === "spearhead";
export const usesHeat = (b: Site) =>
  b.kind === "furnace" ||
  (b.level >= 2 && (b.kind === "haft" || b.kind === "leatherworks"));
const integer = (n: number, min: number, max: number) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const entries = (recipe: IndustryRecipe) =>
  Object.entries(recipe.cost) as [Material, number][];
const isFuel = (s: string): s is Fuel => s === "wood" || s === "charcoal";
function matches(b: Site, key: string) {
  return (
    typeof key === "string" &&
    Object.hasOwn(industryRecipes, key) &&
    industryRecipes[key].kind === b.kind &&
    industryRecipes[key].level <= b.level
  );
}

// Ingots and blooms pile up in one tray slot, so nine copper for a bronze batch
// don't fill the furnace. Everything else keeps a slot each.
const trayStack = (r: IndustryRecipe) =>
  r.heat && isMaterial(r.id) ? maxStack(r.id) : r.amount;
function traySlot(slots: (Stack | null)[], r: IndustryRecipe) {
  const pile = r.heat && isMaterial(r.id)
    ? slots.findIndex((s) => s?.id === r.id && s.amount + r.amount <= trayStack(r))
    : -1;
  return pile >= 0 ? pile : slots.indexOf(null);
}
export function validIndustryOutput(b: Site, s: Stack) {
  if (b.kind === "bench" && s.id === "axe")
    return s.amount === 1 && !s.gear && s.tool?.hp === maxUses("axe") && s.tool.reinforced === false && s.tool.woven === undefined &&
      (s.tool.parts === undefined || (validFlintAxe(s.tool) && s.tool.parts.cord.id === "plantCord" &&
        s.tool.parts.head.hp === s.tool.parts.head.max && s.tool.parts.handle.hp === s.tool.parts.handle.max));
  return (
    isWorks(b.kind) &&
    Object.entries(industryRecipes).some(
      ([key, r]) =>
        matches(b, key) &&
        r.id === s.id &&
        s.amount > 0 &&
        s.amount <= trayStack(r) &&
        (r.material ? s.gear?.material === r.material : !s.gear && !s.tool),
    )
  );
}

export function validIndustry(b: Site, p?:Player) {
  const st = b.industry;
  if (st === undefined) return true;
  return (
    supportsQueue(b) &&
    !!st &&
    Array.isArray(st.queue) &&
    st.queue.length <= queueLimit &&
    isFuel(st.fuel) &&
    integer(st.reserve, 0, 999) &&
    integer(st.heat, 0, usesHeat(b) ? fuelTicks.charcoal : 0) &&
    typeof st.autoFuel === "boolean" &&
    (!st.autoFuel || usesHeat(b)) &&
    typeof st.paused === "boolean" &&
    typeof st.manual === "boolean" &&
    st.queue.every(
      (o, i) =>
        !!o &&
        matches(b, o.key) &&
        (o.load === undefined || (i===0 && generalCraft(industryRecipes[o.key]) &&
          !manualOnly(o.key) && validLoad(o, loadLimit(p,o.key)) &&
          (!p || p.founder?.id===o.load.worker || p.residents.some(r=>r.id===o.load!.worker)))) &&
        (!manualOnly(o.key) || (!o.delegate && o.mode === "quantity")) &&
        (!townWorkshop(b.kind) || o.delegate || o.mode === "quantity") &&
        typeof o.delegate === "boolean" &&
        integer(o.count, 1, 99) &&
        ["quantity", "maintain", "process"].includes(o.mode) &&
        Number.isFinite(o.elapsed) &&
        o.elapsed >= 0 &&
        // Prior bench axe orders used 80 ticks. Preserve their work on import.
        o.elapsed < (o.key === "fieldAxe" ? 80 : industryRecipes[o.key].ticks) &&
        (i === 0 || !o.elapsed || !industryRecipes[o.key].passive) &&
        (!industryRecipes[o.key].passive || Number.isInteger(o.elapsed)),
    )
  );
}

const materialNames: Partial<Record<Material, string>> = {
  ...partNames,
  pickHead: "pickaxe head",
  hammerHead: "hammer head",
  spearPoint: "spear point",
  treeResin: "tree resin",
  axeHead: "flint axe head",
  plantCord: "plant cord",
  copperOre: "copper ore",
  tinOre: "tin ore",
  ore: "ironstone",
  ironBloom: "iron bloom",
  copper: "copper ingots",
  tin: "tin ingots",
  bronze: "bronze ingots",
};
function ingredientReason(
  p: Player,
  b: Site,
  r: IndustryRecipe,
  delegate: boolean,
) {
  for (const [id, n] of entries(
    r.id === "fitting" ? { ...r, cost: partCost(p, "fitting") } : r,
  )) {
    const held = delegate ? p.storage[id] : available(p, id);
    if (held < n)
      return (
        "Need " +
        n +
        " " +
        (materialNames[id] ?? id) +
        (delegate ? " in town storage" : "")
      );
    if (id === "wood" && delegate && held - n < (b.industry?.reserve ?? 0))
      return "Wood held in reserve";
  }
  return "";
}
function outputReason(
  p: Player,
  b: Site,
  r: IndustryRecipe,
  delegate: boolean,
) {
  if (b.kind === "wagonshop") {
    if (cartMade(p)) return "Handcart already made";
    if (p.cart.job) return "Workshop occupied";
    if (r.id === "wheel" && carriedWheels(p) + waitingWheels(p) >= 2)
      return "Both wheels ready";
    if (r.id === "handcart") {
      if (!delegate && carriedWheels(p) === 2)
        return b.finished && !b.finished.includes(null)
          ? "Collect finished items first"
          : "";
      return b.finished?.filter((s) => s?.id === "wheel").length === 2
        ? ""
        : delegate
          ? "Leave two wheels in this tray"
          : "Collect two wheels or leave both in this tray";
    }
  }
  if (!delegate || b.kind === "wagonshop")
    return b.finished && traySlot(b.finished, r) < 0
      ? "Collect finished items first"
      : "";
  const kind = isMaterial(r.id) ? r.id : "gear";
  if (
    p.campaign &&
    containers(p).reduce(
      (sum, c) => sum + (c.capacity ? containerRoom(c, kind) : 0),
      0,
    ) < (r.id === "plank" ? plankYield(b) : r.amount)
  )
    return "Free town storage space";
  return "";
}

export function recipeReason(p: Player, b: Site, key: string) {
  if (
    !Object.hasOwn(industryRecipes, key) ||
    industryRecipes[key].kind !== b.kind
  )
    return "Choose a recipe for this station";
  const r = industryRecipes[key];
  if (key === "fieldAxe" && !p.crafted.axe)
    return "Make a flint axe by hand first";
  if(Object.hasOwn(arrowParts,key)&&!knowsRecipe(p,"arrow"))return "Rescue Moss first";
  if (key === "fitting" && !knowsPart(p, "fitting"))
    return "Upgrade the Hafting Bench or Leatherworker’s Frame to Tier 2";
  if (manualOnly(key) && !knowsRecipe(p, key)) return "Learn this recipe first";
  if (b.kind === "forge") return stationReason(p, "forge");
  if (b.kind === "bench" && !jobUnlocked(p, "plank"))
    return "Finish Reed’s patrol";
  if (b.kind === "weaver" && !p.workers) return "Welcome Fern";
  if (b.level < r.level) return "Upgrade this station to Tier " + r.level;
  return r.material ? smithReason(p, b, key) : "";
}

export function industryReason(
  p: Player,
  b: Site,
  key: string,
  delegate = false,
) {
  return (
    recipeReason(p, b, key) ||
    outputReason(p, b, industryRecipes[key], delegate) ||
    ingredientReason(p, b, industryRecipes[key], delegate)
  );
}

// A continuously maintained supply includes completed batches awaiting pickup.
// Gear counts only if its material matches, not just its equipment slot.
function stocked(p: Player, o: IndustryOrder) {
  const r = industryRecipes[o.key];
  const count = (slots: (Stack | null)[]) =>
    slots.reduce(
      (n, s) =>
        n + (s?.id === r.id && s.gear?.material === r.material ? s.amount : 0),
      0,
    );
  const town = isMaterial(r.id) ? p.storage[r.id] : count(p.gearChest);
  let total = town + (o.delegate ? 0 : count(p.bag));
  for (const b of p.buildings) {
    if ((!o.delegate || r.kind === "wagonshop") && b.finished)
      total += count(b.finished);
    const current = b.industry?.queue[0];
    if (
      current?.elapsed &&
      current.key === o.key &&
      (!o.delegate || current.delegate)
    )
      total += r.amount;
  }
  return total;
}
const satisfied = (p: Player, o: IndustryOrder) =>
  o.mode === "maintain" && !o.elapsed && stocked(p, o) >= o.count;
function blocked(p: Player, b: Site, o: IndustryOrder) {
  if (b.industry!.paused) return "Paused";
  if (satisfied(p, o)) return "Stock target met";
  if (
    o.delegate &&
    b.uid &&
    (p.craft?.station === b.uid || p.cart.station === b.uid)
  )
    return "Workshop occupied";
  const r = industryRecipes[o.key];
  return (
    recipeReason(p, b, o.key) ||
    outputReason(p, b, r, o.delegate) ||
    (!o.delegate && o.key === "plank" && !b.bronzeSaw
      ? toolError(p, "axe")
      : "") ||
    (!o.delegate && (o.key === "arrow" || o.key === "bow")
      ? arrowReason(p, o.key)
      : "") ||
    (r.passive && o.elapsed > 0 ? "" : ingredientReason(p, b, r, o.delegate))
  );
}
function fuelReason(
  p: Player,
  st: IndustryState,
  fuel: Fuel,
  delegate: boolean,
) {
  const n = delegate ? p.storage[fuel] : available(p, fuel);
  if (!n) return "Need " + fuel + (delegate ? " in town storage" : "");
  if (fuel === "wood" && n <= st.reserve) return "Wood held in reserve";
  return "";
}
function consume(p: Player, cost: IndustryRecipe["cost"], delegate: boolean) {
  if (!delegate) return spend(p, cost);
  const items = Object.entries(cost) as [Material, number][];
  if (items.some(([k, n]) => p.storage[k] < n)) return false;
  for (const [k, n] of items) p.storage[k] -= n;
  return true;
}
function refuel(p: Player, st: IndustryState, fuel: Fuel, delegate: boolean) {
  if (
    st.heat ||
    fuelReason(p, st, fuel, delegate) ||
    !consume(p, { [fuel]: 1 }, delegate)
  )
    return false;
  st.heat = fuelTicks[fuel];
  return true;
}
function needsFuel(st: IndustryState, r: IndustryRecipe) {
  return !!r.heat && !st.heat;
}
function fuelBlock(p: Player, st: IndustryState, delegate: boolean) {
  if (!st.autoFuel) return "Add fuel or enable automatic fueling";
  return fuelReason(p, st, st.fuel, delegate);
}

export function industryWork(p: Player, b: Site) {
  const st = b.industry,
    o = st?.queue[0];
  if (!st || !o?.delegate) return "No delegated order";
  if (generalCraft(industryRecipes[o.key])) return "Assigned to crafting";
  if (!flintAssigned(p)) return "Assign Flint";
  const reason = blocked(p, b, o);
  if (reason) return reason;
  const r = industryRecipes[o.key];
  if (needsFuel(st, r)) return fuelBlock(p, st, true);
  return r.passive && o.elapsed > 0 ? "Batch in progress" : "";
}

export function industrySite(p: Player, r?: Resident) {
  if (!flintAssigned(p, r)) return;
  // A cooling half-load comes before a new batch, even across the clearing.
  function priority(b: Site) {
    const st = b.industry!,
      o = st.queue[0];
    if (o.elapsed && needsFuel(st, industryRecipes[o.key])) return 0;
    if (o.elapsed) return 1;
    return industryRecipes[o.key].passive ? 2 : 3;
  }
  return p.buildings
    .filter((b) => b.industry?.queue[0]?.delegate && !industryWork(p, b))
    .sort(
      (a, b) => priority(a) - priority(b) || dist(a, r ?? p) - dist(b, r ?? p),
    )[0];
}

export function industryStatus(p: Player, b: Site) {
  const st = b.industry,
    o = st?.queue[0];
  if (!st || !o) return b.finished?.some(Boolean) ? "Ready to collect" : "Idle";
  if (st.paused) return "Paused";
  if(o.load) {
    const worker=p.residents.find(a=>a.id===o.load?.worker) ?? (p.founder?.id===o.load.worker ? p.founder : undefined);
    if(worker)return worker.name+" · "+worker.status;
  }
  const reason = blocked(p, b, o);
  if (reason) return reason;
  const r = industryRecipes[o.key];
  if (b.kind==="weaver" && !o.delegate && !st.manual) return "Hold to weave";
  if (r.passive && o.elapsed && !needsFuel(st, r))
    return b.kind === "kiln" ? "Making charcoal" : "Smelting";
  if (o.delegate && generalCraft(r)) {
    const workers = p.residents.filter(
      (a) =>
        !a.escort &&
        !a.specialty &&
        (a.job === "craft" || a.priorities?.includes("craft")),
    );
    if (!workers.length) return "Assign Crafting in Town";
    if (
      r.id === "plank" &&
      !b.bronzeSaw &&
      !workers.some((a) => readyAxe(p, a))
    )
      return "Worker needs a working axe";
    if (needsCraftHammer(r) && !workers.some((a) => readyHammer(p, a)))
      return "Worker needs a working hammer";
    return "Assigned to crafting";
  }
  if (o.delegate) return industryWork(p, b) || "Assigned to Flint";
  if (needsFuel(st, r)) return fuelBlock(p, st, false) || "Ready to refuel";
  if (!st.manual) return "Resume work";
  if (!atStation(p, b)) return "Return to this station";
  if (p.craft || p.cart.job) return "Finish or cancel the current craft";
  return p.target ? "Stand still to resume" : "Working";
}

// A passive batch is loaded on its first hot tick. This lets a player leave
// town without consuming anything from a distant pack, even after a reload.
export function recoverIndustry(p: Player, b: Site, atSite = false) {
  const o = b.industry?.queue[0];
  if (o) returnLoad(p,o);
  if (!o?.elapsed) return;
  const r = industryRecipes[o.key];
  if (!r.passive) return;
  for (const [id, n] of entries(r)) {
    const pack = atSite && !o.delegate ? Math.min(n, roomFor(p, id)) : 0;
    if (pack) addStack(p, id, pack);
    p.storage[id] += n - pack;
  }
  o.elapsed = 0;
}

function finish(w: World, p: Player, b: Site, o: IndustryOrder) {
  const st = b.industry!,
    r = industryRecipes[o.key];
  const output: Stack = r.material
    ? smithOutput(p, b, o.key)
    : { id: r.id, amount: r.id === "plank" ? plankYield(b) : r.amount };
  if (b.kind === "wagonshop") {
    // Wheels and carts cannot enter town bins. Consume only wheels in this tray.
    const slots = (b.finished ??= Array(outputSlots).fill(null));
    if (r.id === "handcart") {
      if (!o.delegate && carriedWheels(p) === 2) {
        p.cart.wheels = 0;
        p.wheel = 0;
      }
      for (let i = 0; i < slots.length; i++)
        if (slots[i]?.id === "wheel") slots[i] = null;
      completeQuest(w, p, "handcart");
    }
    slots[slots.indexOf(null)] = output;
    if (!o.delegate)
      emit(w, {
        type: "craft",
        item: r.id === "wheel" ? "wheel" : "cart",
        station: b.uid,
        player: p.id,
        zone: p.zone,
        x: p.x,
        y: p.y,
        final: true,
      });
    if (r.id === "wheel" && carriedWheels(p) + waitingWheels(p) === 2)
      completeQuest(w, p, "wheel");
  } else if (o.delegate) {
    // Commissioned and deposited gear share the resident issue pool.
    if (isMaterial(output.id)) p.storage[output.id] += output.amount;
    else if (o.key === "fieldAxe") grantWorkerTool(p, "axe", flintAxe("plantCord"));
    else p.gearChest.push(output);
    syncStorage(p);
  } else {
    const slots = (b.finished ??= Array(outputSlots).fill(null));
    if (o.key === "fieldAxe")
      output.tool = flintAxe("plantCord");
    const i = traySlot(slots, r);
    if (slots[i]) output.amount += slots[i]!.amount;
    slots[i] = output;
  }
  awardStation(b, r.ticks);
  if (r.id === "plank") {
    awardTown(p, "plank");
    completeQuest(w, p, "firstPlanks");
  }
  if (b.kind === "weaver") {
    completeQuest(w, p, "basketCraft");
    awardTown(p, "kit");
  }
  if (r.material) {
    if (
      !o.delegate &&
      output.gear &&
      (!("firstGear" in p.questHistory) ||
        (r.material === "copper" && !("copperGear" in p.questHistory)) ||
        (r.material === "bronze" && !("bronzeGear" in p.questHistory)))
    )
      b.lessonGear = output.gear.uid;
    completeQuest(w, p, "firstGear");
    if (r.material === "copper") completeQuest(w, p, "copperGear");
    if (r.material === "bronze") completeQuest(w, p, "bronzeGear");
  } else {
    if (r.id === "copper") completeQuest(w, p, "firstCopper");
    if (r.id === "tin") completeQuest(w, p, "firstTin");
    if (r.id === "bronze") completeQuest(w, p, "firstBronze");
    if (r.id === "charcoal") completeQuest(w, p, "firstCoal");
  }
  if (!o.delegate) note(w, p, r.name + " · Ready to collect");
  o.elapsed = 0;
  // A handcart is unique. Stop an unlimited wheel run at the actual
  // two-wheel capacity so the assembly order behind it can start.
  if (
    b.kind === "wagonshop" &&
    (r.id === "handcart" ||
      (o.mode !== "maintain" && carriedWheels(p) + waitingWheels(p) >= 2))
  ) {
    st.queue.shift();
  } else if (o.mode === "quantity") {
    o.count--;
    if (!o.count) st.queue.shift();
  } else if (o.mode === "process") {
    if (ingredientReason(p, b, r, o.delegate)) st.queue.shift();
  } else if (st.queue.length > 1) {
    st.queue.push(st.queue.shift()!);
  }
  if (!st.queue.length) st.manual = false;
}

// A workshop takes at most one resident contribution per tick, even if
// another worker arrives as the previous one finishes a batch.
const staffed = new WeakMap<Site, number>();
export function residentOrder(p: Player, b: Site, t: number) {
  const o = b.industry?.queue[0];
  if (!o || staffed.get(b)===t || b.industry!.paused || manualOnly(o.key) || satisfied(p,o))return;
  const recipe=industryRecipes[o.key];
  if (!generalCraft(recipe) || recipeReason(p,b,o.key) || outputReason(p,b,recipe,o.delegate))return;
  if (b.uid && (p.craft?.station===b.uid || p.cart.station===b.uid))return;
  if (recipe.id==="handcart" && b.finished?.filter(s=>s?.id==="wheel").length!==2)return;
  if (!o.delegate && b.industry!.manual && atStation(p,b) && !p.craft && !p.cart.job &&
    !craftInterruption(p,t) && (b.kind==="weaver" ? loomHeld(p,b) : !blocked(p,b,o)))return;
  return recipe;
}
export function residentCraft(w: World, p: Player, b: Site, r: Resident) {
  const recipe = residentOrder(p, b, w.t);
  if (
    !recipe ||
    !p.buildings.includes(b) ||
    (!p.residents.includes(r) && p.founder!==r) ||
    !jobUnlocked(p, "craft") ||
    r.specialty ||
    r.job !== "craft" ||
    r.escort ||
    r.wounded ||
    dist(b, r) > 80 ||
    (needsCraftHammer(recipe) && toolType(r) !== "hammer")
  )
    return false;
  const splitter: Resident | undefined =
    recipe.id === "plank" && !b.bronzeSaw ? { ...r, job: "plank" } : undefined;
  if (splitter && toolType(splitter) !== "axe") return false;
  const axe = splitter && activeTool(splitter);
  const rate = axe && "amount" in axe ? cuttingRate(axe.gear?.material, axe.tool) : 1;
  const order = b.industry!.queue[0];
  if(!order.load || order.load.worker!==r.id ||
    Object.entries(orderCost(p,order.key)).some(([id,amount])=>(order.load!.items[id as Material]??0)<amount))return false;
  staffed.set(b, w.t);
  working(
    r,
    w.t,
    recipe.id === "basket" ||
      recipe.id === "binding" ||
      recipe.kind === "leatherworks"
      ? "Sewing"
      : "Crafting",
  );
  order.elapsed+=stationStep(b,order.elapsed,workRate(splitter ?? r)*rate);
  if(order.elapsed>=recipe.ticks){
    delete order.load;
    finish(w,p,b,order);
  }
  if (!order.elapsed && splitter) wearKit(splitter, "tool");
  if (!order.elapsed && needsCraftHammer(recipe)) wearKit(r, "tool");
  return true;
}

// Passive loads tick in tickIndustry only. A worker visiting an unlit furnace
// once can light it, load it and leave without accelerating time by a tick.
const tendedAt = new WeakMap<IndustryOrder, number>();
export function workIndustry(w: World, p: Player, b: Site, r: Resident) {
  if (
    !p.buildings.includes(b) ||
    !flintAssigned(p, r) ||
    dist(b, r) > 80 ||
    industryWork(p, b)
  )
    return false;
  const st = b.industry!,
    o = st.queue[0],
    recipe = industryRecipes[o.key];
  if (needsFuel(st, recipe) && !refuel(p, st, st.fuel, true)) return false;
  if (recipe.passive) tendedAt.set(o, w.t);
  else {
    working(
      r,
      w.t,
      recipe.kind === "leatherworks" && recipe.level === 1
        ? "Sewing"
        : "Crafting",
    );
    advance(w, p, b, o, workRate(r));
  }
  return true;
}
function advance(w: World, p: Player, b: Site, o: IndustryOrder, by: number) {
  const r = industryRecipes[o.key];
  if (r.passive && !o.elapsed && !consume(p, r.cost, o.delegate)) return;
  if (by > 0 && !o.delegate && !r.passive)
    working(
      p,
      w.t,
      r.kind === "leatherworks" && r.level === 1 ? "Sewing" : "Crafting",
    );
  by = stationStep(b, o.elapsed, by);
  if (o.elapsed + by < r.ticks) o.elapsed += by;
  else if (r.passive || consume(p, orderCost(p, o.key), o.delegate))
    finish(w, p, b, o);
}
function manualReady(w: World, p: Player, b: Site, online: boolean) {
  return (
    online &&
    b.industry!.manual &&
    (b.kind !== "weaver" || loomHeld(p,b)) &&
    atStation(p, b) &&
    !p.craft &&
    !p.cart.job &&
    !craftInterruption(p, w.t)
  );
}
function runStation(w: World, p: Player, b: Site, online: boolean) {
  const st = b.industry!;
  if (online && st.queue[0]) releaseUnattended(p,st.queue[0],w.t,orderCost(p,st.queue[0].key));
  if (b.kind==="weaver" && st.manual && (!loomHeld(p,b)||!online||!atStation(p,b)||st.paused||!st.queue.length)) {
    if(loomHeld(p,b))releaseLoom(p);
    st.manual=false;
  }
  if (st.paused || !st.queue.length || staffed.get(b)===w.t || st.queue[0].load) return;
  // A target met by another station should never starve later finite orders.
  if (satisfied(p, st.queue[0])) {
    const next = st.queue.findIndex((o) => !satisfied(p, o));
    if (next < 0) return;
    st.queue.push(...st.queue.splice(0, next));
  }
  const o = st.queue[0],
    r = industryRecipes[o.key];
  const manual =
    !o.delegate &&
    manualReady(w, p, b, online);
  const attended = manual || (o.delegate && tendedAt.get(o) === w.t);
  if (!attended && !(r.passive && o.elapsed)) return;
  if (blocked(p, b, o)) return;
  if (
    needsFuel(st, r) &&
    !(manual && st.autoFuel && refuel(p, st, st.fuel, false))
  )
    return;
  if (r.passive) advance(w, p, b, o, 1);
  else if (
    manual &&
    // Bench axes are physical tray stock. A hand craft instead creates a
    // personal tool and imposes ownership limits that do not apply to stock.
    o.key !== "fieldAxe" &&
    (b.kind === "bench" || b.kind === "weaver" || b.kind === "forge")
  ) {
    // Share the exact tool, skill, station XP, rolled gear and output checks
    // of single-item crafts. Only the order persists between simulation ticks.
    const job: NonNullable<Player["craft"]> = {
      id: o.key as NonNullable<Player["craft"]>["id"],
      station: b.uid,
      elapsed: o.elapsed,
      paused: "",
      resumeAt: w.t,
    };
    p.craft = job;
    tickCraft(w, p, o);
    if (!p.craft) {
      o.elapsed = 0;
      if (--o.count === 0) st.queue.shift();
      if (!st.queue.length) st.manual = false;
    } else {
      o.elapsed = job.elapsed;
      p.craft = null;
    }
  } else if (manual) {
    const pace = rates(p).work;
    advance(w, p, b, o, Math.floor(w.t * pace) - Math.floor((w.t - 1) * pace));
  }
}

export function tickIndustry(w: World, p: Player, online = true) {
  for (const b of p.buildings) {
    const st = b.industry;
    if (!st) continue;
    runStation(w, p, b, online);
    // A lit fire cools even when a full output rack, a pause or an empty
    // queue stops production. No new fuel is requested in those states.
    if (st.heat > 0) st.heat--;
  }
}

const commands = new Set([
  "industryWeave",
  "industryTake",
  "industryQueue",
  "industryMaintain",
  "industryProcess",
  "industryCancel",
  "industryMove",
  "industryAdjust",
  "industryPause",
  "industryWork",
  "industryDelegate",
  "industryReserve",
  "industryFuel",
  "industryAuto",
]);
function activate(p: Player, b: Site) {
  for (const site of p.buildings)
    if (site.industry) site.industry.manual = site === b;
}
export function industryCommand(w: World, p: Player, c: Command) {
  const { op, key = "", x = 0, i, y } = c;
  if (!commands.has(op)) return false;
  const fail = (reason: string) => {
    note(w, p, reason);
    return true;
  };
  const b = p.buildings.find((a) => stationAddress(p, a) === y);
  if (!b || !supportsQueue(b) || !atStation(p, b))
    return fail("Visit this station first");
  if (
    !integer(
      x,
      0,
      op === "industryMove" ? queueLimit - 1 : op === "industryAdjust" ? 99 : 1,
    ) ||
    typeof key !== "string"
  )
    return fail("Check the order");
  if (op === "industryTake" && townWorkshop(b.kind)) {
    const o = b.industry?.queue[0];
    if (!o || o.key !== key || p.craft || p.cart.job || o.mode !== "quantity")
      return fail("Finish the current craft first");
    const elapsed = Math.floor(o.elapsed);
    if (key === "handcart" || key === "wheel") {
      if (key === "handcart" && carriedWheels(p) !== 2)
        return fail("Collect both wheels first");
      p.cart.job = key === "wheel" ? "wheel" : "cart";
      p.cart.remaining = industryRecipes[key].ticks - elapsed;
      p.cart.station = b.uid;
      p.cart.batches = key === "wheel" ? Math.min(2, o.count) : undefined;
      p.cart.manualPause = undefined;
      p.cart.paused = "";
    } else if (
      key === "plank" ||
      isPart(key) ||
      key === "basket"
    ) {
      p.craft = {
        id: key,
        elapsed,
        station: b.uid,
        batches: o.count,
        paused: "",
        resumeAt: w.t,
      };
    } else return fail("Unknown job");
    returnLoad(p,o);
    b.industry!.queue.shift();
    return true;
  }
  const st = b.industry ?? newIndustry();
  switch (op) {
    case "industryWeave": {
      if (b.kind!=="weaver" || key!=="basket" || st.paused || p.craft || p.cart.job) return true;
      if (!st.queue.length) industryCommand(w,p,{op:"industryQueue",key,i:1,y});
      const loom=b.industry,first=loom?.queue[0];
      if (!loom || !first || first.key!==key || first.mode!=="quantity")return true;
      returnLoad(p,first);
      if (industryReason(p,b,key))return true;
      first.delegate=false;
      activate(p,b);
      holdLoom(p,loom);
      return true;
    }
    case "industryQueue":
    case "industryMaintain":
    case "industryProcess": {
      const reason = recipeReason(p, b, key);
      if (reason) return fail(reason);
      if (b.kind === "wagonshop" && op !== "industryQueue")
        return fail("Order up to two wheels and one handcart");
      if (manualOnly(key) && (x || op !== "industryQueue"))
        return fail("Make this recipe by hand");
      if (townWorkshop(b.kind) && !x && op !== "industryQueue")
        return fail("Assign this order to a resident");
      const count = i ?? 1;
      if (!integer(count, 1, 99)) return fail("Choose 1 to 99");
      const mode =
        op === "industryQueue"
          ? "quantity"
          : op === "industryMaintain"
            ? "maintain"
            : "process";
      const last = st.queue.at(-1);
      const merge =
        mode === "quantity" &&
        last?.mode === mode &&
        last.key === key &&
        last.delegate === !!x;
      if (!merge && st.queue.length >= queueLimit)
        return fail("Station queue full");
      if (mode === "quantity" && count > queueCapacity(p, b, key, !!x))
        return fail("Order exceeds the remaining capacity");
      if (x && industryRecipes[key].heat) st.autoFuel = true;
      if (merge) last.count += count;
      else st.queue.push({ key, mode, count, elapsed: 0, delegate: !!x });
      b.industry = st;
      if (!x && b.kind!=="weaver") activate(p, b);
      break;
    }
    case "industryAdjust":
    case "industryMove":
    case "industryDelegate":
    case "industryCancel": {
      if (
        i === undefined ||
        !integer(i, 0, queueLimit - 1) ||
        st.queue[i]?.key !== key
      )
        return fail("Check the selected order");
      const o = st.queue[i];
      if (op === "industryAdjust") {
        if (
          o.mode === "process" ||
          x < 1 ||
          x > queueCapacity(p, b, key, o.delegate, i)
        )
          return fail("Check the remaining quantity");
        o.count = x;
      } else if (op === "industryMove") {
        if (x >= st.queue.length) return fail("Check the queue position");
        const head = st.queue[0];
        if ((!i || !x) && head.elapsed && industryRecipes[head.key].passive)
          return fail("Finish or cancel the loaded batch first");
        if(!i||!x)returnLoad(p,head);
        st.queue.splice(x, 0, st.queue.splice(i, 1)[0]);
      } else if (op === "industryCancel") {
        if (!i) recoverIndustry(p, b, true);
        st.queue.splice(i, 1);
        if (!st.queue.length) {
          st.paused = false;
          st.manual = false;
        }
      } else {
        if (x && manualOnly(key)) return fail("Make this recipe by hand");
        if (!x && townWorkshop(b.kind) && o.mode !== "quantity")
          return fail("Keep this order assigned to a resident");
        if (o.elapsed && industryRecipes[key].passive && !!x !== o.delegate)
          return fail("Finish or cancel this loaded batch first");
        returnLoad(p,o);
        o.delegate = !!x;
        if (x && industryRecipes[o.key].heat) st.autoFuel = true;
        if (!x && b.kind!=="weaver") activate(p, b);
      }
      break;
    }
    case "industryPause":
      st.paused = !!x;
      if(st.paused && st.queue[0])returnLoad(p,st.queue[0]);
      break;
    case "industryWork":
      if (b.kind==="weaver")return true;
      if (x) {
        b.industry = st;
        activate(p, b);
        st.paused = false;
      } else st.manual = false;
      break;
    case "industryReserve":
      if (i === undefined || !integer(i, 0, 999))
        return fail("Choose a wood reserve from 0 to 999");
      st.reserve = i;
      break;
    case "industryFuel":
    case "industryAuto":
      if (!usesHeat(b) || !isFuel(key))
        return fail("Choose wood or charcoal at a heated station");
      if (op === "industryAuto") st.autoFuel = !!x;
      else {
        if (st.heat) return fail("The fire is already lit");
        const reason = fuelReason(p, st, key, false);
        if (reason) return fail(reason);
        if (!refuel(p, st, key, false)) return fail("Check fuel");
      }
      st.fuel = key;
      break;
  }
  b.industry = st;
  return true;
}

// Explicitly transfer one personal batch. Walking away merely interrupts
// personal work. Retain the older command for interrupted legacy jobs.
export function handoffWork(w: World, p: Player) {
  const wheel = p.cart.job === "wheel";
  const job = p.craft;
  const uid = wheel ? p.cart.station : job?.station;
  const key = wheel ? "wheel" : job?.id;
  const b = p.buildings.find(site => site.uid === uid);
  if (!uid || !b || !key || !atStation(p,b) || !townWorkshop(b.kind) ||
      !matches(b,key) || manualOnly(key) || recipeReason(p,b,key))
    return note(w,p,"Return to the workstation to hand off this craft");
  const line = b.industry ?? newIndustry();
  if (line.queue.length >= queueLimit || line.queue[0]?.elapsed || line.queue[0]?.load)
    return note(w,p,"Finish the current order or free a queue slot");
  const recipe = industryRecipes[key];
  line.queue.unshift({
    key, mode: "quantity", delegate: true,
    count: (wheel ? p.cart.batches : job?.batches) ?? 1,
    elapsed: wheel ? recipe.ticks - p.cart.remaining : job!.elapsed,
  });
  b.industry = line;
  if (wheel)
    Object.assign(p.cart, {
      job: "", station: undefined, remaining: 0, paused: "",
      batches: undefined, manualPause: undefined,
    });
  else p.craft = null;
  note(w, p, recipe.name + " · Left for Crafting · Uses town storage");
}
