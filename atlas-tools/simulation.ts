import { starterPlot } from "./starter-plot.ts";
import { soilAt } from "../fields.ts";
import { fieldStudy, enclosureStudy } from "./farm-study.ts";
import { socialStudy } from "./social-study.ts";
import {leaveCarcass,isCarcass} from "../carcass.ts";
// Offline measurements. The only inputs are shipped rules, synthetic fixtures
// and the fixed seeds below. Never read browser storage or diagnostics.
import { readFileSync } from "node:fs";
import { world, site, command, tick, type World } from "../world.ts";
import { working, fitnessSaving } from "../activity.ts";
import { dayTicks, hourTicks, rates } from "../clock.ts";
import { tickIndustry, industryRecipes } from "../industry.ts";
import { ensureResidents } from "../residents.ts";
import { tickPlayerNeeds, foodForecast } from "../needs.ts";
import { tickRest } from "../sleep.ts";
import { carryingBonus, carryingMilestones } from "../inventory.ts";
import { lootChance } from "../chests.ts";
import { companionSlots } from "../party.ts";
import { skillProgress, skillStep, playerProgress } from "../progression.ts";
import { townProgress } from "../town.ts";
import { stationRate, stationProgress } from "../station-xp.ts";
import {
  weaponFamilies,
  weaponNames,
  damageMultiplier,
  weaponDamage,
  proficiency,
} from "../weapons.ts";
import { riskBand, nightRisk } from "../night-risk.ts";
import { aggression } from "../night.ts";
import { preset } from "../playtest.ts";
import { toolSlots } from "../equipment.ts";
import { assembleTool, fromFlake, toolHeads, toolNames } from "../axe-model.ts";
import { questTargets } from "../journal.ts";
import { harvestComb } from "../colonies.ts";
import { boarHealth } from "../wildlife.ts";
import { drain } from "../feedback.ts";
import { continueHarvest, withTools } from "../tool-fixture.ts";

export type Series = { label: string; points: [number, number][] };
type Entry = {
  id: string;
  system: string;
  title: string;
  description: string;
  source: string;
};
export type Curve = Entry & {
  xLabel: string;
  yLabel: string;
  series: Series[];
};
export type Simulation = Entry & {
  seeds: number[];
  assumptions: string[];
  rows: Record<string, string | number>[];
};
const seed = 5174;
const range = (min: number, max: number) =>
  Array.from({ length: max + 1 - min }, (_, i) => i + min);
