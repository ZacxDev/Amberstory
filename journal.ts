import { openRail } from "./tanning.ts";
import {contacts} from "./rooms.ts";
import {isFern} from "./civilian-state.ts";
import {arrowKeys} from "./workshop-parts.ts";
import {rescueProgress} from "./rescue.ts";
import { regions, route as trailRoute, nextExit, valley } from "./geography.ts";
import { resinAvailable, resinPrompt } from "./pine-resin.ts";
import { cords, componentRecipes, isComponent, toolHeads,toolNames,fromFlake,recovered } from "./axe-model.ts";
import { craftDuration } from "./tools.ts";
import {equippedMelee} from "./weapons.ts";
import { gearLesson, lessonShop, waitingGear } from "./gear-lesson.ts";
import { settlementArt } from "./settlement.ts";
import { serviceFor, serviceNames, requiredTier } from "./stations.ts";
import { awaitingPickup } from "./craft-site.ts";
import { basketCost } from "./weaving-data.ts";
import { nearWeaver } from "./weaving.ts";
import { bedIcon, metContact, visitor } from "./recruitment.ts";
import { bladeCost, buildQuests, type QuestId } from "./quest-rewards.ts";
import { ironGuidance } from "./craft-guide.ts";
import {
  availableToolIndex,
  craftTicks,
  toolError,

  repairCost,
  requiredTool,
  handYield,
  nodeYield,
} from "./tools.ts";
import { catalog, type Tool } from "./equipment.ts";
import {
  price,
  needed,
  stages,
  duration,
  supplied,
  furnitureCost,
  hasFurniture,
  housing,
  type Cost,
} from "./construction.ts";
import {
  covered,
  dist,
  type World,
  levels,
  plans,
  type Player,
  type Kind,
  type Drop,
} from "./world.ts";
import { hasBuilder, prioritiesOf, homeOptions, supportsHome } from "./residents.ts";
import { atHome, owned, roomFor, materials, type Material } from "./inventory.ts";

// The scene consumes only this active goal's hint. Status and combat labels
// are separate, and clickable sprites never depend on the hint being visible.
export type QuestHint =
  | "tent"
  | "storage"
  | "inventory"
  | "assign-job"
  | "assign-basket"
  | "weaver"
  | "assign-guard"
  | "assign-fletcher"
  | "moss"
  | "rescue"
  | "settler"
  | "Outskirts"
  | "Crossroads"
  | "Ridge"
  | "Willowfen"
  | "Deepwood"
  | "Outside"
  | "Home"
  | "meetmarket"
  | "meettower"
  | "meetreed"
  | "meetfarm"
  | "meetforge"
  | "hunt"
  | "rack"
  | "jeweler"
  | "haft"
  | "leatherworks"
  | "kiln"
  | "furnace"
  | "meetflint"
  | "bench"
  | "forge"
  | `work-${number}`;
function step(
  label: string,
  current = 0,
  total = 1,
  picture?: "bedroll" | "house-0" | "mushroom" | "gold",
) {
  return {
    label,
    current: Math.min(current, total),
    total,
    ...(picture && { picture }),
  };
}
function goal(
  title: string,
  detail: string,
  picture: string,
  steps: ReturnType<typeof step>[],
  {
    reward,
    action = "",
    tip = detail,
    hint,
    plan,
    gather = [],
    tool,
  }: {
    reward?: QuestId;
    action?: string;
    tip?: string;
    hint?: QuestHint;
    plan?: Kind;
    gather?: Material[];
    tool?: Tool;
  } = {},
) {
  return {
    reward,
    title,
    detail,
    picture,
    steps,
    action,
    tip,
    hint,
    plan,
    gather,
    tool,
  };
}

export function findPip(p: Player) {
  return (
    "patrol" in p.questHistory &&
    !metContact(p, "farm") &&
    !p.specialists.includes("farm") &&
    !p.recruits.includes("farm") &&
    !("pip" in p.questHistory)
  );
}
// A parallel quest line keeps exploration and the town watch available throughout.
export function metalGoal(p: Player) {
  const q = p.questHistory;
  if (!("patrol" in q) || !levels(p, "bench")) return;
  const shops = p.buildings.filter(
    (b) => b.kind === "haft" || b.kind === "leatherworks",
  );
  for (const b of shops) {
    const gear = waitingGear(b);
    if (gear)
      return goal(
        "Collect your gear",
        "Move " +
          gear.name +
          " from Finished items to your pack. Drag, tap or Shift-click to collect it.",
        b.kind,
        [step("Collect " + gear.name)],
        {
          hint: b.kind as "haft" | "leatherworks",
          tip: "Take " + gear.name + " from Finished items.",
        },
      );
  }
  if ("bronzeGear" in q) return;
  const tier = !("firstGear" in q) ? 1 : !("copperGear" in q) ? 2 : 3;
  const shop = lessonShop(p, shops, tier);
  function shape(
    title: string,
    reward: "firstGear" | "copperGear" | "bronzeGear",
  ) {
    const { order, hint, gather, tip } = gearLesson(p, shop, tier);
    const material =
      tier === 2 ? "copper" : tier === 3 ? "bronze" : "stone or Wildwood";
    const detail =
      (tier === 1
        ? "Craft any stone tool or weapon at the Hafting Bench, or any Wildwood armor at the Leatherworker’s Frame."
        : "Upgrade either gear workshop to Tier " +
          tier +
          " and select " +
          (tier === 2 ? "Copper" : "Bronze") +
          ".") +
      " Select Make on a highlighted recipe. " +
      (tier === 1 ? "" : "Light the hearth. ") +
      "Stay nearby, then collect it from Finished items.";
    return goal(
      title,
      detail,
      shop.kind,
      [
        ...(tier > 1
          ? [step("Tier " + tier + " workshop", Number(shop.level >= tier))]
          : []),
        step("Queue " + material + " gear", Number(!!order)),
        step("Finish one piece"),
      ],
      { reward, hint, gather, tip },
    );
  }
  const furnace = p.buildings
    .filter((b) => b.kind === "furnace")
    .sort((a, b) => b.level - a.level)[0];
  const count = (id: Material) => p[id] + p.storage[id];
  const project = p.projects.find((j) =>
    ["haft", "leatherworks", "furnace", "kiln"].includes(j.kind),
  );
  if (project) {
    const stage = stages(project.kind, project.fromLevel)[project.stage];
    return goal(
      "Finish the " + plans[project.kind][0],
      supplied(project)
        ? "Hammer the site or assign a builder."
        : "Deliver supplies to the marked site.",
      project.kind,
      [
        ...materials
          .filter((k) => stage.cost[k])
          .map((k) => step(k, project.paid[k] ?? 0, stage.cost[k])),
        step(stage.name, Math.floor(project.progress), duration(project)),
      ],
      {
        action: "build",
        hint: `work-${project.uid}`,
        gather: materials.filter((k) => needed(project, k) > count(k)),
      },
    );
  }
  if (!shop)
    return goal(
      "Tools of the trade",
      "Choose a Hafting Bench for tools and weapons or a Leatherworker’s Frame for armor. Both paths lead to metalworking.",
      "haft",
      [step("Build either gear workshop")],
      {
        reward: "firstShop",
        action: "build",
        tip: "Choose either gear workshop in Build.",
      },
    );
  if (!("firstGear" in q)) return shape("Ready for the wilds", "firstGear");
  const mine = (ore: "copperOre" | "tinOre") => {
    const copper = ore === "copperOre";
    return goal(
      copper ? "A glint of copper" : "Pale seams",
      copper
        ? "Follow the southeast trail to Willowfen. Mine the reddish seams along the western bank and collect the ore. Bring a pickaxe."
        : "Find silvery tin on Willowfen’s eastern bank. Collect two ore and smelt them at the alloy furnace.",
      ore,
      [step(copper ? "Copper ore" : "Tin ore", count(ore), 2)],
      {
        hint: "Willowfen",
        action: "map",
        reward: copper ? "copperFind" : "firstTin",
        gather: [ore],
        tip: copper
          ? "Mine copper on Willowfen’s western bank."
          : "Mine tin on the eastern bank of Willowfen.",
      },
    );
  };
  if (
    !("firstCopper" in q) &&
    count("copperOre") < 2 &&
    !furnace?.industry?.queue.length
  )
    return mine("copperOre");
  if (!furnace)
    return goal(
      "Fire and stone",
      "Build a smelting furnace at home. Keep wood for refueling or carbonize wood in a kiln.",
      "furnace",
      [step("Raise the furnace")],
      {
        reward: "furnace",
        plan: "furnace",
        action: "build",
        gather: materials.filter((k) => (price("furnace")[k] ?? 0) > count(k)),
      },
    );
  if (!("firstCopper" in q))
    return goal(
      "First pour",
      "Queue copper at the furnace. Light it with wood or charcoal. Auto refills while you stay nearby.",
      "copper",
      [step("Smelt copper")],
      {
        hint: "furnace",
        reward: "firstCopper",
        tip: "Smelt two copper ore and keep the fire lit for 23s.",
      },
    );
  if (!("copperGear" in q)) return shape("The Copper Age", "copperGear");
  if (!("firstTin" in q)) {
    if (furnace.level < 2)
      return goal(
        "An alloy furnace",
        "Use the upgrade arrow to raise the furnace to Tier 2 with two copper ingots to unlock tin and bronze.",
        "furnace-hot",
        [step("Tier 2 furnace")],
        { hint: "furnace", reward: "firstTin" },
      );
    if (
      count("tinOre") < 2 &&
      !furnace.industry?.queue.some((o) => o.key === "tin")
    )
      return mine("tinOre");
    return goal(
      "Pale seams",
      "Smelt two tin ore in the alloy furnace.",
      "tin",
      [step("Smelt tin")],
      { hint: "furnace", reward: "firstTin" },
    );
  }
  if (!("firstBronze" in q))
    return goal(
      "Stronger together",
      "Alloy nine copper ingots with one tin ingot. Keep the fire going for 90 seconds.",
      "bronze",
      [
        step("Copper", count("copper"), 9),
        step("Tin", count("tin")),
        step("Cast bronze"),
      ],
      { hint: "furnace", reward: "firstBronze" },
    );
  return shape("The Bronze Age", "bronzeGear");
}
export function practiceGoal(p: Player) {
  const q = p.questHistory;
  const full = !roomFor(p, "spear");
  if (!("practice" in q))
    return goal(
      "Reed’s spare spear",
      "Visit the workbench and take Reed’s worn practice spear. You can learn repairs without spending your own weapon.",
      "spearhead",
      [step("Take practice spear")],
      {
        reward: "practice",
        hint: "bench",
        tip: full
          ? "Free a pack slot, then visit your workbench."
          : "Take Reed’s spare at the workbench.",
      },
    );
  if (!("repair" in q)) {
    const tied = p.binding + p.storage.binding > 0;
    if (!tied && awaitingPickup(p, "binding"))
      return goal(
        "Collect your binding",
        "Open the workbench and transfer the binding to your pack.",
        "binding",
        [step("Collect binding")],
        { hint: "bench" },
      );
    const short = !tied && p.fiber + p.storage.fiber < 2;
    return goal(
      "Repair a weapon",
      "At the workbench, twist 2 fiber into a binding. Move Reed’s practice spear into the work slot and repair it.",
      "binding",
      [step("Make a binding", Number(tied)), step("Repair equipment")],
      {
        reward: "repair",
        hint: short ? undefined : "bench",
        gather: short ? ["fiber"] : [],
        tip: short
          ? "Cut grass for 2 fiber."
          : tied
            ? "Repair Reed’s spear in the work slot."
            : full
              ? "Free a slot for the binding."
              : "Make a binding at the workbench.",
      },
    );
  }
  return goal(
    "Recover useful parts",
    "Salvage Reed’s spare at the workbench. Salvage consumes the selected item and returns parts.",
    "spearhead",
    [step("Salvage equipment")],
    {
      reward: "salvage",
      hint: "bench",
      tip: "Salvage the spare in the work slot.",
    },
  );
}

