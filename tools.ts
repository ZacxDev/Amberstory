import { recordCraft } from "./rival-activity.ts";
import { nearResident } from "./exchanges.ts";
import {
  type ComponentKey,
  type Cord,
  type Recovered,
  freshPiece,
  weakest,
  assemblyCost,
  assemblyTicks,
  assembleTool,
  recovered,
  setRecovered,
  toolHeads,
  toolNames,
  isHead,
  isCord,
  isComponent,
  componentRecipes,
  validFlintAxe,
  wearCondition,
} from "./axe-model.ts";
import {
  axeCost,
  axeRepairCost,
  axeStage,
  axeTicks,
  wovenAxeCost,
} from "./axe-craft.ts";
import { isCampCraft, campReason, finishCampCraft, campRecipes, type CampCraft } from "./camp-cooking.ts";
import { stationSite } from "./stations.ts";
import { working } from "./activity.ts";
import { craftInterruption, componentHeld, holdComponent, requiresHold } from "./active-craft.ts";
import { awardStation, stationStep } from "./station-xp.ts";
import {
  cuttingRate,
  finishPlanks,
  plankReason,
  woodworkingBench,
} from "./woodworking.ts";
import { outputSite } from "./craft-site.ts";
import { isMineOre } from "./mining.ts";
import { rates } from "./clock.ts";
import { knowsRecipe } from "./unlocks.ts";
import { weaveReason, finishBasket } from "./weaving.ts";
import { arrowReason, finishArrows } from "./tutorial.ts";
import {
  equipReason,
  bonuses,
  randomLoot,
  finishForge,
  forgeReason,
  forgeItems,
  isPart,
  partReason,
  finishPart,
  type Part,
  type ForgeItem,
} from "./gear.ts";
import { completeQuest } from "./quest-rewards.ts";
import { catalog, isTool, type Condition, type Tool } from "./equipment.ts";
import {
  available,
  addStack,
  roomFor,
  maxStack,
  capacity,
  load,
  spend,
  space,
  firstFree,
  type Material,
} from "./inventory.ts";
import {
  note,
  dist,
  interactionReach,
  type World,
  type Player,
} from "./world.ts";
import { emit } from "./feedback.ts";
import type { Cost } from "./construction.ts";

export const toolSpecs = {
  axe: {
    hp: 100,
    cost: assemblyCost("plantCord"),
    use: "Chop trees and split planks",
  },
  pickaxe: {
    hp: 100,
    cost: assemblyCost("plantCord", undefined, "pickaxe"),
    use: "Mine rock and ore",
  },
  hammer: {
    hp: 150,
    cost: assemblyCost("plantCord", undefined, "hammer"),
    use: "Build at worksites",
  },
  spear: {
    hp: 80,
    cost: assemblyCost("plantCord", undefined, "spear"),
    use: "Hunt boars",
  },
} as const;
export const craftTicks = 80;
export const craftBeat = 16;
type Craft = {
  manualPause?: boolean;
  cord?: Cord;
  batches?: number;
  station?: number;
  id:
    | CampCraft
    | "plank"
    | ComponentKey
    | Tool
    | ForgeItem
    | Part
    | "arrow"
    | "bow"
    | "basket";
  elapsed: number;
  paused: string;
  resumeAt: number;
};
export function craftDuration(job: Pick<Craft, "id" | "cord">) {
  if (isCampCraft(job.id)) return campRecipes[job.id].ticks;
  return isComponent(job.id)
    ? componentRecipes[job.id].ticks
    : job.cord
      ? assemblyTicks
      : job.id === "axe"
        ? axeTicks
        : craftTicks;
}
export function validCraft(job: Craft | null, tick: number) {
  if (job === null) return true;
  if (!job || typeof job.id !== "string") return false;
  const { id, elapsed, paused, resumeAt } = job;
  return (
    (job.manualPause === undefined || typeof job.manualPause === "boolean") &&
    (job.cord === undefined || (isTool(id) && isCord(job.cord))) &&
    (!(isComponent(id) || isTool(id)) || job.station === undefined) &&
    (job.batches === undefined ||
      (Number.isInteger(job.batches) &&
        job.batches >= 1 &&
        job.batches <= 99 &&
        !isTool(id) &&
        id !== "bow")) &&
    ((isCampCraft(id) && job.station === undefined && job.batches === undefined) ||
      isTool(id) ||
      isComponent(id) ||
      isPart(id) ||
      forgeItems.some((item) => item === id) ||
      id === "arrow" ||
      id === "bow" ||
      (id === "plank" && job.station !== undefined) ||
      id === "basket") &&
    (job.station === undefined ||
      (Number.isSafeInteger(job.station) && job.station > 0)) &&
    (id === "plank"
      ? Number.isFinite(elapsed)
      : Number.isSafeInteger(elapsed)) &&
    elapsed >= 0 &&
    elapsed < craftDuration(job) &&
    typeof paused === "string" &&
    Number.isSafeInteger(resumeAt) &&
    resumeAt >= 0 &&
    resumeAt <= tick + 6
  );
}
export const toolState = (bot = false) => ({
  recoveredTools: undefined as Partial<Record<Tool, Recovered>> | undefined,
  recoveredAxe: undefined as Recovered | undefined,
  craft: null as Craft | null,
  toolCondition: {} as Partial<Record<Tool, Condition>>,
  crafted: { axe: bot, pickaxe: bot, hammer: bot, spear: bot },
});
export const handYield = (kind: string): Material | undefined =>
  kind === "branch"
    ? "wood"
    : kind === "flintStone"
      ? "flintStone"
      : kind === "pebble"
        ? "stone"
        : kind === "grass"
          ? "fiber"
          : kind === "reed" || kind === "fern"
            ? kind
            : undefined;