const round = (n: number) => Number(n.toFixed(4));
const pct = (n: number) => round(100 * n);
function source(file: string, symbol: string) {
  const lines = readFileSync(
    new URL("../" + file + ".ts", import.meta.url),
    "utf8",
  ).split(/\r?\n/);
  const line = lines.findIndex(
    (l) =>
      l.includes("function " + symbol + "(") ||
      l.includes("const " + symbol + " "),
  );
  if (line < 0) throw Error("Missing evidence for " + file + "." + symbol);
  return file + ".ts:" + (line + 1);
}
function series(label: string, x: number[], fn: (x: number) => number): Series {
  return {
    label,
    points: x.map((value) => {
      const y = fn(value);
      if (!Number.isFinite(y))
        throw Error("Non-finite sample " + label + " at " + value);
      return [value, round(y)] as [number, number];
    }),
  };
}
function curvesFromRules(): Curve[] {
  const curves: Curve[] = [];
  function add(
    id: string,
    group: string,
    title: string,
    description: string,
    file: string,
    symbol: string,
    xLabel: string,
    yLabel: string,
    series: Series[],
  ) {
    curves.push({
      id: "curve:" + id,
      system: "system:" + group,
      title,
      description,
      source: source(file, symbol),
      xLabel,
      yLabel,
      series,
    });
  }
  const w = world(seed, true),
    p = w.players[0],
    bench = site("bench", 0, 0);
  const skills = range(1, 15),
    levels = range(1, 50),
    percent = range(0, 100),
    scores = range(0, 120);
  const xp = (level: number) => (level - 1) * skillStep;
  const costs = (
    read: (xp: number) => { level: number; required: number },
    max: number,
  ) => {
    const levels: number[] = [];
    let total = 0;
    for (let i = 1; i <= max; i++) {
      const step = read(total);
      if (step.level !== i)
        throw Error("Unexpected level threshold " + i + " at " + total);
      levels.push(step.required);
      total += step.required;
    }
    return levels;
  };
  const playerCosts = costs(playerProgress, 20),
    skillCosts = costs(skillProgress, 20),
    trainingCosts = costs(xp=>skillProgress(xp,"hunting"),20);
  add(
    "levels",
    "progression",
    "Level costs",
    "XP needed to advance from each level. Player and individual skill XP accrue separately.",
    "progression",
    "playerProgress",
    "Current level",
    "XP to advance",
    [
      series("Player", range(1, 20), (l) => playerCosts[l - 1]),
      series("Other skills", range(1, 20), (l) => skillCosts[l - 1]),
      series("Hunting and Processing",range(1,20),l=>trainingCosts[l-1]),
    ],
  );
  const townCosts = costs((townXP) => townProgress({ townXP }), 10);
  add(
    "town",
    "town",
    "Town growth",
    "Marginal XP for the next town level, paid from completed work.",
    "town",
    "townProgress",
    "Town level",
    "XP to advance",
    [series("Town", range(1, 10), (l) => townCosts[l - 1])],
  );
  const stationCosts = costs(
    (workXP) => stationProgress({ ...bench, workXP }),
    50,
  );
  add(
    "stations",
    "industry",
    "Workshop experience",
    "Local bonus from work XP at one station. Construction tier and operator bonuses are held constant.",
    "station-xp",
    "stationRate",
    "Station level",
    "Speed bonus (%)",
    [
      series("Station", levels, (l) =>
        pct(
          stationRate({
            ...bench,
            workXP: stationCosts.slice(0, l - 1).reduce((a, b) => a + b, 0),
          }) - 1,
        ),
      ),
    ],
  );
  add(
    "weapons",
    "combat",
    "Weapon proficiency",
    "Share of base damage before Combat, Archery and equipment bonuses. Axes, pickaxes and hammers currently overlap.",
    "weapons",
    "damageMultiplier",
    "Proficiency level",
    "Base damage (%)",
    weaponFamilies.map((f) =>
      series(weaponNames[f], levels, (l) => pct(damageMultiplier(f, l))),
    ),
  );
  const hits = costs((n) => {
    p.weaponXP.spear = n;
    return proficiency(p, "spear");
  }, 50);
  add(
    "training",
    "combat",
    "Practice to advance",
    "Additional hits needed for each proficiency level. Sampled on the spear.",
    "weapons",
    "proficiency",
    "Proficiency level",
    "Hits to advance",
    [series("Spear", levels, (l) => hits[l - 1])],
  );
  p.weaponXP.spear = 0;
  add(
    "damage",
    "combat",
    "Skill bonuses",
    "Damage per hit with first-rank weapons, no gear bonuses. The bow uses Archery. Melee uses Combat.",
    "weapons",
    "weaponDamage",
    "Skill level",
    "Damage",
    weaponFamilies.map((f) =>
      series(weaponNames[f], skills, (l) => {
        p.skills.archery = p.skills.combat = xp(l);
        return weaponDamage(p, f);
      }),
    ),
  );
  add(
    "night",
    "night",
    "Night Watch capacity",
    "Visitor caps by dusk score from day three. Light coverage can reduce arrivals.",
    "night-risk",
    "riskBand",
    "Dusk score",
    "Visitors",
    [
      series("Ordinary", scores, (s) => riskBand(s).normal),
      series("Deep night", scores, (s) => riskBand(s).deep),
    ],
  );
  add(
    "night-hp",
    "night",
    "Visitor health",
    "Base health range at each risk score after the protected opening nights.",
    "night-risk",
    "riskBand",
    "Dusk score",
    "HP",
    [
      series("Minimum", scores, (s) => riskBand(s).minHP),
      series("Maximum", scores, (s) => riskBand(s).maxHP),
    ],
  );
  const animal = w.mobs.find((m) => m.species);
  if (!animal) throw Error("A species is needed to sample detection");
  add(
    "detection",
    "wildlife",
    "Detection by time of day",
    "Relative detection radius sampled each hour, starting at dawn. The same species is evaluated in both regions.",
    "night",
    "aggression",
    "Hours since dawn",
    "Radius (%)",
    [
      series("Town", range(0, 24), (h) =>
        pct(aggression({ ...animal, zone: p.name }, h * hourTicks)),
      ),
      series("Wilderness", range(0, 24), (h) =>
        pct(aggression({ ...animal, zone: "Outskirts" }, h * hourTicks)),
      ),
    ],
  );
  add(
    "rest",
    "survival",
    "Rest and performance",
    "Healthy, fed, no refreshed bonus. Values are percentages of the baseline rate.",
    "clock",
    "rates",
    "Rest",
    "Rate (%)",
    (["work", "move", "damage"] as const).map((k) =>
      series(k, percent, (n) =>
        pct(rates({ hp: 100, hunger: 100, rest: n })[k]),
      ),
    ),
  );
  add(
    "condition",
    "survival",
    "Injury and hunger",
    "Vary one meter at full rest while the other stays at 100. Work and damage have the same penalties.",
    "clock",
    "rates",
    "Meter value",
    "Work rate (%)",
    [
      series("HP", percent, (hp) =>
        pct(rates({ hp, hunger: 100, rest: 100 }).work),
      ),
      series("Hunger", percent, (hunger) =>
        pct(rates({ hp: 100, hunger, rest: 100 }).work),
      ),
    ],
  );
  add(
    "fitness",
    "survival",
    "Fitness and exertion",
    "Savings apply to the effort above idle metabolism.",
    "activity",
    "fitnessSaving",
    "Fitness level",
    "Extra effort saved (%)",
    [
      series("Fitness", skills, (l) => {
        p.skills.fitness = xp(l);
        return pct(fitnessSaving(p));
      }),
    ],
  );
  add(
    "leadership",
    "companions",
    "Companion capacity",
    "Maximum deployed followers at each Leadership level.",
    "party",
    "companionSlots",
    "Leadership level",
    "Slots",
    [
      series("Companions", skills, (l) => {
        p.skills.leadership = xp(l);
        return companionSlots(p);
      }),
    ],
  );
  add(
    "carrying",
    "progression",
    "Carrying milestones",
    "Additional slots before pack and field upgrades.",
    "inventory",
    "carryingBonus",
    "Carrying level",
    "Bonus slots",
    [
      series("Pack", range(1, Math.max(...carryingMilestones) + 2), (l) =>
        carryingBonus(xp(l)),
      ),
    ],
  );
  add(
    "looting",
    "progression",
    "Looting chance",
    "Bonus roll on opening a new chest. This is independent of gear rarity.",
    "chests",
    "lootChance",
    "Looting level",
    "Chance (%)",
    [
      series("Bonus", skills, (l) => {
        p.skills.looting = xp(l);
        return lootChance(p);
      }),
    ],
  );
  const alarms = skills.map((l) => {
    const colony = w.habitats.colonies[p.name];
    delete colony.alarm;
    colony.ready = 1;
    harvestComb(w, p, 1, l);
    return w.habitats.colonies[p.name].alarm!;
  });
  add(
    "beekeeping",
    "wildlife",
    "Hive defense",
    "Maximum simultaneous pursuers per incident. Colony size can limit this further.",
    "colonies",
    "harvestComb",
    "Beekeeping level",
    "Pursuers",
    [series("Bees", skills, (l) => alarms[l - 1].slots)],
  );
  return curves;
}

