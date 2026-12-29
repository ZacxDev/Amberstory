import {arrowCost,arrowKeys,arrowParts,partNames} from "./workshop-parts.ts";
import { bowCost, partStation } from "./workshop-parts.ts";
import { axeGuideGoal, type AxeSlot } from "./axe-guide.ts";
import { assemblyCost, cords,toolNames } from "./axe-model.ts";
import {Compass} from "lucide";
import {icon} from "./icons";
import { knowsRecipe } from "./unlocks.ts";
import { awaitingPickup, craftSite } from "./craft-site.ts";
import { needed, price, supplied, unlock, type Cost } from "./construction.ts";
import { looseDirection, objective, plankGuidance } from "./journal.ts";
import type { Goal } from "./field-book.ts";
import { materialName, materials, available, atHome, type Material } from "./inventory.ts";
import { isTool, catalog } from "./equipment.ts";
import { toolError } from "./tools.ts";
import { basketCost } from "./weaving-data.ts";
import {
  forgeItems,
  forgeRecipes,
  partRecipes,
  partCost,
  isPart,
} from "./gear.ts";
import {workingEnds} from "./smith-patterns.ts";
import { industryRecipes } from "./industry.ts";
import { works, isWorks, type WorksKind } from "./works.ts";
import { nextExit } from "./geography.ts";
import type { Player, World } from "./world.ts";
export type RecipeTarget = {
  repair?:import("./maintenance").RepairTarget;
  assemblyTool?:import("./equipment.ts").Tool;
  axeSlot?: AxeSlot;
  name: string;
  cost: Cost;
  action: string;
  station?: "bench" | "forge" | "weaver" | "jeweler" | WorksKind;
  worksite?: number;
  inspect?: string;
};
export function recipeTarget(
  key: string,
  p?: Player,
): RecipeTarget | undefined {
  if (Object.hasOwn(industryRecipes, key)) {
    const { name, cost, kind } = industryRecipes[key];
    if (key === "fieldAxe")
      return { name, cost, station: "bench", action: "industryQueue:" + key };
    if (isWorks(kind))
      return { name, cost, station: kind, action: "industryQueue:" + key };
  }
  if (isTool(key)) {
    const cord = p && cords.find(k => available(p,k));
    return { name:toolNames[key], cost:assemblyCost(cord??"plantCord",p,key),action:"craftTool:"+key,assemblyTool:key };
  }
  if (key === "basket")
    return {
      name: "Gathering basket",
      cost: basketCost,
      action: "craftBasket",
      station: "weaver",
    };
  if (key === "arrow")
    return {
      name: "Arrows",
      cost: arrowCost,
      station:"bench",
      action: "craftArrows",
    };
  if (key === "bow")
    return {
      name: "Replacement bow",
      cost: bowCost,
      action: "replaceBow",
    };
  if (key === "plank")
    return {
      name: "Planks",
      cost: { wood: 4 },
      action: "saw",
      station: "bench",
    };
  if (isPart(key))
    return {
      name: key === "spearhead" ? "Stone spearhead" : materialName(key),
      cost: p ? partCost(p, key) : partRecipes[key],
      action: "craftPart:" + key,
      station: partStation(key),
    };
  const id = forgeItems.find((k) => k === key);
  if (id)
    return {
      name: catalog[id].name,
      cost: forgeRecipes[id],
      action: "craftGear:" + id,
      station: "forge",
    };
}
export function guideButton(key: string) {
  return (
    '<button class="guide-recipe" data-op="guideRecipe:' +
    key +
    '" aria-label="Guide me · ' +
    recipeTarget(key)?.name +
    '">' + icon(Compass) + '</button>'
  );
}
// Iron goes from ironstone to a bloom in the Bloomery, then to a bar at the forge.
// Counts town storage from anywhere, so a trip never asks for what is at home.
type IronStep = {
  hint?: "forge" | "furnace" | "kiln" | `work-${number}`;
  tip: string;
  gather: Material[];
  plan?: "furnace" | "kiln";
};
export function ironGuidance(p: Player, bar = true): IronStep {
  const have = (k: Material) => p[k] + p.storage[k];
  const go = (hint: IronStep["hint"], tip: string): IronStep => ({ hint, tip, gather: [] });
  const build = (plan: "furnace" | "kiln", tip: string): IronStep => ({ tip, gather: [], plan });
  if (bar && awaitingPickup(p, "ironBar")) return go("forge", "Collect the iron bar at Ember’s forge.");
  if (bar && have("ironBloom")) return go("forge", "Hammer an iron bloom into a bar at Ember’s forge.");
  if (awaitingPickup(p, "ironBloom")) return go("furnace", "Collect the bloom from the Bloomery.");
  const hearths = p.buildings.filter((b) => b.kind === "furnace");
  const batch = hearths.map((b) => b.industry).find((st) => st?.queue[0]?.key === "ironBloom" && st.queue[0].elapsed);
  if (batch)
    return go("furnace", batch.paused ? "Resume work at the Bloomery." : "Keep the Bloomery lit until the bloom is ready.");
  const tier = Math.max(0, ...hearths.map((b) => b.level));
  const site = p.projects.find((j) => (j.kind === "furnace" && tier < 3) || (j.kind === "kiln" && tier >= 3));
  if (site)
    return go(`work-${site.uid!}`, supplied(site) ? "Hammer the site or assign a builder." : "Deliver supplies to the marked site.");
  if (!tier) return build("furnace", "Build a smelting furnace. It becomes a Bloomery at Tier 3.");
  if (tier < 2)
    return go("furnace", "Smelt 2 copper, then use the upgrade arrow to raise the furnace to Tier 2 for bronze.");
  if (tier < 3) {
    if (have("bronze") >= 3)
      return go("furnace", "Use the upgrade arrow to raise the furnace to a Bloomery with 3 bronze.");
    return go("furnace", awaitingPickup(p, "bronze")
      ? "Collect the bronze from the furnace."
      : "Cast bronze from 9 copper and 1 tin. The Bloomery needs 3 ingots.");
  }
  if (have("ore") < 2)
    return {
      tip: toolError(p, "pickaxe") ? "Equip a working pickaxe to mine ironstone." : "Mine the rusty ironstone in Whisperwood.",
      gather: ["ore"],
    };
  if (!have("charcoal")) {
    if (awaitingPickup(p, "charcoal")) return go("kiln", "Collect the charcoal from the kiln.");
    if (!p.buildings.some((b) => b.kind === "kiln"))
      return build("kiln", "Build a charcoal kiln. The Bloomery needs one charcoal for each bloom.");
    return go("kiln", "Burn wood into charcoal at the kiln. The Bloomery needs one for each bloom.");
  }
  return go("furnace", "Smelt 2 ironstone and 1 charcoal into a bloom at the Bloomery.");
}
const arrowPartOrder = arrowKeys.filter((k): k is keyof typeof arrowParts => Object.hasOwn(arrowParts, k));