export const requiredTool = (kind: string): Tool | undefined =>
  kind === "tree"
    ? "axe"
    : kind === "rock" || kind === "ore" || isMineOre(kind)
      ? "pickaxe"
      : undefined;
// What ends up in the pack, by hand or with a tool.
export const nodeYield = (kind: string): Material =>
  handYield(kind) ??
  (kind === "tree"
    ? "wood"
    : kind === "rock"
      ? "stone"
      : kind === "ore" || kind === "copperOre" || kind === "tinOre"
        ? kind
        : "food");
export const workerTool = (job: string, p?: Player): Tool | undefined =>
  job === "wood" || (job === "plank" && !(p && woodworkingBench(p)?.bronzeSaw))
    ? "axe"
    : job === "stone"
      ? "pickaxe"
      : job === "build" || job === "repair" || (job === "craft" && !p)
        ? "hammer"
        : undefined;
// One basic swing is ten construction points. A reinforced tool gains
// one effective level and forge upgrades also strengthen found hammers.
export function hammerFactor(
  gear?: Pick<import("./gear.ts").Gear, "level" | "upgrade">,
  condition?: Condition,
) {
  const level =
    (gear?.level ?? 1) + (gear?.upgrade ?? 0) + Number(!!condition?.reinforced);
  return 1 + (Math.min(18, level - 1) * 2) / 9;
}
export const maxUses = (tool: Tool, state?: Condition) =>
  state?.parts
    ? weakest(state.parts, "max")
    : (toolSpecs[tool].hp + (tool === "axe" && state?.woven ? 25 : 0)) *
      (state?.reinforced ? 2 : 1);
export function validCondition(id: Tool, state?: Condition, generated = false) {
  return (
    !!state &&
    typeof state.reinforced === "boolean" &&
    (state.service === undefined || (!!state.service && !!state.parts &&
      Number.isSafeInteger(state.service.elapsed) && state.service.elapsed >= 0 &&
      state.service.elapsed < serviceTicks &&
      (state.service.key === "wood" || state.service.key === toolHeads[id] || isCord(state.service.key)))) &&
    (state.parts === undefined || (!generated && validFlintAxe(state, id))) &&
    (state.woven === undefined ||
      (state.woven === true && id === "axe" && !generated)) &&
    Number.isSafeInteger(state.hp) &&
    state.hp >= 0 &&
    state.hp <= maxUses(id, state)
  );
}
export const repairCost: Cost = { stone: 1, fiber: 1 };
export const upgradeCost: Cost = { plank: 2, stone: 3, fiber: 1 };