function stepUntil(w: World, done: () => boolean, limit: number) {
  const start = w.t;
  while (!done() && w.t - start < limit) {
    tick(w);
    drain(w);
  }
  return w.t - start;
}

function workshop(): Simulation {
  const rows: Simulation["rows"] = [];
  for (const tool of toolSlots) {
    const w = world(seed, true),
      p = w.players[0];
    Object.assign(p, {
      customized: true,
      wood: 1,
      stone: 2,
      flintStone: 1,
      treeResin: tool === "spear" ? 1 : 0,
      fiber: 2,
    });
    const head = toolHeads[tool];
    for (const key of [
      ...(fromFlake(tool) ? ["flake"] : []),
      head,
      "plantCord",
    ]) {
      command(w, p, { op: "makeComponent", key });
      if (!p.craft) throw Error("Could not start " + key);
      stepUntil(w, () => !p.craft, 400);
    }
    const preparation = w.t;
    command(w, p, { op: "assembleTool", key: tool + ":plantCord" });
    stepUntil(w, () => !p.craft, 400);
    const item = p.bag.find((s) => s?.id === tool);
    if (!item?.tool?.parts || item.tool.parts.head.id !== head)
      throw Error("Missing finished " + tool);
    rows.push({
      Tool: toolNames[tool],
      "Parts (s)": preparation / 20,
      "Total (s)": w.t / 20,
      "Plant uses": item.tool.hp,
      "Sinew uses": assembleTool(tool, "sinewCord").hp,
      "Woven uses": assembleTool(tool, "binding").hp,
    });
  }
  return {
    id: "sim:assembly",
    system: "system:crafting",
    title: "From raw materials to tools",
    source: source("tools", "tickCraft"),
    seeds: [seed],
    description: "Full command and tick simulation through a first assembly.",
    assumptions: [
      "Each tool starts in a fresh, healthy world with raw supplies in the pack. No travel, salvage or gathering time.",
      "Plant cord is made and fitted. Alternate lifetimes use the assembly preview on new components.",
    ],
    rows,
  };
}
function watches(): Simulation {
  const rows: Simulation["rows"] = [];
  const seeds = new Set<number>();
  for (const scenario of ["night-watch", "last-stand"] as const) {
    const w = preset(scenario).world,
      p = w.players[0];
    seeds.add(w.seed!);
    const risk = nightRisk(w, p);
    const t = stepUntil(w, () => w.t % dayTicks === 0, dayTicks);
    const report = p.lastWatch;
    if (!report || report.day !== risk.day)
      throw Error("No dawn report for " + scenario);
    rows.push({
      Preset: scenario,
      Seconds: t / 20,
      "Dusk score": risk.score,
      Sightings: report.sightings,
      Kills: report.kills,
      Wounded: report.wounded.length,
      Damaged: report.damaged.length,
      Destroyed: report.destroyed.length,
      Player: p.dead ? "Fallen" : "Alive",
    });
  }
  return {
    id: "sim:night",
    system: "system:night",
    title: "Defenses before dawn",
    source: source("playtest", "preset"),
    seeds: [...seeds],
    description:
      "Replay two authored night incidents through dawn and read the simulation’s own incident reports.",
    assumptions: [
      "No player input or respawn. Defenders and visitors act autonomously.",
      "These fixtures start at different times with different damage and equipment. Their outcomes are examples, not survival probabilities.",
    ],
    rows,
  };
}
function foodSources():Simulation{
  const rows:Simulation["rows"]=[];
  function row(label:string,ticks:number,food:number,wear:number) {
    if(!food || !ticks) throw Error("No output from "+label);
    rows.push({Source:label,"Seconds":round(ticks/20),Food:food,"Food/min":round(food*1200/ticks),"Knife wear":wear});
  }
  for(const job of ["food","farm"] as const){
    const w=preset("town").world,p=w.players[0];
    p.workers=1;
    p.specialists=[];
    p.residents=p.residents.filter(r=>!r.specialty).slice(0,1);
    p.buildings.find(b=>b.kind==="farm")!.level=1;
    // Keep crop readiness identical across labor trials. This measures the
    // harvesting window and the trip to storage, not a season's production.
    p.fields.tiles={};
    for(const id of starterPlot(w,p)){
      p.fields.tiles[id]={...soilAt(w,p,id),tilled:true,crop:"barley",sown:0,ripe:w.t+10};
    }
    p.residents[0].job=job;
    const initial=p.storage.food;
    stepUntil(w,()=>false,1200);
    row(job==="food"?"Forager":"Farmer",1200,p.storage.food-initial,0);
  }
  for(const species of ["squirrel","rabbit","fox","boar","buck"] as const){
    const w=preset("build").world,p=w.players[0];
    p.huntingKnife=20;
    const food=p.food;
    command(w,p,{op:"placeLight",key:"campfire",x:0,y:65});
    leaveCarcass(w,p,p,species);
    const drop=w.drops.filter(isCarcass).at(-1)!;
    const start=w.t;
    command(w,p,{op:"pickup",i:drop.id});
    command(w,p,{op:"processCarcass",key:"rawMeat",i:drop.id});
    stepUntil(w,()=>p.rawMeat>0,200);
    const meat=p.rawMeat;
    for(let i=0;i<meat;i++){
      command(w,p,{op:"campCraft",key:"food"});
      stepUntil(w,()=>!p.craft,120);
    }
    if(p.rawMeat)throw Error("Uncooked meat from "+species);
    row(species,w.t-start,p.food-food,20-p.huntingKnife);
  }
  return {id:"sim:food-sources",system:"system:survival",title:"Food from labor and game",source:source("carcass","tickProcessing"),seeds:[seed],
    description:"Resident food delivered in one minute and player output per minute of meat processing and cooking.",
    assumptions: ["One general worker on the town preset. Four barley cells ripen after ten ticks. Counts net storage changes over 1,200 ticks during harvest. This rate only applies while there are crops to collect.",
      "For each species, one seeded carcass at a lit campfire, fresh knife and level 1 Processing. Only meat is taken.",
      "Hunting rates exclude searches, combat, travel and setup. They measure processing capacity, not sustainable daily income."],rows};
}

