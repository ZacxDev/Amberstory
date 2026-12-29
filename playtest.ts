import { validRack } from "./tanning.ts";
import {rivalKit} from "./rivals.ts";
import {seedLegacyFarm,restoreFields} from "./fields.ts";
import {restoreFences} from "./fences.ts";
import { restoreSeasons } from "./seasons.ts";
import {validateJourneys} from "./departures.ts";
import { syncPantry, restorePantry } from "./pantry.ts";
import {ensureCrossing} from "./regional.ts";
import {publicStages} from "./public-works.ts";
import {assignRegional,restoreStaff} from "./regional-staff.ts";
import {restoreCommerce} from "./commerce.ts";
import {restoreSocial,socialEvent,tell} from "./social.ts";
import {actorId,merchantId,residentId} from "./social-identity.ts";
import {restoreCivilians} from "./civilian-state.ts";
import {restoreDiplomacy} from "./diplomacy.ts";
import {restorePublicWorks} from "./public-works.ts";
import { restoreResin } from "./pine-resin.ts";
import { leaveCarcass, isCarcass, restoreCarcasses } from "./carcass.ts";
import {validControl} from "./control-save.ts";
import { benchParts,forgeParts,isForgePart } from "./workshop-parts.ts";
import { restoreTerrain } from "./terrain-state.ts";
import { assembleTool, validRecovered, wearCondition } from "./axe-model.ts";
import {validRubble} from "./night-damage.ts";
import {validWatch, recordNightArrival} from "./night-report.ts";
import { validNightSnapshot } from "./night-risk.ts";
import {validThrows} from "./thrown.ts";
import {restoreWeapons, validWeapons} from "./weapons.ts";
import {setPriorities} from "./residents.ts";
import {firstFree} from "./inventory.ts";
import { updateMetalwork } from "./metal-saves.ts";
import {retireBenchForging,validIndustry,validIndustryOutput} from "./industry.ts";
import {smithOutput} from "./smith.ts";
import {isWorks,works} from "./works.ts";
import {growthExample} from "./resource-calendar.ts";
import {nightTick} from "./night.ts";
import {restoreRest,validRest} from "./sleep.ts";
import {dayTicks} from "./clock.ts";
import {restoreLighting,validLighting} from "./lighting.ts";
import { dens, provinces, goodKeys } from "./field-data.ts";
import { validWorkItem } from "./work-slot.ts";
import {restorePaths,fitTownPaths} from "./path-migration.ts";
import { validField, restoreColonies } from "./regional.ts";
import { validParty, partyCommand } from "./party.ts";
import { validEscort } from "./escort.ts";
import { outputSlots } from "./craft-site.ts";
import { personalSlots } from "./exchanges.ts";
import { validSlots, validSpecial, isSpecial } from "./chests.ts";
import { wagonItem } from "./inventory.ts";
import { drain } from "./feedback.ts";
import { openChest, detachChest } from "./chests.ts";
import { restoreChests, validChests } from "./treasure.ts";
import { cartState, validCart, carriedWheels, waitingWheels, parkedParts } from "./cart.ts";
import { axeHits, restoreCamps, validCamps } from "./camps.ts";
import { restoreTents } from "./tent.ts";
import { setupRoom } from "./construction.ts";
import { syncStorage, restoreStorage } from "./storage.ts";
import { tutorialState, rescueVictory } from "./tutorial.ts";
import { restoreRescue, validRescue, mossSpot, tickRescue, regroupTicks } from "./rescue.ts";
import { woodworkingGoal, bronzeSawGoal, objective } from "./journal.ts";
import { wagonObjective } from "./wagon-objective.ts";
import { grantKit, grantWorkerTool, grantSpear } from "./armory.ts";
import { restoreTown, quiverSize } from "./military.ts";
import { issueKits, kitRecipes, validArmory, type KitId } from "./armory.ts";
import {
  rollGear,
  gems,
  validGear,
  discoverSets,
  setNames,
  validKnownSets,
} from "./gear.ts";
import { gearStack, restoreLoot, treasures } from "./treasure.ts";
import { skillNames, skillStep } from "./progression.ts";
import { migrateQuests } from "./quest-rewards.ts";
import { routeSnapshot, restoreRoute } from "./resident-routing.ts";
import {
  world,
  command,
  restoreEnemyLevels,
  extendValley,
  clearWestTrail,
  schedule,
  mob,
  names,
  plans,
  resources,
  site,
  type World,
  type Kind,
  type Site,
} from "./world.ts";
import { rescueMoss, ensureResidents, workerJobs } from "./residents.ts";
import { validCraft, validCondition } from "./tools.ts";
import {
  bindBag,
  materials, bagTotal,
  maxStack,
  isMaterial, validAmount,
  legacyCapacity,
  packs,
} from "./inventory.ts";
import { catalog, isTool, toolSlots, type Condition } from "./equipment.ts";
import { duration, stages, supplied } from "./construction.ts";