// Keep the material goal and recipe guide in sync, especially when a batch
// has consumed its inputs and the player just needs to pick it up.
export function plankGuidance(p: Player) {
  if (awaitingPickup(p, "plank"))
    return {
      hint: "bench",
      tip: "Collect planks from the finished tray at the Trestle Bench.",
    } as const;
  if (p.craft?.id === "plank")
    return {
      hint: "bench",
      tip:
        p.craft.paused ||
        "Stay by the bench, then collect your planks.",
    } as const;
  if (!levels(p, "bench"))
    return {
      hint: undefined,
      tip: "Build a Trestle Bench to make planks.",
    } as const;
  if (p.wood + p.storage.wood < 4)
    return {
      hint: undefined,
      tip: "Gather 4 wood for a batch of planks.",
    } as const;
  const saw = p.buildings.some((b) => b.kind === "bench" && b.bronzeSaw);
  if (!saw && toolError(p, "axe"))
    return {
      hint: "inventory",
      tip: "Equip a working axe to split wood at the bench.",
    } as const;
  return {
    hint: "bench",
    tip: saw
      ? "Use the bench with a bronze saw. Saw 4 wood into 4 planks and collect them."
      : "Split 4 wood into 2 planks with your axe at the bench. Collect them from the tray.",
  } as const;
}

export function woodworkingGoal(p: Player) {
  if (
    !levels(p, "bench") ||
    ("firstPlanks" in p.questHistory && !awaitingPickup(p, "plank"))
  )
    return;
  const { hint, tip } = plankGuidance(p);
  return goal(
    awaitingPickup(p, "plank") ? "Collect your planks" : "First planks",
    tip,
    "plank",
    hint === "bench"
      ? [step("Collect planks")]
      : [step("Wood", p.wood + p.storage.wood, 4)],
    {
      hint,
      tip,
      reward: "firstPlanks" in p.questHistory ? undefined : "firstPlanks",
      gather: hint ? [] : ["wood"],
      action: hint === "inventory" ? "inventory" : "",
      tool: hint === "inventory" ? "axe" : undefined,
    },
  );
}

export function bronzeSawGoal(p: Player) {
  if (
    !("firstBronze" in p.questHistory) ||
    "bronzeSaw" in p.questHistory ||
    !levels(p, "bench")
  )
    return;
  const bronze = p.bronze + p.storage.bronze;
  const wood = p.wood + p.storage.wood;
  const hammer = toolError(p, "hammer");
  return goal(
    "A bronze saw",
    "Equip a hammer and fit a saw at the Trestle Bench with 2 bronze and 1 wood. That bench makes 4 planks per batch.",
    "bronze",
    [step("Bronze", bronze, 2), step("Wood", wood), step("Install saw")],
    {
      reward: "bronzeSaw",
      hint:
        bronze < 2
          ? "furnace"
          : !wood
            ? undefined
            : hammer
              ? "inventory"
              : "bench",
      tip:
        bronze < 2
          ? "Cast and collect 2 bronze ingots at the alloy furnace."
          : !wood
            ? "Gather 1 wood for the handle."
            : hammer
              ? "Equip a working hammer."
              : "Install the bronze saw at a Trestle Bench.",
      gather: !wood ? ["wood"] : [],
      action: bronze >= 2 && wood && hammer ? "inventory" : "",
      tool: hammer ? "hammer" : undefined,
    },
  );
}

// Only hint at the next exit. Never expose undiscovered nodes or another
// settlement's private reserves. Personal loose drops take precedence.
const loose = {
  flintStone: {
    outside: "Step outside to look for river gravel.",
    here: "Pick up loose flint on the exposed river gravel.",
    away: ["No loose flint here. Follow the trail to ", " for river gravel."],
    none: "No loose flint for now. Buy some at King’s Crossing, salvage an axe head, or wait for the river to uncover more.",
  },
  fiber: {
    outside: "Step outside to look for long grass.",
    here: "Pull long grass for plant fiber.",
    away: ["No grass left here. Follow the trail to ", " for more."],
    none: "The grass is growing back. Take the free supplies at home or buy fiber at King’s Crossing.",
  },
};
export const flintDirection = (w: World, p: Player) => looseDirection(w, p, "flintStone");
// Guide to the nearest region that still has some of a hand-picked material.
export function looseDirection(
  w: World,
  p: Player,
  kind: keyof typeof loose,
): { tip: string; hint?: QuestHint; gather: Material[] } {
  if (p.zone.includes("/"))
    return {
      tip: loose[kind].outside,
      hint: "Outside",
      gather: [],
    };
  if (questTargets(w, p, [kind], true).size)
    return {
      tip: loose[kind].here,
      gather: [kind],
    };
  const available = new Set(
    w.nodes
      .filter((n) => handYield(n.kind) === kind && !n.ready && !covered(w, n))
      .map((n) => n.zone),
  );
  for (const d of w.drops)
    if (d.kind === kind && (d.owner === undefined || d.owner === p.id))
      available.add(d.zone);
  const dest = regions
    .filter((r) => available.has(r === "town" ? p.name : r))
    .map((r) => trailRoute(p.zone, r))
    .filter((path) => path.length > 1)
    .sort((a, b) => a.length - b.length)[0];
  if (!dest)
    return {
      tip: loose[kind].none,
      gather: [],
    };
  const next = dest[1];
  return {
    tip: loose[kind].away[0] + valley[next].name + loose[kind].away[1],
    hint: nextExit(p.zone, next,w) as QuestHint,
    gather: [],
  };
}