export function availableToolIndex(p: Player, id: Tool) {
  return p.bag.findIndex(
    (s) => s?.id === id && (!s.gear || !equipReason(p, s.gear)),
  );
}
export function toolError(p: Player, id: Tool) {
  const name = (p.wornGear[id]?.name ?? toolNames[id]).toLowerCase();
  if (p.equipped[id] !== id)
    return (
      "Press I to " +
      (availableToolIndex(p, id) >= 0 ? "equip" : "craft") +
      " a " +
      name
    );
  if (!p.toolCondition[id]?.hp) {
    if (p.wornGear[id])
      return Object.hasOwn(p.questHistory, "patrol")
        ? "Worn out · Select the item in Character for service"
        : "Worn out · Press I to equip or craft a spare";
    return "Worn out · Press I to repair your " + name;
  }
  return "";
}
export function wearTool(w: World, p: Player, id: Tool) {
  const state = p.toolCondition[id];
  if (!state) return;
  const { preserve } = bonuses(p);
  if (preserve && randomLoot(p) * 100 < preserve) return;
  wearCondition(state);
  if (!state.hp) {
    p.harvest = -1;
    note(
      w,
      p,
      p.wornGear[id]
        ? toolError(p, id)
        : (state.parts ? toolNames[id] : catalog[id].name) +
            " worn out · Repair in Character",
    );
  } else if (state.hp === maxUses(id, state) / 5)
    note(
      w,
      p,
      (state.parts ? toolNames[id] : catalog[id].name) + " · 20% durability",
    );
}
export type ToolOp =
  "bindAxe" | "oreRepair" | "craftTool" | "repairTool" | "upgradeTool";
export function recipe(op: ToolOp, id: Tool): Cost {
  if (op === "bindAxe") return wovenAxeCost;
  if (op === "repairTool" && id === "axe") return axeRepairCost;
  if (op === "oreRepair") return { ore: 1 };
  return op === "craftTool"
    ? toolSpecs[id].cost
    : op === "repairTool"
      ? repairCost
      : upgradeCost;
}
export function toolLock(p: Player, op: ToolOp, id: Tool, index = -1) {
  if (op === "craftTool" && p.craft)
    return "Finish or cancel the current craft";
  return recipeLock(p, op, id, index);
}
function recipeLock(p: Player, op: ToolOp, id: Tool, index = -1) {
  if (op === "bindAxe" && id !== "axe") return "Select a basic axe";
  if (op === "oreRepair" && !knowsRecipe(p, "oreRepair"))
    return "Recruit Ember first";
  if (op !== "craftTool") {
    const station = index === -2 ? stationSite(p) : undefined;
    if (index === -2 && station?.kind !== "bench")
      return "Visit the Trestle Bench";
    const packed = index === -2 ? station?.workItem : p.bag[index];
    if (
      index < -2 ||
      !Number.isInteger(index) ||
      (index === -1 ? p.equipped[id] !== id : packed?.id !== id)
    )
      return "Select the tool again";
    const state = index === -1 ? p.toolCondition[id] : packed?.tool;
    if (!state) return "Select the tool again";
    if (index === -1 ? p.wornGear[id] : packed?.gear)
      return op === "upgradeTool"
        ? "Upgrade this find at Ember’s forge"
        : "Select this find at its workstation";
    if (state.parts && op !== "upgradeTool")
      return "Replace the worn component";
    if (op === "upgradeTool") {
      if (state.reinforced) return "Already reinforced";
      if (
        p.zone !== p.name ||
        !p.buildings.some(
          (b) => b.kind === "bench" && dist(p, b) < interactionReach,
        )
      )
        return "Stand beside your workbench";
    } else if (
      op === "repairTool" &&
      id === "axe" &&
      state.woven &&
      state.hp >= maxUses(id, { ...state, woven: undefined })
    ) {
      return "A plain cord would not improve durability";
    } else if (
      state.hp === maxUses(id, state) &&
      (op !== "bindAxe" || state.woven)
    )
      return "Already at full durability";
  }
  const cost =
    op === "craftTool" ? assemblyCost("plantCord", p, id) : recipe(op, id);
  for (const [k, n] of Object.entries(cost))
    if (available(p, k as Material) < n) return "Gather the missing materials";
  if (op === "craftTool" && !space(p) && !freesSlot(p, cost))
    return "Free a pack slot";
  return "";
}
// Storage is spent first, then pack stacks from the last slot backwards.
export function freesSlot(p: Player, cost: Cost) {
  const cap = capacity(p);
  if (load(p) > cap) return false;
  return p.bag.some((s, i) => {
    if (i >= cap || !s || !(s.id in cost)) return false;
    const k = s.id as Material;
    const fromBag = Math.min(
      p[k],
      Math.max(0, (cost[k] ?? 0) - (available(p, k) - p[k])),
    );
    return fromBag >= s.amount && p.bag.slice(i + 1).every((t) => t?.id !== k);
  });
}
export function craftTool(
  w: World,
  p: Player,
  op: ToolOp,
  key: string,
  index = -1,
) {
  if (!isTool(key) || !p.customized) return;
  if (op === "upgradeTool" && index !== -2)
    return note(w, p, "Place the tool in the work slot first");
  const lock = toolLock(p, op, key, index);
  if (lock) return note(w, p, lock);
  if (op === "craftTool") {
    p.craft = {
      id: key,
      elapsed: 0,
      paused: "",
      resumeAt: w.t,
      cord: "plantCord",
    };
    holdComponent(p, true);
    return;
  }
  if (!spend(p, recipe(op, key))) return;
  const s =
    index === -2
      ? stationSite(p)!.workItem!.tool!
      : index >= 0
        ? p.bag[index]!.tool!
        : p.toolCondition[key]!;
  if (op === "upgradeTool") {
    s.reinforced = true;
    if (s.parts) s.parts.handle = freshPiece("wood", true);
    awardStation(stationSite(p));
  }
  if (op === "bindAxe") s.woven = true;
  if (op === "repairTool" && key === "axe") delete s.woven;
  s.hp = s.parts ? weakest(s.parts) : maxUses(key, s);
  if (key === "axe" && (op === "repairTool" || op === "bindAxe"))
    return note(
      w,
      p,
      s.woven
        ? "Axe repaired · New head and woven binding"
        : "Axe repaired · New head and hand-twisted cord",
    );
  note(
    w,
    p,
    (s.parts ? toolNames[key] + " handle" : catalog[key].name) +
      (op === "upgradeTool" ? " reinforced" : " repaired"),
  );
}