function survival(): Simulation {
  const rows: Simulation["rows"] = [];
  for (const effort of [
    "Idle",
    "Walking",
    "Crafting",
    "Mining",
    "Loaded cart",
    "Melee",
  ] as const) {
    const w = world(seed, true),
      p = w.players[0];
    Object.assign(p, {
      customized: true,
      food: 8,
      hunger: 100,
      rest: 100,
      hungerTicks: 0,
    });
    p.storage.food = 0;
    for (let i = 0; i < dayTicks; i++) {
      w.t++;
      working(p, w.t, effort);
      tickPlayerNeeds(w, p);
      tickRest(w, p);
    }
    rows.push({
      Activity: effort,
      "Food eaten": 8 - p.food,
      "Hunger left": p.hunger,
      "Rest left": round(p.rest),
      "Final work %": pct(rates(p).work),
    });
  }
  return {
    id: "sim:food",
    system: "system:survival",
    title: "A day of continuous work",
    source: source("needs", "tickPlayerNeeds"),
    seeds: [seed],
    description:
      "One day of the player’s food and rest simulation for each sustained activity.",
    assumptions: [
      "Starts at dawn with full hunger and rest, eight meals and no Fitness XP.",
      "Only needs and rest advance. Constant effort is a stress test with no encounters, sleep or downtime.",
    ],
    rows,
  };
}
function flint(): Simulation {
  const seeds = [1, 17, 123, seed, 0xffffffff];
  const rows = seeds.map((key) => {
    const w = world(key, true),
      p = w.players[0];
    p.customized = true;
    const targets = questTargets(w, p, ["flintStone"], true);
    const n = targets.keys().next().value;
    if (!n || !("hits" in n)) throw Error("No starter flint on seed " + key);
    const supply = () =>
      w.nodes.filter(
        (d) => d.zone === p.zone && d.kind === "flintStone" && !d.ready,
      ).length;
    const start = supply();
    command(w, p, { op: "go", key: n.kind, x: n.x, y: n.y });
    const t = stepUntil(w, () => !!p.flintStone, 300);
    return {
      Seed: key,
      Before: start,
      "Target X": n.x,
      "Target Y": n.y,
      Ticks: t,
      Collected: p.flintStone,
      Remaining: supply(),
    };
  });
  return {
    id: "sim:flint",
    system: "system:terrain",
    title: "First flint in Home Vale",
    source: source("journal", "questTargets"),
    seeds,
    description:
      "Follow the nearest quest marker from the normal spawn in five different valleys.",
    assumptions: [
      "One unarmed gather command in a new campaign. Stop at first pickup or after 300 ticks.",
      "Each seed is an example. Five starts cannot prove reachability across every terrain seed.",
    ],
    rows,
  };
}
function combat(): Simulation {
  const w = world(seed, true),
    p = w.players[0];
  const hp = boarHealth(p.zone);
  const rows = weaponFamilies.map((f) => {
    const hit = weaponDamage(p, f);
    const novice = Math.ceil(hp / hit);
    const limit = 1000;
    while (proficiency(p, f).level < 10 && p.weaponXP[f] < limit)
      p.weaponXP[f]++;
    const trained = weaponDamage(p, f);
    return {
      Weapon: weaponNames[f],
      "Start damage": round(hit),
      "Hits at 1": novice,
      "Level 10 damage": round(trained),
      "Hits at 10": Math.ceil(hp / trained),
    };
  });
  return {
    id: "sim:combat",
    system: "system:combat",
    title: "Weapon damage benchmark",
    source: source("weapons", "weaponDamage"),
    seeds: [seed],
    description:
      "Compare damage against a " +
      hp +
      " HP target using the Home Vale boar’s health.",
    assumptions: [
      "Formula benchmark with one static target. Hits divide health by unrounded base damage and round up.",
      "No equipment bonuses, misses, armor or enemy actions. Proficiency is sampled independently at ranks 1 and 10.",
    ],
    rows,
  };
}
function gathering(): Simulation {
  const rows: Simulation["rows"] = [];
  for (const [resource, skill] of [
    ["tree", "logging"],
    ["rock", "mining"],
    ["herb", "foraging"],
  ] as const) {
    for (const rank of [1, 5, 10]) {
      const w = world(seed, true),
        p = w.players[0];
      p.customized = true;
      withTools(p, ["axe", "pickaxe"]);
      p.skills[skill] = (rank - 1) * skillStep;
      const n = w.nodes.find(
        (d) => d.zone === p.zone && d.kind === resource && !d.ready,
      );
      if (!n) throw Error("No home " + resource);
      Object.assign(p, { x: n.x, y: n.y });
      command(w, p, { op: "go", key: resource, x: n.x, y: n.y });
      while (!n.ready && w.t < 500) {
        continueHarvest(w, p);
        tick(w);
        drain(w);
      }
      const quantity = w.drops
        .filter((d) => d.source === resource && d.zone === p.zone)
        .reduce((sum, d) => sum + d.amount, 0);
      rows.push({
        Skill: skill,
        "Start level": rank,
        Resource: resource,
        Ticks: w.t,
        "Units dropped": quantity,
        Completed: n.ready ? "Yes" : "No",
      });
    }
  }
  return {
    id: "sim:gathering",
    system: "system:gathering",
    title: "Yield by starting skill",
    source: source("world", "strike"),
    seeds: [seed],
    description:
      "Use repeated harvest actions until one home deposit is exhausted.",
    assumptions: [
      "The player starts at the first matching node with ordinary tools and no equipment bonuses.",
      "Measure dropped units before collection, with a 500-tick limit. Skill XP can increase during the actions.",
    ],
    rows,
  };
}
function settlements(): Simulation {
  const rows = [0, 1, 5, 10, 20, 35].map((workers) => {
    const w = world(seed, true),
      p = w.players[0];
    w.t = 2 * dayTicks;
    p.customized = true;
    p.workers = workers;
    ensureResidents(p);
    const risk = nightRisk(w, p);
    const food = foodForecast(p);
    return {
      Residents: risk.residents,
      "Food per day": food.daily,
      "Reserve target": food.reserve,
      Threat: risk.score,
      Band: risk.label,
      "Deep cap": risk.deep,
    };
  });
  return {
    id: "sim:settlement",
    system: "system:town",
    title: "Population pressure",
    source: source("night-risk", "nightRisk"),
    seeds: [seed],
    description:
      "Day three forecast as the number of idle residents increases.",
    assumptions: [
      "Synthetic populations with the player at home. Hold the player and town at level one with no productive buildings.",
      "Read the food forecast and threat model before the first action. Ignore housing, staffing and travel constraints.",
    ],
    rows,
  };
}
function smelting(): Simulation {
  const rows: Simulation["rows"] = [];
  for (const recipe of ["copper", "tin", "bronze"] as const) {
    for (const workXP of [0, 1000]) {
      const w = world(seed, true),
        p = w.players[0];
      Object.assign(
        p,
        { customized: true, charcoal: 10 },
        industryRecipes[recipe].cost,
      );
      const b = {
        ...site("furnace", p.x, p.y + 40),
        level: 2,
        uid: p.nextSite++,
        workXP,
      };
      p.buildings.push(b);
      command(w, p, { op: "industryQueue", key: recipe, i: 1, y: b.uid });
      command(w, p, { op: "industryAuto", key: "charcoal", x: 1, y: b.uid });
      while (!b.finished?.[0] && w.t < dayTicks / 4) {
        w.t++;
        tickIndustry(w, p);
      }
      const stack = b.finished?.[0];
      if (stack?.id !== recipe)
        throw Error("Furnace did not complete " + recipe);
      rows.push({
        Recipe: recipe,
        "Initial XP": workXP,
        Seconds: w.t / 20,
        Ingots: stack.amount,
        Charcoal: 10 - p.charcoal,
        "XP earned": b.workXP - workXP,
      });
    }
  }
  return {
    id: "sim:smelting",
    system: "system:industry",
    title: "Furnace throughput",
    source: source("industry", "tickIndustry"),
    seeds: [seed],
    description:
      "Observe one unattended batch at two station experience values.",
    assumptions: [
      "Start with a cold tier-two furnace, exact inputs and ten charcoal. The operator stays nearby to auto-fuel.",
      "Only production ticks advance. Stop at the first output. Time excludes ore extraction and any earlier refining.",
    ],
    rows,
  };
}
export async function simulate(): Promise<{
  curves: Curve[];
  simulations: Simulation[];
  social: ReturnType<typeof socialStudy>;
}> {
  const social = socialStudy();
  const plots = fieldStudy();
  const fieldSource = source("fields", "tickFieldwork");
  return {
    social,
    curves: [
      ...curvesFromRules(),
      {
        id: "curve:field-soil",
        system: "system:survival",
        title: "Fertility through two years",
        description: "Four identical plots start in spring at season zero. The lines track mean soil fertility after each season. See Crop rotation and harvests for the work, compost and food behind each line.",
        source: fieldSource,
        xLabel: "Seasons elapsed",
        yLabel: "Mean fertility (0–100)",
        series: plots.map(({ label, start, rows }) =>
          series(label, range(0, rows.length), n => n ? rows[n - 1]["Ending fertility"] : start)),
      },
      {
        id: "curve:field-food",
        system: "system:survival",
        title: "Food from four planting plans",
        description: "Cumulative food collected by each four-cell plot before meals and spoilage. Flax yields fiber, so a rotation can hold soil fertility yet produce fewer meals than another plan.",
        source: fieldSource,
        xLabel: "Seasons elapsed",
        yLabel: "Food harvested",
        series: plots.map(({ label, rows }) =>
          series(label, range(0, rows.length), n => rows.slice(0, n).reduce((sum, row) => sum + row.Food, 0))),
      }
    ],
    simulations: [
      workshop(),
      watches(),
      survival(),
      foodSources(),
      flint(),
      combat(),
      gathering(),
      settlements(),
      smelting(),
      {
        id: "sim:field-plans",
        system: "system:survival",
        title: "Crop rotation and harvests",
        source: fieldSource,
        seeds: [seed],
        description: "Compare four planting plans on the same four cells over two years. Each row covers one season. Barley and peas produce food, flax produces fiber and fallow leaves the soil unplanted.",
        assumptions: [
          "Each plan starts with the same hand hoe, seed stock and soil. Use normal crop growth times with one planting per growing season. Rotation alternates barley, peas and flax. Rested soil substitutes fallow for flax.",
          "Only the compost trial begins with 24 prepared doses. Treat each eligible cell after harvest. Every plan clears weeds before harvest and rests through winter.",
          "Fertility is the four-cell mean. Work counts active tool and tending time at 20 ticks per second. Travel, gathering supplies, hunger, spoilage, residents and visitors are outside this comparison.",
          "These measurements describe the game rules. The soil score and harvest amounts are game balance values.",
        ],
        rows: plots.flatMap(plot => plot.rows),
      },
      {
        id: "sim:crop-loss",
        system: "system:survival",
        title: "Fences, wildlife and raiders",
        source: source("fences", "raidCrops"),
        seeds: [seed],
        description: "Follow one visitor approaching the same unguarded barley plant. Compare clear ground with an open or closed gate. A closed gate can buy time for defenders.",
        assumptions: [
          "At eight hours after dawn, start one rabbit or one raider three cells east of the crop. Each trial ends at the first crop loss or after 30 seconds.",
          "Build four connected panels and convert the eastern panel to a gate in the fenced trials. Wood is the total build cost. No guards, town wall, repairs or player intervention.",
          "A rabbit approaches ripe barley. The raider encounters either a growing plant past halfway or a ripe one. Each row measures a single visit, so it cannot predict the frequency of attacks.",
        ],
        rows: enclosureStudy(),
      },
      {
        id: "sim:social-month",
        system: "system:social",
        title: "A month of resident interactions",
        source: source("social", "tickSocial"),
        seeds: [social.seed],
        description: "Count new incidents between the residents of a single settlement.",
        assumptions: [
          "The town preset starts with residents in speaking range and the founder across the clearing.",
          "Only the social clock advances. Positions, food, jobs and threats stay fixed. No player commands run.",
          "Daily counts include each locally generated incident once, even when several people discuss it.",
        ],
        rows: social.days.map(d => ({
          Day: d.day, Incidents: d.events, Participants: d.participants,
        })),
      },
    ],
  };
}