// The guide follows the same unlocks and physical trays as the bench. It
// never claims a recipe, grants a quest, or starts a job on the player's behalf.
export function arrowBench(p: Player) {
  const finished = awaitingPickup(p, "arrow");
  if (finished) return finished;
  const job = p.craft;
  if (job && (job.id === "arrow" || Object.hasOwn(arrowParts, job.id)))
    return craftSite(p, job.id, job.station);
  const part = arrowPartOrder.find(k => !available(p, k));
  return (part && awaitingPickup(p, part)) || craftSite(p, "arrow");
}

function arrowStep(p: Player, w?: World): (Partial<Goal> & Pick<Goal, "tip">) | undefined {
  const known = knowsRecipe(p, "arrow");
  const home = p.zone === p.name;
  const back = () => ({
    hint: nextExit(p.zone, "town", w) as Goal["hint"],
    tip: "Follow the marked trail home to the Trestle Bench.",
    action: "home",
  });
  if (!known && !Object.hasOwn(p.questHistory, "patrol")) {
    const next = objective(p, w?.t ?? 0, w?.drops, w, "settlement");
    return { ...next, title: "Arrows ×10 · " + next.title, action: "questlog" };
  }
  if (!p.buildings.some(b => b.kind === "bench")) {
    if (!home) return { ...back(), tip: "Return home to build a Trestle Bench." };
    const project = p.projects.find(j => j.kind === "bench");
    if (project) {
      const gather = materials.filter(k => needed(project, k) > available(p, k));
      return { action: "build", hint: `work-${project.uid}`, gather,
        tip: supplied(project)
          ? "Finish the Trestle Bench with a hammer or assign a builder."
          : "Deliver wood and stone to the Trestle Bench plan." };
    }
    const locked = unlock(p, "bench");
    if (locked) return { action: "build", plan: unlock(p, "tent") ? "rack" : "tent",
      tip: (unlock(p, "tent") || locked) + " before building the Trestle Bench." };
    const cost = price("bench");
    return { action: "build", plan: "bench",
      gather: materials.filter(k => (cost[k] ?? 0) > available(p, k)),
      tip: `Place a Trestle Bench plan. Deliver ${cost.wood} wood and ${cost.stone} stone.` };
  }
  if (!known) {
    const fighting = p.rescue.phase === "fighting";
    return { action: "map", hint: p.zone === "Outskirts" ? "rescue" : nextExit(p.zone, "Outskirts", w) as Goal["hint"],
      tip: fighting ? "Defeat both waves near Moss. Leaving resets the fight."
        : "Rescue Moss in the northwest Maplewilds to learn the arrow recipe." };
  }
  if (!home) return back();
  if (awaitingPickup(p, "arrow"))
    return { hint: "bench", tip: "Collect the finished arrows from the Trestle Bench tray." };
  const job = p.craft;
  if (job && (job.id === "arrow" || Object.hasOwn(arrowParts, job.id)))
    return { hint: "bench", tip: job.paused || "Stay at the Trestle Bench until the batch is ready." };
  for (const part of arrowPartOrder) {
    if (available(p, part)) continue;
    const name = partNames[part].toLowerCase();
    if (awaitingPickup(p, part))
      return { hint: "bench", tip: "Collect " + name + " from the Trestle Bench tray." };
    if (part === "arrowPoint" && !available(p, "flake") && available(p, "flintStone"))
      return { hint: "inventory", picture: "flake", tool: "axe",
        tip: "Hold Knap to make one flint flake. Use it for points at the Trestle Bench." };
    const sub = recipeGoal(p, recipeTarget(part, p)!, w);
    return { hint: sub.hint, gather: sub.gather,
      tip: sub.hint === "bench" ? "Make " + name + " at the Trestle Bench."
        : part === "arrowShaft" ? "Gather one wood for arrow shafts." : sub.tip };
  }
  if (available(p, "fiber") && available(p, "treeResin"))
    return { hint: "bench", tip: "Assemble ten arrows at the Trestle Bench." };
  if (available(p, "treeResin"))
    return { gather: ["fiber"], tip: "Gather one fiber from grass to bind the arrows." };
  // Use the regular material guide for pine resin and the required axe.
}