// Only old in-progress saves can have a hand tool job without a binding.
function jobCost(p: Player, tool: Tool, job: Craft): Cost {
  if (job.cord) return assemblyCost(job.cord, p, tool);
  if (tool === "axe") return axeCost;
  return {
    wood: tool === "spear" ? 2 : 1,
    stone: tool === "pickaxe" ? 2 : 1,
    fiber: 1,
  };
}
// Check before walking or striking so even the last movement tick is busy.
export function tickCraft(w: World, p: Player, order?: object) {
  const job = p.craft;
  if (!job) return;
  const key = job.id;
  job.paused =
    (!order && requiresHold(job) && !componentHeld(job) && "Hold to continue") ||
    craftInterruption(p, w.t, order ?? job) ||
    (isCampCraft(key)
      ? campReason(p, key)
      : key === "plank"
      ? plankReason(p)
      : isComponent(key)
        ? componentReason(p, key)
        : isTool(key)
          ? materialLock(p, jobCost(p, key, job))
          : key === "arrow" || key === "bow"
            ? arrowReason(p, key)
            : key === "basket"
              ? weaveReason(p)
              : isPart(key)
                ? partReason(p, key)
                : forgeReason(p, key));
  if (job.paused) return;

  const pace = rates(p).work;
  if (pace < 1 && Math.floor(w.t * pace) === Math.floor((w.t - 1) * pace))
    return;
  const station = isTool(key) ? undefined : outputSite(p, key);
  const work =
    key === "plank" && !station?.bronzeSaw
      ? cuttingRate(p.wornGear.axe?.material, p.toolCondition.axe)
      : 1;
  const step = stationStep(
    station,
    job.elapsed,
    work + Number(pace > 1 && w.t % 20 === 0),
  );
  const twisting =
    key === "plantCord" ||
    key === "sinewCord" ||
    (key === "axe" && !job.cord && axeStage(job.elapsed).id === "cord");
  working(
    p,
    w.t,
    key === "plank" && !station?.bronzeSaw
      ? "Chopping"
      : twisting || key === "basket" || key === "binding"
        ? "Sewing"
        : "Crafting",
  );
  const duration = craftDuration(job);
  const before = job.elapsed;
  job.elapsed = Math.min(duration, before + step);
  const final = job.elapsed === duration;
  if (final && !isTool(key)) {
    if (isCampCraft(key)) finishCampCraft(w,p,key);
    else if (isComponent(key)) {
      const recipe = componentRecipes[key];
      spend(p, recipe.cost);
      addStack(p, key, 1);
      p.craft = null;
      if ((job.batches ?? 1) === 1) note(w, p, recipe.name + " crafted");
    } else if (key === "plank") finishPlanks(w, p);
    else if (key === "arrow" || key === "bow") finishArrows(w, p, key);
    else if (key === "basket") finishBasket(w, p);
    else if (isPart(key)) finishPart(w, p, key);
    else finishForge(w, p, key);
    if (!p.craft) {
      recordCraft(p);
      if (station) awardStation(station, craftTicks);
      if (job.batches && job.batches > 1) {
        // Continue only the quantity explicitly requested.
        job.batches--;
        job.elapsed = 0;
        p.craft = job;
      }
    }
  } else if (final && isTool(key)) {
    // Revalidated this tick. A paused job never owns materials or a slot.
    spend(p, jobCost(p, key, job));
    p.bag[firstFree(p)] = {
      id: key,
      amount: 1,
      tool: job.cord
        ? assembleTool(key, job.cord, p)
        : { hp: maxUses(key), reinforced: false },
    };
    if (job.cord) setRecovered(p, key);
    recordCraft(p);
    p.crafted[key] = true;
    completeQuest(w, p, `craft_${key}`);
    p.craft = null;
    note(
      w,
      p,
      (job.cord ? toolNames[key] : catalog[key].name) +
        " crafted · Press I to equip",
    );
  }
  if (
    final ||
    Math.floor((before + 8) / craftBeat) <
      Math.floor((before + step + 8) / craftBeat)
  )
    emit(w, {
      type: "craft",
      item: key,
      station: job.station,
      ...(twisting || key === "basket" ? { weaving: true } : {}),
      player: p.id,
      zone: p.zone,
      x: p.x,
      y: p.y,
      final,
    });
}