// The main path, the settlement alone, or one piece of work on the way there.
type Route = "auto" | "settlement" | { tool: Tool } | { build: Kind } | { cottage: 0 | 1 };
export function objective(
  p: Player,
  t: number,
  drops: Drop[] = [],
  world?: World,
  route: Route = "auto",
) {
  const result=currentObjective(p,t,drops,world,route);
  if (!p.civilian?.lost.length) return result;
  // Rewrite live directions only. Historical records retain their original names.
  const replacements:Record<string,string|undefined>={
    Fern:p.residents.find(r=>isFern(p,r))?.name??p.civilian.contacts.settler?.name,
    Reed:p.residents.find(r=>r.id===p.tutorial.guardId)?.name??p.civilian.contacts.reed?.name,
    Moss:p.residents.find(r=>r.id===p.tutorial.mossId)?.name??p.civilian.contacts.moss?.name,
  };
  for(const n of contacts)if(n.kind!=="reed")
    replacements[n.name]=p.residents.find(r=>r.specialty===n.kind)?.name??p.civilian.contacts[n.kind]?.name;
  const current=(text:string)=>text.replace(/\b(Fern|Reed|Moss|Pip|Ember|Rowan|Saffron|Flint)\b/g,(name)=>{
    if(name==="Flint" && !["flint","keeper"].includes(result.reward??""))return name;
    return p.civilian.lost.some(a=>a.name===name)?replacements[name]??name:name;
  });
  return {...result,title:current(result.title),detail:current(result.detail),tip:current(result.tip),steps:result.steps.map(step=>({...step,label:current(step.label)}))};
}
function currentObjective(
  p: Player,
  t: number,
  drops: Drop[] = [],
  world?: World,
  route: Route = "auto",
) {
  const home = () =>
    goal(
      "Return to your clearing",
      "Follow the trail signs back to your clearing.",
      "house",
      [step("Return home")],
      { action: "home" },
    );
  const stock = (k: Material) => owned(p, k);
  const supplies = (cost: Cost, paid?: Cost) =>
    materials
      .filter((k) => cost[k])
      .map((k) =>
        step(
          (paid ? "Deliver " : "Collect ") + k,
          paid ? (paid[k] ?? 0) : stock(k),
          cost[k],
        ),
      );
  function needTool(id: Tool) {
    const name = (p.toolCondition[id]?.parts || p.bag.some(s => s?.id===id && s.tool?.parts)) ? toolNames[id].toLowerCase() : catalog[id].name.toLowerCase();
    const repair = !!p.equipped[id];
    const picture =
      id === "axe" ? "branch" : id === "pickaxe" ? "pebble" : "grass";
    const job = p.craft;
    if (job && (job.id === id || isComponent(job.id))) {
      const label = isComponent(job.id) ? componentRecipes[job.id].name :
        job.cord ? toolNames[id] : name;
      return goal(
        (job.paused ? "Paused · " : "Crafting ") + label,
        job.paused || (isComponent(job.id) || job.cord ? "Keep holding to craft. Release to pause." : "Work continues while idle. Move to pause."),
        isComponent(job.id) ? job.id : picture,
        [step(label, Math.floor(job.elapsed / 20), craftDuration(job) / 20)],
        { tool: id, reward: `craft_${id}` },
      );
    }
    if (!repair && availableToolIndex(p, id) >= 0)
      return goal(
        "Equip your " + id,
        `Press I and drag the ${name} from your pack to the ${id === "spear" ? "Weapon" : id} slot.`,
        picture,
        [step("Equip " + id)],
        {
          action: "inventory",
          reward: `equip_${id}`,
          hint: "inventory",
          tool: id,
          tip:
            id === "spear"
              ? "Press I. Drag the spear into Weapon."
              : `Press I. Drag the ${id} into its slot.`,
        },
      );
    if (repair && p.wornGear[id]) {
      const gear = p.wornGear[id]!;
      const station = serviceFor(gear),
        tier = requiredTier(station, gear.level);
      const service = levels(p, station) && "patrol" in p.questHistory;
      if (service && p.zone !== p.name) return home();
      return goal(
        "Repair your " + id,
        service
          ? "Make bindings, then move the item to the work slot at " +
              serviceNames[station] +
              " Tier " +
              tier +
              "."
          : "Inspect the worn item for its required station or equip a spare.",
        "binding",
        [step("Restore a working " + id)],
        service
          ? { hint: station }
          : { action: "inventory", hint: "inventory" },
      );
    }
    if (!repair || p.toolCondition[id]?.parts) {
      const parts = p.toolCondition[id]?.parts;
      const saved = recovered(p,id);
      const headId=toolHeads[id];
      const needHead = (repair ? !parts?.head.hp : !saved?.head) && !stock(headId);
      const needHandle = repair ? !parts?.handle.hp : !saved?.handle;
      const needCord = (!repair || !parts?.cord.hp) && !cords.some(k => stock(k));
      const raw: Cost = {
        ...(needHead && (fromFlake(id) ? (!stock("flake") && {flintStone:1}) : {stone:id==="pickaxe"?2:1})),
        ...(needHandle && {wood:1}), ...(needCord && {fiber:2}),
        ...(!repair && id==="spear" && {treeResin:1}),
      };
      const missing = materials.filter(k => stock(k)<(raw[k]??0));
      const gathering=repair?"Repair your "+id:id==="axe"?"Gather your bearings":"Gather for your "+id;
      const reward=repair?undefined:`gather_${id}` as const;
      if(missing.length) {
        if(world && missing.includes("flintStone")){
          const find=flintDirection(world,p);
          if(p.zone!==p.name||!find.gather.length)
            return goal(gathering,find.tip,"flintStone",[step("Flint")],{tool:id,hint:find.hint,gather:find.gather,reward});
        }
        // The nearest grass can be the next region's, once it is cut at home.
        if(world && missing.includes("fiber") && p.zone!==p.name){
          const find=looseDirection(world,p,"fiber");
          if(find.hint!=="Outside" && (find.hint||find.gather.length))
            return goal(gathering,find.tip,"grass",[step("Plant fiber",stock("fiber"),2)],{tool:id,hint:find.hint,gather:find.gather,reward});
        }
        if(p.zone!==p.name && !(world && questTargets(world,p,missing).size))return home();
        return goal(gathering,missing.includes("treeResin")?"Look for golden beads on a standing pine. Inspect the resin and loosen it with your axe.":missing.includes("flintStone")?"Look for flint in the gravel beside the river.":"Follow the gold markers to gather by hand.",headId,
          materials.filter(k=>raw[k]).map(k=>step(k==="wood"?"Branch":k==="fiber"?"Plant fiber":k==="stone"?"Stone":k==="treeResin"?"Tree resin":"Flint",stock(k),raw[k])),
          {gather:missing,tool:id,action:"inventory",reward});
      }
      const part=needHead ? fromFlake(id)&&!stock("flake")?"flake":headId : needCord?"plantCord":undefined;
      const guide={tool:id,action:"inventory",hint:"inventory" as const,reward:repair?undefined:`craft_${id}` as const};
      if(part){
        const title={flake:"Knap a flake",axeHead:"Shape an axe head",pickHead:"Shape a pickaxe head",hammerHead:"Shape a hammer head",spearPoint:"Shape a spear point",plantCord:"Twist plant cord"}[part];
        return goal(title,`Press I → Craft → ${toolNames[id]}. ${title}.`,part,[step(title)],guide);
      }
      if(repair)return goal("Repair your "+id,"Inspect the tool and replace each broken part.",headId,[step("Restore the "+id)],guide);
      return goal("Craft your "+id,id === "spear" ? "Press I → Craft. Use one tree resin and your chosen cord with the point and branch." : "Press I → Craft. Choose a cord and assemble the head and branch.",headId,[step("Assemble "+id)],guide);
    }
    const cost: Cost = repairCost;
    const missing = materials.filter((k) => stock(k) < (cost[k] ?? 0));
    if (missing.length) {
      if (p.zone !== p.name) return home();
      return goal(
        !repair && id === "axe"
          ? "Gather your bearings"
          : (repair ? "Repair your " : "Gather for your ") + id,
        "Pick up branches for wood, pebbles for stone and long grass for fiber. Each goes straight into your pack.",
        picture,
        materials
          .filter((k) => cost[k])
          .map((k) =>
            step(
              k === "wood"
                ? "Branches"
                : k === "stone"
                  ? "Pebbles"
                  : "Long grass",
              stock(k),
              cost[k],
            ),
          ),
        {
          reward: repair ? undefined : `gather_${id}`,
          gather: missing,
          tool: id,
          action: "inventory",
          tip: "Click the gold markers to gather by hand.",
        },
      );
    }
    return goal(
      (repair ? "Repair your " : "Craft your ") + id,
      repair
        ? id === "axe"
          ? "Open Character → Craft → Repair axe. Replace the stone head and cord, keeping the handle."
          : `Open Character → Craft and select the equipped ${name} to repair it.`
        : id === "axe"
          ? "Assemble the axe head, branch and cord."
          : `Open Character → Craft and craft the ${name}.`,
      picture,
      [...supplies(cost), step((repair ? "Repair " : "Craft ") + id)],
      {
        reward: repair ? undefined : `craft_${id}`,
        tool: id,
        action: "inventory",
        hint: "inventory",
        tip: repair
          ? `Press I → Craft → Repair ${id}.`
          : `Press I → Craft → Craft the ${id}.`,
      },
    );
  }
  function tan(required: number) {
    const leather = step("Tan leather", stock("leather"), required);
    const batches = p.buildings.flatMap((b) =>
      b.kind === "rack" ? [b.batch,b.secondBatch].filter(v=>!!v).filter(v=>!v.sinew) : [],
    );
    if (p.hide && !p.buildings.some(openRail) &&
        p.buildings.some(b => b.kind === "rack" && (b.batch?.sinew||b.secondBatch?.sinew))) {
      return goal("Free the rack", "Collect dried sinew when ready, then load the hide.", "rack", [leather], {hint: "rack"});
    }
    const ready = batches.some((b) => b.ready <= t && !b.worker);
    if (
      ready ||
      (batches.length &&
        (!p.hide || !p.buildings.some(openRail)))
    )
      return goal(
        ready ? "Collect leather" : "Tanning in progress",
        "Open the tanning rack when the hide is ready. Collect the leather to free its slot.",
        "rack",
        [leather],
        {
          reward: "leather",
          hint: "rack",
          tip: ready
            ? "Open the rack and click Collect leather."
            : "Visit the rack to check the timer.",
        },
      );
    if (stock("hide"))
      return goal(
        "Tan your hides",
        "Open the rack, drag a hide from your pack into the slot, then collect the finished leather.",
        "rack",
        [leather],
        {
          reward: "leather",
          hint: "rack",
          tip: p.hide
            ? "Open the rack and drag a hide into its slot."
            : "Take a hide from your storage container.",
        },
      );
    const hides = step("Collect hides", 0, required - stock("leather"));
    if (
      drops.some(
        (d) =>
          d.zone === p.zone &&
          (d.owner === undefined || d.owner === p.id) &&
          d.kind === "hide" && (!d.carcass || !d.portions || d.portions.some(s=>s.key==="hide"&&!s.done)) &&
          (d.roomId ?? 0) === p.roomId,
      )
    )
      return goal(
        "Collect the hides",
        "Open the carcass with F nearby, then hold to collect the hides.",
        "hide",
        [hides, leather],
        { reward: "hides" },
      );
    if (!equippedMelee(p)) return needTool("spear");
    if (
      p.zone === p.name &&
      world &&
      !world.boars.some((b) => b.zone === p.name && b.hp > 0)
    ) {
      return goal(
        "Hunt in the Maplewilds",
        "Follow the east trail and hunt a wild boar for hides. Take them back to your tanning rack.",
        "boar",
        [hides, leather],
        {
          hint: "Outskirts",
          action: "map",
          tip: "Follow the east trail to find wild boars.",
        },
      );
    }
    return goal(
      "Hunt a boar",
      "Hold on a boar to fight it, then press F nearby and hold to collect the hides.",
      "boar",
      [hides, leather],
      {
        reward: "hunt",
        hint: "hunt",
        tip: "Hold on a boar to attack. Press F nearby and hold to collect the hides.",
      },
    );
  }
  function gather(kind: Kind) {
    const reward: QuestId | undefined =
      kind === "tent" && p.workers && !p.tutorial.legacy
        ? "secondHome" in p.questHistory
          ? undefined
          : "secondHome"
        : buildQuests[kind];
    const [name] = plans[kind],
      cost = price(kind);
    const j = p.projects.find((j) => j.kind === kind);
    if (
      kind === "tent" &&
      p.zone === "Outskirts" &&
      world &&
      !world.boars.some((b) => b.zone === p.name && b.hp > 0) &&
      !stock("hide") &&
      !p.buildings.some((b) => b.batch||b.secondBatch) &&
      stock("leather") < (j ? needed(j, "leather") : 2)
    )
      return tan(j ? needed(j, "leather") : 2);
    if (p.zone !== p.name) return home();
    if (j) {
      if (needed(j, "leather") > stock("leather"))
        return tan(needed(j, "leather"));
      if (needed(j, "plank") > stock("plank"))
        return goal(
          "Make planks",
          plankGuidance(p).tip,
          "plank",
          [step("Collect planks", stock("plank"), needed(j, "plank"))],
          { ...plankGuidance(p), gather: stock("wood") < 4 ? ["wood"] : [] },
        );
      const stage = stages(j.kind, j.fromLevel)[j.stage];
      const ready = supplied(j);
      if (ready && toolError(p, "hammer") && !hasBuilder(p))
        return needTool("hammer");
      const carry = materials.some((k) => needed(j, k) > 0 && p[k] > 0);
      const stored = materials.some(
        (k) => needed(j, k) > 0 && p.storage[k] > 0,
      );
      return goal(
        "Finish the " + name.toLowerCase(),
        ready
          ? "Hold the site or hammer icon to build. You can also hold Space nearby or assign a builder in Town. Work stops without a builder or hammering."
          : "Click the plan to deliver from your pack. Visit your containers to withdraw stored supplies.",
        kind,
        [
          ...supplies(stage.cost, j.paid),
          step(stage.name, Math.floor((100 * j.progress) / duration(j)), 100),
        ],
        {
          action: "build",
          reward,
          hint: `work-${j.uid}`,
          gather: materials.filter((k) => needed(j, k) > stock(k)),
          tip: ready
            ? "Hold the site or hammer icon to build."
            : carry
              ? "Click the plan to deliver from your pack."
              : stored
                ? "Withdraw supplies from your containers."
                : "Gather supplies, then click the plan.",
        },
      );
    }
    if (
      kind === "rack" &&
      !p.workers &&
      (p.cleared.tree < 2 ||
        p.cleared.rock < 1 ||
        stock("wood") < 6 ||
        stock("stone") < 2)
    )
      return goal(
        "Clear a space",
        "Chop two trees and break one rock. Press F near each bundle to collect it.",
        "tree",
        [
          step("Chop trees", p.cleared.tree, 2),
          step("Break rock", p.cleared.rock),
          ...supplies({ wood: 6, stone: 2 }),
        ],
        {
          reward: "clear",
          tip: "Hold a gold marker, then press F near the bundle.",
          gather: materials.filter(
            (k) =>
              (k === "wood" && (p.cleared.tree < 2 || stock(k) < 6)) ||
              (k === "stone" && (p.cleared.rock < 1 || stock(k) < 2)),
          ),
        },
      );
    if (kind === "tent" && stock("leather") < 2) return tan(2);
    const missing = materials.filter((k) => (cost[k] ?? 0) > stock(k));
    if (missing.some((k) => !roomFor(p, k)))
      return goal(
        "Make room in your pack",
        "Transfer spare materials to storage or drag them outside your pack.",
        kind,
        [step("Free a pack slot")],
        { action: "inventory", tip: "Store supplies or drop a stack." },
      );
    if (missing.length) {
      const lumber = missing.includes("plank") ? plankGuidance(p) : undefined;
      // An iron bar is made, not found. Gather everything else first.
      const loose = missing.filter((k) => k !== "ironBar");
      if (!loose.length) {
        const next = ironGuidance(p);
        return goal(
          "Iron for a " + name.toLowerCase(),
          "Smelt ironstone and charcoal into a bloom at the Bloomery, then hammer it into a bar at Ember’s forge.",
          kind,
          supplies(cost),
          { reward, hint: next.hint, tip: next.tip, gather: next.gather, plan: next.plan,
            action: !atHome(p) && !next.gather.length ? "home" : next.plan ? "build" : "" },
        );
      }
      return goal(
        "Gather for a " + name.toLowerCase(),
        lumber
          ? lumber.tip
          : kind === "jeweler" && missing.includes("ironBar")
            ? "Smelt and hammer an iron bar. The jeweler’s bench also needs wood and stone."
            : kind === "weaver"
              ? "Gather wood and cut grass for fiber."
              : "Harvest trees and rocks. Press F to collect each bundle.",
        kind,
        supplies(cost),
        {
          reward,
          action: p.workers ? "town" : "",
          hint: lumber?.hint,
          gather: loose,
          tip: lumber
            ? lumber.tip
            : kind === "weaver"
              ? "Gather wood and cut grass for fiber."
              : "Press F to collect each bundle.",
        },
      );
    }
    return goal(
      kind === "house" ? "Build your cottage" : "Build a " + name.toLowerCase(),
      `Click Build on the bottom bar, then Place plan beside ${name}. Press R to flip the plan. Move the preview onto open ground and click when it turns green. Supply each stage as it opens.`,
      kind,
      [...supplies(cost), step("Place plan")],
      {
        action: "build",
        reward,
        plan: kind,
        tip: `Click Build below, then Place plan beside ${name}. R flips the plan. Click when green.`,
      },
    );
  }
  function cottageItem(index: 0 | 1) {
    if (!atHome(p)) return home();
    if (!p.buildings.some((b) => b.kind === "house" && b.placed))
      return gather("house");
    const bed = index === 0;
    if (bed && !stock("leather"))
      return levels(p, "rack")
        ? p.zone === p.name
          ? tan(1)
          : home()
        : gather("rack");
    const cost = furnitureCost("house", index);
    const missing = materials.filter((k) => stock(k) < (cost[k] ?? 0));
    const lumber = missing.includes("plank") ? plankGuidance(p) : undefined;
    return goal(
      bed ? "Make a bed" : "Furnish a hearth",
      bed
        ? "Inside a cottage, open Furnish and place a bed to house another resident."
        : "Ember needs a free bed and a hearth in the same cottage. Enter a cottage with a spare bed and open Furnish.",
      "house-" + index,
      [...supplies(cost), step(bed ? "Place bed" : "Place hearth")],
      {
        reward: bed ? "bed" : "hearth",
        action: p.zone === p.name + "/house" ? "build" : "",
        gather: missing,
        hint: lumber?.hint,
        tip: lumber
          ? lumber.tip
          : missing.length
            ? "Collect the missing supplies in your clearing."
            : bed
              ? "Use Furnish inside your cottage."
              : "Place a hearth beside a free bed.",
      },
    );
  }
  function recruit(kind: "farm" | "forge", name: string, sprite: string) {
    const destination = kind === "farm" ? "Crossroads" : "Outskirts";
    const vacant = homeOptions(p).filter((home) => home.free > 0);
    if (!vacant.some((home) => supportsHome(kind, home)))
      return cottageItem(
        kind === "forge" && vacant.some((home) => home.cottage) ? 1 : 0,
      );
    const pack = step("Pack food", p.food, 6, "mushroom");
    if (p.food < 6) {
      if (roomFor(p, "food") < 6 - p.food)
        return atHome(p)
          ? goal(
              "Make room for food",
              "Store extra materials and take 6 food to the " +
                destination +
                ".",
              "mushroom",
              [step("Free pack space"), pack],
              { action: "inventory", tip: "Move a spare stack into storage." },
            )
          : home();
      if (p.storage.food >= 6 - p.food)
        return atHome(p)
          ? goal(
              "Pack food for " + name,
              "Store extra materials and take 6 food from storage. Only carried food travels with you.",
              sprite,
              [pack],
              { action: "inventory", tip: "Take food from town storage." },
            )
          : home();
      return goal(
        "Gather food for " + name,
        "Collect mushrooms or herbs, or assign Fern as a Forager in Town and take it from storage.",
        "mushroom",
        [pack],
        {
          action: "town",
          gather: ["food"],
          tip: "Pick mushrooms or gather herbs.",
        },
      );
    }
    const here = p.zone === destination;
    const route =
      kind === "farm"
        ? "Follow the east path through the Maplewilds to King’s Crossing."
        : "Follow the path to the Maplewilds.";
    return goal(
      "Recruit " + name,
      (here ? "" : route + " ") + "Talk to " + name + " and offer 6 food.",
      sprite,
      [
        step(
          kind === "forge" ? "Bed with hearth" : "Free bed",
          1,
          1,
          kind === "forge" ? "house-0" : bedIcon(p),
        ),
        pack,
        step("Invite " + name),
      ],
      {
        reward: kind === "farm" ? "pip" : "ember",
        hint: here
          ? kind === "farm"
            ? "meetfarm"
            : "meetforge"
          : p.zone === "Outskirts"
            ? "Crossroads"
            : "Outskirts",
        tip: here ? "Offer " + name + " 6 food." : route,
      },
    );
  }
  if (typeof route === "object")
    return "tool" in route
      ? needTool(route.tool)
      : "build" in route
        ? gather(route.build)
        : cottageItem(route.cottage);
  // An active blade quest takes precedence for established campaigns.
  if (!p.quest) {
    if (
      p.campaign &&
      !p.workers &&
      levels(p, "tent") &&
      !("bedroll" in p.questHistory)
    ) {
      const inside = p.zone === p.name + "/tent";
      const cost = furnitureCost("tent", 0);
      const missing = materials.filter((k) => (cost[k] ?? 0) > stock(k));
      return goal(
        "A bedroll for Fern",
        "Your first bedroll is yours. Gather 1 wood and 2 fiber. Enter the tent, open Furnish and place a second bedroll for Fern.",
        "bedroll",
        [
          ...supplies(cost),
          step("Enter tent", Number(inside)),
          step("Place a bedroll"),
        ],
        {
          reward: "bedroll",
          gather: inside ? [] : missing,
          hint: !missing.length && !inside ? "tent" : undefined,
          action:
            inside && !missing.length
              ? "build"
              : p.zone !== p.name
                ? "home"
                : "",
          tip: missing.length
            ? inside
              ? "Go outside to gather wood and fiber."
              : "Gather branches and grass for Fern’s bedroll."
            : inside
              ? "Open Furnish and place a bedroll on clear floor."
              : "Enter your tent to make room for Fern.",
        },
      );
    }
    if (!housing(p) && (!levels(p, "house") || !p.workers)) {
      // An early plan must not skip the lessons for the tools needed to supply it.
      if (!levels(p, "rack") && !p.workers) {
        if (p.zone !== p.name && !(!p.crafted.axe && !p.equipped.axe && availableToolIndex(p,"axe") < 0 &&
          !stock("flintStone") && !stock("flake") && !stock("axeHead") && !p.recoveredAxe?.head)) return home();
        if (toolError(p, "axe")) return needTool("axe");
        if (!p.crafted.pickaxe && (!p.cleared.tree || !p.wood))
          return goal(
            "Chop your first tree",
            "Click for one swing or hold a tree until it falls. Press F near the wood.",
            "tree",
            [step("Chop tree", p.cleared.tree), step("Collect wood", p.wood)],
            {
              reward: "tree",
              gather: ["wood"],
              tip: "Hold the tree, then press F for the logs.",
            },
          );
        if (toolError(p, "pickaxe")) return needTool("pickaxe");
        if (!p.crafted.hammer && (!p.cleared.rock || (!p.stone && !p.hammerHead)))
          return goal(
            "Mine your first rock",
            "Click for one swing or hold a rock until it breaks. Press F near the stone.",
            "rock",
            [step("Mine rock", p.cleared.rock), step("Collect stone", p.stone)],
            {
              reward: "rock",
              gather: ["stone"],
              tip: "Hold the rock, then press F for the stone.",
            },
          );
        if (toolError(p, "hammer")) return needTool("hammer");
      }
      if (!levels(p, "rack")) return gather("rack");
      return gather("tent");
    }
    if (!p.workers) {
      if (p.zone !== p.name) return home();
      if (!homeOptions(p).some((home) => home.free > 0)) return gather("tent");
      const gift = stock("food");
      const full = gift < 3 && !roomFor(p, "food");
      return p.arrival > t
        ? goal(
            "A settler is coming",
            "Fern will arrive at the east gate in a few seconds. Your camp has town storage.",
            "tent",
            [step("Await Fern")],
            {
              action: "inventory",
              tip:
                "East gate arrival in " +
                Math.ceil((p.arrival - t) / 20) +
                "s.",
            },
          )
        : goal(
            "Welcome Fern",
            "Fern needs a free bed and 3 food from your pack or town storage. She’ll wait at the east gate until you invite her.",
            "npc5",
            [
              step("Free bed", 1, 1, "bedroll"),
              step("Welcome gift · Food", gift, 3, "mushroom"),
              step("Invite Fern"),
            ],
            {
              reward: "fern",
              action: full ? "inventory" : "",
              hint: gift >= 3 ? "settler" : undefined,
              gather: gift < 3 && !full ? ["food"] : [],
              tip: full
                ? "Store a stack in a nearby container."
                : gift < 3
                  ? "Gather food and pick up the bundle."
                  : "Click Fern at the east gate to invite her.",
            },
          );
    }
    const q = p.questHistory,
      story = !p.tutorial.legacy;
    const foraging = p.residents.some((r) => prioritiesOf(r).includes("food"));
    if (story ? !("forage" in q) && !foraging : !p.job) {
      const name = p.residents.find((r) => !r.specialty)?.name ?? "Fern";
      return goal(
        "Give " + name + " a job",
        `Click ${name} or open Town. Choose Forager on ${name}’s card to gather food and bring it back to town.`,
        "npc5",
        [step("Assign Forager")],
        {
          action: "town",
          reward: "job",
          hint: "assign-job",
          tip: `Click ${name} or open Town, then try Forager to stock food.`,
        },
      );
    }
    const fern = p.residents.find((r) => !r.specialty && isFern(p,r));
    if (
      story &&
      p.campaign &&
      fern &&
      !("basketGift" in q) &&
      !("explore" in q)
    ) {
      const outside = p.zone === "Outskirts";
      if (!atHome(p) && (!outside || p.basket || p.storage.basket))
        return home();
      if (!p.basket && awaitingPickup(p, "basket")) {
        if (p.zone !== p.name) return home();
        return goal(
          "Collect your basket",
          "Open the weaving station. Drag the basket to your pack or Shift-click it.",
          "basket",
          [step("Take the finished basket")],
          {
            hint: "weaver",
            tip: "Open the weaving station and collect your basket.",
          },
        );
      }
      if ("basketCraft" in q && p.basket)
        return goal(
          "A basket for Fern",
          "Meet Fern and open Inventory. Drag the basket to her side or Shift-click it. She will equip it.",
          "basket",
          [step("Give Fern the basket")],
          {
            reward: "basketGift",
            hint: "assign-basket",
            action: "town",
            tip:
              fern.job === "food"
                ? "Meet Fern and transfer the basket in her Inventory."
                : "Assign Fern as Forager, then give her the basket.",
          },
        );
      const holder = p.residents.find((r) =>
        r.personal?.some((s) => s?.id === "basket"),
      );
      if (holder)
        return goal(
          "Collect your basket",
          "Meet " +
            holder.name +
            " and take the basket from their Inventory, then give it to Fern as a forager.",
          "basket",
          [step("Carry a basket")],
          { action: "town" },
        );
      if ("basketCraft" in q && p.storage.basket)
        return goal(
          "Collect your basket",
          "Use Town → Storage to find your basket, then visit its container.",
          "basket",
          [step("Carry a basket")],
          { action: "townPage:storage" },
        );
      if (!levels(p, "weaver")) return gather("weaver");
      if (p.zone !== p.name && !outside) return home();
      const queued = p.buildings.find(b => b.kind==="weaver" && b.industry?.queue[0]?.key==="basket")?.industry?.queue[0];
      const missing = (["reed", "fern"] as const).filter(
        (k) => basketCost[k] > stock(k) + (queued?.load?.items[k]??0),
      );
      if (missing.length) {
        const depleted =
          world &&
          !outside &&
          missing.some(
            (k) =>
              !world.nodes.some(
                (n) =>
                  n.zone === p.name &&
                  n.kind === k &&
                  !n.ready &&
                  !covered(world, n),
              ),
          );
        return goal(
          "Gather basket materials",
          "Pick cattails along the river and gather wild ferns at the forest edge. Fern can search for food while you work.",
          "basket",
          supplies(basketCost),
          {
            gather: missing,
            reward: "basketCraft",
            hint: depleted ? "Outskirts" : undefined,
            tip: depleted
              ? "Follow the east path to gather more in the Maplewilds."
              : "Pick reeds by the river and ferns at the forest edge.",
          },
        );
      }
      if (outside) return home();
      return goal(
        "Weave a gathering basket",
        "Hold to weave at the station, or give a resident the Crafting priority.",
        "weaver",
        [
          step(
            "Weave basket · seconds",
            Math.floor((p.craft?.id === "basket" ? p.craft.elapsed : queued?.elapsed ?? 0) / 20),
            craftTicks / 20,
          ),
        ],
        {
          action: nearWeaver(p) ? "inventory" : "",
          hint: "weaver",
          reward: "basketCraft",
          tip:
            p.craft?.id === "basket"
              ? p.craft.paused || "Keep holding to weave."
              : queued?.load ? "A resident is working on your basket." : "Hold to weave at the station. Release to pause.",
        },
      );
    }
    if (story && !("forage" in q))
      return goal(
        "First food delivery",
        "Fern can search safe ground even after the nearby food has been picked. Leave room in town storage for her haul.",
        "kit-basket",
        [step("Deliver food")],
        { action: "town", reward: "forage" },
      );
    function shelterFor(name: string) {
      const task = gather("tent");
      return {
        ...task,
        detail:
          "Make room for " + name + " in a tent or cottage. " + task.detail,
        tip: "Bed for " + name + " · " + task.tip,
      };
    }
    function welcomeFletcher() {
      if (p.zone !== p.name) return home();
      if (housing(p) <= p.residents.length)
        return shelterFor("the next settler");
      const guest = visitor(p, t);
      const who = guest?.name ?? "the next settler";
      return goal(
        "Welcome " + who,
        (guest ? "Meet " : "Wait for ") +
          who +
          " at the east gate. Teach your new settler to make arrows.",
        "kit-arrows",
        [
          step("Free bed", 1, 1, bedIcon(p)),
          step("Food", stock("food"), 10, "mushroom"),
          step("Gold", p.gold, 15, "gold"),
          step("Invite at the gate"),
        ],
        {
          hint: guest ? "settler" : undefined,
          gather: stock("food") < 10 ? ["food"] : [],
        },
      );
    }
    if (!levels(p, "bench") || (story && !("patrol" in q))) {
      if (story && !("explore" in q) && !("reed" in q) && !("patrol" in q)) {
        const outside = p.zone === "Outskirts";
        return goal(
          "Explore the Maplewilds",
          "Follow the east path to the Maplewilds. Meet Reed, the spearman who can patrol your town.",
          "kit-woodenSpear",
          [
            step(
              "Visit the Maplewilds",
              Number(outside || p.discoveries.includes("Outskirts")),
            ),
            step("Talk to Reed"),
          ],
          {
            action: "map",
            reward: "explore",
            hint: outside ? "meetreed" : "Outskirts",
            tip: outside
              ? "Talk to Reed about defending your town."
              : "Follow the path to the Maplewilds.",
          },
        );
      }
      if (story && !("patrol" in q)) {
        const guard = p.residents.find((r) => r.id === p.tutorial.guardId);
        if (!guard) {
          if (housing(p) <= p.residents.length) return shelterFor("Reed");
          const outside = p.zone === "Outskirts";
          const short = p.food < 10;
          return goal(
            "Welcome Reed",
            "Meet Reed in the Maplewilds with 10 food in your pack and 15 gold. He brings his own wooden spear.",
            "kit-woodenSpear",
            [
              step("Free bed", 1, 1, bedIcon(p)),
              step("Food in pack", p.food, 10, "mushroom"),
              step("Gold", p.gold, 15, "gold"),
              step("Invite Reed"),
            ],
            {
              reward: "reed",
              hint: outside ? "meetreed" : short ? undefined : "Outskirts",
              gather: short ? ["food"] : [],
              action: short && atHome(p) ? "townPage:storage" : "map",
              tip: short
                ? "Pack 10 food from storage or gather it."
                : p.gold < 15
                  ? "Look for gold in Maplewilds treasure."
                  : outside
                    ? "Talk to Reed to invite him."
                    : "Follow the east path to Reed.",
            },
          );
        }
        const assigned = prioritiesOf(guard).includes("guard");
        return goal(
          "First patrol",
          assigned
            ? "Watch " +
                guard.name +
                " reach the patrol point with a spear equipped. Check their weapon in Town."
            : "Open Town and assign " +
                guard.name +
                " as Spearman. Their spear is already equipped.",
          "kit-woodenSpear",
          [
            step("Assign Spearman", Number(assigned)),
            step("Reach patrol point"),
          ],
          {
            action: "town",
            reward: "patrol",
            hint: assigned ? undefined : "assign-guard",
          },
        );
      }
      return gather("bench");
    }
    if (
      route === "auto" &&
      story &&
      !("rescue" in q) &&
      !("practice" in q) &&
      !("salvage" in q) &&
      !("fletcher" in q) &&
      (!("firstGear" in q) || "firstShop" in q) &&
      p.rescue.phase !== "fighting"
    ) {
      const metals = metalGoal(p);
      if (metals) return metals;
    }
    if (
      route === "auto" &&
      story &&
      ("firstGear" in q || "practice" in q) &&
      (!("firstShop" in q) || "practice" in q) &&
      !("salvage" in q) &&
      !("rescue" in q) &&
      !("fletcher" in q) &&
      p.zone === p.name
    ) {
      return practiceGoal(p);
    }
    if (story && !("fletcher" in q)) {
      if (!("rescue" in q)) {
        const fighting = p.rescue.phase === "fighting";
        return goal(
          "Rescue Moss",
          fighting
            ? "Hold Interact near Moss for covering fire. Leaving the Maplewilds resets the fight."
            : "Go to the northwest Maplewilds. Help Moss survive two waves to learn archery.",
          "npc8",
          [
            step("Find Moss", Number(fighting)),
            step(
              "Defeat both waves",
              rescueProgress(p),
              5,
            ),
          ],
          { reward: "rescue", hint: "rescue", action: fighting ? "" : "map" },
        );
      }
      if (!p.equipped.ranged && !("volley" in q))
        return goal(
          "String your bow",
          p.tutorial.bowPending
            ? "Free a pack slot and claim Moss’s gift."
            : "Equip Moss’s bow in Ranged. Choose your melee weapon in Character.",
          "kit-bow",
          [step("Equip the bow")],
          { reward: "equip_bow", hint: "inventory", action: "inventory" },
        );
      if (!("volley" in q) && (p.arrow || p.tutorial.arrowsPending))
        return goal(
          "First volley",
          p.arrow
            ? "Click a distant monster or boar once to shoot, or hold to keep firing. Land the finishing shot from range. Up close you use melee."
            : "Make room and claim your arrows in Character.",
          "kit-bow",
          [step("Defeat an enemy at range")],
          { reward: "volley", action: p.arrow ? "" : "inventory" },
        );
      if (!atHome(p)) return home();
      if (p.tutorial.mossId < 0) {
        if (housing(p) <= p.residents.length) return shelterFor("Moss");
        return goal(
          "Welcome Moss",
          "Invite Moss at the camp near the east gate. A free bed is all you need.",
          "npc8",
          [step("Invite Moss")],
          { hint: "moss", reward: "moss" },
        );
      }
      if (awaitingPickup(p, "arrow") && !("arrowDelivery" in q))
        return goal(
          "Collect your arrows",
          "Open your workbench and transfer the arrows to your pack.",
          "kit-arrows",
          [step("Take arrows")],
          { hint: "bench" },
        );
      if (!("arrowCraft" in q) || (!p.arrow && !("volley" in q) && !p.arrows))
        return goal(
          "Craft ten arrows",
          "Visit the Trestle Bench. Make and collect shafts, points and fletching, then assemble ten arrows.",
          "kit-arrows",
          [...arrowKeys.map(k=>step(({arrowShaft:"Shafts",arrowPoint:"Flint points",fletching:"Fletching",fiber:"Fiber",treeResin:"Pine resin"})[k],stock(k))), step("Assemble a batch")],
          {
            hint: "bench",
            action: "arrowRecipe",
            reward: "arrowCraft",
          },
        );
      if (!("volley" in q))
        return goal(
          "Take arrows",
          "Take arrows from town storage to practise your first volley.",
          "kit-arrows",
          [step("Carry arrows")],
          { action: "inventory", hint: "inventory" },
        );
      if (!("arrowDelivery" in q))
        return goal(
          "Supply the town",
          p.campaign
            ? "Open a tent pouch or crate and deposit 10 arrows from your pack."
            : "Open Character and deliver 10 arrows to storage. Craft another batch if needed.",
          "kit-arrows",
          [step("Store arrows", p.tutorial.delivered, 10)],
          {
            action: p.campaign ? "town" : "inventory",
            hint: p.campaign ? "storage" : "inventory",
            reward: "arrowDelivery",
          },
        );
      const fletcher = p.residents.find((r) => r.id === p.tutorial.fletcherId);
      if (!fletcher) return welcomeFletcher();
      return goal(
        "Train a fletcher",
        "Assign " +
          fletcher.name +
          " as Fletcher in Town. Store shafts, flint points, fletching, fiber and resin for future batches.",
        "kit-fletcherKnife",
        [step("Assign Fletcher")],
        { hint: "assign-fletcher", action: "town", reward: "fletcher" },
      );
    }
    if (
      p.campaign &&
      !levels(p, "storehouse") &&
      !p.recruits.includes("farm") &&
      !p.specialists.includes("farm")
    )
      return gather("storehouse");
    if (!p.fields.established&&!p.buildings.some(b=>b.kind==="farm"&&!b.shed)) {
      if(!levels(p,"bench"))return gather("bench");
      return goal("Establish a farm","Make a hand hoe with 2 wood, 2 flakes and 1 plant cord. Select four cells, set a plan and work them.","kit-hoe",[step("Planted cells",Object.values(p.fields.tiles).filter(t=>t.crop).length,4)],{action:"fields",reward:"farm",tip:"Build → Fields · Plant four cells before inviting Pip."});
    }
    if (!p.recruits.includes("farm") && !p.specialists.includes("farm")) {
      if (homeOptions(p).some((h) => h.free))
        return recruit("farm", "Pip", "npc0");
      if (!levels(p, "house")) return gather("house");
      return cottageItem(0);
    }
    for (const [kind, name, sprite] of [
      ["farm", "Pip", "npc0"],
      ["forge", "Ember", "npc1"],
    ] as const) {
      if (kind === "forge" && !levels(p, "house")) return gather("house");
      if (kind === "forge" && !hasFurniture(p, "house", 0))
        return cottageItem(0);
      if(kind==="farm"&&p.fields.established&&!Object.hasOwn(p.questHistory,"produce")&&!p.specialists.includes("farm"))
        return goal("Set up the farm","Select the planted cells and confirm their repeating plan for Pip.","farm",[step("Confirm a rotation")],{action:"fields",reward:"produce",tip:"Build → Fields · Apply a crop plan."});
      if (p.specialists.includes(kind)) {
        if (kind === "farm" && !p.farmDelivery)
          return goal(
            "First harvest",
            "Watch Pip work at the farm and carry the first harvest to storage.",
            "farm",
            [step("Harvest delivered")],
            {
              reward: "harvest",
              action: "inventory",
              tip: "Wait for Pip to reach storage.",
            },
          );
        continue;
      }
      if (!p.recruits.includes(kind)) return recruit(kind, name, sprite);
      if (!levels(p, kind)&&!(kind==="farm"&&p.fields.established)) return gather(kind);
      if (!atHome(p)) return home();
      return goal(
        "Assign " + name,
        "Open Town and assign " + name + " to the " + kind + ".",
        sprite,
        [step("Assign to the " + kind)],
        {
          reward: kind === "farm" ? "farmer" : "smith",
          action: "town",
          tip: "Select " + name + " in Town.",
        },
      );
    }
    return goal(
      "Visit the blacksmith",
      "Enter your forge and talk to Ember to start the ember blade quest.",
      "forge",
      [step("Talk to Ember")],
      { reward: "visit", hint: "forge", tip: "Meet Ember inside your forge." },
    );
  }
  if (p.quest === 1) {
    const bars = stock("ironBar"),
      blooms = stock("ironBloom"),
      ore = stock("ore");
    if (bars >= bladeCost.ironBar)
      return goal(
        "Return to the forge",
        "Talk to Ember in your forge to trade 2 iron bars for the ember blade and 30 gold.",
        "forge",
        [step("Iron bars", bars, 2), step("Talk to Ember")],
        {
          action: atHome(p) ? "" : "home",
          hint: "forge",
          reward: "blade",
          tip: "Trade your iron with Ember.",
        },
      );
    if (!("ore" in p.questHistory) && ore + 2 * (blooms + bars) < 4)
      return goal(
        "Gather ironstone",
        "Travel through the Maplewilds to Whisperwood. Mine the rusty deposits and collect the drops.",
        "ore",
        [step("Collect ironstone", ore, 4)],
        {
          reward: "ore",
          gather: ["ore"],
          tip: "Hold rusty deposits in Whisperwood to mine them.",
        },
      );
    const next = ironGuidance(p);
    return goal(
      "Iron from the fire",
      "Raise the furnace to a Bloomery with 3 bronze. Smelt ironstone with charcoal into blooms, then hammer each bloom into a bar at Ember’s forge.",
      "ironBloom",
      [
        step("Bloomery", Number(p.buildings.some((s) => s.kind === "furnace" && s.level >= 3))),
        step("Iron blooms", Math.min(2, blooms + bars), 2),
        step("Iron bars", bars, 2),
      ],
      {
        reward: "blade",
        hint: next.hint,
        tip: next.tip,
        gather: next.gather,
        plan: next.plan,
        action: !atHome(p) && !next.gather.length ? "home" : next.plan ? "build" : "",
      },
    );
  }
  // The raid takes precedence while it is active. A guaranteed beret recipe
  // and amber make the advanced lessons independent of random drops.
  if (
    p.campaign &&
    !p.tutorial.legacy &&
    "blade" in p.questHistory &&
    !p.underAttack &&
    !p.raidAt &&
    atHome(p)
  ) {
    if (!("enhance" in p.questHistory)) {
      const parts =
        stock("fitting") && (stock("spearhead") || stock("binding"));
      return goal(
        "An upgrade with Ember",
        "Make a fitting at the Trestle Bench using the unlocked recipe. Add a spearhead for a spear or a binding for other gear. Visit Ember’s anvil and upgrade a find or a beret you forge.",
        "fitting",
        [step("Make a fitting", stock("fitting")), step("Upgrade equipment")],
        {
          hint: parts ? "forge" : "bench",
          reward: "enhance",
          tip: parts
            ? "Select equipment at Ember’s anvil."
            : "Make a fitting and a binding or spearhead at your workbench.",
        },
      );
    }
    if (!levels(p, "jeweler") && !("inlay" in p.questHistory))
      return gather("jeweler");
    if (!("inlay" in p.questHistory))
      return goal(
        "Set your first gem",
        "Visit your jeweler with socketed gear. The amber from building the bench fits a beret crafted at Ember’s forge.",
        "jeweler",
        [step("Set a gem")],
        {
          hint: "jeweler",
          reward: "inlay",
          tip: "Select an item with an open socket at the jeweler.",
        },
      );
  }
  return p.quest === 2
    ? goal(
        "Defend your town",
        "Build defenses and repel a raid with your ember blade.",
        "tower",
        [
          step("House residents", housing(p)),
          step("Wall or tower", p.wallHP || levels(p, "tower")),
          step("Repel a raid"),
        ],
        {
          reward: "defense",
          action: "raid",
          tip: "Open Defense to prepare for a raid.",
        },
      )
    : goal(
        "The ember blade · Complete",
        "Your town is thriving. Explore, build and meet your neighbors.",
        settlementArt(p),
        [step("Raid repelled", 1)],
        { action: "town", tip: "Explore, build and meet your neighbors." },
      );
}