export function recipeGoal(p: Player, target: RecipeTarget, w?: import("./world.ts").World): Goal {
  if (target.axeSlot) return axeGuideGoal(p, target, w);
  const { name, cost, station } = target;
  const tool = target.action.split(":")[1];
  const steps = materials
    .filter((k) => cost[k])
    .map((k) => ({
      label: k,
      current: Math.min(available(p, k), cost[k]!),
      total: cost[k]!,
    }));
  if (target.action === "craftArrows") {
    const next = arrowStep(p, w);
    if (next) return {
      title: "Arrows ×10", picture: "kit-arrows", action: "guideRecipe", steps,
      detail: next.tip, gather: [], hint: undefined,
      plan: undefined, tool: undefined, reward: undefined, ...next,
    };
  }
  const missing = steps.filter((s) => s.current < s.total).map((s) => s.label);
  const gather: Material[] = missing.filter((k) =>
    ["wood", "stone", "fiber", "reed", "fern", "ore", "food", "hide"].includes(
      k,
    ),
  );
  let hint: Goal["hint"],
    tip =
      "Follow the gold markers. Click each resource or loose drop to collect it.";
  const outside = p.zone.includes("/");
  const alloy = missing.includes("bronze");
  const needsTin = missing.includes("tin") || (alloy && !available(p, "tin"));
  const needsCopper =
    missing.includes("copper") ||
    (alloy && available(p, "copper") < 9) ||
    (missing.includes("fitting") &&
      !!partCost(p, "fitting").copper &&
      !available(p, "copper"));
  const metal = needsTin ? "tin" : needsCopper ? "copper" : undefined;
  let seekingOre = false;
  let component: Material | undefined;
  if (target.action === "saw") {
    ({ hint, tip } = plankGuidance(p));
    if (hint) gather.length = 0;
  } else if (!missing.length) {
    hint = station ?? "inventory";
    tip = target.inspect
      ? !station && /^(repairTool|oreRepair)/.test(target.action) ? "Select the worn tool in Craft." : "Visit the matching workstation to service this item."
      : station && isWorks(station)
        ? "Visit the " +
          (works[station][(industryRecipes[tool]?.level ?? 1) - 1] ??
            works[station][0]) +
          " to make " +
          name +
          "."
        : station === "bench"
          ? "Visit the Trestle Bench."
          : station === "forge"
            ? "Visit Ember’s forge."
            : station === "weaver"
              ? "Visit the weaving station."
              : "Open Craft to make " + name + ".";
  } else if (missing.some(k=>workingEnds[k]) && station==="haft") {
    const k=missing.find(k=>workingEnds[k])!;
    const head=workingEnds[k]!;
    if(awaitingPickup(p,k)){
      hint="haft";tip="Collect the "+head.name+" from the tray.";
    }else{
      const sub=recipeGoal(p,recipeTarget(k,p)!,w);
      hint=sub.hint;gather.push(...sub.gather);
      tip=hint==="haft"?"Shape the "+head.name+" at the Hafting Bench, then collect it.":sub.tip;
      seekingOre=hint==="Willowfen" || sub.gather.some(k=>k==="tinOre"||k==="copperOre");
    }
  } else if(missing.includes("flightFeather")){
    tip=p.tutorial.featherPending?"Collect Moss’s gift from Character.":"Collect feathers from a hunted bird. Moss also gives a feather with the bow.";
    hint=p.tutorial.featherPending?"inventory":undefined;
  } else if(missing.includes("flake")){
    if(available(p,"flintStone")){hint="inventory";tip="Knap a flint flake in Character → Craft.";}
    else {gather.push("flintStone");tip="Find a flint nodule on river gravel.";}
  } else if (missing.includes("treeResin") && !missing.includes("spearhead") && !missing.includes("spearPoint")) {
    if (toolError(p,"axe")) {hint = "inventory";tip="Equip a working axe to gather tree resin.";}
    else {gather.push("treeResin");tip="Inspect amber beads on a pine, then loosen and collect the resin.";}
  } else if (missing.includes("pickHead") || missing.includes("hammerHead")) {
    const required=missing.includes("pickHead") ? 2 : 1;
    if(available(p,"stone") < required) gather.push("stone");
    else hint="inventory";
    tip="Shape "+required+" stone into a head in Craft.";
    if(missing.includes("plantCord") && available(p,"fiber")<2)gather.push("fiber");
  } else if (missing.includes("axeHead") || missing.includes("spearPoint")) {
    if (!available(p,"flake") && !available(p,"flintStone")) {
      gather.push("flintStone");
      tip = "Pick up a flint nodule. Knap a flake, then shape a head in Craft.";
    } else {
      hint = "inventory";
      tip = available(p,"flake") ? "Shape the flake into the selected head in Craft." : "Knap the flint into a flake in Craft.";
    }
  } else if (missing.includes("plantCord")) {
    if (available(p,"fiber") < 2) gather.push("fiber");
    else hint = "inventory";
    tip = "Twist two plant fibers into a cord in Craft.";
  } else if (missing.includes("sinewCord")) {
    hint = available(p,"driedSinew") ? "inventory" : available(p,"rawSinew") ? "rack" : "hunt";
    tip = "Harvest a boar, dry its sinew on the rack, then twist sinew cord in Craft.";
  } else if (
    metal ||
    alloy ||
    missing.includes("copperOre") ||
    missing.includes("tinOre")
  ) {
    const ore =
      metal === "tin" || missing.includes("tinOre") ? "tinOre" : "copperOre";
    const inProgress = p.buildings.some(
      (b) =>
        b.kind === "furnace" &&
        (b.finished?.some(
          (s) => (metal && s?.id === metal) || (s?.id === "bronze" && alloy),
        ) ||
          b.industry?.queue.some(
            (o) =>
              (o.key === metal || (o.key === "bronze" && alloy)) &&
              o.elapsed > 0,
          )),
    );
    hint = "furnace";
    if (inProgress)
      tip = "Check the furnace queue and collect finished ingots.";
    else if (alloy && !metal)
      tip = "Alloy 9 copper and 1 tin at a Tier 2 furnace.";
    else if (available(p, ore) >= 2)
      tip =
        ore === "tinOre"
          ? "Smelt tin at a Tier 2 furnace. Fuel it with wood or charcoal."
          : "Smelt copper at the furnace with wood or charcoal.";
    else {
      seekingOre = true;
      gather.push(ore);
      hint =
        p.zone === "Willowfen"
          ? undefined
          : (nextExit(p.zone, "Willowfen",w) as Goal["hint"]);
      tip =
        ore === "tinOre"
          ? "Mine tin in eastern Willowfen with a pickaxe."
          : "Mine copper along the banks in Willowfen with a pickaxe.";
    }
  } else if (missing.includes("ironBar") || missing.includes("ironBloom")) {
    const next = ironGuidance(p, missing.includes("ironBar"));
    ({ hint, tip } = next);
    gather.push(...next.gather);
    seekingOre = next.gather.includes("ore");
    if (seekingOre && !toolError(p, "pickaxe") && !["Deepwood", "Ridge"].includes(p.zone))
      hint = nextExit(p.zone, "Deepwood", w) as Goal["hint"];
  } else if (missing.includes("leather")) {
    if (
      available(p, "hide") ||
      p.buildings.some((b) => b.kind === "rack" && (b.batch||b.secondBatch))
    ) {
      hint = "rack";
      tip = "Tan hides and collect the leather from the rack.";
    } else {
      hint = "hunt";
      gather.push("hide");
      tip = "Hunt a boar with a spear and collect the hides.";
    }
  } else if (
    missing.some((k) =>
      (k==="plank" || isPart(k)),
    )
  ) {
    const part = missing.find((k) =>
      (k==="plank" || isPart(k)),
    )!;
    const partName=part === "spearhead" ? part : materialName(part).toLowerCase();
    const at = partStation(part);
    const place = at === "forge" ? "forge" : "Trestle Bench";
    const inputs = recipeTarget(part, p)!.cost;
    const needed = materials.filter((k) => available(p, k) < (inputs[k] ?? 0));
    component = part;
    if (awaitingPickup(p, part)) {
      hint = at;
      tip = "Collect the " + partName + " from the " + place + " tray.";
    } else if (p.craft?.id === part) {
      hint = at;
      tip = "Stay idle until the " + partName + " is ready, then collect it.";
    } else if (part === "plank") {
      ({ hint, tip } = plankGuidance(p));
      if (!hint) gather.push(...needed);
    } else if (needed.length) {
      gather.push(...needed);
      tip =
        "Gather " +
        needed.join(" and ") +
        " to make " +
        partName +
        " at the " + place + ".";
    } else {
      hint = at;
      tip = "Make and collect " + partName + " at the " + place + ".";
    }
  } else if (missing.includes("ore")) {
    if (toolError(p, "pickaxe"))
      tip = "Equip a working pickaxe to mine ironstone.";
    else if (!["Deepwood", "Ridge"].includes(p.zone)) {
      hint = nextExit(p.zone, "Deepwood",w) as Goal["hint"];
      tip = "Follow the trail to the ironstone in Whisperwood.";
    }
  } else if (missing.includes("hide")) {
    hint = "hunt";
    tip = "Hunt boars for hides.";
  }
  if (
    (outside && missing.length && hint !== "forge") ||
    (!atHome(p) &&
      hint !== "Deepwood" &&
      !missing.includes("ore") &&
      !seekingOre &&
      (!target.inspect || missing.length))
  ) {
    hint = nextExit(p.zone, "town",w) as Goal["hint"];
    tip = "Follow the trail home for supplies.";
  }
  if (
    missing.length &&
    p.zone === p.name &&
    gather.includes("fiber") &&
    gather.includes("stone")
  )
    tip =
      "Pick grass for fiber and pebbles for stone. Follow the gold markers.";
  const picked = (["flintStone", "fiber"] as const).find((k) => gather.includes(k));
  if (w && picked) {
    const find = looseDirection(w,p,picked);
    // Several things can be gathered at home. Keep that tip while fiber is here.
    if (picked === "flintStone" || p.zone !== p.name || !find.gather.length) {
    tip = find.tip;
    hint = find.hint;
    if (!find.gather.length || p.zone !== p.name)
      gather.splice(0,gather.length,...find.gather);
    }
  }
  return {
    title: name,
    detail: tip,
    tip,
    picture:
      target.action === "saw"
        ? "plank"
        : hint === "bench" && component
          ? component
          : "fieldbook",
    action: "guideRecipe",
    steps,
    gather: [...new Set(gather)],
    hint,
    tool: isTool(tool) && !target.inspect ? tool : undefined,
    plan: undefined,
    reward: undefined,
  };
}