function materialLock(p: Player, cost: Cost, output?: ComponentKey) {
  if (cost.treeResin && !available(p,"treeResin")) return "Gather resin from a standing pine";
  for (const [k, amount] of Object.entries(cost))
    if (available(p, k as Material) < amount)
      return "Gather the missing materials";
  return (output ? roomFor(p, output) : space(p)) || freesSlot(p, cost)
    ? ""
    : "Free a pack slot";
}
function componentReason(p: Player, key: ComponentKey) {
  return materialLock(p, componentRecipes[key].cost, key);
}
function busy(p: Player) {
  return p.craft || p.cart.job ? "Finish or cancel the current craft" : "";
}
export function componentLock(p: Player, key: ComponentKey) {
  return busy(p) || componentReason(p, key);
}
export function assemblyLock(p: Player, cord: Cord, tool: Tool = "axe") {
  return busy(p) || materialLock(p, assemblyCost(cord, p, tool));
}

export const serviceTicks = 40;

export function residentServiceTool(p: Player, i: number, tool: Tool, slot: string) {
  const r = p.residents.find((r) => r.id === i);
  if (!r || r.controlled) return;
  const item = slot === "priority" ? r.priorityTool
    : slot === "personal" ? r.body?.gear[tool]
    : slot === "tool" || slot === "weapon" || slot === "backup" ? r.kit[slot]
    : undefined;
  if (item && "amount" in item && !item.gear && item.id === tool) return item.tool;
}