// Show one target per missing material. A dropped bundle takes precedence
// over starting another deposit, even when the harvest counter is complete.
export function questTargets(
  w: World,
  p: Player,
  gather: Material[],
  handOnly = false,
) {
  const targets = new Map<World["nodes"][number] | Drop, string>();
  for (const material of gather) {
    let nearest: Drop | undefined;
    for (const d of w.drops) {
      if (
        d.zone !== p.zone ||
        (d.owner !== undefined && d.owner !== p.id) ||
        (d.roomId ?? 0) !== p.roomId ||
        ("loose" in d && d.loose && p.harvest >= 0) ||
        ("carcass" in d && d.carcass
          ? d.portions ? !d.portions.some(s=>s.key===material&&!s.done) : material!=="hide"&&material!=="rawSinew"
          : d.kind!==material)
      )
        continue;
      if (!nearest || dist(p, d) < dist(p, nearest)) nearest = d;
    }
    if (nearest) {
      targets.set(nearest, "carcass" in nearest && nearest.carcass ? (nearest.species && nearest.species !== "boar" ? "Process game" : "Harvest boar") : "Pick up " + (material === "treeResin" ? "tree resin" : material === "rawSinew" ? "raw sinew" : material === "flintStone" ? "flint" : material));
      continue;
    }
    let best: World["nodes"][number] | undefined;
    if (material==="treeResin") {
      for (const [i,n] of w.nodes.entries()) {
        if(n.zone!==p.zone || !resinAvailable(w,i))continue;
        if(!best || dist(p,n)<dist(p,best))best=n;
      }
      if(best)targets.set(best,resinPrompt);
      continue;
    }
    for (const n of w.nodes) {
      if (n.zone !== p.zone || n.ready) continue;
      const hand = handYield(n.kind),
        tool = requiredTool(n.kind);
      if (tool && (handOnly || toolError(p, tool))) continue;
      if (
        hand &&
        !handOnly &&
        (hand === "wood" || hand === "stone") &&
        !toolError(p, hand === "wood" ? "axe" : "pickaxe")
      )
        continue;
      if (
        nodeYield(n.kind) !== material ||
        (best && dist(p, best) <= dist(p, n)) ||
        covered(w, n)
      )
        continue;
      best = n;
    }
    if (best)
      targets.set(
        best,
        best.kind === "reed"
          ? "Gather reeds"
          : best.kind === "fern"
            ? "Gather fern"
            : best.kind === "branch"
              ? "Pick branch"
              : best.kind === "grass"
                ? "Gather grass"
                : best.kind === "flintStone" ? "Pick flint"
                : best.kind === "pebble"
                  ? "Pick pebble"
                  : best.kind === "tree"
                    ? "Chop tree"
                    : best.kind === "rock"
                      ? "Mine stone"
                      : best.kind === "copperOre"
                        ? "Mine copper"
                        : best.kind === "tinOre"
                          ? "Mine tin"
                          : best.kind === "ore"
                            ? "Mine ore"
                            : "Gather food",
      );
  }
  return targets;
}