export const scenarios = {
  riverbank: ["River gravel","Walk the exposed bar, pick flint and inspect terrain with F8.","flintStone"],
  "flint-trail": ["Beyond the home bank","Home Vale is picked clean. Follow the east trail to find another gravel bar.","trail-sign-town"],
  "fall-near":["A helping hand","The founder is poisoned. Take over as Fern and bring one food to revive them.","status-heal"],
  "fall-away":["Far from home","The founder falls in the Maplewilds. Track the rescue and travel from home.","trail-sign-town"],
  "fall-all":["Everyone falls","Watch the emergency recovery when nobody can take control.","rest-bed"],
  "night-watch":["Last spear","Resume to watch Reed break his spear and keep fighting. Open Defense to check the watch.","kit-woodenSpear"],
  "last-stand":["After the fall","Take control of the next survivor. If everyone falls, recover at home and revive them with food. Check Defense at dawn.","status-guard"],
  roads: ["Pave the town", "Open Build → Paths. Paint a dirt trail, upgrade it to cobblestone, then pull your handcart along it.", "trail-sign-town"],
  companions:["Lead a party","In Town, open Fern’s Companion tab. Pick Mine copper and join up. Bring a defender to Willowfen.","avatar-pickaxe"],
  "party-copper":["Copper expedition","Watch Fern mine copper. Open her inventory or head home to unload.","copperOre"],
  "party-defense":["Protect the leader","Reed is guarding you. Watch him intercept the slime while Fern regroups.","kit-woodenSpear"],
  "hive": ["Guarded hive","Inspect the combs. Harvest the surplus, retreat from the bees and check the field satchel.","beehive"],
  "batch-handoff": ["Pass the work to Fern","Queue bindings at the bench and walk away. Fern will fetch town supplies and finish the batch.","binding"],
  "flail-novice": ["First swing","Resume and fight the slime with a novice flail. Swap to the club or a belt tool in Equipment.","stone-flail"],
  "flail-master": ["Flail mastery","Resume the same fight at flail level 10. Compare the equipped weapon in Skills.","stone-flail"],
  "compare-gear": ["Compare equipment","Inspect the Hafting Bench. Hover or tap a recipe picture to compare it with your equipment.","haft"],
  "held-work": ["Hands on","Choose Split. Work starts when idle. Pause or resume at the bench.","split-plank"],
  "craft-priority": ["Crafting priority","Fern has a binding order and Crafting above Foraging. Watch her reach the bench and deliver to storage.","binding"],
  "crossing-exits": ["Crossing paths","Click Willowfen beyond the Maplewilds exit. Travel should follow your chosen path.","willow"],
  "busy-day": ["A hard day’s work","Chop trees, mine or build. Open the clock to compare rest and food demand.","rest-bed"],
  "bench-upgrade": ["Resume a bench upgrade", "Open the Trestle Bench. Inspect the hammer icon, deliver the rest and hold to upgrade.", "bench"],
  "bench-practice": ["Workshop experience", "Split wood or make a binding to reach station level 2. Collect the batch from the tray.", "binding"],
  splitting: ["Split your first planks", "Open the Trestle Bench. Split 4 wood with your axe, then collect 2 planks.", "plank"],
  "copper-bank": ["Western copper", "Mine the red seam, collect its ore and meet Flint with 6 food.", "copperOre"],
  alloying: ["Alloy furnace", "Smelt tin with charcoal at the upgraded furnace, then combine tin and copper.", "tinOre"],
  "bronze-saw": ["Fit a bronze saw", "Visit the Trestle Bench with a hammer, 2 bronze and 1 wood.", "bronze"],
  sawmill: ["Saw planks", "Use the installed bronze saw to turn 4 wood into 4 planks. Collect them from the tray.", "plank"],
 artisans:["Tools of the trade","Choose the Hafting Bench or Leatherworker’s Frame in Build.","haft"],
 smelting:["Copper works","Smelt the ore, fuel the furnace and upgrade your gear bench.","furnace"],
 bronzework:["The Bronze Age","Cast ten bronze ingots with Flint, then upgrade a workshop.","bronze"],
 sunrise:["Sunrise","Watch the light rise and the early shift begin.","sunrise"],
 sunset:["Sunset","Place lamps before the darkness. Press L to survey the town.","sunset"],
 midnight:["Midnight","Inspect local lights and the unprotected part of town.","midnight"],
 exhaustion:["Exhausted","Compare work and movement. Visit a bed or open the clock.","rest-bed"],
 sleeping:["Bedtime","Click the bedroll or clock. Sleep until dawn.","nap-bed"],
 regrowth:["Calendar regrowth","Look for saplings, fresh shoots and recovering stone deposits.","young-tree"],
 "fen-night":["Willowfen after dark","Watch night patrols from the home trail. Dodge the warning circles and retreat to the exit.","drownedlantern"],
 "night-hunt":["Night hunt","Look for nocturnal visitors. Use L to light your torch.","nightfang"],

  tusker: [
    "Amber Tusker",
    "Dodge the charge near a tree. Open B → Sets after victory.",
    "tusker",
  ],
  matriarch: [
    "Mossback Matriarch",
    "Flank the shell. Step out of the sweep, then close in.",
    "matriarch",
  ],
  briarking: [
    "Briar King",
    "Strike the roots and dodge the ground warnings.",
    "briarking",
  ],
  titan: [
    "Geode Titan",
    "Break the crystals first. A working pickaxe adds damage.",
    "titan",
  ],
  "crossing-wild":["Reclaim King’s Crossing","Clear the five monsters east of the crossroads. Check the trails for safe approaches.","wolf"],
  "crossing-build":["Bridge the river","Open Build, choose Timber bridge and place it at the southern marker. Deliver supplies and hold to hammer each stage.","plank"],
  "crossing-trade":["Open a stall","Select your stall, manage it and list a lot for sale. Assign a merchant to keep selling when you leave.","produce-stall"],
  "crossing-night":["Keep watch","Protect the stocked stall until dawn. Add light or assist the guard.","lamppost"],
  "social-meeting":["First impressions","Open Relationships in Diplomacy. Talk with a nearby resident.","npc5"],
  "social-rumor":["News travels","Ask a witness what happened, then compare the accounts in your journal.","fieldbook"],
  "social-repair":["Make amends","Visit the person you wronged and offer restitution.","gold"],
  "social-merchant":["A wary merchant","Compare the merchant’s response to the founder and another member.","handcart"],
  "social-conflict":["Protect the peace","Inspect a resident and review the consequences of hostility.","kit-woodenSpear"],
  "social-treaty":["Neighbors","Review agreements and offer a trade accord.","fieldbook"],
  marketday: [
    "Market Day",
    "Open B → Trade. Deliver supplies and choose a reward under Sets.",
    "produce-stall",
  ],
  tailoring: [
    "Regional workshop",
    "Open B to tailor sets, make permanent improvements or reforge a piece.",
    "fieldbook",
  ],
  "supply-cache": [
    "Scattered supplies",
    "Break the cache. Collect each personal drop with F or a click.",
    "crate",
  ],
  "camp-loot": [
    "Abandoned tent · Finds",
    "Enter the tent to search it or dismantle it outside with your axe.",
    "tent",
  ],
  "camp-empty": [
    "Abandoned tent · Empty",
    "Look inside, then recover construction supplies outside with your axe.",
    "avatar-axe",
  ],
  "camp-monsters": [
    "Abandoned tent · Ambush",
    "Enter prepared to fight. Retreat through the flap or break the tent from outside.",
    "slime",
  ],
  escort: [
    "Escort rescue",
    "Reed is in danger on the west trail. Bring food and revive him if he falls.",
    "kit-woodenSpear",
  ],
  watch: [
    "Town watch",
    "Attack a boar near Reed. The watch ignores calm animals.",
    "boar",
  ],
  "loaded-cart": [
    "Haul a chest home",
    "Pull the loaded cart west to Home. Place the chest on clear ground nearby.",
    "handcart",
  ],
  fletcher: [
    "Train a fletcher",
    "Choose Ivy in Town and assign Fletcher to start arrow production.",
    "kit-fletcherKnife",
  ],
  forge: [
    "Ember’s forge",
    "Click the anvil to upgrade your spear or forge a beret from a pattern.",
    "forge-0",
  ],
  jeweler: [
    "Set a gem",
    "Click the jeweler’s bench. Try amber in your beret and a ruby in your spear.",
    "jeweler",
  ],
  parry: [
    "Spear parry",
    "Resume while facing the wolf to deflect its first bite. Restart to repeat.",
    "avatar-spear",
  ],
  cart: [
    "Wagon workshop",
    "Make two wheels, assemble the handcart and hitch it. Bring a chest home from the Maplewilds.",
    "wagonshop",
  ],
  priorities: [
    "Work priorities",
    "Drag Build above Forager. Place the weaving station beside the rack.",
    "avatar-hammer",
  ],
  depleted: [
    "Picked clean",
    "Assign Fern as Forager with every wild food patch already harvested.",
    "mushroom",
  ],
  reeds: [
    "River reeds",
    "Gather reeds and ferns while Fern searches for food.",
    "reed",
  ],
  weaving: [
    "A basket for Fern",
    "Weave a basket, collect it at the station and transfer it to Fern nearby.",
    "weaver",
  ],
  bedroll: [
    "A bedroll for Fern",
    "Enter the tent to place a second bedroll and open the pouch.",
    "bedroll",
  ],
  storage: [
    "Storage tour",
    "Move supplies at a shelf and inspect the other containers in Town.",
    "crate",
  ],
  storehouse: [
    "Build a storehouse",
    "Build storage after training the fletcher.",
    "storehouse",
  ],
  forage: [
    "Fern’s first delivery",
    "Assign Forager and watch the first food arrive.",
    "npc5",
  ],
  reed: [
    "First patrol",
    "Invite Reed in the Maplewilds, then assign Spearman in Town.",
    "kit-woodenSpear",
  ],
  "rescue-wave": ["Incoming wolves", "Resume to watch the first wave approach. Follow the arrows and fight near Moss.", "wolf"],
  "rescue-regroup": ["Five seconds to regroup", "Resume, then face two wolves and a slime. Leave the Maplewilds to retreat.", "slime"],
  rescue: [
    "Rescue Moss",
    "Walk north and help Moss drive off two waves.",
    "kit-bow",
  ],
  archery: [
    "Moss’s bow",
    "Equip the spare bow, shoot a boar and craft arrows.",
    "kit-bow",
  ],
  breach: [
    "Wall breach",
    "A wounded guard, an empty quiver and militia on defense.",
    "kit-woodenSpear",
  ],
  military: [
    "Garrison",
    "Watch two spearmen and an archer defend the east wall.",
    "kit-ironSpear",
  ],
  supply: [
    "Arrow supply",
    "Watch the fletcher fill a quiver and build reserves.",
    "kit-arrows",
  ],
  hunger: [
    "Food shortage",
    "Refill storage or assign a farmer to feed the town.",
    "kit-basket",
  ],
  willowfen: [
    "Willowfen",
    "Explore the boardwalk, gather reeds and follow the north trail to King’s Crossing.",
    "willow",
  ],
  ridge: [
    "Moonstone Ridge",
    "Mine ironstone near the old mine. Travel south to King’s Crossing or west to Whisperwood.",
    "ridge-mine",
  ],
  explore: [
    "Beyond the gate",
    "Fern is working. Follow the east trail to meet Reed.",
    "npc0",
  ],
  loot: [
    "Trail chest",
    "Try moving supplies between your pack and a shared trail chest.",
    "trail-closed",
  ],
  "repair-lesson": [
    "Reed’s spare spear",
    "Visit your workbench to repair and salvage a spare spear.",
    "binding",
  ],
  gear: [
    "Equipment workshop",
    "Repair the worn spear, salvage a spare and choose a learned improvement at the workbench.",
    "bench",
  ],
  sets: [
    "Equipment sets",
    "Equip two, then four pieces of a set. Check Skills after removing them.",
    "avatar-spear",
  ],
  duel: [
    "Combat feedback",
    "Hold Space to see damage numbers and the slime’s health bar.",
    "slime",
  ],
  "crowded-sites": [
    "Busy building sites",
    "Hover or tap a marker for details. Deliver to the bundle markers and hold a hammer to build.",
    "status-build-flint",
  ],
  "xp-stream": [
    "Rapid XP gains",
    "Press F four times to collect the logs. Watch player, Logging and Carrying XP roll into the next level.",
    "logs",
  ],
  "quest-reward": [
    "Quest reward",
    "Invite Fern at the gate. Your gift is ready.",
    "npc5",
  ],
  "level-up": [
    "Player level-up",
    "Pick a branch for the last XP before Level 2.",
    "branch",
  ],
  "skill-up": [
    "Skill level-up",
    "Pick a branch to reach Foraging Level 2.",
    "mushroom",
  ],
  combo: [
    "Combined rewards",
    "Press F near the logs for quest, level and skill rewards.",
    "logs",
  ],
  "level-10": [
    "Level 10",
    "Press F for player and Carrying milestones.",
    "logs",
  ],
  "level-20": ["Level 20", "Press F to compare the second tier.", "logs"],
  "level-30": ["Level 30", "Press F for both crowned celebrations.", "logs"],
  "before-fern": [
    "Before Fern",
    "Finish the tent in one hit, then gather 3 food.",
    "tent",
  ],
  recruitment: [
    "First recruitment",
    "Fern has a free bed. Gather 3 food and invite her.",
    "npc5",
  ],
  fresh: [
    "Fresh start",
    "Empty pack and tool slots. Gather by hand.",
    "branch",
  ],
  "flint-axe": ["Component workshop", "Build all four tools from raw materials. Compare cords and salvage worn parts.", "axeHead"],
  "spear-resin": ["Resin and cord", "Inspect amber beads on a standing pine, loosen them and gather raw resin for the flint spear.", "spearPoint"],
  "dressing-small": ["Small game dressing", "Compare a squirrel and rabbit. Press F or click each animal and hold to collect all portions.", "rabbit-rest"],
  "dressing-large": ["Large game dressing", "Compare a boar and buck. Harvest all portions and check the knife after each.", "buck-rest"],
  "throw-chain": ["Throwing practice", "Throw the equipped spear. Each new press throws the strongest spare, then pebbles and sticks. Recover the first spear to ready it again.", "spearPoint"],
  "spear-hunt": ["First throw", "Use the weapon button to switch to ranged. Click a rabbit, then recover your spear and dress the carcass.", "spearPoint"],
  "small-game": ["Small game", "Throw pebbles at squirrels and birds. Compare sticks in Equipment and watch for startled animals.", "pebble"],
  "deer-hunt": ["Buck and doe", "Compare hit chances with the bow. Hunt the antlered buck and collect bone and antler.", "deer0"],
  "worn-binding": ["Replace a binding", "Open the warning above Character. Select the axe, choose Sinew cord and hold to replace the worn binding.", "sinewCord"],
  craft: [
    "First crafting",
    "Open Character → Craft to assemble a flint axe from prepared parts.",
    "avatar-axe",
  ],
  build: ["First construction", "Place and build a tanning rack.", "rack"],
  "settlement-clearing": ["Open clearing", "Compare the Town icon before the first shelter is built.", "settlement-clearing"],
  "settlement-tent": ["First shelter", "One hide tent. Compare the Town panel and map at the same town XP.", "settlement-tent"],
  "settlement-camp": ["Tent camp", "Two tents and a bench. The camp still has no cottages.", "settlement-camp"],
  "settlement-hamlet": ["Timber hamlet", "A timber cottage joins the tents at the same town XP.", "settlement-hamlet"],
  "settlement-village": ["Craft village", "Two cottages and a workshop. Inspect Town and the map.", "settlement-village"],
  "settlement-town": ["Town hall", "A hall among cottages and a workshop. Compare the other settlements at the same XP.", "settlement-town"],
  town: ["Established town", "Manage jobs, homes and daily meals.", "settlement-hamlet"],
  raid: [
    "Raid preparation",
    "Defenses are ready. Call a wave in Defense.",
    "tower",
  ],
  large: [
    "Large settlement",
    "Assign jobs across a town of 200 residents.",
    "settlement-village",
  ],
} as const;
export type Scenario = keyof typeof scenarios;
// Keep public links and existing checkpoints stable while grouping the F8 menu.
export const scenarioGroups = {
  Relationships:["social-meeting","social-rumor","social-repair","social-merchant","social-conflict","social-treaty"],
  "First steps": [
    "fresh",
    "flint-axe",
    "craft",
    "spear-resin",
    "worn-binding",
    "build",
    "before-fern",
    "bedroll",
    "recruitment",
    "quest-reward",
    "forage",
    "depleted",
    "reeds",
    "weaving",
    "priorities",
  ],
  Exploration: [
    "dressing-small",
    "dressing-large",
    "spear-hunt",
    "throw-chain",
    "small-game",
    "deer-hunt",
    "riverbank",
    "flint-trail",
    "tusker",
    "matriarch",
    "briarking",
    "titan",
    "crossing-wild","crossing-build","crossing-trade","crossing-night",
    "marketday",
    "tailoring",
    "willowfen",
    "ridge",
    "explore",
    "loot",
    "supply-cache",
    "camp-loot",
    "camp-empty",
    "camp-monsters",
    "escort",
    "reed",
    "rescue",
    "rescue-wave",
    "rescue-regroup",
    "archery",
    "fletcher",
    "storehouse",
    "storage",
  ],
  Workshops: ["bench-upgrade","bench-practice",
    "splitting", "artisans", "repair-lesson", "copper-bank", "smelting",
    "alloying", "bronzework", "bronze-saw", "sawmill", "cart", "loaded-cart",
  ],
 "Time and light":["fall-near","fall-away","fall-all","night-watch","last-stand","sunrise","sunset","midnight","exhaustion","sleeping","regrowth","night-hunt","fen-night"],
  Equipment: ["gear", "sets", "forge", "jeweler", "parry", "duel"],
  "Town and defense": [
    "watch",
    "town",
    "large",
    "hunger",
    "supply",
    "military",
    "breach",
    "raid",
  ],
  "Field tests": ["roads","companions","party-copper","party-defense","hive","batch-handoff","crossing-exits","busy-day","compare-gear","held-work","craft-priority","flail-novice","flail-master"],
  HUD: [
    "settlement-clearing",
    "settlement-tent",
    "settlement-camp",
    "settlement-hamlet",
    "settlement-village",
    "settlement-town",
    "crowded-sites",
    "xp-stream",
  ],
  Rewards: [
    "level-up",
    "skill-up",
    "combo",
    "level-10",
    "level-20",
    "level-30",
  ],
} as const satisfies Record<string, readonly Scenario[]>;
export const isScenario = (key: string): key is Scenario =>
  typeof key === "string" && Object.hasOwn(scenarios, key);
export const speeds = [0.5, 1, 2, 5];
export const activeKey = "maple.playtest.2";
export const refusedKey = activeKey + ".refused";
// The active slot is about to be written. If it holds a test this version cannot
// read, set the original aside first. Throws when it cannot be kept, so that
// nothing is saved over it. True means a copy was made.
export function protectActive(store: Pick<Storage, "getItem" | "setItem">) {
  const raw = store.getItem(activeKey);
  if (!raw) return false;
  try {
    decodeRun(raw);
    return false;
  } catch {
    let key = refusedKey;
    for (let n = 2; store.getItem(key) && store.getItem(key) !== raw; n++) key = refusedKey + "." + n;
    store.setItem(key, raw);
    return true;
  }
}
export const namedPrefix = "maple.playtest.1.named.";
export const automaticPrefix = activeKey + ".auto.";

export type Run = {
  origin?: {id:string; title:string; sourceHash:string};
  completed?: boolean;
  version: 1;
  scenario: Scenario;
  world: World;
  speed: number;
  paused: boolean;
};