function selectedAxe(p: Player, i: number, tool: Tool, slot?: string) {
  if (slot !== undefined) return residentServiceTool(p, i, tool, slot);
  if (i === -1)
    return p.equipped[tool] === tool && !p.wornGear[tool]
      ? p.toolCondition[tool]
      : undefined;
  if (i === -2 && stationSite(p)?.kind !== "bench") return;
  const stack = i === -2 ? stationSite(p)?.workItem : p.bag[i];
  if (stack?.id === tool && !stack.gear) return stack.tool;
}
export function axeServiceLock(
  p: Player,
  key: string,
  index = -1,
  tool: Tool = "axe",
  slot?: string,
) {
  const state = selectedAxe(p, index, tool, slot);
  if (slot !== undefined) {
    if (key === "disassemble") return "Take the tool first";
    const r = p.residents.find((r) => r.id === index);
    if (!r || !nearResident(p, r)) return "Move closer to replace a component";
  }
  if (!state?.parts) return "Select the assembled tool";
  const { head, handle, cord } = state.parts;
  if (key === "disassemble") {
    if (index === -2) return "Take the tool first";
    if (p.craft?.cord && p.craft.id === tool)
      return "Finish or cancel assembly first";
    if (recovered(p, tool)) return "Use the recovered parts first";
    // A fresh part needs a slot only if there is no compatible partial stack.
    const needsSlot = (id: "wood" | typeof head.id) =>
      roomFor(p, id) === space(p) * maxStack(id);
    const slots =
      Number(head.hp === head.max && needsSlot(head.id)) +
      Number(
        !state.reinforced && handle.hp === handle.max && needsSlot("wood"),
      );
    if (load(p) + slots - Number(index >= 0) > capacity(p))
      return "Free pack space for the parts";
    return "";
  }
  if (key !== "wood" && key !== head.id && !isCord(key))
    return "Choose a matching component";
  const old = key === "wood" ? handle : isHead(key) ? head : cord;
  if (old.id === key && old.hp === old.max) return "Already at full durability";
  if (old.hp && !isCord(key)) {
    const piece = isHead(key) ? "head" : "handle";
    if (recovered(p, tool)?.[piece]) return "Use the recovered " + piece + " first";
    if (p.craft?.cord && p.craft.id === tool) return "Finish or cancel assembly first";
  }
  return available(p, key) ? "" : "Missing replacement";
}
export function axeCommand(
  w: World,
  p: Player,
  op: string,
  key: string,
  i: number,
  tool: Tool = "axe",
  slot?: string,
) {
  if (!p.customized) return;
  if (op === "makeComponent" && isComponent(key)) {
    const reason = componentLock(p, key);
    if (reason) return note(w, p, reason);
    if (i !== -1 && (i < 1 || i > 99)) return;
    p.craft = {
      id: key,
      elapsed: 0,
      paused: "",
      resumeAt: w.t,
      batches: Math.max(1, i),
    };
    holdComponent(p, true);
  } else if (op === "assembleAxe" && isCord(key)) {
    const reason = assemblyLock(p, key, tool);
    if (reason) return note(w, p, reason);
    p.craft = { id: tool, cord: key, elapsed: 0, paused: "", resumeAt: w.t };
    holdComponent(p, true);
  } else if (op === "axeService") {
    stopService(p);
    const reason = axeServiceLock(p, key, i, tool, slot);
    if (reason) return note(w, p, reason);
    const state = selectedAxe(p, i, tool, slot)!;
    const parts = state.parts!;
    if (key === "disassemble") {
      if (i === -1) {
        delete p.equipped[tool];
        delete p.toolCondition[tool];
        if (p.meleeSlot === tool) p.meleeSlot = "spear";
      } else p.bag[i] = null;
      const salvaged: Recovered = {};
      if (parts.head.hp === parts.head.max) addStack(p, parts.head.id, 1);
      else if (parts.head.hp) salvaged.head = parts.head;
      if (!state.reinforced && parts.handle.hp === parts.handle.max)
        addStack(p, "wood", 1);
      else if (parts.handle.hp) salvaged.handle = parts.handle;
      if (salvaged.head || salvaged.handle) setRecovered(p, tool, salvaged);
      return note(w, p, toolNames[tool] + " dismantled · Cord consumed");
    }
    if (state.service?.key !== key) state.service = { key, elapsed: 0 };
    serviceHolds.set(p, { state, tool, i, slot });
  }
}

// Progress follows the physical item. The button press and slot reference
// belong to this session only, so reloading never starts work on its own.
const serviceHolds = new WeakMap<Player, { state: Condition; tool: Tool; i: number; slot?: string }>();
export function stopService(p: Player) {
  serviceHolds.delete(p);
}
export function tickService(w: World, p: Player) {
  const held = serviceHolds.get(p);
  if (!held) return;
  const { state, tool, i, slot } = held;
  const job = state.service;
  const parts = state.parts;
  if (!parts || !job || selectedAxe(p, i, tool, slot) !== state ||
      p.dead || p.offline || p.sleepUntil || p.target || p.harvest >= 0)
    return stopService(p);
  const { key } = job;
  const reason = axeServiceLock(p, key, i, tool, slot);
  if (reason) {
    stopService(p);
    return note(w, p, reason);
  }
  if (craftInterruption(p, w.t)) return;
  working(p, w.t, "Crafting");
  p.cool = w.t + 1;
  if (job.elapsed + 1 < serviceTicks) {
    job.elapsed++;
    return;
  }
  stopService(p);
  if (key !== "wood" && key !== parts.head.id && !isCord(key)) return;
  if (!spend(p, { [key]: 1 })) return;
  if (key === "wood") {
    if (parts.handle.hp) setRecovered(p, tool, { ...recovered(p, tool), handle: parts.handle });
    parts.handle = freshPiece(key);
    state.reinforced = false;
  } else if (isHead(key)) {
    if (parts.head.hp) setRecovered(p, tool, { ...recovered(p, tool), head: parts.head });
    parts.head = freshPiece(key);
  } else parts.cord = freshPiece(key, false, tool);
  delete state.service;
  state.hp = weakest(parts);
  note(w, p, toolNames[tool] + " component replaced");
}