export function preset(scenario: Scenario): Run {
  const run = makePreset(scenario);
  // Record the starting kit without paying tutorial rewards on entry.
  const hero=run.world.players[0];
  for (const tool of toolSlots) {
    if (!hero.crafted[tool]) continue;
    for (const stage of ["gather","craft","equip"] as const)
      hero.questHistory[`${stage}_${tool}`] ??= -1;
  }
  for(const p of run.world.players){fitTownPaths(p); syncPantry(p,run.world.t);seedLegacyFarm(run.world,p);}
  return run;
}
function makePreset(scenario: Scenario): Run {
  if(scenario.startsWith("social-")){
    const run=preset(scenario==="social-merchant"?"marketday":"town"),w=run.world,p=w.players[0];
    run.scenario=scenario;
    run.paused=true;
    p.gold=Math.max(35,p.gold);p.food=Math.max(5,p.food);
    if(scenario==="social-treaty"){const neighbor=w.players[1]; const n=Math.min(20,neighbor.wood); neighbor.wood-=n;neighbor.storage.wood+=n;command(w,p,{op:"gift",i:1});return run;}
    const shop=scenario==="social-merchant";
    if(shop){p.x=-80;p.y=78;w.habitats.crossingSeeded=true}
    else {p.x=0;p.y=65;}
    const [a,b,c]=p.residents;
    for(const [i,r] of p.residents.entries()){
      // Keep both escorts in trading range, clear of the merchant and cart.
      r.x=shop?p.x-10:p.x-55+53*i;
      r.y=shop?p.y+(i===0?40:-40):p.y+32;
      if(shop)r.escort={zone:p.zone,protectedUntil:0};
    }
    const actor=actorId(p),target=shop?merchantId(w):residentId(p,a);
    if(scenario==="social-repair"||shop)socialEvent(w,"harm",actor,target,p,[]);
    if(scenario==="social-rumor"){
      const id=socialEvent(w,"harm",residentId(p,c),target,aZone(),[residentId(p,b)]);
      tell(w,id,residentId(p,b),actor);
    }
    function aZone(){return {x:a.x,y:a.y,zone:p.zone}}
    return run;
  }
  if(scenario!=="crossing-exits"&&scenario.startsWith("crossing-")){
    const run=preset("marketday"),w=run.world,p=w.players[0];
    run.scenario=scenario;
    run.paused=scenario==="crossing-night";
    w.t=9000;
    if(scenario==="crossing-wild"){ensureCrossing(w);return run;}
    w.habitats.crossingSeeded=true;
    if(scenario==="crossing-build"){
      Object.assign(p,{x:45,y:230,wood:18,stone:12,plank:6});
      return run;
    }
    Object.assign(p,{x:-185,y:175,wood:10});
    command(w,p,{op:"publicBuild",key:"stall",x:-230,y:175});
    const stall=w.publicWorks.sites[0];
    Object.assign(stall,{stage:publicStages.stall.length,hp:stall.maxHP,built:true});
    const guard=p.residents[0];
    guard.militia=true;
    grantSpear(p,guard);
    if(scenario==="crossing-night"){
      command(w,p,{op:"stallList",key:"wood",i:stall.id,x:p.bag.findIndex(s=>s?.id==="wood"),y:12,cells:[4]});
      assignRegional(w,p,stall.id,guard.id,"guard");
      Object.assign(guard,{x:-255,y:160,escort:{zone:p.zone,protectedUntil:0}});
      w.t=23980;
    }
    return run;
  }
  if (scenario==="rescue-wave" || scenario==="rescue-regroup") {
    const run=preset("rescue"), w=run.world, p=w.players[0];
    run.scenario=scenario;
    run.paused=true;
    Object.assign(p,{x:mossSpot.x+45,y:mossSpot.y+30});
    tickRescue(w,p);
    if (scenario==="rescue-regroup")
      Object.assign(p.rescue,{wave:2,nextAt:w.t+regroupTicks});
    return run;
  }
  if (scenario==="fall-near" || scenario==="fall-away" || scenario==="fall-all") {
    const run=preset("repair-lesson"),w=run.world,p=w.players[0];
    run.scenario=scenario; run.paused=false;
    Object.assign(p,{x:0,y:65,hp:1,poisonTicks:18,wood:8,food:3,gold:10});
    if(scenario==="fall-away"){
      p.zone="Outskirts";p.x=-510;p.y=-120;
      if (!p.discoveries.includes(p.zone))p.discoveries.push(p.zone);
    }
    for(const [i,r] of p.residents.entries()){
      Object.assign(r,{x:i?312:45,y:65,rescue:false,job:"idle",hp:scenario==="fall-all"?0:100,wounded:scenario==="fall-all",fallen:scenario==="fall-all"});
      r.personal=[{id:"food",amount:2},null,null,null,null,null];
    }
    return run;
  }
  if(scenario==="night-watch"||scenario==="last-stand"){
    const run=preset("repair-lesson"), w=run.world, p=w.players[0];
    const fallen=scenario==="last-stand";
    run.scenario=scenario;
    run.paused=!fallen;
    w.t=dayTicks*3-(fallen?460:1300);
    p.autoIssue=false;
    Object.assign(p,{x:150,y:60,food:6,wood:16,stone:12,arrival:w.t+5000,nextMeal:w.t+dayTicks});
    const [fern,reed]=p.residents;
    Object.assign(fern,{x:80,y:65,hp:fallen?1:100,status:"Resting"});
    Object.assign(reed,{x:30,y:5,hp:fallen?1:100});
    if(reed.kit.weapon&&"hp" in reed.kit.weapon)reed.kit.weapon.hp=1;
    const m=mob(p.name,"slime",0,5,1);
    Object.assign(m,{species:"shadowslime",hp:24,full:24,expires:dayTicks*3});
    w.mobs.push(m);
    recordNightArrival(w,p);
    w.habitats.nightDue[p.name]=w.t+1800;
    if(fallen){
      p.hp=0;p.dead=true;p.loss="No supplies lost in this exercise";
      const tent=p.buildings.find(b=>b.uid===fern.home)!;
      tent.raidDamage=35;
    }
    return run;
  }
  if (scenario === "roads") {
    const run = preset("cart"), p = run.world.players[0];
    run.scenario = scenario;
    p.stone = 16;
    p.storage.stone = 84;
    Object.assign(p.questHistory, { wheel: 25, handcart: 26 });
    Object.assign(p.cart, { built: true, zone: p.name, x: p.x + 70, y: p.y });
    syncStorage(p);
    return run;
  }
  if(["companions","party-copper","party-defense"].includes(scenario)){
    const run=preset("town"), w=run.world, p=w.players[0];
    run.scenario=scenario;
    p.skills.leadership=100;
    grantWorkerTool(p,"pickaxe");grantKit(p,"woodenSpear");
    p.food=6;
    syncStorage(p);
    if(scenario!=="companions"){
      for(const [i,key] of ["copperOre","defend"].entries()){
        partyCommand(w,p,{op:"partyJobs",i,key});
        partyCommand(w,p,{op:"partyJoin",i});
      }
      Object.assign(p,{zone:"Willowfen",x:-540,y:-213});
      p.discoveries.push(p.zone);
      for(const r of p.residents.filter(a=>a.companion)){
        Object.assign(r,{x:p.x+40*r.id,y:p.y+40});
        r.escort!.zone=p.zone;
      }
      if(scenario==="party-defense"){
        w.mobs.push(mob(p.zone,"slime",p.x+132,p.y,1));
        run.paused=true;
      }
    }
    return run;
  }
  if(scenario==="hive"){
    const run=preset("build"), p=run.world.players[0];
    run.scenario=scenario;
    run.world.t=145;
    // The first flights can finish a comb in this playtest.
    run.world.habitats.colonies[p.name].nectar=119;
    Object.assign(p,{x:204,y:-245});
    return run;
  }
  if(scenario==="batch-handoff"){
    const run=preset("splitting"),p=run.world.players[0];
    run.scenario=scenario;
    setPriorities(p,p.residents[0].id,["craft","food"]);
    Object.assign(p.storage, { fiber:20, axeHead:2, plantCord:2 });
    syncStorage(p);
    return run;
  }
  if (scenario === "crossing-exits" || scenario === "busy-day") {
    const run = preset("build"), p=run.world.players[0];
    run.scenario=scenario;
    if(scenario==="crossing-exits") Object.assign(p,{x:355,y:98});
    else Object.assign(p,{rest:51,hunger:27,food:3});
    return run;
  }
  if(scenario==="held-work" || scenario==="craft-priority") {
    const run=preset("splitting"),w=run.world,p=w.players[0];
    run.scenario=scenario;
    if(scenario==="craft-priority"){
      const bench=p.buildings.find(b=>b.kind==="bench")!;
      setPriorities(p,p.residents[0].id,["craft","food"]);
      command(w,p,{op:"industryQueue",key:"binding",i:1,x:1,y:bench.uid});
    }
    return run;
  }
  if(scenario==="flail-novice"||scenario==="flail-master"||scenario==="compare-gear"){
    const run=preset("smelting"),w=run.world,p=w.players[0];
    run.scenario=scenario;
    const b=p.buildings.find(b=>b.kind==="haft")!;
    Object.assign(p,{x:b.x,y:b.y+52,activeWorkshop:b.uid});
    if(scenario!=="compare-gear"){
      const i=firstFree(p);
      p.bag[i]=smithOutput(p,b,"stoneFlail");
      command(w,p,{op:"equip",key:"flail",i});
      p.bag[firstFree(p)]=smithOutput(p,b,"stoneClub");
      p.weaponXP.flail=scenario==="flail-master"?72:0;
      w.mobs.push(mob(p.name,"slime",p.x+94,p.y,3));
      run.paused=true;
    }
    return run;
  }
  if (scenario === "bench-upgrade" || scenario === "bench-practice") {
    const run = preset("splitting");
    run.scenario = scenario;
    const p = run.world.players[0];
    const b = p.buildings.find(b => b.kind === "bench")!;
    b.workXP = 96;
    if (scenario === "bench-upgrade")
      p.projects.push({uid:p.nextSite++,kind:"bench",x:b.x,y:b.y,scaled:true,upgrade:b.uid,stage:0,paid:{wood:3},progress:0});
    return run;
  }
  if (scenario === "splitting" || scenario === "bronze-saw" || scenario === "sawmill") {
    const early = scenario === "splitting";
    const run = preset(early ? "artisans" : "bronzework");
    run.scenario = scenario;
    const p = run.world.players[0], b = p.buildings.find(b => b.kind === "bench")!;
    Object.assign(p, { x: b.x, y: b.y + 52, activeWorkshop: b.uid, plank: 0, wood: 9 });
    if (!early) {
      p.questHistory.firstPlanks = 30;
      p.questHistory.firstBronze = 40;
      p.bronze = 4;
      if (scenario === "sawmill") {
        b.bronzeSaw = true;
        p.questHistory.bronzeSaw = 41;
        p.bronze -= 2;
        p.wood--;
      }
    }
    return run;
  }
  if (scenario === "alloying" || scenario === "copper-bank") {
    const run = preset(scenario === "alloying" ? "smelting" : "artisans");
    run.scenario = scenario;
    const p = run.world.players[0];
    if (scenario === "alloying") {
      Object.assign(p.questHistory, { firstCopper: 36, copperGear: 37 });
      for (const b of p.buildings) if (b.kind === "furnace" || b.kind === "haft") b.level = 2;
      p.copper = 6;
    } else {
      const vein = run.world.nodes.find(n => n.kind === "copperOre" && n.x === -414)!;
      p.buildings.push({ ...site("haft", 270, -100), uid: p.nextSite++ });
      Object.assign(p.questHistory, { firstShop: 31, firstGear: 32 });
      Object.assign(p, { zone: vein.zone, x: vein.x - 76, y: vein.y + 23, food: 6 });
      p.discoveries.push(vein.zone);
    }
    return run;
  }
 if (
   scenario === "artisans" ||
   scenario === "smelting" ||
   scenario === "bronzework"
 ) {
   const run = preset("repair-lesson"),
     w = run.world,
     p = w.players[0];
   run.scenario = scenario;
   delete p.questHistory.firstGear;
   Object.assign(p, {
     wood: 18,
     stone: 18,
     food: 8,
     fiber: 6,
     hide: 3,
     leather: 4,
     plank: 6,
     binding: 6,
     spearhead: 2,
     treeResin: 2,
   });
   const add = (kind: Kind, x: number, y: number, level = 1) => {
     const b = { ...site(kind, x, y), level, uid: p.nextSite++ };
     p.buildings.push(b);
     return b;
   };
   grantKit(p, "basket");
   if (scenario !== "artisans") {
     const advanced = scenario === "bronzework";
     Object.assign(p.questHistory, {
       firstShop: 31,
       firstGear: 32,
       copperFind: 33,
     });
     const furnace = add("furnace", -30, -110, advanced ? 2 : 1);
     add("haft", 270, -100, advanced ? 2 : 1);
     add("leatherworks", 260, 80, advanced ? 2 : 1);
     add("kiln", -230, -200);
     Object.assign(p, {
       x: -30,
       y: -53,
       copperOre: 14,
       tinOre: 6,
       charcoal: 8,
       activeWorkshop: furnace.uid,
     });
     Object.assign(p.questHistory, { furnace: 34, kiln: 35 });
     if (advanced) {
       Object.assign(p.questHistory, {
         firstCopper: 36,
         copperGear: 37,
         firstTin: 38,
         flint: 39,
       });
       p.specialists.push("flint");
       p.recruits.push("flint");
       ensureResidents(p);
       add("crate", -40, 140);
       Object.assign(p.storage, { charcoal: 6, copper: 12, tin: 4 });
       p.copper = 8;
       p.tin = 3;
     }
   }
   syncStorage(p);
   return run;
 }
 if(scenarioGroups["Time and light"].some(k=>k===scenario)){
 const run=preset("priorities"),w=run.world,p=w.players[0];
 run.scenario=scenario;
 const hour=({sunrise:6,sunset:21,midnight:0,exhaustion:15,sleeping:22,regrowth:12,"night-hunt":2,"fen-night":0} as Record<string,number>)[scenario];
 w.t=(scenario==="sleeping"?0:dayTicks)+((hour+18)%24)*1500;
 p.nextMeal=w.t+dayTicks;p.arrival=w.t+30000;p.gold=100;
 p.wood=30;p.stone=10;p.fiber=15;p.food=12;
 p.lighting.torch=12000;p.lighting.oil=6;
 if(scenario==="exhaustion")p.rest=9;
 if(scenario==="sleeping"){
 const tent=p.buildings.find(b=>b.kind==="tent")!;
 Object.assign(p,{zone:p.name+"/tent",roomId:tent.uid,x:-110,y:120,rest:25,hp:65,entrance:{x:tent.x,y:tent.y+65}});
 }
 if(scenario==="regrowth")growthExample(w);
 if(scenario==="midnight"||scenario==="sunset"||scenario==="sleeping"){
 for(const [x,y,kind] of [[-4,35,"campfire"],[232,-111,"lamppost"],[-270,145,"moonlamp"]] as const)p.lighting.fixtures.push({uid:p.lighting.next++,kind,x,y,fuel:kind==="moonlamp"?0:24000});
 }
 if(scenario==="midnight"){p.residents[0].status="Resting"}
 if(scenario==="fen-night"){
   p.zone="Willowfen";p.discoveries.push(p.zone);p.x=-570;p.y=-120;p.lighting.carried="torch";
 }
 if(scenario==="night-hunt"){p.zone="Outskirts";p.discoveries.push(p.zone);p.lighting.carried="torch";p.x=-300;p.y=100}
 nightTick(w,true);
 if(scenario==="night-hunt"){
 const foe=w.mobs.find(m=>m.zone===p.zone&&m.expires);
 if(foe){p.x=foe.x+(foe.x>0?-175:175);p.y=foe.y}
 }
 run.paused=scenario==="night-hunt"||scenario==="fen-night"||scenario==="midnight";return run;
 }

  if (
    [
      "tusker",
      "matriarch",
      "briarking",
      "titan",
      "marketday",
      "tailoring",
    ].includes(scenario)
  ) {
    const run = preset("repair-lesson"),
      w = run.world,
      p = w.players[0];
    run.scenario = scenario;
    run.paused = true;
    p.xp = 3000;
    p.gold = 150;
    p.food = 15;
    p.wood = 20;
    p.stone = 10;
    p.arrow = 40;
    p.equipped.ranged = "bow";
    p.skills.combat = 250;
    if (scenario === "tailoring") {
      for (const k of goodKeys) {
        p.field.pouch[k] = 12;
        p.field.seen.push(k);
      }
      p.buildings.push({ ...site("forge", 345, 25), uid: p.nextSite++ });
      p.specialists.push("forge");
      p.recruits.push("forge");
      ensureResidents(p);
    } else {
      const d = dens.find((d) => d.id === scenario);
      p.zone = d?.zone ?? "Crossroads";
      p.discoveries.push(p.zone);
      p.x = d ? d.x - Math.sign(d.x) * 165 : 0;
      p.y = d?.y ?? 0;
      if (d) {
        p.field.seen.push(d.id);
        p.field.crafted.tonic = 5;
      } else p.field.seen.push(...provinces.Crossroads.goods);
    }
    return run;
  }
  // Exercise the production encounters without pre-rolling their contents.
  if (
    scenario === "supply-cache" ||
    scenario === "camp-loot" ||
    scenario === "camp-empty" ||
    scenario === "camp-monsters"
  ) {
    const run = preset("loot"),
      p = run.world.players[0];
    run.scenario = scenario;
    p.lootSeed = {
      "supply-cache": 4,
      "camp-loot": 6,
      "camp-empty": 1000,
      "camp-monsters": 1500,
    }[scenario];
    p.dryFinds = 4;
    const spot = treasures(p, run.world).find(
      (s) => s.kind === (scenario === "supply-cache" ? "cache" : "camp"),
    )!;
    p.x = spot.x - 65;
    p.y = spot.y + 24;
    return run;
  }
  if (scenario === "escort") {
    const run = preset("reed"),
      w = run.world,
      p = w.players[0];
    run.scenario = scenario;
    command(w, p, { op: "recruit", key: "reed" });
    Object.assign(p, { x: 180, y: 55, food: 3 });
    p.residents.find((r) => r.id === p.tutorial.guardId)!.hp = 10;
    w.mobs.push(mob("Outskirts", "slime", -195, -87));
    return run;
  }
  if (scenario === "watch") {
    const run = preset("repair-lesson"),
      p = run.world.players[0];
    run.scenario = scenario;
    Object.assign(p, { x: 172, y: 145 });
    Object.assign(
      p.residents.find((r) => r.id === p.tutorial.guardId)!,
      { x: 290, y: 90 },
    );
    return run;
  }
  const w = world(5174, true),
    p = w.players[0];
  p.customized = true;
  ensureResidents(w.players[1]);
  migrateQuests(w.players[1]);
  const run: Run = { version: 1, scenario, world: w, speed: 1, paused: false };
  // Build fixtures using the same slot-backed inventory and site IDs as solo.
  function place(kind: Kind, x: number, y: number, level = 1) {
    const b: Site = { ...site(kind, x, y), uid: p.nextSite++, level };
    setupRoom(p, b);
    p.buildings.push(b);
    return b;
  }
  // Build equipment through the same model as an actual assembly. Nested
  // presets may then replace a slot with their own weapon or modified gear.
  if (!["fresh","flint-axe","craft","riverbank","flint-trail"].includes(scenario)) {
    for (const tool of toolSlots) {
      if (scenario === "spear-resin" && tool === "spear") continue;
      // These exercises trigger the first tree reward, before the pickaxe.
      if ((scenario === "xp-stream" || scenario === "combo") && tool !== "axe") continue;
      p.crafted[tool]=true;
      p.equipped[tool]=tool;
      p.toolCondition[tool]=assembleTool(tool,"plantCord");
    }
  }
  if (scenario === "dressing-small" || scenario === "dressing-large") {
    p.x = p.y = 0;
    p.huntingKnife = 20;
    const small = scenario === "dressing-small";
    leaveCarcass(w, p, {x:-77, y:42}, small ? "squirrel" : "boar");
    leaveCarcass(w, p, {x:85, y:42}, small ? "rabbit" : "buck");
    return run;
  }
  if(scenario==="throw-chain"){
    Object.assign(p,{x:0,y:0,aimSeed:1,xp:1000,pebble:2,branch:2,readyThrow:"spear",weaponMode:"ranged"});
    const bench={...site("haft",0,0),level:3};
    p.bag[firstFree(p)]=smithOutput(p,bench,"stoneSpear");
    p.bag[firstFree(p)]=smithOutput(p,bench,"bronzeSpear");
    w.boars.filter(a=>a.zone===p.zone).forEach((a,i)=>{
      a.x=i%2?-132:132;
      a.y=40+70*Math.floor(i/2);
      a.anchor={x:a.x,y:a.y};
    });
    return run;
  }
  if (scenario === "spear-hunt" || scenario === "small-game" || scenario === "deer-hunt") {
    Object.assign(p, { x: 0, y: 0, huntingKnife: 20, aimSeed: 1 });
    if (scenario === "deer-hunt") {
      p.zone = "Outskirts";
      p.discoveries.push(p.zone);
      p.equipped.ranged = "bow";
      p.weaponMode = "ranged";
      p.arrow = 24;
      // Keep the buck visible behind the foreground maple.
      for (const n of w.nodes)
        if (n.zone === p.zone && n.kind === "tree" && Math.abs(n.x - 190) < 50 && n.y >= 0 && n.y < 120) {
          n.ready = w.t + resources.tree.seconds * 20;
          n.hits = resources.tree.hits;
        }
      for (const a of w.prey.filter(a => a.zone === p.zone && a.kind === "deer"))
        Object.assign(a, { x: a.buck ? 190 : -190, y: 0, until: 400 });
    } else if (scenario === "small-game") {
      Object.assign(p, { x: -211, y: 1, pebble: 12, branch: 6, readyThrow: "pebble", weaponMode: "ranged" });
    } else {
      const rabbits = w.prey.filter(a => a.zone === p.zone);
      rabbits.forEach((a,i) => Object.assign(a, { x: i ? -180 : 180, y: 0, until: 400 }));
    }
    return run;
  }
  if (scenario === "spear-resin") {
    p.cleared={tree:2,rock:1};
    place("rack",-150,-60);
    Object.assign(p,{wood:1,flintStone:1,fiber:2});
    return run;
  }
  if (scenario === "worn-binding") {
    const axe=p.toolCondition.axe!;
    while(axe.hp) wearCondition(axe);
    p.sinewCord=1;
    return run;
  }
  if (scenario === "level-up" || scenario === "skill-up") {
    if (scenario === "level-up") p.xp = 49;
    else p.skills.foraging = 49;
    return run;
  }
  if (
    scenario === "level-10" ||
    scenario === "level-20" ||
    scenario === "level-30"
  ) {
    const level = Number(scenario.slice(6));
    p.xp = (25 * (level - 1) * (level + 2)) / 2 - 1;
    p.skills.carrying = skillStep * (level - 1) - 1;
    w.drops.push({
      id: w.nextDrop++,
      x: 70,
      y: 65,
      kind: "wood",
      source: "tree",
      amount: 1,
      zone: p.name,
    });
    return run;
  }
  if (scenario === "crowded-sites") {
    Object.assign(p, { x: 0, y: 105, wood: 18, stone: 4, leather: 2 });
    place("rack", -185, -75);
    place("tent", 55, -78);
    p.projects.push(
      { uid: p.nextSite++, kind: "bench", x: -128, y: 38, stage: 0, paid: {}, progress: 0, scaled: true },
      { uid: p.nextSite++, kind: "tent", x: -28, y: 35, stage: 0, paid: {wood: 3}, progress: 0, scaled: true },
      { uid: p.nextSite++, kind: "rack", x: 78, y: 36, stage: 0, paid: {wood: 6, stone: 2}, progress: 0, scaled: true },
      { uid: p.nextSite++, kind: "tent", x: 179, y: 30, stage: 0, paid: {wood: 6}, progress: 70, scaled: true },
    );
    syncStorage(p);
    return run;
  }
  if (scenario === "xp-stream") {
    p.cleared.tree = 4;
    p.xp = 38;
    p.skills.logging = 47;
    p.skills.carrying = 38;
    for (const x of [15, 42, 69, 96]) {
      w.drops.push({ id: w.nextDrop++, x, y: 64, kind: "wood", source: "tree", amount: 6, zone: p.name });
    }
    return run;
  }
  if (scenario === "combo") {
    p.cleared.tree = 1;
    p.xp = 40;
    p.skills.logging = 47;
    w.drops.push({
      id: w.nextDrop++,
      x: 70,
      y: 65,
      kind: "wood",
      source: "tree",
      amount: 6,
      zone: p.name,
    });
    return run;
  }

  function clearUnderBuildings() {
    // Clear only resources under the prepared buildings.
    for (const n of w.nodes)
      if (
        n.zone === p.name &&
        p.buildings.some((b) => Math.hypot(n.x - b.x, n.y - b.y) < 85)
      ) {
        n.ready = w.t + 6000;
        n.hits = resources[n.kind].hits;
      }
  }
  if (scenario.startsWith("settlement-")) {
    // Keep progress constant to isolate changes in the skyline.
    p.townXP = 125;
    if (scenario !== "settlement-clearing") place("tent", -200, 120);
    if (scenario !== "settlement-clearing" && scenario !== "settlement-tent") {
      place("tent", 210, 125);
      place("bench", 0, 205);
      if (scenario !== "settlement-camp") place("house", -235, -105);
      if (scenario === "settlement-village" || scenario === "settlement-town")
        place("house", 225, -105);
      if (scenario === "settlement-town") {
        place("hall", 0, -150);
        p.health += 50;
      }
    }
    clearUnderBuildings();
    syncStorage(p);
    return run;
  }
  if (scenario === "riverbank" || scenario === "flint-trail") {
    Object.assign(p,{wood:1,fiber:2});
    if (scenario==="riverbank") Object.assign(p,{x:18,y:330});
    else {
      for (const n of w.nodes)
        if (n.zone===p.name && n.kind==="flintStone") Object.assign(n,{ready:1,hits:1});
      Object.assign(p,{x:370,y:152});
    }
    return run;
  }
  if (scenario === "fresh") return run;
  if (scenario === "flint-axe") {
    Object.assign(p, { wood: 4, stone: 4, flintStone: 4, fiber: 8, driedSinew: 2, binding: 1, treeResin: 2 });
    return run;
  }
  if (scenario === "craft") {
    Object.assign(p, { wood: 1, axeHead: 1, plantCord: 1, flintStone: 1, fiber: 2 });
    return run;
  }
  p.cleared = { tree: 2, rock: 1 };
  if (scenario === "willowfen" || scenario === "ridge") {
    p.zone = scenario === "ridge" ? "Ridge" : "Willowfen";
    p.discoveries.push(p.zone);
    p.x = 0;
    p.y = 35;
    p.food = 6;
    run.paused = true;
    return run;
  }
  if (scenario === "parry") {
    p.zone = "Deepwood";
    p.discoveries.push(p.zone);
    p.x = p.y = 0;
    p.motion.dir = { x: 1, y: 0 };
    p.lootSeed = 1972; // The first frontal melee roll succeeds with a standard spear.
    const wolf = w.mobs.find((m) => m.kind === "wolf")!;
    Object.assign(wolf, { x: 40, y: 0, cd: 0 });
    run.paused = true;
    return run;
  }
  if (scenario === "build") {
    Object.assign(p, { wood: 12, stone: 2 });
    return run;
  }
  place("rack", -150, -60);
  p.questHistory.rack = 0;
  if (scenario === "before-fern") {
    const project = {
      uid: p.nextSite++,
      kind: "tent" as const,
      stage: 1,
      paid: { leather: 2 },
      progress: 0,
      x: 80,
      y: 65,
    };
    project.progress = duration(project) - 10;
    p.projects.push(project);
    return run;
  }
  const firstTent = place("tent", 80, 65);
  p.questHistory.tent = 1;

  w.t = 80;
  p.arrival = w.t;
  if (scenario === "bedroll") {
    p.wood = 1;
    p.fiber = 2;
    p.food = 3;
    p.townXP = 50;

    syncStorage(p);
    return run;
  }
  firstTent.placed!.push({ index: 0, x: -48, y: 72, flip: false });
  p.questHistory.bedroll = 1;
  p.townXP = 65;
  function throughPatrol() {
    Object.assign(p.questHistory, {
      fern: 2,
      job: 3,
      forage: 4,
      weaver: 5,
      basketCraft: 6,
      basketGift: 7,
      explore: 8,
      secondHome: 9,
      reed: 10,
      patrol: 11,
      bench: 12,
    });
    if (!p.discoveries.includes("Outskirts"))
      p.discoveries.push("Outskirts", "Outskirts.meetreed");
  }
  function throughArrows() {
    throughPatrol();
    Object.assign(p.questHistory, {
      practice: 13,
      repair: 14,
      salvage: 15,
      rescue: 16,
      equip_bow: 17,
      volley: 18,
      moss: 19,
      arrowCraft: 20,
      arrowDelivery: 21,
    });
    p.rescue.phase = "saved";
    p.tutorial.delivered = 10;
  }
  // Give the named residents their story roles and physical equipment before
  // adding specialists. Starting as the fletcher must remain a player action.
  function foundingCrew() {
    p.workers = 2;
    p.job = "food";
    ensureResidents(p);
    const reed = p.residents[1];
    p.tutorial.guardId = reed.id;
    reed.job = "guard";
    grantSpear(p, reed);
    const moss = rescueMoss(p)!;
    if (scenario !== "fletcher") moss.quiver = quiverSize;
    p.workers++;
    ensureResidents(p);
    const ivy = p.residents[3];
    p.tutorial.fletcherId = ivy.id;
    if (scenario !== "fletcher") ivy.job = "fletcher";
  }
  const hauling = scenario === "cart" || scenario === "loaded-cart";
  if (
    hauling ||
    scenario === "storage" ||
    scenario === "storehouse" ||
    scenario === "fletcher"
  ) {
    const second = place("tent", -220, 110);
    second.placed!.push({ index: 0, x: 48, y: 72, flip: false });
    place("tent", 330, -150);
    place("bench", hauling ? 160 : 120, hauling ? -120 : -90);
    p.townXP = hauling ? 850 : 500;
    p.gold = 35;
    p.arrival = w.t + (hauling ? 6000 : 600); // Leave the return trail clear during the cart exercise.
    throughArrows();
    foundingCrew();
    grantKit(p, "basket");
    grantKit(p, "fletcherKnife");
    p.storage.food = 12;
    if (scenario === "fletcher") {
      Object.assign(p.storage, { wood: 8, fiber: 8,arrowShaft:4,arrowPoint:4,fletching:4,treeResin:4 });
      p.arrows = 10;
      syncStorage(p);
      return run;
    }
    p.questHistory.fletcher = 22;
    if (scenario === "storehouse") {
      Object.assign(p, { wood: 14, stone: 8, plank: 6 });
    } else {
      const building = place("storehouse", -310, -104);
      p.questHistory.storehouse = 23;
      if (scenario === "storage") {
        building.placed!.push({ index: 0, x: 288, y: 96, flip: false });
        Object.assign(p, {
          zone: p.name + "/storehouse",
          roomId: building.uid,
          x: -288,
          y: 68,
          openStorage: building.uid + "-0",
          wood: 8,
          food: 5,
          arrow: 3,
        });
        p.bag.push({
          id: "axe",
          amount: 1,
          tool: { hp: 100, reinforced: false },
        });
        Object.assign(p.storage, { wood: 12, food: 10 });
      } else {
        place("wagonshop", -90, 95);
        p.questHistory.wagonshop = 24;
        p.x = -32;
        p.y = 90;
        if (scenario === "cart") {
          Object.assign(p.storage, { wood: 8, plank: 4, leather: 1 });
        } else {
          Object.assign(p.questHistory, { wheel: 25, handcart: 26 });
          const chest = w.chests.find((c) => c.key === "cache-trail")!;
          Object.assign(p, { zone: chest.zone, x: chest.x, y: chest.y });
          openChest(w, p, chest);
          drain(w); // The chest was opened before this checkpoint.
          Object.assign(p.cart, {
            zone: p.zone,
            x: p.x,
            y: p.y,
            built: true,
            hitched: true,
            cargo: detachChest(w, p),
          });
        }
      }
    }
    syncStorage(p, p.openStorage);
    return run;
  }
  if (scenario === "recruitment" || scenario === "quest-reward") {
    if (scenario === "quest-reward") p.food = 3;
    Object.assign(p, { x: 280, y: 145 });
    return run;
  }

  if (scenario === "priorities") {
    p.workers = 1;
    p.job = "food";
    p.townXP = 111;
    p.gold = 10;
    Object.assign(p.questHistory, { fern: 1, job: 2, forage: 3 });
    Object.assign(p.storage, { wood: 4, fiber: 2, food: 6 });
    ensureResidents(p);
    grantWorkerTool(p, "hammer");
    syncStorage(p);
    return run;
  }
  if (["depleted", "reeds", "weaving"].includes(scenario)) {
    p.workers = 1;
    p.questHistory.fern = 1;
    p.townXP = 110;
    p.gold = 10;
    p.storage.food = 5;
    for (const n of w.nodes)
      if (n.zone === p.name && (n.kind === "herb" || n.kind === "mushroom")) {
        n.ready = w.t + resources[n.kind].seconds * 20;
        n.hits = resources[n.kind].hits;
      }
    if (scenario === "depleted") {
      p.wood = 4;
      p.fiber = 2;
    } else {
      p.job = "food";
      p.questHistory.job = w.t;
      p.questHistory.weaver = w.t;
      place("weaver", -90, 65);
      if (scenario === "weaving") {
        p.reed = 3;
        p.fern = 2;
      }
    }
    ensureResidents(p);
    syncStorage(p);
    return run;
  }
  if (
    ["forage", "reed", "rescue", "archery", "repair-lesson"].includes(scenario)
  ) {
    p.townXP = 110;
    p.gold = 20;
    p.storage.food = 25;
    p.storage.wood = 10;
    p.storage.stone = 4;
    p.storage.fiber = 10;
    p.workers = 1;
    p.questHistory.fern = 1;
    p.xp = 300;
    ensureResidents(p);
    syncStorage(p);
    if (scenario === "forage") return run;
    p.residents[0].job = p.job = "food";
    Object.assign(p.questHistory, {
      job: 5,
      forage: 10,
      explore: 20,
      secondHome: 30,
    });
    place("tent", -170, 90);
    syncStorage(p);
    p.discoveries.push("Outskirts", "Outskirts.meetreed");
    if (scenario === "reed") {
      p.zone = "Outskirts";
      p.x = -216;
      p.y = -50;
      p.food = 10;
      p.storage.food -= 10;
      syncStorage(p);
      return run;
    }
    p.workers = 2;
    ensureResidents(p);
    const reed = p.residents[1];
    p.tutorial.guardId = reed.id;
    grantSpear(p, reed);
    reed.job = "guard";
    throughPatrol();
    place("bench", 110, -95);
    place("tent", -320, 100);
    if (scenario === "repair-lesson") {
      p.questHistory.firstGear=30;
      p.x = 85;
      p.y = -55;
      p.storage.fiber = 4;
      syncStorage(p);
      return run;
    }
    Object.assign(p.questHistory, { practice: 61, repair: 62, salvage: 63 });
    if (scenario === "rescue") {
      p.aimSeed = 1; // The three practice shots at home land after the rescue.
      p.zone = "Outskirts";
      p.x = -320;
      p.y = -20;
    } else {
      p.rescue.phase = "saved";
      rescueVictory(w, p);
      p.flake=1;p.treeResin=1;
      const crate = place("crate", 0, 0);
      p.openStorage = crate.uid + "--1";
    }
    syncStorage(p);
    return run;
  }
  if (scenario === "explore" || scenario === "loot" || scenario === "duel") {
    p.workers = 1;
    p.job = "food";
    Object.assign(p.questHistory, {
      fern: 2,
      job: 3,
      forage: 4,
      weaver: 5,
      basketCraft: 6,
      basketGift: 7,
    });
    p.gold = 10;
    p.storage.food = 5;
    p.townXP = 111;
    syncStorage(p);
    p.xp = 300;
    p.arrival = w.t + 600;
    ensureResidents(p);
    if (scenario !== "explore") {
      p.zone = "Outskirts";
      p.discoveries.push(p.zone);
      p.x = scenario === "loot" ? -300 : 30;
      p.y = scenario === "loot" ? 95 : -100;
    }
    return run;
  }
  const equipment = ["gear", "sets", "forge", "jeweler"].includes(scenario);
  throughArrows();
  p.questHistory.fletcher = 22;
  p.tutorial.legacy = !equipment;
  p.townXP = scenario === "large" ? 5500 : 1400;
  const depot = place("storehouse", -195, -196, scenario === "large" ? 3 : 2);
  depot.placed!.push({ index: 0, x: 288, y: 48, flip: false });
  p.questHistory.storehouse = 23;
  const defense = scenario === "military" || scenario === "breach";
  p.workers = scenario === "large" ? 199 : defense ? 6 : 4;
  p.arrival = w.t + 600;
  p.gold = 100;
  if (!equipment) p.specialists = ["farm"];
  migrateQuests(p);
  if (equipment) {
    p.xp = 5225;
    for (const key of skillNames) p.skills[key] = 950;
    Object.assign(p.storage, { binding: 12, spearhead: 12, fitting: 12 });
    for (const gem of gems) p.gems[gem] = 10;
    p.recipes = ["mail", "gauntlets", "greaves", "sabatons"];
    Object.assign(p.storage, { ore: 30, ironBar: 15 });
    const smithy = place("forge", 290, 90);
    place("jeweler", 118, -185, 2);
    smithy.level = 2;

    p.x = -40;
    p.y = 115;
    p.farmDelivery = true;
    p.quest = 2;
    p.storage.fiber = 18;

    Object.assign(p.questHistory, {
      house: 24,
      bed: 25,
      pip: 26,
      farm: 27,
      produce: 28,
      farmer: 29,
      harvest: 30,
      hearth: 31,
      ember: 32,
      forge: 33,
      smith: 34,
      visit: 35,
      ore: 36,
      blade: 37,
      jeweler: 38,
    });
    if (scenario === "forge") {
      Object.assign(p, {
        zone: p.name + "/forge",
        roomId: smithy.uid,
        x: 0,
        y: 110,
        entrance: { x: smithy.x, y: smithy.y + 55 },
      });
    }
    if (scenario === "jeweler" || scenario === "sets") {
      p.questHistory.enhance = 39;
    }
    if (scenario === "jeweler") {
      p.x = 170;
      p.y = -155;
      for (const id of ["beret", "spear"] as const)
        p.bag.push(gearStack(rollGear(p, 12, "rare", "Playtest", { id })));
    } else if (scenario !== "sets") {
      for (const [i, rarity] of (
        ["rare", "epic", "uncommon", "common", "legendary", "mythic"] as const
      ).entries()) {
        const id = (
          ["spear", "mail", "greaves", "axe", "hikers", "feather"] as const
        )[i];
        p.bag.push(
          gearStack(
            rollGear(
              p,
              scenario === "gear" && i === 0 ? 5 : 12,
              rarity,
              "Playtest",
              {
                id,
                unique: rarity === "mythic",
              },
            ),
          ),
        );
      }
      if (scenario === "gear") p.bag[0]!.tool!.hp = 48;
      p.bag.push(
        gearStack(rollGear(p, 24, "legendary", "Playtest", { id: "spear" })),
      );
    } else {
      for (const set of setNames)
        for (const id of Object.values(provinces).find((a) => a.set === set)!
          .pieces)
          p.bag.push(
            gearStack(rollGear(p, 10, "rare", "Playtest", { id, set })),
          );
    }
  }
  Object.assign(p.storage, {
    food: p.workers * 3 + 3,
    wood: 60,
    stone: 40,
    plank: 12,
    leather: 4,
  });
  place("bench", -110, 128);
  place("farm", 275, -98, 3).placed = [
    { index: 2, x: -312, y: 72, flip: false },
  ];
  if (scenario === "large") {
    for (let i = 0; i < 12; i++) {
      const x = [-430, -285, 95, 445][i % 4],
        y = [-215, -40, 185][Math.floor(i / 4)];
      place("house", x, y, 3).placed = [-360, -145, 82].map((x) => ({
        index: 0,
        x,
        y: 48,
        flip: false,
      }));
    }
  } else {
    place("house", -320, 48, 2).placed = [
      { index: 0, x: -360, y: 72, flip: false },
      { index: 0, x: -144, y: 72, flip: false },
      { index: 1, x: 96, y: 48, flip: false },
    ];
  }
  if (scenario === "raid") {
    p.wall = 1;
    p.wallHP = 90;
    p.quest = 2;
    place("tower", 310, 80);
  }
  const management = defense || scenario === "supply" || scenario === "hunger";
  if (management) {
    if(scenario==="supply"||defense)Object.assign(p.storage,{arrowShaft:16,arrowPoint:16,fletching:16,treeResin:16});
    place("forge", 290, 90);
    Object.assign(p.storage, { fiber: 32, ore: 14, ironBar: 7, leather: 12 });
    if (defense) {
      p.wall = 1;
      p.wallHP = 12;
      p.quest = 2;
      p.arrows = 33;
      p.farmDelivery = true;
      p.questHistory.harvest = -1;
      p.x = 135;
      p.y = 130;
      schedule(w, p);
    } else if (scenario === "hunger") {
      p.hunger = 18;
      p.storage.food = 0;
      p.recruits = ["farm"];
      p.specialists = [];
    }
  }
  clearUnderBuildings();
  if (equipment) {
    foundingCrew();
    p.specialists = ["farm", "forge"];
    p.recruits = ["farm", "forge"];
    p.arrows = p.arrowTarget;
  }
  ensureResidents(p);
  if (management) {
    const roles: Record<string, (typeof p.residents)[number]["job"][]> = {
      military: ["guard", "archer", "guard", "fletcher", "food", "farm"],
      supply: ["fletcher", "archer", "farm", "food"],
      hunger: ["wood", "idle", "idle", "idle"],
    };
    p.residents.forEach((r, i) => {
      r.job = roles[defense ? "military" : scenario][i] ?? "idle";
      r.x = -220 + i * 80;
      r.y = -6;
      if (scenario === "hunger") r.hunger = i * 6;
      if (defense && i === 4) r.militia = true;
      if (r.job === "archer") r.skills.archer = 1500;
    });
    p.job = p.residents[0].job;
    const kits: KitId[] = [
      "basket",
      "hoe",
      "sickle",
      "fletcherKnife",
      "bow",
      "woodenSpear",
    ];
    if (defense)
      kits.push("ironSpear", "ironSpear", "woodenSpear", "reinforcedBow");
    for (const id of kits)
      p.armory.push({
        id,
        uid: "k-0-" + p.armorySerial++,
        hp: kitRecipes[id].hp,
        locked: false,
      });
    issueKits(p);
    if (scenario === "breach") {
      p.raidAt = 0;
      p.underAttack = true;
      p.wallHP = 0;
      p.arrows = 0;
      p.assault.incoming.splice(0, 2);
      for (const arrival of p.assault.incoming) arrival.at -= 400;
      p.assault.wave = 1;
      w.mobs.push(
        mob(p.name, "slime", 450, 120, 3),
        mob(p.name, "wolf", 466, 170, 4),
      );
      Object.assign(p.residents[0], { hp: 0, wounded: true, x: 340, y: 115 });
      Object.assign(p.residents[1], { x: 220, y: 132 });
      Object.assign(p.residents[2], { x: 300, y: 165 });
    }
  } else {
    // These are starting assignments, never a standing policy.
    p.residents[0].job = p.job = "food";
    if (!equipment) p.residents[1].job = "farm";
  }
  syncStorage(p);
  p.nextMeal = w.t + dayTicks;
  return run;
}

export function encodeRun(run: Run) {
  return JSON.stringify({
    ...run,
    founders:run.world.players.map(p=>p.founder?routeSnapshot(p.founder):null),
    routes: run.world.players.map((p) => p.residents.map(routeSnapshot)),
  });
}

// Do not allow an imported name, label or key to supply markup to the HUD.
export function decodeRun(raw: string): Run {
  if (raw.length > 2_000_000) throw Error("Checkpoint is too large.");
  const {
    routes,founders,
    ...run
  }: Run & { routes?: ReturnType<typeof routeSnapshot>[][];founders?:(ReturnType<typeof routeSnapshot>|null)[] } = JSON.parse(
    raw,
    (key, value) => {
      if (
        ["__proto__", "constructor", "prototype"].includes(key) ||
        /[<>"]/.test(key) ||
        (typeof value === "string" && /[<>"]/.test(value)) ||
        (typeof value === "number" && !Number.isFinite(value))
      )
        throw Error("Invalid checkpoint data.");
      return value;
    },
  );
  const w = run?.world;
  if (
    run?.version !== 1 ||
    (run.completed!==undefined && typeof run.completed!=="boolean") ||
    (run.origin!==undefined && (!run.origin || typeof run.origin.id!=="string" || typeof run.origin.sourceHash!=="string" || !/^[\w-]{1,96}$/.test(run.origin.id) ||
      typeof run.origin.title!=="string" || run.origin.title.length>120 ||
      !/^[a-f0-9]{64}$/.test(run.origin.sourceHash))) ||
    !isScenario(run.scenario) ||
    !speeds.includes(run.speed) ||
    typeof run.paused !== "boolean" ||
    !Number.isSafeInteger(w?.t) ||
    w.t < 0 ||
    !Number.isInteger(w.seed) ||
    !Array.isArray(w.players) ||
    !(w.players.length === 2 ||
      (w.players.length === 3 && (run.scenario==="fresh" || run.scenario==="worn-binding") &&
       w.pvp === undefined && w.players.every((p,i)=>p?.bot === (i!==0)))) ||
    !Array.isArray(w.nodes) ||
    !Array.isArray(w.mobs) ||
    !Array.isArray(w.boars) ||
    !Array.isArray(w.drops) ||
    !Array.isArray(w.prey) ||
    !w.nodes.every((n) => Object.hasOwn(resources, n.kind))
  )
    throw Error("Expected a Amberstory playtest checkpoint.");
  // These are versioned snapshots of the current simulation, not legacy
  // campaigns. Reconnect inventory accessors without migrating AI or timers.
  restoreTerrain(w);restoreSeasons(w);
  const seen = new Set<string>();
  function validInstance(id: string, g: unknown, tool?: Condition) {
    if (!validGear(g) || id !== g.id || seen.has(g.uid)) return false;
    if (
      isTool(g.id) &&
      (!tool || !Number.isSafeInteger(tool.hp) || tool.hp < 0)
    )
      return false;
    seen.add(g.uid);
    return true;
  }
  for (const [i, p] of w.players.entries()) {
    restoreWeapons(p);
    if(p.bot && p.toolCondition && p.equipped)rivalKit(p);
    if (!validWeapons(p)) throw Error("Invalid weapon training");
    p.wheel ??= 0;
    p.handcart ??= 0;
    p.cart ??= cartState();
    p.activeWorkshop ??= 0;
    if ((p.craft && p.cart?.job && (p.cart.operator??1000000)===(p.controlledCharacterId??1000000)) || !validCart(p)) throw Error("Invalid handcart state.");
    p.tutorial ??= tutorialState(true);
    restoreRescue(p);
    p.arrow ??= 0;
    if(p.tutorial){
      p.tutorial.featherPending??=false;
      if(typeof p.tutorial.featherPending!=="boolean")throw Error("Invalid gift");
    }
    p.reed ??= 0;
    p.fern ??= 0;
    p.basket ??= 0;
    p.binding ??= 0;
    p.fitting ??= 0;
    // Every material, not a list. A save made before an item existed has none of it.
    for (const k of materials) { p[k] ??= 0; if (p.storage) p.storage[k] ??= 0; }
    p.spearhead ??= 0;
    if (p.skills) { p.skills.hunting ??= 0; p.skills.processing ??= 0; p.skills.throwing ??= 0; p.skills.archery ??= 0; p.skills.beekeeping ??= 0; p.skills.leadership ??= 0; }
    if (
      !validRescue(p,w.t) ||
      typeof p.tutorial.legacy !== "boolean" ||
      typeof p.tutorial.bowPending !== "boolean" ||
      ![p.tutorial.guardId, p.tutorial.mossId, p.tutorial.fletcherId].every(
        (n) => Number.isSafeInteger(n) && n >= -1,
      ) ||
      ![p.tutorial.arrowsPending, p.tutorial.delivered].every(
        (n) => Number.isSafeInteger(n) && n >= 0 && n <= 20,
      ) ||
      p.id !== i ||
      p.name !== names[i] ||
      typeof p.zone !== "string" ||
      !Number.isSafeInteger(p.workers) ||
      p.workers < 0 ||
      p.workers > 5000 ||
      !Array.isArray(p.residents) ||
      !Array.isArray(p.buildings) ||
      !Array.isArray(p.recruits) ||
      !Array.isArray(p.specialists) ||
      !Array.isArray(p.discoveries) ||
      !p.assault ||
      !p.skills ||
      ![p.skills.hunting,p.skills.processing].every(n=>Number.isSafeInteger(n) && n>=0) ||
      !p.herd ||
      !p.toolCondition ||
      !p.cleared ||
      !p.production ||
      !p.buildings.every(
        (b) =>
          Object.hasOwn(plans, b.kind) &&
          (b.workXP === undefined || (Number.isSafeInteger(b.workXP) && b.workXP >= 0)) &&
          (b.lessonGear === undefined || typeof b.lessonGear === "string") &&
          (b.exteriorLevel === undefined ||
            (Number.isInteger(b.exteriorLevel) &&
              b.exteriorLevel >= 1 &&
              b.exteriorLevel <= b.level)),
      ) ||
      !Array.isArray(p.projects) ||
      !p.projects.every(
        (j) =>
          (j.scaled === undefined || j.scaled === true) &&
          Object.hasOwn(plans, j.kind) &&
          (isWorks(j.kind) && j.upgrade
            ? p.buildings.some(b=>b.kind===j.kind&&b.uid===j.upgrade&&b.level===j.fromLevel)
            : j.fromLevel===undefined) &&
          stages(j.kind,j.fromLevel)[j.stage],
      ) ||
      !p.motion ||
      !p.look ||
      !p.equipped ||
      !p.crafted ||
      !validRecovered(p.recoveredAxe) ||
      (p.recoveredTools!==undefined && (!p.recoveredTools || typeof p.recoveredTools!=="object" || Array.isArray(p.recoveredTools) || !Object.entries(p.recoveredTools).every(([k,v])=>isTool(k)&&k!=="axe"&&validRecovered(v,k)))) ||
      !validCraft(p.craft, w.t) ||
      !p.storage ||
      !Number.isInteger(p.pack) ||
      !packs[p.pack] ||
      !Number.isSafeInteger(p.skills?.beekeeping) || p.skills.beekeeping < 0 ||
      !Number.isSafeInteger(p.skills?.carrying) ||
      !Array.isArray(p.bag) ||
      p.skills.carrying < 0 ||
      p.bag.length > legacyCapacity(p) ||
      legacyCapacity(p) > 10000 ||
      !p.bag.every(
        (s) =>
          s === null ||
          ((isMaterial(s.id) || Object.hasOwn(catalog, s.id)) &&
            validAmount(s.id,s.amount) &&
            s.amount > 0 &&
            s.amount <= maxStack(s.id)),
      ) ||
      !materials.every(
        (k) =>
          p[k] ===
          bagTotal(p,k),
      )
    )
      throw Error("Invalid playtest inventory or settlement.");
    if(!validControl(p,w.t,validInstance))throw Error("Invalid character control state.");
    p.rubble??=[];
    p.watchNotice??=0;
    p.handoverUntil??=0;
    if(!Number.isSafeInteger(p.handoverUntil)||p.handoverUntil<0||p.handoverUntil>w.t+60) throw Error("Invalid handover time");
    if(!validRubble(p)||!validWatch(p.watch)||!validWatch(p.lastWatch)||
        !Number.isSafeInteger(p.watchNotice)||p.watchNotice<0||
        p.residents.some(r=>r.aidedUntil!==undefined&&(!Number.isSafeInteger(r.aidedUntil)||r.aidedUntil>w.t+60)))
      throw Error("Invalid night watch state.");
    const sites=[...p.buildings,...p.rubble];
    retireBenchForging(p);
    updateMetalwork(p);
    const cutting = p.craft;
    if (cutting?.id === "plank" && !p.buildings.some(b => b.kind === "bench" && b.uid === cutting.station))
      throw Error("Missing woodworking bench.");
    for (const b of sites)
      if (b.bronzeSaw !== undefined && (b.kind !== "bench" || typeof b.bronzeSaw !== "boolean"))
        throw Error("Invalid bench attachment.");
    for(const b of sites)
      if((isWorks(b.kind)&&(!Number.isInteger(b.level)||b.level<1||b.level>works[b.kind].length)) || (b.industry!==undefined&&!validIndustry(b,p)))throw Error("Invalid metalworking site");
    for (const b of sites) {
      if (!validRack(b))
        throw Error("Invalid rack batch.");
      const item = b.workItem;
      if (!validWorkItem(b) || (item?.gear && !validInstance(item.id,item.gear,item.tool)))
        throw Error("Invalid or duplicate workstation item.");
    }
    for (const b of sites)
      if (b.finished !== undefined) {
        const allowed: Record<string, string[]> = {
          weaver: ["basket"],
          // Partial transfers can leave fewer than the original 2 or 4 planks.
          bench: [...Object.keys(benchParts),...Object.keys(forgeParts),"plank", "binding", "fitting", "spearhead", "arrow", "bow"],
          forge: ["beret", "mail", "greaves", "sabatons", "gauntlets", ...Object.keys(forgeParts)],
          wagonshop: ["wheel", "handcart"],
        };
        if (
          !Array.isArray(b.finished) ||
          b.finished.length !== outputSlots ||
          !validSlots(b.finished, validInstance) ||
          b.finished.some(
            (s) =>
              s &&
              !validIndustryOutput(b,s) && (!allowed[b.kind]?.includes(s.id) ||
                (b.kind === "forge" && !isForgePart(s.id)) !== !!s.gear ||
                (s.id === "plank" ? s.amount > (b.bronzeSaw ? 4 : 2) : s.id !== "arrow" && s.amount !== 1) ||
                s.amount > 10),
          )
        )
          throw Error("Invalid workstation output.");
      }
    for (const r of p.residents)
      if (
        r.personal !== undefined &&
        (!Array.isArray(r.personal) ||
          r.personal.length !== personalSlots ||
          !validSlots(r.personal, validInstance) ||
          r.personal.some((s) => s && (isSpecial(s) || (!r.body && wagonItem(s.id)))))
      )
        throw Error("Invalid resident inventory.");
    restoreRest(p,w.t);if(!validRest(p,w.t))throw Error("Invalid sleep state");restoreLighting(p);if(!validLighting(p))throw Error("Invalid lighting");restoreLoot(p, w.seed!);
    if (p.knownSets !== undefined && !validKnownSets(p.knownSets))
      throw Error("Invalid set discoveries.");
    restoreTown(p);
    const fed = (a: { hunger: number; hungerTicks: number }) =>
      Number.isInteger(a.hunger) &&
      a.hunger >= 0 &&
      a.hunger <= 150 &&
      Number.isFinite(a.hungerTicks) &&
      a.hungerTicks >= 0 &&
      a.hungerTicks < 480;
    if (
      !fed(p) || !validParty(w,p) ||
      !p.residents.every(
        (r) =>
          fed(r) &&
          validEscort(p, r, w.t) &&
          (r.handoffSite === undefined ||
            (Number.isSafeInteger(r.handoffSite) && r.handoffSite > 0)) &&
          (r.priorities === undefined ||
            (!r.specialty &&
              Array.isArray(r.priorities) &&
              r.priorities.length >= 2 &&
              r.priorities.length === new Set(r.priorities).size &&
              r.priorities.every(
                (k) => k !== "idle" && Object.hasOwn(workerJobs, k),
              ) &&
              (r.job === "idle" || r.priorities.includes(r.job)))) &&
          Number.isInteger(r.quiver) &&
          r.quiver >= 0 &&
          r.quiver <= 30 &&
          Object.hasOwn(workerJobs, r.job),
      ) ||
      !Number.isSafeInteger(p.arrows) ||
      p.arrows < 0 ||
      !Number.isInteger(p.arrowTarget) ||
      p.arrowTarget < 0 ||
      p.arrowTarget > 2000 ||
      !Number.isInteger(p.foodReserve) ||
      p.foodReserve < 0 ||
      p.foodReserve > 10 ||
      !Array.isArray(p.foodLog.bins) ||
      p.foodLog.bins.length > 10 ||
      !p.foodLog.bins.every((n) => Number.isSafeInteger(n) && n >= 0) ||
      !Number.isFinite(p.rally.x) ||
      !Number.isFinite(p.rally.y) ||
      !validArmory(p, validInstance)
    )
      throw Error("Invalid town supplies or resident assignment.");
    if (
      !Number.isSafeInteger(p.gearSerial) ||
      p.gearSerial < 1 ||
      !Number.isSafeInteger(p.lootSeed) ||
      !Number.isSafeInteger(p.cacheSeed) ||
      !Array.isArray(p.gearChest) ||
      !Object.entries(p.toolCondition).every(([id, state]) =>
        !state || (isTool(id) && validCondition(id, state, !!p.wornGear[id]))) ||
      ![...p.bag, ...p.gearChest].every(s => !s?.tool ||
        (isTool(s.id) && validCondition(s.id, s.tool, !!s.gear))) ||
      !Array.isArray(p.recipes) ||
      !p.recipes.every((id) => Object.hasOwn(catalog, id)) ||
      !gems.every((k) => Number.isSafeInteger(p.gems[k]) && p.gems[k] >= 0) ||
      ![...p.bag, ...p.gearChest].every(
        (s) =>
          !s?.gear || (validInstance(s.id, s.gear, s.tool) && s.amount === 1),
      ) ||
      !Object.entries(p.wornGear).every(
        ([slot, g]) =>
          validInstance(
            g.id,
            g,
            isTool(g.id) ? p.toolCondition[g.id] : undefined,
          ) &&
          catalog[g.id].slot === slot &&
          p.equipped[catalog[g.id].slot] === g.id,
      )
    )
      throw Error("Invalid playtest equipment.");
    discoverSets(p);
    bindBag(p);
    if (
      !Array.isArray(p.foodLog.spent) ||
      p.foodLog.spent.length > 10 ||
      !p.foodLog.spent.every((n) => Number.isSafeInteger(n) && n >= 0) ||
      !Number.isSafeInteger(p.townXP) ||
      p.townXP < 0
    )
      throw Error("Invalid town progress.");
    if (!validNightSnapshot(p.nightRisk,w.t)) throw Error("Invalid night risk snapshot.");
    restoreStorage(p);
    restorePantry(p,w.t);
    const wheels = carriedWheels(p) + waitingWheels(p);
    const carts =
      p.handcart + parkedParts(p,'handcart') +
      p.pending.handcart +
      p.storage.handcart +
      Number(p.cart.built) +
      sites.reduce(
        (n, b) =>
          n + (b.finished?.filter((s) => s?.id === "handcart").length ?? 0),
        0,
      );
    if (carts > 1 || wheels > 2 || (carts && (wheels || p.cart.job)))
      throw Error("Duplicate wagon parts.");
    migrateQuests(p);
    if(p.founder && founders?.[i])restoreRoute(p.founder,founders[i]);
    p.residents.forEach((r, index) => restoreRoute(r, routes?.[i]?.[index]));
  }
  if (
    !w.drops.every((d) => {
      if (d.kind === "huntingKnife" && (!validAmount(d.kind,d.amount) || d.amount <= 0 || d.amount > 20)) return false;
      if ("carcass" in d && d.carcass !== true) return false;
      if (d.kind === "gold" || d.kind === "gem" || d.kind === "recipe")
        return (
          d.source === d.kind &&
          w.players.some((p) => p.id === d.owner) &&
          validSpecial({
            ...d,
            id: d.kind,
          } as import("./chests.ts").LootSpecial)
        );
      if (d.kind !== "gear") return true;
      if (d.tool && (!isTool(d.source) || !validCondition(d.source, d.tool, !!d.gear)))
        return false;
      return !d.gear || (validInstance(d.source, d.gear, d.tool) && d.amount === 1);
    })
  )
    throw Error("Invalid playtest loot.");
  w.throws ??= [];
  if (!validThrows(w,validInstance)) throw Error("Invalid projectile");
  restoreCarcasses(w);
  restoreResin(w);
  restoreChests(w);
  restoreCamps(w);
  if (!validCamps(w)) throw Error("Invalid abandoned tent state.");
  if (!validChests(w, validInstance))
    throw Error("Invalid shared chest or duplicate equipment.");
  for(const p of w.players){restoreCivilians(p);p.activePerson??="";}
  validateJourneys(w);
  restoreSocial(w);restoreDiplomacy(w);
  restorePublicWorks(w);
  restoreCommerce(w,validInstance);
  restoreStaff(w,validInstance);
  for (const uid of seen) {
    const [, owner, serial] = uid.split("-");
    if (
      !w.players[Number(owner)] ||
      Number(serial) >= w.players[Number(owner)].gearSerial
    )
      throw Error("Invalid equipment sequence.");
  }
  const layout = world(w.terrain.seed,false,w.terrain).nodes;
  extendValley(w, layout);
  restoreColonies(w);
  if (![...w.mobs,...w.boars].every(m=>m.partyHits===undefined || (Array.isArray(m.partyHits) && new Set(m.partyHits).size===m.partyHits.length && m.partyHits.every(id=>Number.isSafeInteger(id) && !!w.players[id])))) throw Error("Invalid companion participation.");
  if (!validField(w))
    throw Error("Invalid regional discoveries or habitat data.");
  restoreTents(w);
  restoreEnemyLevels(w);
  clearWestTrail(w.nodes);
  restorePaths(w,layout);
  for(const p of w.players){restoreFields(w,p);restoreFences(p);}
  return run;
}

// Record completion once so later wear, spending, or switching cannot revive a lesson.
export function finishedExercise(run:Run) {
  const p=run.world.players[0];
  if(run.completed) return true;
  if(run.scenario==="crossing-wild")return !run.world.mobs.some(m=>m.zone==="Crossroads"&&m.roamOrigin&&m.hp>0);
  if(run.scenario==="crossing-build")return run.world.publicWorks.sites.some(s=>s.kind==="bridge"&&s.built);
  if(run.scenario==="crossing-trade")return run.world.commerce.stalls.some(s=>s.id===1&&s.listings.length);
  if(run.scenario==="crossing-night")return run.world.t>=36000;
  if(run.scenario==="fall-all")return !p.poisonTicks && !p.dead && p.hp>0;
  if(run.scenario==="fall-near"||run.scenario==="fall-away")return !p.poisonTicks && !p.dead && !!p.founder && !p.founder.fallen;
  if (p.controlledCharacterId!==undefined) return false;
  if (run.scenario==="worn-binding" || run.origin?.id==="preventive-binding") {
    const cord=p.toolCondition.axe?.parts?.cord;
    return !!cord && cord.hp> (run.origin?.id==="preventive-binding" ? 5 : 0);
  }
  if (run.scenario==="dressing-small" || run.scenario==="dressing-large")
    return !run.world.drops.some(d => isCarcass(d) && d.owner === p.id);
  if (run.scenario==="throw-chain") return p.skills.throwing>0 && !p.preferredDrop && p.readyThrow==="spear";
  if (run.scenario==="spear-hunt") return p.skills.processing>0 && !run.world.throws.some(t=>t.owner===p.id && t.kind==="spear");
  if (run.scenario==="small-game") return p.skills.throwing>0 && p.skills.hunting>0;
  if (run.scenario==="deer-hunt") return p.bone>0 && p.antler>0;
  return false;
}

// A sandbox exercise can start between main-story objectives. Keep its
// directions local to the playtest HUD and never award a second quest payout.
export function exercise(
  run: Run,
): ReturnType<typeof import("./journal.ts").objective> | undefined {
  if (finishedExercise(run)) return;
  const { scenario, world: w } = run;
  const p = w.players[0];
  const [title, description, picture] = scenarios[scenario];
 if(scenario!=="crossing-exits"&&scenario.startsWith("crossing-"))return guide(description);
 if(scenario.startsWith("fall-") && !p.poisonTicks) return;
 if(scenario.startsWith("social-"))return guide(description);
 if(scenarioGroups["Time and light"].some(k=>k===scenario))return guide(description);
  function guide(
    tip: string,
    action = "",
    steps: { label: string; current: number; total: number }[] = [],
  ) {
    return {
      title,
      detail: tip,
      picture,
      steps,
      tip,
      action,
      hint: undefined,
      plan: undefined,
      tool: undefined,
      reward: undefined,
      gather: [],
    };
  }
  if ((scenario==="rescue-wave"||scenario==="rescue-regroup") && run.paused && !p.rescue.arrived) return guide(description);
  if (scenario === "dressing-small" || scenario === "dressing-large" || scenario === "spear-hunt" || scenario === "small-game" || scenario === "deer-hunt")
    return guide(description);
  if (scenario==="throw-chain")return guide(description);
  if (run.origin?.id==="preventive-binding")
    return {...guide("Your binding will wear out before the next tree. Open Character and replace it with plant cord.","inventory"),title:"Preventative maintenance",picture:"plantCord"};
  if (scenario==="worn-binding") return run.origin || w.players.length===3
    ? {...guide("Open the warning above Character, select the axe and hold to fit the spare plant cord.","inventory"),picture:"plantCord"}
    : guide(description,"inventory");
  if (scenario === "bench-upgrade" && p.projects.some(j => j.kind === "bench")) return guide(description);
  if (scenario === "bench-practice" && (p.buildings.find(b => b.kind === "bench")?.workXP ?? 0) < 100) return guide(description);
  if (scenario === "crowded-sites" && p.projects.length)
    return { ...guide(description), hint: `work-${p.projects[0].uid}` as const };
  if (scenario === "xp-stream" && w.drops.some(d => d.source === "tree")) return guide(description);
  if (scenarioGroups["Field tests"].some(k=>k===scenario)) return guide(description);
  if (scenario.startsWith("settlement-")) return guide(description, "town");
  if (scenario === "cart" || scenario === "loaded-cart") {
    const task = wagonObjective(p);
    if (task) return guide(task.goal);
  }
  if (scenario === "splitting" || scenario === "sawmill" || scenario === "bronze-saw") {
    if (scenario === "bronze-saw" && !("bronzeSaw" in p.questHistory)) return bronzeSawGoal(p);
    const task = woodworkingGoal(p);
    if (task || p.plank || scenario === "splitting") return task;
    return { ...guide(scenarios.sawmill[1]), picture: "plank", hint: "bench" as const };
  }
  if (scenario === "copper-bank" && p.zone === "Willowfen" && p.copperOre >= 2) {
    if (!p.recruits.includes("flint"))
      return { ...guide("Meet Flint with 6 food in your pack."), hint: "meetflint" as const };
    if (p.residents.some(r => r.specialty === "flint" && r.escort))
      return guide("Escort Flint back home.");
  }
  if (scenario === "town" || scenario === "large") return guide(description, "town");
  if (scenario === "hunger" && !p.storage.food) return guide(description, "town");
  if (scenario === "raid" && !p.raidAt && !p.underAttack) return guide(description, "town");
  if (["level-10", "level-20", "level-30"].includes(scenario)) {
    if (w.drops.some(d => d.kind === "wood" && d.source === "tree")) return guide(description);
  }
  if (scenario === "combo" && w.drops.some(d => d.kind === "wood" && d.source === "tree"))
    return { ...objective(p, w.t, w.drops, w), tip: description };
  if ((scenario === "level-up" && p.xp < 50) || (scenario === "skill-up" && p.skills.foraging < 50))
    return { ...guide(description), picture:"branch", gather: ["wood" as const] };
  if (
    (scenario === "willowfen" && p.zone === "Willowfen") ||
    (scenario === "ridge" && p.zone === "Ridge")
  )
    return guide(description, "map");
  if (
    [
      "tusker",
      "matriarch",
      "briarking",
      "titan",
      "marketday",
      "tailoring",
    ].includes(scenario)
  )
    return guide(description);
  if (scenario === "watch" && w.boars[0].hp > 0)
    return { ...guide(description), hint: "hunt" as const };
  if (scenario === "escort") {
    const r = p.residents.find((r) => r.id === p.tutorial.guardId);
    if (r?.escort)
      return guide(
        r.hp
          ? description
          : "Reach Reed with 1 food in your pack and revive him.",
      );
  }
  if (scenario === "supply-cache" && !p.opened["cache-slope"])
    return guide(description);
  if (scenario.startsWith("camp-")) {
    const camp = w.camps.Outskirts;
    if (p.zone === "Outskirts/tent") {
      if (w.mobs.some((m) => m.zone === p.zone))
        return guide("Fight the monster or retreat through the flap.");
      if (w.drops.some((d) => d.zone === p.zone))
        return guide(
          "Click each drop or press F nearby. Leave through the flap.",
        );
      return guide("The tent is clear. Go outside to salvage it.");
    }
    if (p.zone === "Outskirts" && (!camp || camp.hits < axeHits))
      return guide(
        !camp?.encounter
          ? description
          : "Hold the axe button to dismantle the tent.",
      );
  }
  if (
    (scenario === "supply-cache" ||
      scenario.startsWith("camp-") ||
      scenario === "watch") &&
    w.drops.some((d) => d.owner === p.id && d.zone === p.zone)
  )
    return guide("Click a drop or press F nearby to collect it.");
  if (
    scenario === "duel" &&
    p.zone === "Outskirts" &&
    w.mobs.some((m) => m.zone === p.zone && m.kind === "slime")
  )
    return guide(description);
  if (scenario === "supply" && p.arrows < p.arrowTarget)
    return guide(description, "town");
  if (
    scenario === "priorities" &&
    !p.residents[0]?.priorities?.includes("build") &&
    !p.buildings.some((b) => b.kind === "weaver")
  )
    return guide(description, "town");
  if (scenario === "parry")
    return guide(
      w.t === 0
        ? description
        : "Restart this preset to repeat the opening parry.",
    );
  if (scenario === "sets") {
    const count = Math.max(0, ...Object.values(p.knownSets));
    return guide(
      count < 4
        ? description
        : "Remove a piece and check your discoveries in Skills.",
      "inventory",
      [{ label: "Pieces discovered", current: count, total: 4 }],
    );
  }
  if (scenario === "gear" && p.zone === p.name)
    return guide(description, "inventory");
  if (scenario === "storage" && p.openStorage)
    return guide(
      "Press I at the shelf to move stacks or store the spare axe.",
      "inventory",
    );
  if (
    scenario === "loot" &&
    w.chests.some((c) => c.key === "cache-trail" && !c.open) &&
    p.zone === "Outskirts"
  )
    return guide(
      "Click the chest or press F. Drag supplies between its slots and your pack.",
    );
}
export function milestones(w: World) {
  const p = w.players[0];
  return {
    "First axe": p.crafted.axe,
    "Rack complete": p.buildings.some((b) => b.kind === "rack"),
    "Last tent strike":
      !p.workers &&
      p.projects.some(
        (j) =>
          j.kind === "tent" &&
          j.stage === 1 &&
          supplied(j) &&
          j.progress === duration(j) - 10,
      ),
    "Tent complete": p.buildings.some((b) => b.kind === "tent"),
    "Fern at the gate": !p.workers && p.arrival > 0 && p.arrival <= w.t,
    "Fern’s bedroll": "bedroll" in p.questHistory,
    "Storehouse ready": "storehouse" in p.questHistory,
    "First resident": p.workers > 0,
    "Weaving station": "weaver" in p.questHistory,
    "Basket for Fern": "basketGift" in p.questHistory,
    "First food delivery": "forage" in p.questHistory,
    "First patrol": "patrol" in p.questHistory,
    "First planks": "firstPlanks" in p.questHistory,
    "Gear workshop": "firstShop" in p.questHistory,
    "First workshop gear": "firstGear" in p.questHistory,
    "Copper found": "copperFind" in p.questHistory,
    "Smelting furnace": "furnace" in p.questHistory,
    "First copper": "firstCopper" in p.questHistory,
    "Copper equipment": "copperGear" in p.questHistory,
    "Flint recruited": "flint" in p.questHistory,
    "First tin": "firstTin" in p.questHistory,
    "First bronze": "firstBronze" in p.questHistory,
    "Bronze equipment": "bronzeGear" in p.questHistory,
    "Bronze saw": "bronzeSaw" in p.questHistory,
    "Workbench built": "bench" in p.questHistory,
    "Practice spear claimed": "practice" in p.questHistory,
    "First repair": "repair" in p.questHistory,
    "First salvage": "salvage" in p.questHistory,
    "First chest opened":
      w.chests.some((c) => c.open) ||
      !!p.cart.cargo ||
      p.buildings.some((b) => b.hauled),
    "First set bonus": Object.keys(p.knownSets).length > 0,
    "Four-piece bonus": Object.values(p.knownSets).some((n) => n === 4),
    "Ember blade": "blade" in p.questHistory,
    "First upgrade": "enhance" in p.questHistory,
    "Jeweler ready": "jeweler" in p.questHistory,
    "First gem set": "inlay" in p.questHistory,
    "Wagon workshop": "wagonshop" in p.questHistory,
    "Wheels ready": "wheel" in p.questHistory,
    "Handcart built": "handcart" in p.questHistory,
    "Chest loaded": !!p.cart.cargo,
    "Chest installed": "haul" in p.questHistory,
    "Moss rescued": "rescue" in p.questHistory,
    "First volley": "volley" in p.questHistory,
    "Arrows delivered": "arrowDelivery" in p.questHistory,
    "Fletcher trained": "fletcher" in p.questHistory,
    "Raid warning": p.raidAt > 0,
  };
}
