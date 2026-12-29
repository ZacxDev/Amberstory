import { tacticalState, restoreTactics, clearTactics, tickTactics, guard, counterPress, meleeCost, workEnergy, recordLoss } from "./tactics.ts";
import { treeWork } from "./tree-work.ts";
import { recordHit, recordWalk } from "./rival-activity.ts";
import { mayGather, observeRival, rivalHarvest, rivalKit, tickRival } from "./rivals.ts";
import {emptyFields,restoreFields,fieldCommand as farmCommand,tickFieldwork,growFields,cancelFields} from "./fields.ts";
import {emptyFences,restoreFences,tickFences,finishFences,raidCrops,fenceCommand} from "./fences.ts";
import {pathCenter} from "./paths.ts";
import { type Hearths, heatHomes, restoreSeasons, season } from "./seasons.ts";
import { ate } from "./food-skills.ts";
import { validateJourneys, tickDepartures, offerMeal } from "./departures.ts";
import { spoil, spoilDrops, dropMeals, recoverMeals, labelFood, restorePantry, syncPantry, foodCommand } from "./pantry.ts";
import {people,person,actorId,contactId,merchantId,inReach} from "./social-identity.ts";
import {socialCommand,witnessedDefense} from "./social-command.ts";
import {civilianCommand,tickCivilians} from "./civilian.ts";
import {newSocial} from "./social-state.ts";
import {tickSocial,restoreSocial} from "./social.ts";
import {civilianContact,restoreCivilians,civilianState} from "./civilian-state.ts";
import {newDiplomacy,politicalEvent,raidBlock,restoreDiplomacy,diplomacyCommand,tickDiplomacy} from "./diplomacy.ts";
import {newPublicWorks,publicCommand,tickPublicWorks,publicBlocked,publicAction,publicFootprint,crossingStep,crossingLand,crossingBlocked,crossingExit,restorePublicWorks} from "./public-works.ts";
import {travelerAt,newCommerce,commerceCommand,tickCommerce,restoreCommerce} from "./commerce.ts";
import {staffCommand,restoreStaff} from "./regional-staff.ts";
import { followSpears, nearestRecovery,recoverArrows } from "./thrown.ts";
import { inspectPine, closePine, startResin, tickResin, restoreResin, type ResinSpot } from "./pine-resin.ts";
import { isCarcass, openCarcass, processCarcass, restoreCarcasses, stopProcessing, tickProcessing, type Portion, type Species as CarcassSpecies } from "./carcass.ts";
import {startCampCraft} from "./camp-cooking.ts";
import { characterCommand,succession,founderId } from "./character-control.ts";
import { reviveMember } from "./rescue-control.ts";
import { emptyParts,type WorkshopPart } from "./workshop-parts.ts";
import { createTerrain, type TerrainState } from "./terrain.ts";
import { linkTerrain, restoreTerrain } from "./terrain-state.ts";
import {repairBuilding,rubbleCommand} from "./night-damage.ts";
import {workSlotCommand} from "./work-slot.ts";
import { placeRiverDeposits } from "./river-deposits.ts";
import {clearAuthoredPaths,fitTownPaths,restorePaths} from "./path-migration.ts";
import {pathCommand} from "./path-build.ts";
import {pathId,defaultPaths, pathBonus, pathsFor, type PathMap, type PathUndo} from "./paths.ts";
import { freezeTowns, setPresence, tradeCommand, visiting } from "./multiplayer.ts";
import { working } from "./activity.ts";
import {wearIssuedSpear,equippedMelee, isHaftWeapon, restoreWeapons, weaponState, weaponDamage, swingProfile, meleeImpact} from "./weapons.ts";
import { pauseCraft, holdComponent, releaseLoom } from "./active-craft.ts";
import { awardStation } from "./station-xp.ts";
import { woodwork } from "./woodworking.ts";
import {miningNodes,isMineOre,flintWorkplace} from "./mining.ts";
import { updateMetalwork } from "./metal-saves.ts";
import {handoffWork,industryCommand,retireBenchForging,tickIndustry,type IndustryState} from "./industry.ts";
import {beforeSleepTick,afterSleepTick,wake,restState,restoreRest,tickRest,sleepCommand} from "./sleep.ts";
import {rates,dayTicks,daylightTicks} from "./clock.ts";
import {aidResident,finishWatch,type Watch} from "./night-report.ts";
import {killXP} from "./night.ts";
import {newLighting,restoreLighting,lightingCommand,tickLighting,conflictsWithLight} from "./lighting.ts";
import { resources, maturityTicks, expeditionYield, flintReturn, harvestReady } from "./resource-calendar.ts";
import { dens, type Species } from "./field-data.ts";
import {
  rememberSets,
  huntAnimal, newHabitats,
  newField,
  makeDen,
  restoreField,
  fieldAI,
  fieldTick,
  fieldCommand,
  fieldAction,
  homeRange,
  roamWilds,
  deathInField,
  encounterDamage,
  fieldPace,
} from "./regional.ts";
import { names, trails, regions, settlementTrails } from "./geography.ts";
import { partyCommand } from "./party.ts";
import { awardDefense } from "./companion-combat.ts";
import { attackEscort, interceptCompanion, reviveEscort } from "./escort.ts";
import { exchange } from "./exchanges.ts";
import { gearStation, practice, stationSite } from "./stations.ts";
import {
  claimSpecial,
  chestCommand,
  closeChest,
  activeChest,
} from "./chests.ts";
import {
  cartState,
  cartCommand,
  tickCart,
  openCart,
  parkCart,
  cartPace,
} from "./cart.ts";
import { coversNode, overlaps, buildingWidth } from "./footprints.ts";
import { outskirtsGrass, outskirtsNodes, weavingNodes } from "./weaving-data.ts";
import { weavingCommand } from "./weaving.ts";
import {
  dismantleCamp,
  campRoom,
  restoreCamps,
  containCampFight,
  type Camp,
} from "./camps.ts";
import { inTent, tent, restoreTents } from "./tent.ts";
import {
  tutorialState,
  tickTutorial,
  tutorialCommand,
  mossCamp,
} from "./tutorial.ts";
import { rescueState, restoreRescue, tickRescue, enemiesFor } from "./rescue.ts";
import { attack as attackBoar } from "./wildlife.ts";
import { canShoot, rangedRange, rangedHit, toggleWeapon, readyWeapon, recoverThrow, improvisedHit, improvisedMelee, validThrows, type Thrown } from "./archery.ts";
import { recordDelivery } from "./inventory.ts";
import {
  townState,
  restoreTown,
  townCommand,
  engageGuard,
} from "./military.ts";
import {
  openContainer,
  syncStorage,
  storageRoom,
  storageCommand,
  restoreStorage,
} from "./storage.ts";
import { setupRoom } from "./construction.ts";
import { trackFood } from "./needs.ts";
import { tickArmory } from "./armory.ts";
import { tickPlayerNeeds,feedBeforeMovement } from "./needs.ts";
import {
  bonuses,
  discoverSets,
  validKnownSets,
  type KnownSets,
  equipReason,
  gearCommand,
  randomLoot,
  shopCost,
  wearGear,
  type Gear,
} from "./gear.ts";
import {
  lootState,
  createChests,
  restoreChests,
  restoreLoot,
  openTreasure,
  treasures,
  nearestTreasure,
  monsterLoot,
} from "./treasure.ts";
import {
  bladeCost,
  completeQuest,
  gatheringQuests,
  migrateQuests,
  type History,
} from "./quest-rewards.ts";
import {
  canMeet,
  visitor,
  invite,
  tickVisitors,
  arrivalDelay,
  gate,
} from "./recruitment.ts";
import { raiderTurn, restoreRaiders, towerDamage, type RaiderRole } from "./raider-roles.ts";
import { enemyLevel, revealEnemy, fight, pushAway, type Threat, tickSporeClouds, raiderDamage, restoreEncounters } from "./combat.ts";
import { type Output, restockTicks } from "./production.ts";
import { useRack, type Batch } from "./tanning.ts";
import { spawnPrey, tickPrey } from "./prey.ts";
import {
  counterBoar,
  encounter,
  hunting,
  manageHerd,
  newHerd,
  tickWildlife,
  trackBoar,
  wildlife,
} from "./wildlife.ts";
import {
  abandon,
  settlement,
  type Furniture,
  tickConstruction,
  plan,
  projectAction,
  stationTierCommand,
  supplied,
  stationAction,
  roomSite,
  furnish,
} from "./construction.ts";
import {
  assignWorker,
  setPriorities,
  moveHome,
  ensureResidents,
  tickResidents,
  unassignExpert,
  type Resident,
  type Job,
} from "./residents.ts";
import { housing } from "./construction.ts";
import {
  buildingMaxHP,
  missingDefense,
  nearestBuilding,
  newRaid,
  raidHit,
  raidTick,

  schedule,
  wallTarget,
} from "./raids.ts";
export { schedule };
import {
  craftTool, axeCommand, tickService, stopService,
  tickCraft,
  toolError,
  wearTool,
  handYield,
  requiredTool,
  toolState,
} from "./tools.ts";
import {
  isTool,
  type Condition,
  catalog,
  starter,
  armor,
  type Item,
} from "./equipment.ts";
import { defaultLook, decodeLook } from "./appearance.ts";
import {
  newMotion,
  destination,
  direction,
  maneuver,
  rollStep,
} from "./movement.ts";
import {
  available,
  bindBag,
  addStack,
  firstFree,
  roomFor,
  subtract,
  maxStack,
  isMaterial, validAmount,
  type Stack,
  capacity,
  emptyStock,
  materials,
  wagonItem,
  materialArt,
  space,
  spend,
  deposit,
  accessible,
  hasStorage,
  type Material,
} from "./inventory.ts";
import { emit, type Impact } from "./feedback.ts";
import {
  contacts,
  specialists,
  stations,
  hostSpot,
  furnishings,
  trees,
} from "./rooms.ts";
import { bounds, dryRoots, onLand, terrainAt, terrainWidth } from "./terrain.ts";
import { newColony, pollinationBonus } from "./colonies.ts";
import { skillNames, skillStep } from "./progression.ts";
export type Point = { x: number; y: number };
export type Site = Point & {
  shed?:true;
  kind: string;
  level: number;
  uid?: number;
  exteriorLevel?: number;
  bronzeSaw?: boolean;
  workXP?: number;
  lessonGear?: string;
  workItem?: Stack;
  workOrigin?: import("./equipment.ts").Slot;
  industry?: IndustryState;
  hauled?: boolean;
  chestKey?: string;
  placed?: Furniture[];
  batch?: Batch;
  crossbar?: true;
  secondBatch?: Batch;
  output?: Output;
  finished?: (Stack | null)[];
  flip?: boolean;
  raidDamage?: number;
};
export type Mob = Point & {
  role?: RaiderRole;
  entered?: Point;
  pillaged?:true;
  arrowAnchor?:number;
  stolen?:{owner:number;stack:import("./inventory.ts").Stack};
  // Supplied by the room server so a press can follow a mob across snapshots.
  networkId?: number;
  species?: Species;
  full?: number;
  den?: number;
  alert?: number;
  expires?: number;
  partyHits?: number[];
  visibleUntil?: Record<number, number>;
  parentDen?: number;
  roamOrigin?: Point;
  summoned?: boolean;
  returning?: boolean;
  facing?: number;
  phase?: number;
  level: number;
  guard?: string;
  contributors?: number[];
  threat?: Threat;
  sporeCloud?: Point & {until:number;next:number;target:number};
  kind: string;
  hp: number;
  zone: string;
  cd: number;
  route?: number;
};
export { names };
export const plans = {
  rack: ["Tanning rack", 6, 2, "Tan hides and dry sinew"],
  tent: ["Hide tent", 6, 0, "Bedroll and a six-slot pouch"],
  storehouse: ["Storehouse", 14, 8, "Wall shelf and room for more storage"],
  weaver: [
    "Weaving station",
    4,
    0,
    "Weave reeds and ferns into gathering baskets",
  ],
  wagonshop: ["Wagon workshop", 8, 4, "Make wheels and assemble a handcart"],
  bench: ["Trestle Bench", 8, 4, "Make planks, bindings and arrows"],
  haft: ["Hafting Bench",4,2,"Shape tools and hunting weapons"],
  leatherworks: ["Leatherworker’s Frame",4,0,"Stitch Wildwood armor"],
  furnace: ["Smelting Furnace",3,8,"Smelt copper and unlock alloys"],
  kiln: ["Charcoal Kiln",3,4,"Turn wood into longer-burning fuel"],
  jeweler: ["Jeweler’s bench", 10, 6, "Set gemstones in equipment"],
  crate: ["Storage crate", 6, 0, "10 outdoor storage slots"],
  house: ["Cottage", 12, 6, "Place beds to house residents"],
  farm: ["Farm shed", 15, 5, "Optional seed storage and tool space · +24 per crop per level"],
  tower: ["Watchtower", 25, 15, "Fires on nearby enemies"],
  market: ["Market", 25, 10, "Saffron earns gold here"],
  forge: ["Forge", 35, 25, "Improves sword damage"],
  hall: ["Town Hall", 45, 30, "Raises maximum town health"],
} as const;
export type Kind = keyof typeof plans;
export const site = (kind: string, x: number, y: number): Site => ({
  kind,
  x,
  y,
  level: 1,
});
export const exits: Record<string, Site[]> = {
  ...trails,
  Crossroads: [
    ...trails.Crossroads,
    ...settlementTrails,
  ],
  tent: [site("Outside", 0, tent.exit)],
  indoor: [site("Outside", 0, 296)],
};
export function zoneType(zone: string) {
  return names.includes(zone) ? "town" : zone.includes("/") ? "indoor" : zone;
}
export const dist = (a: Point, b: Point) =>
  Math.hypot(a.x - b.x, (a.y - b.y) * 1.45);
function walk(a: Point, b: Point, s: number) {
  const k = Math.min(1, s / (dist(a, b) || 1));
  a.x += (b.x - a.x) * k;
  a.y += (b.y - a.y) * k;
}
export const score = (p: Player) =>
  p.buildings.reduce((s, b) => s + b.level, 0) + p.workers + p.victories;
export function player(
  id: number,
  bot = false,
  seed = Math.floor(Math.random() * 4294967296),
  campaign = false,
) {
  const name = names[id];
  const result = {
    id,
    name,
    bot,
    campaign,
    civilian:civilianState(),
    ...restState(),lighting:newLighting(),field: newField(),
    cart: cartState(),
    paths: defaultPaths("town") as PathMap,
    pathUndo: undefined as PathUndo | undefined,
    townXP: 0,
    watch:undefined as Watch|undefined,
    lastWatch:undefined as Watch|undefined,
    watchNotice:0,
    nightRisk: undefined as import("./night-risk.ts").NightSnapshot | undefined,
    openStorage: "",
    pending: emptyStock(),
    bins: {} as Record<string, (import("./storage.ts").Stored | null)[]>,
    zone: name,
    x: 0,
    y: 65,
    hp: 100,

    health: bot ? 150 : 100,
    wood: bot ? 45 : 0,
    stone: bot ? 30 : 0,
    food: bot ? 20 : 0,
    gold: bot ? 45 : 0,
    loss: "",
    invulnerable: 0,
    handoverUntil: 0,
    poisonTicks: 0,
    dead: false,
    wall: 0,
    wallHP: 0,
    assault: newRaid(),
    raided: false,
    raidAt: 0,
    attacker: "",
    nextRaid: 0,
    specialists: bot ? specialists.filter(a=>a.kind!=="flint").map((a) => a.kind) : ([] as string[]),
    activePerson:"",
    activePublic: 0,
    interaction: "",
    activeCarcass: 0,
    activePine: undefined as number | undefined,
    resinStep: undefined as "loosen"|"collect"|undefined,
    interacted: 0,
    restock: {} as Record<string, number>,
    savings: 0,
    sharp: 0,
    arrival: 0,
    policy: "manual" as const,
    nextMeal: 0,
    exposed: false,
    departure: "",
    entrance: { x: 0, y: 65 },
    alloyMix: 9,
    ore: 0,
    copperOre:0,tinOre:0,copper:0,tin:0,bronze:0,ironBloom:0,charcoal:0,
    herd: newHerd(),
    hide: 0,
    flintStone: 0,
    flake: 0,
    axeHead: 0, pickHead:0,hammerHead:0,spearPoint:0,
    plantCord: 0,
    rawSinew: 0,
    bone: 0, antler: 0, flightFeather: 0, branch: 0, pebble: 0,
    rawMeat: 0,
    huntingKnife: 0,
    treeResin: 0,
    driedSinew: 0,
    sinewCord: 0,
    ...emptyParts(),
    leather: 0,
    plank: 0,
    fiber: 0,
    arrow: 0,
    reed: 0,
    fern: 0,
    basket: 0,
    wheel: 0,
    handcart: 0,
    binding: 0,
    spearhead: 0,
    fitting: 0,
    rackCrossbar: 0,
    activeWorkshop: 0,
    tutorial: tutorialState(bot),
    rescue: rescueState(),
    ...toolState(bot),
    ...weaponState(),
    ...tacticalState(),
    ...lootState(id, seed),
    knownSets: {} as KnownSets,
    ...townState(),
    defenses: 0,
    underAttack: false,
    guardingGate: false,
    storage: emptyStock(),
    pack: 0,
    cleared: { tree: 0, rock: 0 },
    recruits: [] as string[],
    fields:emptyFields(),fences:emptyFences(),
    farmDelivery: bot,
    workers: bot ? 1 : 0,
    job: (bot ? "wood" : "") as "" | Job,
    controlledCharacterId: undefined as number|undefined,
    founder: undefined as Resident|undefined,
    issueKeys: undefined as Partial<Record<import("./equipment.ts").Slot,string>>|undefined,
    issued: undefined as Partial<Record<import("./equipment.ts").Slot,import("./armory.ts").KitSlot|"priority">>|undefined,
    residents: [] as Resident[],
    hearths:undefined as Hearths|undefined,
    nextResident: 0,
    quest: 0,
    questHistory: {} as History,
    storedPin: false,
    xp: 0,
    victories: 0,
    discoveries: [name],
    motion: newMotion(),
    look: defaultLook(),
    equipped: starter(defaultLook()),
    bag: [] as (Stack | null)[],
    customized: bot,
    skills: {
      fitness: 0,
      throwing: 0,
      hunting: 0, processing: 0,
      archery: 0,
      looting: 0,
      logging: 0,
      mining: 0,
      combat: 0,
      foraging: 0,
      beekeeping: 0,
      leadership: 0,
      carrying: 0,
    },
    relations: [0, 0, 0, 0],
    pacts: [0, 0, 0, 0],
    offers: [0, 0, 0, 0],
    harvest: -1,
    harvestPending: false,
    cool: 0,
    raid: 0,
    shield: 0,
    action: "",
    anim: 0,
    notice: "",
    until: 0,
    target: null as (Point & {siteUid?: number}) | null,
    focus: "",
    ...settlement(),
    rubble: [] as Site[],
    buildings: bot
      ? [
          site("hall", -42, -95),
          site("house", -310, -12),
          site("market", -205, 178),
          site("forge", 237, -55),
          site("farm", 185, 212),
        ]
      : ([] as Site[]),
  };
  bindBag(result);
  if (bot) rivalKit(result as Player);
  return result as typeof result & {offline?:boolean; rivalEquipped?:boolean; tradeWith?:number; terrain?: TerrainState};
}
export type Player = ReturnType<typeof player>;
export const levels = (p: Player, k: string) =>
  p.buildings.reduce((s, b) => s + (b.kind === k ? b.level : 0), 0);
export const maxHP = (p: Player) => 100 + 50 * levels(p, "hall");
export { resources };
export type Resource = keyof typeof resources;
export type Drop = Point & {
  meals?: import("./pantry.ts").Batch[];
  owner?: number;
  id: number;
  zone: string;
  roomId?: number;
  amount: number;
} & (
    | { kind: "gold"; source: "gold" }
    | { kind: "gem"; source: "gem"; gem: import("./gear.ts").Gem }
    | { kind: "recipe"; source: "recipe"; recipe: Item }
    | { kind: "gear"; source: Item; tool?: Condition; gear?: Gear }
    | {
        kind: Material;
        source:
          | Resource
          | "copper" | "tin" | "bronze" | "ironBloom" | "charcoal"
          | WorkshopPart
          | "flake"
          | "pickHead" | "hammerHead" | "spearPoint" | "axeHead"
          | "plantCord"
          | "bone" | "antler" | "raw-antler" | "flightFeather" | "feather" | "rawMeat" | "flint-knife" | "sap" | "treeResin"
          | "rawSinew"
          | "driedSinew"
          | "sinewCord"
          | "binding"
          | "fitting"
          | "spearhead"
          | "basket"
          | "wheel"
          | "handcart"
          | "kit-arrows"
          | "hide"
          | "leather"
          | "plank";
        carcass?: true;
        fallenAt?: number;
        species?: CarcassSpecies;
        portions?: Portion[];
        processing?: Portion["key"];
        returned?: boolean;
        credited?: boolean;
        loose?: boolean;
      }
  );
type Node = Site & {
  kind: Resource;
  zone: string;
  ready: number;
  hits: number;
  loose?: { id: number; amount: number };
  height?: number;
};
export const swingTicks = 12;
export const interactionReach = 113;

const forest = trees.filter(
  ([x, y, h]) =>
    x >= bounds.west &&
    x <= bounds.east &&
    y >= bounds.north &&
    dryRoots(x, y, h),
);
// Move the two overhanging crowns back from the western approach without
// changing saved harvest targets, depletion times or multiplayer node IDs.
export function clearWestTrail(nodes: Node[]) {
  for (const n of nodes) {
    if (n.zone !== "Outskirts" || n.kind !== "tree") continue;
    if (n.x === -606 && n.y === -119) Object.assign(n, { x: -590, y: -42 });
    if (n.x === -505 && n.y === -65) Object.assign(n, { x: -525, y: 12 });
  }
}
export function world(seed?: number, campaign = false, geography?: TerrainState) {
  const terrain = geography ?? createTerrain(seed ?? Math.floor(Math.random() * 0x100000000));
  const nodes: Node[] = [];
  for (const zone of [...names, "Deepwood", "Outskirts"]) {
    const wild = zone === "Deepwood",
      town = names.includes(zone);
    const points = town
      ? [
          [-465, 70],
          [-383, 185],
          [333, 52],
          [-220, -175],
          [430, -142],
          [90, 283],
          [-177, 112],
          [170, -100],
          [186, 196],
          [-305, -20],
          [310, -218],
          [-100, -226],
        ]
      : Array.from({ length: wild ? 34 : 17 }, (_, i) => [
          Math.round(
            540 * Math.cos(i * 2.4) * Math.sqrt((i + 1) / (wild ? 34 : 17)),
          ),
          Math.round(
            305 * Math.sin(i * 2.4) * Math.sqrt((i + 1) / (wild ? 34 : 17)),
          ),
        ]);
    const kinds: Resource[] = wild
      ? ["ore", "tree", "rock", "ore", "tree", "mushroom"]
      : ["tree", "rock", "mushroom", "tree", "tree", "rock"];
    points.forEach(([x, y], i) => {
      const kind = i % 12 === 8 ? "herb" : kinds[i % 6];
      nodes.push({ x, y, kind, level: 1, zone, ready: 0, hits: 0 });
    });
  }
  // Append to preserve all earlier resource indices in existing campaigns.
  for (const zone of [...names, "Outskirts", "Deepwood", "Crossroads"]) {
    const occupied = [
      ...nodes.filter((n) => n.zone === zone),
      // Freeze the original exclusion points so legacy node IDs never shift.
      ...(zone === "Crossroads"
        ? [site("Outskirts", 0, 270), ...exits.Crossroads.slice(3)]
        : exits[zoneType(zone)].slice(0, zone === "Outskirts" ? 3 : 1)),
      // Keep the old approach clear too. Adding a tree here would renumber every later node.
      ...(zone === "Outskirts" ? [{ x: -470, y: 165 }] : []),
      ...contacts.filter((s) => s.zone === zone),
    ];
    for (const [x, y, height] of forest) {
      if (occupied.some((n) => dist(n, { x, y }) < 88)) continue;
      nodes.push({
        zone,
        x,
        y,
        height,
        level: 1,
        kind: "tree",
        ready: 0,
        hits: 0,
      });
    }
  }
  // Append small, renewable hand resources without disturbing shared deposit indices.
  const patches: [number, number][] = [
    [-95, 18],
    [74, 4],
    [116, 104],
    [-66, 164],
    [193, 20],
    [-241, 60],
    [253, 156],
    [-215, -77],
    [3, -143],
    [47, 236],
    [-303, 131],
    [356, -115],
    [-482, -240],
    [519, 148],
    [-615, 95],
    [-775, 15],
    [695, -325],
    [0, -360],
  ];
  for (const zone of names)
    patches.forEach(([x, y], i) => {
      const kind = (["branch", "pebble", "grass"] as const)[i % 3];
      nodes.push({ zone, x, y, kind, level: 1, ready: 0, hits: 0 });
    });
  for (const zone of names) nodes.push(...weavingNodes(zone));
  nodes.push(...outskirtsNodes());
  clearWestTrail(nodes);
  nodes.push(...weavingNodes("Willowfen"));
  for (const zone of ["Willowfen", "Ridge"]) {
    const ridge = zone === "Ridge";
    const kinds: Resource[] = ridge
      ? ["ore", "rock", "ore", "tree", "rock", "mushroom"]
      : ["tree", "herb", "reed", "mushroom", "fern", "tree"];
    for (let i = 1; i <= 44; i++) {
      const r = Math.sqrt(i / 44),
        x = Math.round(Math.cos(i * 2.4) * 765 * r),
        y = Math.round(Math.sin(i * 2.4) * 395 * r);
      const kind = kinds[i % kinds.length];
      if (
        Math.hypot(x, y) < 100 ||
        (!ridge && Math.abs(x + 240) < 135 && Math.abs(y + 28) < 75) ||
        (ridge && Math.abs(x - 20) < 132 && Math.abs(y + 212) < 95)
      )
        continue;
      if (
        !dryRoots(x, y, 80) ||
        exits[zone].some((d) => dist(d, { x, y }) < 116) ||
        nodes.some((n) => Math.abs(n.x - x) < 64 && n.zone === zone && dist(n, { x, y }) < 64)
      )
        continue;
      nodes.push({ zone, x, y, kind, level: 1, ready: 0, hits: 0 });
    }
  }
  nodes.push(...miningNodes());
  // Append new deposits to preserve every previously saved resource index.
  for (const zone of [...names, "Outskirts"])
    for (const [x, y] of [[-60, -45], [108, 180], [296, -130], [-324, -146], [358, 188]])
      nodes.push({ zone, x, y, kind: "flintStone", level: 1, ready: 0, hits: 0 });
  // The axe needs two fibers. Leave enough grass for the other tools,
  // Fern’s bedding and the loom without waiting for a second growth cycle.
  for (const zone of names)
    for (const [x, y] of [[-154, 88], [180, -122], [-387, 152], [320, 246], [-155, -242]])
      nodes.push({ zone, x, y, kind: "grass", level: 1, ready: 0, hits: 0 });
  clearAuthoredPaths(nodes);
  // Additional reaches come last so even the supplementary grass retains its ID.
  for (const zone of ["Willowfen","Crossroads","Deepwood","Ridge"])
    for (let i=0; i<5; i++)
      nodes.push({ zone, x:0, y:0, kind:"flintStone", level:1, ready:0, hits:0 });
  // Four cords, bedding and the loom need twelve fiber before the first regrowth.
  // Append patches after the river nodes so existing harvest targets stay valid.
  for (const zone of names)
    for(const [x,y] of [[-238,128],[-160,-158],[204,-184],[230,-54]])
      nodes.push({zone,x,y,kind:"grass",level:1,ready:0,hits:0});
  for (const [x, y] of outskirtsGrass)
    nodes.push({ zone: "Outskirts", x, y, kind: "grass", level: 1, ready: 0, hits: 0 });
  placeRiverDeposits(nodes,terrain);
  const players = [player(0, false, seed, campaign), player(1, true, seed)];
  linkTerrain(players, terrain);
  for(const town of players)fitTownPaths(town);
  const state = {
    terrain,
    seed,
    publicWorks:newPublicWorks(), commerce:newCommerce(),
    social:newSocial(),diplomacy:newDiplomacy(),
    t: 0, spring:0,
    chests: createChests(players),
    camps: {} as Record<string, Camp>,
    boars: wildlife(names),
    prey: spawnPrey(names),
    throws: [] as Thrown[],
    drops: [] as Drop[],
    nextDrop: 1,
    resin: {} as Record<number,ResinSpot>,
    players,
    nodes,
    habitats: newHabitats(players[0].name),
    mobs: dens.map((_, i) => makeDen(i)),
  };
  return state as typeof state & {pvp?:boolean};
}
export function extendValley(saved: World, layout: Node[]) {
  if (
    !saved.nodes.some((n) => n.zone === "Ridge") &&
    !saved.mobs.some((m) => m.zone === "Ridge")
  )
    saved.mobs.push(
      ...dens.flatMap((d, i) =>
        ["Ridge", "Willowfen"].includes(d.zone) ? [makeDen(i)] : [],
      ),
    );
  restoreField(saved);
  saved.nodes.push(...layout.slice(saved.nodes.length));
}
export type World = ReturnType<typeof world>;
// Apply only at the solo campaign boundary. Playtests and hosted rooms keep
// their existing rosters, including the human seat at index two.
export function addSoloNeighbor(w: World, fresh = false) {
  if (w.pvp !== undefined || w.players.length !== 2 ||
      w.players[0].bot || !w.players[1].bot) return;
  const neighbor = player(2, true, w.terrain.seed);
  linkTerrain([neighbor], w.terrain);
  w.players.push(neighbor);
  w.habitats.colonies[neighbor.name] = newColony(neighbor.name, w.t);
  for (const town of fresh ? [w.players[1], neighbor] : [neighbor]) {
    if (!town.wall && !town.buildings.some(b => b.kind === "tower")) {
      town.wall = 1;
      town.wallHP = 90;
      const at = [450, 410, 490, 390].map(x => site("tower", x, 30))
        .find(b => isBuildable(w, town, b, "tower"));
      if (at) town.buildings.push({...at, uid: town.nextSite++});
    }
    if (accessible(town)) deposit(town, "wood");
    fitTownPaths(town);
  }
}

function soloBot(w: World, p: Player) {
  return p.bot && w.pvp === undefined && w.players[2]?.bot;
}

export const mobHealth = (kind: string, level: number) =>
  (kind === "wolf" ? 55 : 35) + 4 * (level - 1);
export const mob = (
  zone: string,
  kind: string,
  x: number,
  y: number,
  level = enemyLevel(zone, kind),
): Mob => ({
  zone,
  kind,
  x,
  y,
  level,
  hp: mobHealth(kind, level),
  cd: 0,
});
export function hitMob(
  w: World,
  m: Mob,
  damage: number,
  attacker: Player,
  tower = false,
  resident?: number,
) {
  const wave = attacker.rescue.enemies;
  const privateIndex = wave.indexOf(m);
  damage = Math.min(m.hp, encounterDamage(w, m, attacker, damage));
  if (!tower && resident === undefined) damage = raiderDamage(w,m,attacker,damage);
  m.hp -= damage;
  recordHit(attacker, damage, m.hp <= 0, tower || resident !== undefined);
  if (damage > 0 && !tower) revealEnemy(m, attacker, w.t, resident);
  m.contributors ??= [];
  if (!m.contributors.includes(attacker.id)) m.contributors.push(attacker.id);
  emit(w, {
    type: "combat",
    zone: m.zone,
    x: m.x,
    y: m.y,
    source: m.kind,
    ...(privateIndex >= 0 ? { owner: attacker.id } : {}),
    damage,
    player: attacker.id,
    ...(tower ? { tower: true } : {}),
    ...(resident !== undefined ? { resident } : {}),
    final: m.hp <= 0,
  });
  if (m.hp <= 0) {
    if (privateIndex >= 0) {
      wave.splice(privateIndex, 1);
      return;
    }
    const index = w.mobs.indexOf(m);
    if (index < 0) return;
    w.mobs.splice(index, 1);
    if(!tower)witnessedDefense(w,attacker,m,resident);
    awardDefense(w,m);
    deathInField(w, m);
    for (const id of m.contributors) {
      const hero = w.players.find((a) => a.id === id);
      if (hero && !hero.offline) monsterLoot(w, hero, m);
    }
  }
}
export function note(w: World, p: Player, msg: string) {
  p.notice = msg;
  p.until = w.t + 65;
}
// Intentional pack drops can be handed to a visitor. Ordinary bundles on
// another town's ground still belong to that town.
export function canPickUp(w: World, p: Player, d: Drop) {
  if (d.owner !== undefined) return d.owner === p.id;
  return !visiting(w,p) || d.kind === "gear" || ("returned" in d && d.returned);
}
export function nearestDrop(w: World, p: Player) {
  let nearest: Drop | undefined;
  let blocked: Drop | undefined;
  for (const d of w.drops) {
    if (
      canPickUp(w,p,d) &&
      !(p.bot && d.kind === "gear") &&
      d.zone === p.zone &&
      (d.roomId ?? 0) === p.roomId &&
      dist(d, p) <= 130 &&
      (!nearest || dist(d, p) < dist(nearest, p))
    ) {
      // Don't let a full pack or a known pattern block coins and gems.
      if (
        d.kind === "recipe"
          ? p.recipes.includes(d.recipe)
          : d.kind !== "gold" &&
            d.kind !== "gem" &&
            !roomFor(p, d.kind === "gear" ? d.source : d.kind)
      ) {
        if (!blocked || dist(d, p) < dist(blocked, p)) blocked = d;
      } else nearest = d;
    }
  }
  return nearest ?? blocked;
}
function collect(w: World, p: Player, id: number) {
  const drop = id === -1 ? nearestDrop(w, p) : w.drops.find((d) => d.id === id);
  if (
    !drop ||
    !canPickUp(w,p,drop) ||
    drop.zone !== p.zone ||
    (drop.roomId ?? 0) !== p.roomId ||
    dist(p, drop) > 130
  )
    return note(w, p, "No supplies within reach");
  if (isCarcass(drop)) return openCarcass(w,p,drop);
  if (drop.kind === "gold" || drop.kind === "gem" || drop.kind === "recipe") {
    const ok = claimSpecial(
      p,
      drop.kind === "gold"
        ? { id: "gold", amount: drop.amount }
        : drop.kind === "gem"
          ? { id: "gem", gem: drop.gem, amount: drop.amount }
          : { id: "recipe", recipe: drop.recipe, amount: 1 },
    );
    if (!ok) return note(w, p, "Pattern already known");
    w.drops.splice(w.drops.indexOf(drop), 1);
    emit(w, {
      type: "pickup",
      zone: p.zone,
      x: drop.x,
      y: drop.y,
      source: drop.source,
      player: p.id,
      owner: p.id,
    });
    return;
  }
  const idToAdd = drop.kind === "gear" ? drop.source : drop.kind;
  const amount = Math.min(drop.amount, roomFor(p, idToAdd));
  if (!amount) return note(w, p, "Pack full · Open Character to make room");
  if(drop.meals&&(drop.kind==="food"||drop.kind==="rawMeat"))recoverMeals(p,drop.kind,drop.meals,amount);
  else if (drop.kind==="food") labelFood(p,w.t,"pack",drop.source==="herb"?"herb":drop.source==="mushroom"?"mushroom":"ration",amount);
  if (drop.kind === "gear" && drop.gear)
    p.bag[firstFree(p)] = {
      id: drop.source,
      amount: 1,
      gear: drop.gear,
      tool: drop.tool,
    };
  else
    addStack(p, idToAdd, amount, drop.kind === "gear" ? drop.tool : undefined);
  drop.amount -= amount;
  if (!drop.amount) w.drops.splice(w.drops.indexOf(drop), 1);
  emit(w, {
    type: "pickup",
    zone: p.zone,
    x: drop.x,
    y: drop.y,
    source: drop.source,
    player: p.id,
    ...(drop.owner === undefined ? {} : { owner: drop.owner }),
  });
  if (drop.kind === "gear") {
    return note(
      w,
      p,
      "Picked up " + (drop.gear?.name ?? catalog[drop.source].name),
    );
  }

  if (!drop.returned) {
    p.skills.carrying += amount;
    if (drop.kind === "hide" && p.hide + p.storage.hide >= 2)
      completeQuest(w, p, "hides");
    gatheringQuests(w, p);
    if (!drop.loose && !drop.credited) {
      const { carryXP } = bonuses(p);
      if (carryXP && randomLoot(p) * 100 < carryXP) p.skills.carrying++;
      p.xp++;
      drop.credited = true;
    }
  }
  note(
    w,
    p,
    "Picked up " +
      amount +
      " " +
      (drop.kind === "rawSinew" ? "raw sinew" : drop.kind === "rawMeat" ? "raw meat" : drop.kind === "treeResin" ? "tree resin" : drop.kind === "huntingKnife" ? "knife durability" : drop.kind) +
      (drop.amount ? " · " + drop.amount + " left" : ""),
  );
}
export function travel(p: Player, zone: string, x = 0, y = 60) {
  movingUses.delete(p);
  clearTactics(p);
  if (p.rescue.phase === "fighting" && zone !== "Outskirts") p.rescue = rescueState();
  if (!p.discoveries.includes(zone)) {
    p.discoveries.push(zone);
    p.xp += 3;
  }
  if (p.cart?.hitched) Object.assign(p.cart, { zone, x, y });
  p.motion.rollUntil = p.motion.jumpUntil = 0;
  p.guardingGate = false;
  Object.assign(p, {
    zone,
    roomId: 0,
    openStorage: "",
    openChest: "",
    x,
    y,
    target: null,
    focus: "",
    activePerson:"",
    activePublic: 0,
    interaction: "",
    harvest: -1,
    anim: 0,
  });
}

export function hostActive(owner: Player, kind: string) {
  return (
    kind === "hall" ||
    (owner.specialists.includes(kind) &&
      !owner.residents.some((r) => r.specialty === kind && (r.escort || r.controlled || r.fallen || !r.hp || r.wounded)))
  );
}
export function interactions(w: World, p: Player) {
  const [town, k] = p.zone.split("/");
  const owner = w.players.find((a) => a.name === town);
  if (k && owner) {
    const placed = roomSite(w, p)?.placed;
    const list = placed
      ? placed.map((item, i) => ({
          x: item.x,
          y: item.y,
          key: "placed-" + i,
          label: furnishings[k][item.index],
        }))
      : stations.map((pt, i) => ({
          ...pt,
          key: "item" + i,
          label: furnishings[k][i],
        }));
    if (hostActive(owner, k))
      list.push({ ...hostSpot, key: "talk", label: "Talk" });
    return list;
  }
  const list = contacts
    .filter(
      (n) =>
        n.zone === p.zone &&
        canMeet(p, n.kind) &&
        !p.specialists.includes(n.kind) &&
        !p.recruits.includes(n.kind),
    )
    .map((n) => ({
      ...civilianContact(p,n.kind,n),
      key: "meet" + n.kind,
      label: civilianContact(p,n.kind,n).name + " · " + n.role,
    }));
  if (p.zone === p.name && p.rescue.phase === "saved" && p.tutorial.mossId < 0)
    list.push({ ...civilianContact(p,"moss",{...mossCamp,name:"Moss"}), key: "moss", label: civilianContact(p,"moss",{...mossCamp,name:"Moss"}).name+" · Archer" });
  const guest = p.zone === p.name && visitor(p, w.t);
  if (guest)
    list.push({ ...civilianContact(p,"settler",{...gate,name:guest.name}), key: "settler", label: guest.name + " · Settler" });
  return list;
}
function interact(w: World, p: Player, key: string, hone = false) {
  const k = p.zone.split("/")[1];
  if (
    key === "moss" ||
    key === "talk" ||
    key === "settler" ||
    key.startsWith("meet")
  ) {
    if(key==="talk"){
      const host=people(w).find(n=>n.zone===p.zone&&n.room===p.roomId&&n.role===k&&n.id!==actorId(p));
      p.activePerson=host?.id??"";
    }else{
      const contact=contactId(p,key.startsWith("meet")?key.slice(4):key);
      const target=person(w,contact);
      if(!target||!inReach(p,target))return;
      p.activePerson=target.id;
      if(!target.hp){p.interaction="social";p.interacted++;return;}
    }
    p.interaction = key;
    // Gate visitors share a conversation key. Track this particular
    // invitation separately without paying another discovery bonus.
    if (key === "settler") {
      const lead = p.name + ".visitor." + visitor(p, w.t)!.name;
      if (!p.discoveries.includes(lead)) p.discoveries.push(lead);
    }
    const meeting = p.zone + "." + key;
    if (!p.discoveries.includes(meeting)) {
      p.discoveries.push(meeting);
      p.xp += 2;
    }
    if (key === "meetreed" && p.workers) completeQuest(w, p, "explore");
    p.interacted++;
    return;
  }
  const slot = key.startsWith("placed-")
    ? roomSite(w, p)?.placed?.[Number(key.slice(7))]?.index
    : Number(key.slice(-1));
  if (slot === undefined) return;
  const item = furnishings[k][slot];
  if (!p.zone.startsWith(p.name + "/"))
    return note(w, p, "These supplies belong to another town");
  if (
    p.campaign &&
    (item === "Pouch" || item === "Chest" || k === "storehouse")
  )
    return openContainer(w, p, p.roomId, Number(key.slice(7)));
  if (!hone && item === "Stone anvil" && gearStation(p) === "forge") {
    p.interaction = "workshop";
    p.interacted++;
    return;
  }
  const restock = key.startsWith("placed-") ? p.roomId + "-" + key : item;
  if (p.restock[restock] > w.t)
    return note(
      w,
      p,
      item + " · ready in " + Math.ceil((p.restock[restock] - w.t) / 20) + "s",
    );
  const pay = (
    r: "ironBar" | "food" | "wood" | "gold" | "stone",
    amount: number,
  ) => {
    if (r === "gold" ? p.gold < amount : !spend(p, { [r]: amount })) {
      note(w, p, "Needs " + amount + " " + (r === "ironBar" ? "iron bar" : r));
      return false;
    }
    if (r === "gold") p.gold -= amount;
    return true;
  };
  let msg = "";
  switch (item) {
    case "Bedroll":
    case "Bed":
      p.interaction="sleep";p.interacted++;return;
    case "Hearth":
      if (storageRoom(p, "food") < 4)
        return note(w, p, "Make space for four meals");
      if (!spend(p,{wood:2,rawMeat:2})) return note(w,p,"Stew needs 2 wood and 2 raw meat");
      labelFood(p,w.t,"shelf","stew",4);
      p.storage.food += 4;
      trackFood(p, 4);
      msg = "Cooked stew · +4 food";
      break;
    case "Chest":
      if (p.savings) {
        msg = "Withdrew " + p.savings + " gold";
        p.gold += p.savings;
        p.savings = 0;
      } else {
        if (!pay("gold", 10)) return;
        p.savings = 10;
        msg = "Stored 10 gold safely against death";
      }
      break;
    case "Stone anvil":
      if (!pay("stone", 3)) return;
      awardStation(stationSite(p));
      p.sharp = w.t + 1800;
      msg = "Honed edge · +8 damage for 90s";
      break;
    case "Furnace":
      if (!pay("ironBar", 1)) return;
      p.gold += 18;
      msg = "Sold an iron bar · +18 gold";
      break;
    case "Weapon rack":
      msg =
        p.quest >= 2
          ? "Ember blade · +14 damage"
          : "Recruit Ember in the Maplewilds to forge the ember blade";
      break;
    case "Potions":
      if (p.hp === 100) return note(w, p, "Already healthy");
      if (!pay("gold", 5)) return;
      p.hp = Math.min(100, p.hp + 60);
      msg = "Drank tonic · +60 HP";
      break;
    case "Scales":
      if (!pay("wood", 6)) return;
      p.gold += 10;
      msg = "Sold timber · +10 gold";
      break;
    case "Treasury":
      p.gold += levels(p, "market") * 3;
      msg = "Collected market dues";
      break;
    case "Straw sheaves":
    case "Seed sacks":
    case "Produce":
      return note(w,p,"Open Build → Fields to plan, tend or harvest the land outside.");
    case "Shields":
      if (!p.wall || p.wallHP === p.wall * 90)
        return note(w, p, "Build or damage the outer wall first");
      if (!pay("stone", 4)) return;
      p.wallHP = Math.min(p.wall * 90, p.wallHP + 50);
      msg = "Reinforced gate · +50 HP";
      break;
    case "Battle map":
    case "Ledger":
    case "Throne":
      p.interaction = item;
      p.interacted++;
      return;
    case "Targets":
      if (!pay("wood", 3)) return;
      p.skills.combat++;
      msg = "Archery training · +1 combat XP";
      break;
    case "Library":
      if (!pay("gold", 4)) return;
      p.skills.mining++;
      p.skills.logging++;
      msg = "Studied prospecting and forestry · +1 XP each";
      break;
  }
  p.restock[restock] =
    w.t + (item === "Chest" || item === "Weapon rack" ? 10 : restockTicks);
  note(w, p, msg);
  if (item !== "Weapon rack" && item !== "Chest") p.xp += 2;
}
export function doors(p: Player,w?:World) {
  if(w && p.zone==="Crossroads") return exits.Crossroads.map(e=>crossingExit(w,p.zone,e));
  return inTent(p) ? exits.tent : exits[zoneType(p.zone)] || [];
}
function enter(w: World, p: Player, d: Site) {
  const z = d.kind;
  if(crossingBlocked(w,p.zone,z)){
    if(p.zone==="Crossroads"){
      const site=w.publicWorks.sites.find(s=>s.kind==="bridge");
      p.activePublic=site?.id??0;
      p.interaction=site?"public":"bridgePlans";
      p.interacted=w.t;
    }
    return note(w,p,"Bridge unfinished · Go via Home and Maplewilds");
  }
  const from = p.zone;
  if (z === "Outside") {
    travel(p, p.zone.split("/")[0], p.entrance.x, p.entrance.y);
    return;
  }
  if (names.includes(z) && !w.players.some((a) => a.name === z))
    return note(w, p, "No settlement here yet");
  if (z === "Home") {
    if (p.zone === "Willowfen") travel(p, p.name, 642, 300);
    else travel(p, p.name, 330, 126);
  } else if (z === "Outskirts") {
    // Arrive just inside the trail that leads back to the previous map.
    const back =
      exits.Outskirts.find((exit) => exit.kind === p.zone) ??
      exits.Outskirts[0];
    travel(
      p,
      z,
      back.x + (back.x < 0 ? 82 : -82),
      back.y + (back.y < 0 ? 36 : -36),
    );
  } else if (regions.includes(z as keyof typeof trails)) {
    const back = exits[z].find(
      (e) => e.kind === (names.includes(p.zone) ? "Home" : p.zone),
    );
    if(z==="Crossroads" && p.zone==="Willowfen") travel(p,z,45,554);
    else if (back)
      travel(p, z, Math.round(back.x * 0.75), Math.round(back.y * 0.75));
    else travel(p, z);
  } else travel(p, z);
  // Face down the arrival road without moving the interaction point.
  const previous = names.includes(from) ? "Home" : from;
  const entrance = doors(p,w).find(exit => exit.kind === previous);
  if (entrance) p.motion.dir = direction(p.x - entrance.x, p.y - entrance.y);
}
// Only playtest worlds opt in. Keep the generator position inside snapshots.
function harvestRoll(w: World) {
  if (w.seed === undefined) return Math.random();
  w.seed = (Math.imul(1664525, w.seed) + 1013904223) >>> 0;
  return w.seed / 4294967296;
}

// A chip is part of the shared yield but remains a separate pickup.
function strike(w: World, p: Player, n: Node) {
  if (n.ready || w.t < p.cool) return;
  if(p.bot && !mayGather(w,p,n)){p.harvest=-1;p.harvestPending=false;return;}
  const hand = n.kind==="branch" || n.kind==="pebble" ? n.kind : handYield(n.kind);
  const tool = requiredTool(n.kind);
  if (hand) {
    p.harvest = -1;
    if (covered(w, n)) return;
    if (!roomFor(p, hand)) return note(w, p, "Pack full · Open Character");
    p[hand]++;
    n.hits = 1;
    n.ready = harvestReady(w, n);
    p.action = "gather";
    p.anim = w.t + 8;
    p.cool = w.t + 6;
    p.motion.dir = direction(n.x - p.x, n.y - p.y);
    gatheringQuests(w, p);
    p.skills.foraging++;
    const { gatherXP } = bonuses(p);
    if (gatherXP && randomLoot(p) * 100 < gatherXP) p.skills.foraging++;
    p.xp++;
    emit(w, {
      type: "pickup",
      zone: n.zone,
      node: w.nodes.indexOf(n),
      swing: {player:p.id, start:w.t, end:p.anim, direction:n.x < p.x ? -1 : 1},
      x: n.x,
      y: n.y,
      source: n.kind,
      player: p.id,
    });
    note(w, p, "Picked up 1 " + (hand === "flintStone" ? "flint" : hand));
    return;
  }
  if (tool) {
    const error = toolError(p, tool);
    if (error) {
      p.harvest = -1;
      return note(w, p, error);
    }
  }
  const spec = resources[n.kind];
  const k = isMineOre(n.kind)?n.kind:
    n.kind === "rock"
      ? "stone"
      : n.kind === "tree"
        ? "wood"
        : n.kind === "ore"
          ? "ore"
          : "food";
  const skill = k === "wood" ? "logging" : k === "food" ? "foraging" : "mining";
  p.action = tool ? (p.equipped[tool] ?? tool) : "gather";
  p.motion.dir = direction(n.x - p.x, n.y - p.y);
  const buffs = bonuses(p);
  const index = w.nodes.indexOf(n);
  const effort = n.kind === "tree" ? treeWork(index,n.zone,n.hits+1,{
    gear:p.wornGear.axe, tool:p.toolCondition.axe,
  }) : undefined;
  if (tool) {
    const scale = p.toolCondition[tool]?.reinforced || p.wornGear[tool]?.material === "bronze" ? .8 : 1;
    const cost=(tool==="axe"?5:6)*scale*(effort?.time??1);
    if (!workEnergy(p,w.t,cost,.1*scale*(effort?.time??1))) {
      p.harvestPending=true;
      return;
    }
  }
  const swing = Math.round(
    (swingTicks * 100 * (effort?.time ?? 1)) / (100 + buffs.gathering) / rates(p).work,
  );
  p.anim = w.t + (tool ? swing : 8);
  p.cool = w.t + swing;
  n.hits++;
  if (tool) {
    wearTool(w, p, tool);
    if (effort?.wear === 2 && p.toolCondition[tool]?.hp) wearTool(w,p,tool);
  }
  const impact: Impact = {
    type: "harvest",
    zone: n.zone,
    node: index,
    swing: {player:p.id, start:w.t, end:p.anim, direction:n.x < p.x ? -1 : 1},
    x: n.x,
    y: n.y,
    source: n.kind,
    final: n.hits === spec.hits,
  };
  emit(w, impact);
  const bonus =
    Math.floor(p.skills[skill] / skillStep) +
    (n.hits === spec.hits &&
    buffs.extraYield &&
    randomLoot(p) * 100 < buffs.extraYield
      ? 1
      : 0);
  const gain = n.hits === spec.hits ? 4 : 1;
  p.skills[skill] += gain;
  if (buffs.gatherXP && randomLoot(p) * 100 < buffs.gatherXP) p.skills[skill]++;
  p.xp += gain;
  const early = n.hits < spec.hits;
  if (early && (n.hits === 1 || n.loose || (k !== "wood" && k !== "stone")))
    return;
  const roll = early ? harvestRoll(w) : 0;
  if (early && roll >= 0.18) return;
  const amount = k==="food"&&season(w)==="Winter"?1:early
    ? roll < 0.09
      ? 2
      : 1
    : (k === "copperOre" ? 6 : k === "tinOre" ? 3 : k === "ore" ? 1 : n.kind === "herb" ? 3 : 6) +
      bonus +
      (n.kind === "herb" ? pollinationBonus(w,n.zone,n.kind,n) : 0) +
      (n.kind === "ore" && p.field.crafted.crystalpick ? 1 : 0) + expeditionYield(n,p) -
      (n.loose?.amount ?? 0);
  // Drop to the side of the resource so a player standing at its base can see it.
  const side = p.x > n.x ? -1 : 1;
  let at = onLand(n.x + side * 39, n.y + 14);
  if (dist(p, at) > 125) at = onLand(n.x - side * 33, n.y - 4);
  if (early) {
    impact.drop = w.nextDrop;
    n.loose = { id: w.nextDrop++, amount };
    w.drops.push({
      ...at,
      ...n.loose,
      zone: n.zone,
      kind: k,
      source: n.kind,
      loose: true,
    });
    return;
  }
  if (n.zone === p.name && (n.kind === "tree" || n.kind === "rock"))
    p.cleared[n.kind]++;
  if (k === "stone") gatheringQuests(w, p);
  const chip = n.loose && w.drops.find(d => d.id === n.loose!.id);
  if (chip && dist(chip, at) < 64) {
    // Keep the two click targets apart even against a shoreline or map edge.
    const spots = [-1, 1].flatMap(sign => [
      onLand(n.x + sign * 44, n.y + 12),
      onLand(n.x, n.y + sign * 58),
    ]);
    at = spots.filter(s => dist(s,p) <= 125)
      .sort((a,b) => dist(b,chip) - dist(a,chip))[0] ?? at;
  }
  const existing = !chip ? w.drops.find(
    d => d.zone === n.zone && d.kind === k && d.source === n.kind &&
      d.owner === undefined && !d.returned && !d.loose && !d.credited && dist(d,at) < 20,
  ) : undefined;
  impact.drop = existing?.id ?? w.nextDrop;
  if (existing) {
    existing.amount += amount;
  } else
    w.drops.push({
      ...at,
      id: w.nextDrop++,
      kind: k,
      source: n.kind,
      amount,
      zone: n.zone,
    });
  if (k === "wood") gatheringQuests(w,p);
  n.ready = w.t + maturityTicks(n);
  if(p.bot)rivalHarvest(w,p,n.kind);
  p.harvest = -1;
  if (!tool || p.toolCondition[tool]?.hp)
    note(w, p, "Click the drop or press F nearby to collect");
}

// Old saves used an 18-second deadline. Keep their towns, and convert depleted nodes.
export function restoreEnemyLevels(saved: World) {
  restoreTactics(saved);
  restoreEncounters(saved);
  restoreRaiders(saved);
  for (const enemy of [...saved.mobs, ...saved.boars]) {
    if (enemy.level !== undefined) continue;
    enemy.level = enemyLevel(enemy.zone, enemy.kind);
    if (enemy.kind === "slime" && enemy.zone === "Outskirts")
      (enemy as Mob).guard = "cache-slime";
    if (
      enemy.kind === "wolf" &&
      enemy.zone === "Deepwood" &&
      !saved.mobs.some((m) => m.guard === "cache-wolf")
    )
      (enemy as Mob).guard = "cache-wolf";
  }
}
export function restoreWorld(saved: World) {
  restoreTerrain(saved);restoreSeasons(saved);
  const layout = world(saved.terrain.seed, false, saved.terrain).nodes;
  for (const [i, n] of saved.nodes.entries()) {
    if (n.hits !== undefined) continue;
    n.kind = layout[i].kind;
    const gone = n.ready > saved.t;
    n.hits = gone ? resources[n.kind].hits : 0;
    n.ready = gone ? Math.min(n.ready,saved.t+18*20) : 0;
  }
  extendValley(saved, layout);
  clearWestTrail(saved.nodes);
  saved.boars ??= wildlife(names);
  restoreEnemyLevels(saved);
  saved.prey ??= spawnPrey(names);
  saved.throws ??= [];
  saved.drops ??= [];
  saved.nextDrop ??= 1;
  restoreCarcasses(saved);
  restoreResin(saved);
  // Work gloves used the key "leather" before tanning was introduced.
  for (const d of saved.drops) {
    if (d.kind === "gear" && String(d.source) === "leather")
      d.source = "workGloves";
  }
  for (const p of saved.players) {
    stopService(p);
    p.watchNotice ??= 0;
    p.cart ??= cartState();
    p.activeWorkshop ??= 0;
    for(const key of ["copperOre","tinOre","copper","tin","bronze","ironBloom","charcoal"] as const)p[key]??=0;
    p.alloyMix ??= 3;
    p.projects ??= [];
    p.rubble ??= [];
    for (const b of p.rubble) p.nextSite = Math.max(p.nextSite ?? 1,(b.uid ?? 0)+1);
    p.toolCondition ??= {};
    rivalKit(p);
    p.handoverUntil ??= 0;
    restoreWeapons(p);
    for (const r of [...(p.residents ?? []),p.founder]) if (r?.body) restoreWeapons(r.body);
    p.craft ??= null;
    p.crafted ??= toolState(p.bot).crafted;
    p.nextSite = Math.max(
      p.nextSite ?? 1,
      ...p.buildings.map((b) => (b.uid ?? 0) + 1),
      ...p.projects.map((j) => j.uid + 1),
    );
    if (p.campaign)
      for (const b of p.buildings)
        if (b.kind === "tent" || b.kind === "storehouse") setupRoom(p, b);
    p.activeRack ??= 0;
    p.roomId ??= 0;
    p.production ??= { leather: 0, plank: 0 };
    p.herd ??= newHerd();
    p.harvest ??= -1;
    p.harvestPending ??= false;
    p.pack ??= 0;
    p.recruits ??= [];
    if (p.workers && (!p.policy || !p.arrival))
      p.arrival = saved.t + arrivalDelay;
    if (!p.arrival && !p.workers && housing(p)) p.arrival = saved.t + 80;
    p.nextMeal ??= 0;
    p.exposed ??= false;
    p.departure ??= "";
    p.cleared ??= { tree: 0, rock: 0 };
    p.farmDelivery ??= p.specialists.includes("farm");
    p.tutorial ??= tutorialState(true);
    p.tutorial.featherPending??=false;
    restoreRescue(p);
    p.skills.throwing ??= 0;
    p.skills.hunting ??= 0; p.skills.processing ??= 0;
    p.skills.archery ??= 0;
    p.skills.beekeeping ??= 0;
    p.skills.leadership ??= 0;
    p.skills.looting ??= 0;
    p.skills.carrying ??= 0;
    p.skills.fitness ??= 0;
    p.assault ??= newRaid();
    p.raided = p.raided === true || p.defenses > 0 || p.underAttack || !!p.assault.report;
    p.guardingGate ??= false;
    p.motion ??= newMotion();
    p.look ??= defaultLook();
    if (p.look.hat === undefined) {
      p.look.hat = 0;
      if (p.look.outfit === 3) p.look.outfit = 2;
      else if (p.look.outfit === 2) {
        p.look.outfit = 0;
        p.equipped = {
          ...starter(p.look),
          body: "mail",
          gloves: "gauntlets",
          pants: "greaves",
          boots: "sabatons",
        };
      }
    }
    p.equipped ??= starter(p.look);

    p.customized ??= p.bot;
    if (!p.storage) {
      p.storage = emptyStock();
      if (!p.workers) p.job = "";
      // Keep provisions for the road. Move legacy overflow into the existing town.
      if (hasStorage(p)) {
        let room = capacity(p);
        for (const k of ["food", "ore", "wood", "stone"] as const) {
          p.storage[k] = Math.max(0, p[k] - room);
          p[k] -= p.storage[k];
          room -= p[k];
        }
      }
    }
    if (p.leather === undefined) {
      if (String(p.equipped.gloves) === "leather")
        p.equipped.gloves = "workGloves";
      p.bag = p.bag?.map((s) => {
        if (typeof s === "string") return s === "leather" ? "workGloves" : s;
        return s?.id === "leather" ? { id: "workGloves", amount: 1 } : s;
      }) as typeof p.bag;
    }
    for (const k of materials) {
      p.storage[k] ??= 0;
      p[k] ??= 0;
    }
    bindBag(p);
    restoreRest(p,saved.t);restoreLighting(p);restoreLoot(p, saved.seed ?? Math.floor(Math.random() * 4294967296));
    if (!validKnownSets(p.knownSets)) p.knownSets = {};
    discoverSets(p);
    restoreTown(p);
    restoreStorage(p);
    retireBenchForging(p);
    updateMetalwork(p);
    ensureResidents(p);
    restorePantry(p,saved.t);
    migrateQuests(p);
    if (p.xp === undefined) {
      p.victories = p.skills.combat;
      p.xp = 0;
      for (const key of skillNames) {
        p.skills[key] *= skillStep / 5;
        p.xp += p.skills[key];
      }
      p.discoveries = [p.name, p.zone];
    }
  }
  if (!validThrows(saved)) throw Error("Invalid projectile");
  restoreChests(saved);
  restoreCamps(saved);
  restoreTents(saved);
  for(const p of saved.players){restoreCivilians(p);p.activePerson="";}
  validateJourneys(saved);
  restoreSocial(saved);restoreDiplomacy(saved);
  restorePublicWorks(saved);
  restoreCommerce(saved);
  restoreStaff(saved);
  restorePaths(saved,layout);
  for(const p of saved.players){restoreFields(saved,p);restoreFences(p);}
  return saved;
}
function regrow(w:World,frozen?:Set<string>){
      for(const n of w.nodes){
        if (!n.ready) continue;
        // Spent flint used to be marked with a bare 1. Give it a real date.
        if (n.kind === "flintStone" && n.ready === 1) n.ready = flintReturn(w, w.nodes.indexOf(n));
        if (frozen?.has(n.zone)) { if (n.ready>=w.t)n.ready++; continue; }
        if(n.ready>w.t||covered(w,n))continue;
        n.ready=n.hits=0;
        delete n.loose;
      }
    }
    export function hurtPlayer(h: Player, damage: number, source?: "poison") {
  if(h.dead)return 0;
  const loss = Math.min(
    h.hp,
    Math.max(1, damage - armor(h.equipped) - bonuses(h).armor),
  );
  h.hp -= loss;
  recordLoss(h,loss);
  if (source !== "poison") wearGear(h);
  if (h.hp <= 0) {
    h.poisonTicks = 0;
    h.hp = 0;
    h.dead = true;
    parkCart(h);
    h.target = null;
    h.harvest = -1;
    h.focus = "";
    h.anim = 0;
    closeChest(h);
    h.interaction = "";
    const lost = [];
    for (const k of ["gold", ...materials] as const) {
      if (wagonItem(k) || k==="branch" || k==="pebble") continue;
      const toll = Math.min(h[k], Math.ceil(h[k] * (k === "gold" || k === "ore" ? 0.5 : 0.35)));
      h[k] -= toll;
      if (toll) lost.push(toll + " " + k);
    }
    h.loss = lost.join(", ") || "No supplies remained";
  }
  return loss;
}
export function swingWeapon(w: World, p: Player, m: Point & { kind: string; species?: Species }) {
  if (improvisedMelee(p)) return improvisedHit(w,p,m);
  const buffs = bonuses(p);
  const weapon=equippedMelee(p);
  const multiplier=meleeCost(w,p,m,weapon==="hammer"?15:weapon==="club"||weapon==="flail"?12:10);
  if (!multiplier) return 0;
  let damage =
    (weapon ? weaponDamage(p,weapon,buffs.damage) : 10 + buffs.damage + Math.floor(p.skills.combat / skillStep) * 3) +
    (p.field.crafted.stocks ? 2 : 0) +
    levels(p, "forge") * 3 +
    (w.t < p.sharp ? 8 : 0) +
    (p.quest >= 2 ? 14 : 0);
  if (weapon==="pickaxe" && (m.species==="cluster" || m.species==="titan" || m.species==="golem"))
    damage+=5;
  if (m.kind === "wolf" || m.kind === "boar")
    damage *= 1 + buffs.beastDamage / 100;
  if (buffs.crit && randomLoot(p) * 100 < buffs.crit)
    damage *= 1.5 + buffs.critDamage / 100;
  p.harvest = -1;
  p.action = weapon ?? "sword";
  if (weapon) {
    p.weaponXP[weapon]++;
    if (isTool(weapon)) { if(weapon!=="spear"||!wearIssuedSpear(p))wearTool(w,p,weapon); }
    else {
      const g=p.wornGear.spear!;
      if (g.durability && (!buffs.preserve || randomLoot(p)*100>=buffs.preserve)) g.durability--;
      if (!g.durability) note(w,p,g.name+" worn out · Service at the Hafting Bench");
    }
  }
  p.motion.dir = direction(m.x - p.x, m.y - p.y);
  const swing=swingProfile(p.action);
  p.anim = w.t + swing.ticks;
  p.meleeUntil=p.anim;
  p.cool = w.t + Math.max(swing.ticks,Math.round(100*swing.recovery*(multiplier>1?.5:1)*rates(p).recovery / (100 + buffs.attackSpeed)));
  p.meleeStart=w.t;p.meleeReady=p.cool;
  if (!p.rescue.enemies.includes(m as Mob)) {
    p.skills.combat++;
    p.xp++;
  }
  return Math.round(damage * rates(p).damage * multiplier);
}
function attackMob(w: World, p: Player, m: Mob, ranged = false) {
  if (w.t < p.cool) return;
  const privateFight = p.rescue.enemies.includes(m);
  const damage = ranged ? rangedHit(w, p, m) : swingWeapon(w, p, m);
  if (!damage) return;
  hitMob(w, m, damage, p);
  if (m.hp > 0)
    pushAway(
      p,
      m,
      (1 + bonuses(p).knockback / 100) *
        (ranged ? 10 : meleeImpact(w.t,p,m)),
    );
  else if (!privateFight) {
    p.victories++;
    p.xp += killXP(w.t,m);
    if (ranged && p.action==="bow") completeQuest(w, p, "volley");
    if (!ranged) p.skills.combat += 4;
  }
}
// A moving enemy can change array position when another one dies. Never
// attack the replacement at the old index while finishing a targeted walk.
const chosenMob = new WeakMap<Player, Mob>();
function trackEnemy(w: World, p: Player) {
  if (p.cart.hitched) return;
  const boar = p.focus.startsWith("boar-");
  const i = Number(p.focus.slice(boar ? 5 : 6));
  const b = boar ? w.boars[i] : undefined;
  const targets = boar ? [] : enemiesFor(w, p);
  const m = boar ? undefined : (chosenMob.get(p) ?? targets[i]);
  const enemy = b ?? m;
  if (
    !enemy ||
    (m && !targets.includes(m)) ||
    enemy.zone !== p.zone ||
    enemy.hp <= 0 ||
    (p.target && dist(p.target, enemy) > 140)
  ) {
    chosenMob.delete(p);
    p.focus = "";
    p.target = null;
    return;
  }
  const gap = dist(p, enemy);
  const ranged = (gap > interactionReach || p.weaponMode==="ranged") && canShoot(p);
  if (gap > (ranged ? rangedRange(p) : interactionReach)) {
    p.target = { x: enemy.x, y: enemy.y };
    return;
  }
  p.target = null;
  if (p.cool > w.t || p.motion.rollUntil > w.t || p.motion.jumpUntil > w.t)
    return;
  p.focus = "";
  chosenMob.delete(p);
  if (b) attackBoar(w, p, b, ranged);
  else if (m) attackMob(w, p, m, ranged);
}
function use(w: World, p: Player, focus = "", dest?: Point & {siteUid?:number}) {
  if(focus.startsWith("social:")){
    const target=person(w,focus.slice(7));
    if(target&&target.id!==actorId(p)&&inReach(p,target)&&(!target.contact||target.town<0||target.town===p.id)){
      p.activePerson=target.id;
      p.interaction="social";p.interacted++;
    }
    return;
  }
  if(focus.startsWith("inspect-")){
    const site=w.publicWorks.sites.find(s=>s.zone===p.zone&&s.id===Number(focus.slice(8)));
    if(site&&dist(site,p)<=interactionReach){
      p.activePublic=site.id;p.interaction="public";p.interacted=w.t;
    }
    return;
  }
  if(focus==="traveler"){
    const trader=travelerAt(w);
    if(trader?.zone===p.zone&&dist(trader,p)<interactionReach){
      p.activePerson=merchantId(w);
      p.interaction=person(w,p.activePerson)?.hp?"traveler":"social";p.interacted++;
    }
    return;
  }
  if(focus.startsWith("public-"))return publicAction(w,p,Number(focus.slice(7)));
  if (focus.startsWith("throw-")) { recoverThrow(w,p,Number(focus.slice(6))); return; }
  if (focus.startsWith("revive-"))return reviveMember(w,p,Number(focus.slice(7)));
  if (visiting(w,p)) {
    if (focus.startsWith("loot-")) return collect(w,p,Number(focus.slice(5)));
    const exit=doors(p,w).find(d=>(!focus || focus===d.kind) && dist(d,p)<interactionReach);
    if (exit) enter(w,p,exit);
    else note(w,p,"Visiting · Only the owner can use town supplies");
    return;
  }
  if (focus.startsWith("resin-")) return inspectPine(w,p,Number(focus.slice(6)));
  if (focus.startsWith("wild-") || focus.startsWith("patch-") || /^(comb|swat)-/.test(focus))
    return fieldAction(w, p, focus);
  if (focus.startsWith("escort-")) return;
  if (focus.startsWith("aid-"))return aidResident(w,p,Number(focus.slice(4)));

  if (focus === "handcart") return openCart(w, p);
  if (p.cart.hitched && !focus)
    return note(w, p, "Unhitch the cart to fight or work");
  if (focus.startsWith("enemy-")) {
    p.focus = focus;
    return trackEnemy(w, p);
  }
  if (hunting(focus)) return encounter(w, p, focus);
  if (!focus && (hunting(p.focus) || counterBoar(w, p))) return;
  if (focus.startsWith("demolish-")) return dismantleCamp(w, p, focus.slice(9));
  if (focus.startsWith("cache-")) return openTreasure(w, p, focus);
  if (focus.startsWith("loot-")) return collect(w, p, Number(focus.slice(5)));
  if (
    w.t < p.cool &&
    !Object.hasOwn(resources, focus) &&
    focus !== "rack" &&
    !focus.startsWith("work-") &&
    (!focus ||
      ![
        "forge",
        "crate",
        "weaver", "haft", "leatherworks", "kiln", "furnace",
        "jeweler",
        "wagonshop",
        "tent",
        "storehouse",
        "market",
        "hall",
        "farm",
        "house",
        "tower",
        "Outside",
        "Outskirts",
        "Deepwood",
        "Home",
        "Crossroads",
        "Ridge",
        "Willowfen",
        ...names,
      ].includes(focus))
  )
    return;
  const near = (a: Point) => dist(a, p) < interactionReach;
  // Defenders can hold Space through a gap in the wave without walking out
  // of town or activating the settler prompt. Clicking the gate still works.
  if (p.guardingGate && focus === "Outskirts") {
    const gate = doors(p,w).find(near);
    if (gate) return enter(w, p, gate);
  }
  if (p.guardingGate && !focus) {
    const enemy = w.mobs.find((a) => a.zone === p.zone && near(a));
    if (!enemy) return;
    focus = enemy.kind;
  }
  if (!focus && p.rescue.phase === "fighting") {
    // Holding Interact through a wave gap must not harvest or take an exit.
    // Explicit clicks still let the player leave or use nearby resources.
    const target = p.rescue.enemies.find(near) ?? w.mobs.find(m=>m.zone===p.zone && near(m));
    if (target) attackMob(w, p, target);
    return;
  }
  const action = interactions(w, p)
    .filter((a) => near(a) && (!focus || a.key === focus))
    .sort((a, b) => dist(a, p) - dist(b, p))[0];
  if (action) {
    interact(w, p, action.key);
    return;
  }
  const project =
    p.zone === p.name &&
    p.projects.find((j) => near(j) && (!focus || focus === "work-" + j.uid));
  if (project && focus) return projectAction(w, p, project.uid, true);
  const m =
    !p.cart.hitched &&
    enemiesFor(w, p).find((m) => near(m) && (!focus || focus === m.kind));
  if (m) return attackMob(w, p, m);
  const d = doors(p,w).find((a) => near(a) && (!focus || focus === a.kind));
  if (d) {
    enter(w, p, d);
    return;
  }
  if (project) {
    if (!supplied(project))
      return note(w, p, "Click the plan to deliver from your pack");
    return projectAction(w, p, project.uid, true);
  }
  const n = w.nodes
    .filter(
      (a) =>
        a.zone === p.zone &&
        !a.ready &&
        near(a) &&
        (!focus || focus === a.kind),
    )
    .sort((a, b) => dist(a, dest ?? p) - dist(b, dest ?? p))[0];
  if (n && (!dest || dist(n, dest) < 1)) {
    if (focus) {
      p.harvest = w.nodes.indexOf(n);
      p.harvestPending = true;
    } else strike(w, p, n);
    return;
  }
  if (Object.hasOwn(resources, focus)) {
    note(w, p, "Already harvested");
    return;
  }
  const b = w.players
    .find((a) => a.name === p.zone)
    ?.buildings.filter((a) => near(a) && (!focus || focus === a.kind) &&
      (dest?.siteUid === undefined || a.uid === dest.siteUid))
    .sort((a, b) => dist(a, dest ?? p) - dist(b, dest ?? p))[0];
  if (b) {
    if (b.kind === "rack" && !focus) return;
    if (b.kind === "crate" && p.campaign && p.zone === p.name)
      return openContainer(w, p, b.uid!, -1);
    if (
      !Object.hasOwn(furnishings, b.kind) ||
      (b.kind === "tent" && !p.campaign)
    )
      return stationAction(w, p, b);
    if (p.cart?.hitched)
      return note(w, p, "Unhitch your handcart before going inside");
    if (b.kind === "tent" || b.kind === "storehouse")
      setupRoom(
        w.players.find((a) => a.name === p.zone)!,
        b,
      );
    p.entrance = { x: p.x, y: p.y };
    travel(p, p.zone + "/" + b.kind, 0, b.kind === "tent" ? tent.entry : 202);
    p.roomId = b.uid ?? 0;
    return;
  }
  note(w, p, "Move closer to a doorway, resource or enemy");
}
// Keep one controller tap separate from steering while the player crosses
// the outer targeting ring. Pending input never goes into a save or snapshot.
type MovingUse = Point & {
  key: string;
  zone: string;
  room: number;
  actor?: number;
  until: number;
  siteUid?: number;
};
const movingUses = new WeakMap<Player, MovingUse>();
function tryMovingUse(w: World, p: Player) {
  const tap = movingUses.get(p);
  if (!tap) return;
  if (
    p.dead ||
    p.offline ||
    p.sleepUntil ||
    w.t > tap.until ||
    p.zone !== tap.zone ||
    p.roomId !== tap.room ||
    p.controlledCharacterId !== tap.actor
  ) {
    movingUses.delete(p);
    return;
  }
  const gap = dist(p, tap);
  if (gap > 180 || p.motion.rollUntil > w.t || p.motion.jumpUntil > w.t) {
    movingUses.delete(p);
    return;
  }
  if (tap.key.startsWith("loot-") ? gap > 130 : gap >= interactionReach) return;
  if (Object.hasOwn(resources, tap.key)) {
    if (w.t < p.cool) return;
    movingUses.delete(p);
    const node = w.nodes.find(
      (n) =>
        n.zone === p.zone &&
        n.kind === tap.key &&
        n.x === tap.x &&
        n.y === tap.y &&
        !n.ready,
    );
    if (
      node &&
      !w.mobs.some((m) => m.zone === p.zone && dist(m, p) < interactionReach)
    )
      strike(w, p, node);
    return;
  }
  movingUses.delete(p);
  use(w, p, tap.key, tap);
}

export type Command = {
  movingUse?: boolean;
  member?: number;
  cells?: number[];
  flip?: boolean;
  op: string;
  x?: number;
  y?: number;
  key?: string;
  i?: number;
};
export function covered(w: World, n: Node) {
  if(publicBlocked(w,n))return true;
  const owner = w.players.find((p) => p.name === n.zone);
  return (
    !!owner &&
    (!!owner.fields?.tiles[pathId(n.x,n.y)] || !!owner.paths?.[pathId(n.x,n.y)] || owner.buildings.some((b) => coversNode(b, n)) || owner.rubble.some((b) => coversNode(b,n)) ||
      owner.projects.some((j) => !j.upgrade && coversNode(j, n)))
  );
}
export function isBuildable(
  w: World,
  p: Player,
  point: Point,
  kind: Kind = "rack",
  flip = false,
) {
  if (
    p.zone !== p.name ||
    Math.abs(point.x) > 490 ||
    Math.abs(point.y) > 253 ||
    !Object.hasOwn(plans, kind)
  )
    return false;
  if(publicFootprint(w,p.zone,point,kind))return false;
  // Check the foundation across the bottom edge, not the projected roof.
  const half = buildingWidth(kind) / 2;
  const samples = Math.ceil(half / terrainWidth);
  for (let i = -samples; i <= samples; i++) {
    if (!terrainAt(p.name,point.x + i * half / samples,point.y,w.terrain).buildable) return false;
  }
  const candidate = { x: point.x, y: point.y, kind, flip }; if(conflictsWithLight(p,candidate))return false;
  const plansInProgress = p.projects.filter((j) => !j.upgrade);
  if (p.buildings.length + p.rubble.length + plansInProgress.length >= 24) return false;
  // Leave the road and the waiting place for new settlers clear.
  if (
    dist({ x: 344, y: 180 }, point) < 120 ||
    doors(p,w).some((d) => dist(d, point) < 120)
  )
    return false;
  if (
    Object.keys(p.fields.tiles).some(k=>coversNode(candidate,{...pathCenter(+k),kind:"crop"})) ||
    p.buildings.some((b) => overlaps(candidate, b)) ||
    p.rubble.some((b) => overlaps(candidate,b)) ||
    plansInProgress.some((j) => overlaps(candidate, j))
  )
    return false;
  return !w.nodes.some(
    (n) =>
      n.zone === p.name &&
      !n.ready &&
      !handYield(n.kind) &&
      coversNode(candidate, n),
  );
}
export function command(w: World, p: Player, c: Command) {
  if (p.offline || (c.member !== undefined && c.member !== (p.controlledCharacterId??founderId))) return;
  if (visiting(w,p) && c.op === "go" && typeof c.key === "string" && c.key &&
      !c.key.startsWith("social:") && !c.key.startsWith("public-") && !c.key.startsWith("loot-") && !c.key.startsWith("revive-") && !doors(p,w).some(d=>d.kind === c.key)) {
    return note(w,p,"Visiting · Only the owner can use town supplies");
  }
  if (["go","use","attack","jump","roll","pickup","civilianAttack","civilianFinish"].includes(c.op)) {
    stopService(p);
    stopProcessing(p);
    closePine(p);
    releaseLoom(p);
    if(p.craft?.id==="basket")holdComponent(p,false);
  }
  syncStorage(p);
  syncPantry(p,w.t);
  if(p.fields.queue.length&&["go","stop","attack","roll","jump","switchCharacter","travel","use","sleep","build"].includes(c.op))cancelFields(p);
  const before = p.craft, priorCart=p.cart.job;
  execute(w, p, c);
  const batches = c.x ?? 1;
  if (Number.isInteger(batches) && batches>1 && batches<=99) {
    if (p.craft && p.craft!==before && ["saw","craftPart","craftGear","craftBasket","craftArrows"].includes(c.op))
      p.craft.batches=batches;
    if(!priorCart && c.op==="craftWheel" && p.cart.job==="wheel") p.cart.batches=2;
  }
  rememberSets(p);
  discoverSets(p);
  syncStorage(p, c.op === "stashGear" ? p.openStorage : "");
  syncPantry(p,w.t);
}
function execute(w: World, p: Player, c: Command) {
  const { op, x = 0, y = 0, key = "", i = -1 } = c;
  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    typeof key !== "string" ||
    !Number.isInteger(i)
  )
    return;
  if ((op === "go" && key) || op === "stop" || op === "roll" || op === "jump" ||
      op === "use" || op === "pickup") movingUses.delete(p);
  const fail = (s = "Need more resources") => note(w, p, s);
  if(op==="guard")return guard(w,p,key==="on",x,y);
  if(op==="counterPress")return counterPress(w,p);
  if (op === "releaseLoom") return releaseLoom(p);
  if (op === "stopResin") { delete p.resinStep; return; }
  if (op === "leavePine") return closePine(p);
  if (op === "stopService") return stopService(p);
  if (op === "stopCarcass") return stopProcessing(p);
  if (op === "releaseComponent") return holdComponent(p, false, key);
  if (characterCommand(w,p,c)) {
    chosenMob.delete(p);
    if (p.zone !== "Outskirts" && p.rescue.phase === "fighting") p.rescue=rescueState();
    return;
  }
  if (p.dead) {
    if (op === "respawn") {
      p.dead = false;
      p.hp = 70;
      p.invulnerable = w.t + 120;
      travel(p, p.name);
      note(w, p, "Returned home · protected for 6s");
    }
    return;
  }
  if(socialCommand(w,p,c)||civilianCommand(w,p,c)||diplomacyCommand(w,p,c))return;
  if(publicCommand(w,p,c)||commerceCommand(w,p,c)||staffCommand(w,p,c))return;
  if (op === "gatherResin") return startResin(w,p,i,key);
  if (op === "processCarcass") return processCarcass(w,p,i,key);
  if (op === "campCraft") return startCampCraft(w,p,key);
  if (op === "assembleTool" || op === "serviceTool") {
    const [tool, part, target, slot, ...extra] = key.split(":");
    if (target !== undefined && (op !== "serviceTool" || target !== "resident" || !slot || extra.length)) return;
    if(isTool(tool)) return axeCommand(w,p,op==="assembleTool"?"assembleAxe":"axeService",part,i,tool,slot);
    return;
  }
  if (op === "makeComponent" || op === "assembleAxe" || op === "axeService") return axeCommand(w,p,op,key,i);
  if(op==="path")return pathCommand(w,p,c);
  if (op === "craftHeld") return; // Ignore legacy client button events.
  if (op === "holdComponent") return holdComponent(p, true, key);
  if (op === "pauseCraft") return pauseCraft(p);
  if (op === "handoffCraft") return handoffWork(w,p);
  if (p.cart.job && ["craftTool","saw","craftBasket","craftGear","craftPart","craftArrows","replaceBow"].includes(op))
    return fail("Finish or cancel the wagon job first");
  if(op.startsWith("industry"))return industryCommand(w,p,c);
  if(op==="field")return farmCommand(w,p,c);
  if (op.startsWith("field")) return fieldCommand(w, p, op, key, i);
  if(sleepCommand(w,p,op,key))return;
  if(lightingCommand(w,p,c))return;
  if (partyCommand(w,p,c)) return;
  if (op === "aidResident") return aidResident(w,p,i);
  if (op === "reviveEscort") return reviveEscort(w, p, i);
  if (op === "hone") {
    if (gearStation(p) !== "forge") return fail("Enter Ember’s forge");
    const anvil = interactions(w, p).find((a) => a.label === "Stone anvil");
    if (!anvil) return fail("Place an anvil in the forge");
    return interact(w, p, anvil.key, true);
  }
  if (op === "practice") return practice(w, p);
  if (op === "workshop" && gearStation(p)) {
    p.interaction = "workshop";
    p.interacted++;
    return;
  }
  if (op === "saw" || op === "installSaw") return woodwork(w, p, op === "installSaw");
  if (exchange(w, p, c)) return;
  if (chestCommand(w, p, c)) return;
  if (cartCommand(w, p, c)) return;
  if (
    p.cart.hitched &&
    (op === "jump" ||
      op === "roll" ||
      (op === "go" && (key.startsWith("enemy-") || hunting(key))))
  )
    return fail("Unhitch the cart to fight, jump or roll");
  if (op === "cancelCraft") {
    p.craft = null;
    return;
  }
  if (p.craft && op !== "stop" && op !== "craftTool") {
    p.craft.resumeAt = w.t + 6;
    p.craft.paused = "Stand idle to resume";
  }
  if(op==="fence"&&fenceCommand(w,p,c))return;
  if (storageCommand(w, p, c)) {
    tickTutorial(w, p);
    return;
  }
  if (weavingCommand(w, p, c) || tutorialCommand(w, p, c)) return;
  if (op==="putWork" || op==="takeWork" || op==="equipWork") return workSlotCommand(w,p,c);
  if (townCommand(w, p, c) || gearCommand(w, p, c)) return;
  if (op === "tan") return useRack(w, p, i, key, x, y);
  if (op === "herd") return manageHerd(w, p, key);
  if (op === "look") {
    const look = decodeLook(key);
    if (look) {
      if (!p.customized) p.equipped = starter(look);
      else
        Object.assign(look, {
          outfit: p.look.outfit,
          hat: p.look.hat,
          accessory: p.look.accessory,
        });
      p.look = look;
      p.customized = true;
    }
    return;
  }
  // For slot commands i identifies the source, x the destination and y the quantity.
  const validSlot = (n: number) =>
    Number.isSafeInteger(n) && n >= 0 && n < capacity(p);
  if (op === "takePin" && p.storedPin && accessible(p) && space(p)) {
    addStack(p, "wardenPin", 1);
    p.storedPin = false;
    return;
  }
  if (
    op === "oreRepair" ||
    op === "craftTool" ||
    op === "repairTool" ||
    op === "bindAxe" ||
    op === "upgradeTool"
  )
    return craftTool(w, p, op, key, i);
  if (op === "toggleWeapon") return toggleWeapon(w,p);
  if (op === "readyWeapon") return readyWeapon(w,p,key);
  if(op==="recoverArrows")return recoverArrows(w,p,i);
  if (op === "recoverThrow") { recoverThrow(w,p,i); return; }
  if (op === "selectMelee") {

    if (!isTool(key) || !equippedMelee(p,key)) return fail("Equip a working melee weapon or tool first");
    p.preferredDrop=0; p.readyMelee=null; p.weaponMode="melee";
    p.meleeSlot=key;
    return;
  }
  if (op === "unequip" || op === "equip") {
    if (!p.customized || !Object.hasOwn(catalog, key)) return;
    const item = key as Item,
      spec = catalog[item],
      slot = spec.slot,
      worn = p.equipped[slot];
    const tool = worn && isTool(worn) ? p.toolCondition[worn] : undefined;
    const previous = p.wornGear[slot];
    if (op === "unequip") {
      if (worn !== item) return;
      if (!validSlot(x) || p.bag[x] || !space(p))
        return fail("Choose an empty slot");
      p.bag[x] = {
        id: item,
        amount: 1,
        ...(tool ? { tool } : {}),
        ...(previous ? { gear: previous } : {}),
      };
      delete p.wornGear[slot];
      if (isTool(item)) delete p.toolCondition[item];
      delete p.equipped[slot];
      if (slot===p.meleeSlot) p.meleeSlot="spear";
      if(slot==="spear"||slot==="ranged"){p.preferredDrop=0; if(slot==="ranged")p.preferBow=false;}
    } else {
      if (p.bag[i]?.id !== item) return;
      const gear = p.bag[i]?.gear;
      if (gear) {
        const reason = equipReason(p, gear);
        if (reason) return fail(reason);
      }
      if (isHaftWeapon(item) && !gear) return;
      if (isTool(item)) {
        const condition = p.bag[i]?.tool;
        if (!condition) return;
        p.toolCondition[item] = condition;
        completeQuest(w, p, `equip_${item}`);
      }
      p.bag[i] = worn
        ? {
            id: worn,
            amount: 1,
            ...(tool ? { tool } : {}),
            ...(previous ? { gear: previous } : {}),
          }
        : null;
      if (worn && isTool(worn) && worn!==item) delete p.toolCondition[worn];
      if (slot==="spear") p.meleeSlot="spear";
      if (slot==="spear" || slot==="ranged") { p.preferredDrop=0;p.readyThrow=null; p.readyMelee=null; p.weaponMode="auto"; }
      p.equipped[slot] = item;
      if (item === "bow") completeQuest(w, p, "equip_bow");
      if (gear) p.wornGear[slot] = gear;
      else delete p.wornGear[slot];
    }
    emit(w, {type:"equip", item, removing:op==="unequip", owner:p.id, zone:p.zone, x:p.x, y:p.y});
    return;
  }
  if (op === "take") {
    if (!accessible(p) || !isMaterial(key)) return;
    const dest = x === -1 ? firstFree(p) : x;
    if (!validSlot(dest)) return fail("Choose an empty slot");
    const target = p.bag[dest];
    if (!target && !space(p)) return fail("Pack full");
    if (target && target.id !== key)
      return fail("Choose a matching or empty slot");
    const limit = Math.min(
      p.storage[key],
      maxStack(key) - (target?.amount ?? 0),
    );
    const n = y || limit;
    if (!validAmount(key,n) || n <= 0 || n > limit)
      return fail("Check storage and stack size");
    p.storage[key] -= n;
    p.bag[dest] = { id: key, amount: n + (target?.amount ?? 0) };
    return;
  }
  if (["moveStack", "split", "store", "dropStack"].includes(op)) {
    const wornDrop =
      op === "dropStack" &&
      i === -1 &&
      p.customized &&
      Object.hasOwn(catalog, key) &&
      p.equipped[catalog[key as Item].slot] === key;
    const s: Stack | null | undefined = wornDrop
      ? { id: key as Item, amount: 1 }
      : p.bag[i];
    if (!s || s.id !== key) return;
    const { id, amount } = s;
    if (wagonItem(id) && op !== "moveStack")
      return fail("Keep wagon parts in your pack");
    if (op === "dropStack" && id === "bow")
      return fail("Keep Moss’s bow in your pack or equipment chest");
    if (op === "store") {
      if (!accessible(p) || !isMaterial(id))
        return fail("Town storage holds materials");
      if (id === "arrow") recordDelivery(p, amount);
      p.storage[id] += amount;
      p.bag[i] = null;
      return;
    }
    if (op === "moveStack") {
      if (!validSlot(x) || x === i) return;
      const target = p.bag[x];
      if (target?.id === id && isMaterial(id)) {
        const n = Math.min(amount, maxStack(id) - target.amount);
        target.amount += n;
        subtract(p, i, n);
      } else {
        p.bag[i] = target ?? null;
        p.bag[x] = s;
      }
      return;
    }
    if (!validAmount(id,y) || y <= 0 || y > amount) return;
    if (op === "split") {
      if (y === amount) return;
      if (!space(p)) return fail("Splitting needs an empty slot");
      p.bag[firstFree(p)] = { id, amount: y };
      subtract(p, i, y);
      return;
    }
    const gear = wornDrop ? p.wornGear[catalog[key as Item].slot] : s.gear;
    if (wornDrop) {
      if (catalog[key as Item].slot===p.meleeSlot) p.meleeSlot="spear";
      delete p.equipped[catalog[key as Item].slot];
      delete p.wornGear[catalog[key as Item].slot];
    } else subtract(p, i, y);
    const angle = w.nextDrop * 2.4;
    const point = destination(
      p,
      p.x + 46 * Math.cos(angle),
      p.y + 32 * Math.sin(angle),
    );
    const base = {
      ...point,
      id: w.nextDrop++,
      zone: p.zone,
      roomId: p.roomId,
      amount: y,
    };
    if (isMaterial(id)) {
      const source = materialArt[id];
      w.drops.push({ ...base, kind: id, source, returned: true,...(id==="food"||id==="rawMeat"?{meals:dropMeals(p,id,y)}:{}) });
    } else {
      const tool = wornDrop && isTool(id) ? p.toolCondition[id] : s.tool;
      w.drops.push({
        ...base,
        kind: "gear",
        source: id,
        ...(tool ? { tool } : {}),
        ...(gear ? { gear } : {}),
      });
      if (wornDrop && isTool(id)) delete p.toolCondition[id];
    }
    return note(
      w,
      p,
      "Dropped " + y + " × " + (isMaterial(id) ? id : catalog[id].name),
    );
  }
  if (op === "jump" || op === "roll") return maneuver(w, p, op, x, y);
  if (op === "storeAll") {
    if (!accessible(p)) return fail("Return to your town storage");
    for (const k of materials) deposit(p, k);
    return note(w, p, "Supplies stored");
  }
  if ((op==="unassign" || op==="assign") && p.residents.some(r=>r.specialty===key && r.companion))
    return fail("Return this companion home first");
  if (op === "unassign") {
    if (!accessible(p) || !p.specialists.includes(key)) return;
    return unassignExpert(p, key);
  }
  if (op === "assign") {
    if (!accessible(p) || !p.recruits.includes(key) || !(key==="flint"?flintWorkplace(p)&&!p.residents.some(r=>r.specialty==="flint"&&r.escort):key==="farm"?p.fields.established||levels(p,key):levels(p,key)))
      return fail("Recruit a specialist and build their workplace first");
    p.recruits.splice(p.recruits.indexOf(key), 1);
    p.specialists.push(key);
    if (key === "farm" || key === "forge")
      completeQuest(w, p, key === "farm" ? "farmer" : "smith");
    ensureResidents(p);
    return note(
      w,
      p,
      "Assigned " +
        specialists.find((n) => n.kind === key)!.name +
        " to the " +
        (key==="flint"?"metalworks":key),
    );
  }
  if (op === "wall") {
    if (!p.buildings.length)
      return fail("Build your first structure before fortifying the gate");
    if (p.wall >= 3) return fail("Wall is fully upgraded");
    const n = p.wall + 1;
    if (!spend(p, { wood: 12 * n, stone: 6 * n })) return fail();
    p.wall = n;
    p.xp += 8;
    p.wallHP = n * 90;
    note(w, p, "Outer wall · level " + n);
  }
  if (op === "mend") {
    if (!p.wall || p.wallHP >= p.wall * 90) return fail("No damage to repair");
    if (!spend(p, { stone: 5 })) return fail();
    p.wallHP = Math.min(p.wall * 90, p.wallHP + 60);
    p.xp += 2;
  }
  if (op === "welcome") return invite(w, p, "settler");
  if (op === "recruit" && key !== "settler") return invite(w, p, key);
  if (op === "moveHome") {
    if (!moveHome(p, i, Number(key)))
      return fail("Choose a suitable home with room for this resident");
    return;
  }
  if (op === "go") {
    if (key.startsWith("enemy-")) {
      const enemy = enemiesFor(w, p)[Number(key.slice(6))];
      if (!enemy || (enemy.networkId !== undefined && i !== enemy.networkId))
        return;
      chosenMob.set(p, enemy);
    } else chosenMob.delete(p);
    if (c.movingUse === true && !p.bot && /^(enemy-|boar-)\d+$/.test(key)) {
      // Recheck the actual target without ever assigning a movement
      // destination, including on a lagged multiplayer controller press.
      const boar = key.startsWith("boar-");
      const enemy = boar ? w.boars[Number(key.slice(5))] : chosenMob.get(p);
      chosenMob.delete(p);
      if (!enemy || enemy.hp <= 0 || enemy.zone !== p.zone || p.cart.hitched ||
          p.cool > w.t || p.motion.rollUntil > w.t || p.motion.jumpUntil > w.t) return;
      const gap = dist(p,enemy);
      const ranged = (gap > interactionReach || p.weaponMode === "ranged") && canShoot(p);
      if (gap > (ranged ? rangedRange(p) : interactionReach)) return;
      if ("anchor" in enemy) attackBoar(w,p,enemy,ranged);
      else attackMob(w,p,enemy,ranged);
      return;
    }
    if (key.startsWith("animal") || key.startsWith("wild-")) {
      if (p.cart.hitched) return fail("Unhitch the cart to hunt");
      return huntAnimal(w,p,key);
    }
    if (
      (key.startsWith("social:") || key.startsWith("inspect-") || key.startsWith("public-") || key==="traveler" || key.startsWith("resin-") || key.startsWith("work-") ||
        key.startsWith("demolish-") ||
        [
          "handcart",
          "wagonshop",
          "weaver", "haft", "leatherworks", "kiln", "furnace",
          "jeweler",
          "bench",
          "tent",
          "crate",
          "rack",
          "storehouse",
        ].includes(key)) &&
      dist(p, { x, y }) < interactionReach
    ) {
      p.target = null;
      p.focus = "";
      p.harvest = -1;
      use(w, p, key, { x, y });
      return;
    }
    if (
      c.movingUse === true &&
      !p.bot &&
      key &&
      !key.startsWith("enemy-") &&
      !key.startsWith("boar-") &&
      dist(p, { x, y }) <= 180
    ) {
      const tap: MovingUse = {
        key,
        x,
        y,
        zone: p.zone,
        room: p.roomId,
        actor: p.controlledCharacterId,
        until: w.t + 12,
      };
      if (Object.hasOwn(plans, key)) {
        const site = w.players
          .find((owner) => owner.name === p.zone)
          ?.buildings.find((b) => b.kind === key && b.x === x && b.y === y);
        if (!site) return;
        tap.siteUid = site.uid;
      }
      p.harvest = -1;
      p.harvestPending = false;
      if (p.focus) {
        p.target = null;
        p.focus = "";
      }
      movingUses.set(p, tap);
      tryMovingUse(w, p);
      return;
    }
    // Resolve a nearby deposit before scheduling a walk. Repeated clicks
    // during the swing cooldown must never advance the player.
    if (Object.hasOwn(resources, key)) {
      const index = w.nodes.findIndex(
        (n) => n.zone === p.zone && n.kind === key && n.x === x && n.y === y,
      );
      const node = w.nodes[index];
      if (!node || node.ready) return;
      if (dist(p, node) < interactionReach) {
        p.target = null;
        p.focus = "";
        p.harvest = index;
        p.harvestPending = true;
        return;
      }
    }
    p.harvest = -1;
    p.target = destination(p, x, y,w);
    if (Object.hasOwn(plans,key)) {
      const site = w.players.find(owner => owner.name === p.zone)?.buildings
        .filter(b => b.kind === key && dist(b,{x,y}) < interactionReach)
        .sort((a,b) => dist(a,{x,y}) - dist(b,{x,y}))[0];
      if (!site) {
        p.target = null;
        p.focus = "";
        return;
      }
      p.target.siteUid = site.uid;
    }
    p.focus = key.slice(0, 32);
    if (
      key.startsWith("enemy-") ||
      (key.startsWith("boar-") && canShoot(p))
    )
      trackEnemy(w, p);
  }
  if (op === "stop") {
    chosenMob.delete(p);
    p.harvestPending = false;
    p.harvest = -1;
    p.target = null;
    p.focus = "";
  }
  if (op === "use" && p.motion.rollUntil <= w.t && p.motion.jumpUntil <= w.t)
    use(w, p, /^(comb|swat)-/.test(key) ? key : "");
  if (op === "pickup") {
    const thrown = i===-1?nearestRecovery(w,p):w.throws.find(d=>d.id===i);
    if (thrown && recoverThrow(w,p,thrown.id)) return;
    const chest = !visiting(w,p) && i === -1 && !nearestDrop(w, p) && nearestTreasure(w, p);
    if (chest) return openTreasure(w, p, chest.key);
    return collect(w, p, i);
  }
  if (op === "rebuildSite" || op === "clearRubble") return rubbleCommand(w,p,i,key,op === "rebuildSite");
  if (op === "repairSite") return repairBuilding(w, p, i, key);
  if (op === "raid" && !schedule(w, p))
    return fail(
      missingDefense(p) || "Raid unavailable while protected or fighting",
    );
  if (
    op === "quest" &&
    p.zone === p.name + "/forge" &&
    hostActive(p, "forge") &&
    dist(p, hostSpot) < 113
  ) {
    if (!p.quest) {
      p.quest = 1;
      completeQuest(w, p, "visit");
      gatheringQuests(w, p);
      note(w, p, "Find 4 ironstone in Whisperwood");
    } else if (p.quest === 1 && spend(p, bladeCost)) {
      p.quest = 2;
      awardStation(stationSite(p));
      completeQuest(w, p, "blade");
      note(w, p, "Ember blade forged · +14 attack · +30 gold");
    } else fail("Bring two iron bars to the forge");
  }
  if (
    op === "buy" &&
    p.zone.endsWith("/market") &&
    p.zone === p.name + "/market" &&
    hostActive(p, "market") &&
    dist(p, hostSpot) < 113 &&
    p.gold >= shopCost(p, 10) &&
    ["wood", "stone", "food"].includes(key)
  ) {
    if (storageRoom(p, key as "wood" | "food" | "stone") < 10)
      return fail("Make room in town storage");
    p.gold -= shopCost(p, 10);
    p.storage[key as "wood" | "food" | "stone"] += 10;
    p.xp += 2;
  }
  if (op === "offerMeal") return offerMeal(w,p,i);
  if (op === "meal" || op === "cookMeal" || op==="feast" || op==="fast") return note(w,p,foodCommand(w,p,op,key));
  if (op === "eat") {
    if (p.hp >= 100) return fail("Already at full health");
    if (!spend(p, { food: 4 })) return fail();
    p.hp = Math.min(100, p.hp + 40);
    p.hunger = Math.max(100,p.hunger);ate(p);
    p.hungerTicks = 0;
    p.xp += 1;
  }
  if (op === "repair") {
    if (p.health >= maxHP(p)) return fail("Town is at full health");
    if (!spend(p, { wood: 10 })) return fail();
    p.health = Math.min(maxHP(p), p.health + 50);
    p.xp += 2;
  }
  if (op === "hire" && p.bot) {
    if (!p.workers) return fail("Welcome Fern at the gate first");
    if (p.workers >= housing(p))
      return fail("Build another tent or place a bed in a cottage");
    if (p.gold < 15 || !spend(p, { food: 10 })) return fail();
    p.gold -= 15;
    p.workers++;
    ensureResidents(p);
    p.xp += 5;
  }
  if (op === "priorities" && p.workers) {
    ensureResidents(p);
    if (!setPriorities(p, i, key ? key.split(",") : []))
      return fail("Choose different unlocked jobs for this resident");
    if (p.job) completeQuest(w, p, "job");
    return;
  }
  if (op === "job" && p.workers) {
    ensureResidents(p);

    const worker = assignWorker(p, key, i);
    if (worker && p.job) completeQuest(w, p, "job");
    return;
  }
  if (op === "tierStart" || op === "tierDeliver" || op === "tierHammer" || op === "tierCancel")
    return stationTierCommand(w, p, c);
  if (op === "build" || op === "upgrade")
    return plan(w, p, key, i, x, y, op === "upgrade", c.flip === true);
  if (op === "abandon") return abandon(w, p, i);
  if (op === "supply") return projectAction(w, p, i);
  if (op === "furnish") return furnish(w, p, key, i, { x, y });
  if (op==="cancelTrade") {delete p.tradeWith;return;}
  const r = w.players[i];
  if (!r || r === p) return;
  if (r.offline) return fail("That town is offline");
  if (op === "gift" || op === "trade" || op === "acceptTrade" || op === "declineTrade")
    return tradeCommand(w,p,r,op);
  if (op === "pact") {
    if (r.bot && p.relations[i] < 20) return fail("Reach 20 friendship first");
    if (r.bot || p.offers[i] > w.t) {
      if (p.pacts[i] <= w.t) {
        politicalEvent(w,p,r,"pact");
        p.xp += 5;
        r.xp += 5;
      }
      p.pacts[i] = r.pacts[p.id] = w.t + 2400;
      p.offers[i] = r.offers[p.id] = 0;
      note(w, p, "Truce signed for two minutes");
    } else {
      r.offers[p.id] = w.t + 900;
      note(w, r, p.name + " offers a truce");
      note(w, p, "Truce proposed");
    }
  }
  if (op === "attack") {
    const refusal=raidBlock(w,p,r);
    if(refusal)return fail(refusal);
    if (soloBot(w,p) && !(p.relations[i] < 0))
      return fail("Only hostile towns can be raided");
    if (!p.bot && !r.bot && !w.pvp) return fail("Player attacks are disabled in this world");
    if (p.pacts[i] > w.t || r.shield > w.t || p.raid > w.t)
      return fail("Truce or cooldown active");
    if (available(p, "food") < 15 || r.underAttack)
      return fail("Requires 15 food and a town at peace");
    if (!schedule(w, r, p.name)) return fail("Town not ready for a raid");
    spend(p, { food: 15 });
    p.raid = w.t + 1800;
    p.xp += 3;
    r.relations[p.id] = p.relations[i] = -30;
    politicalEvent(w,p,r,"raid");

    note(w, p, "Guards sent to " + r.name);
  }
}
export function tick(w: World, connected?: Set<number>) {
  if (connected) setPresence(w,connected);
  if (w.pvp !== undefined && !w.players.some(a=>!a.bot && !a.offline)) return;
  const frozen=w.pvp !== undefined ? freezeTowns(w) : undefined;
  beforeSleepTick(w,connected);w.t++;
  tickFences(w);spoilDrops(w);
  for(const p of w.players)if(!p.offline){growFields(w,p,spoil(p,w.t));heatHomes(w,p);}
  regrow(w,frozen);
  tickWildlife(w, connected);
  tickPrey(w, connected);
  for(const p of w.players) finishWatch(w,p);
  fieldTick(w, connected);
  tickPublicWorks(w,connected);
  tickCommerce(w);
  tickSocial(w);tickDiplomacy(w);
  if (w.throws.length) followSpears(w);
  for (const p of w.players) {
    if (p.offline) { clearTactics(p); continue; }
    if (!p.bot && w.t % 8 === 0 && !p.roomId && !names.includes(p.zone)) {
      for (const item of treasures(p, w)) {
        const key = "landmark." + item.key;
        if (dist(item, p) < 205 && !p.discoveries.includes(key))
          p.discoveries.push(key);
      }
    }
    tickLighting(w,p);raidTick(w, p);
    tickConstruction(w, p);
    if (p.zone.includes("/") && !campRoom(p.zone) && !roomSite(w, p))
      travel(p, p.name);
    tickVisitors(w, p);
    if (p.bot && p.sleepUntil && p.sleepUntil<=w.t) wake(p);
    if (p.dead && p.bot) command(w,p,{op:"respawn"});
    const online = p.bot || !connected || connected.has(p.id);
    if (online) feedBeforeMovement(p);
    if (!online || p.dead) stopProcessing(p);
    else tickProcessing(w,p);
    if(online && !p.dead)tickResin(w,p);else closePine(p);
    if (online && !p.bot) tickService(w, p);
    if (online && !p.bot) tickCart(w, p);
    if (online) tickArmory(w, p);
    if(online&&!p.bot)tickFieldwork(w,p);
    tickResidents(w, p, online || p.bot);
    if(!p.bot)tickIndustry(w,p,online);
    if (online && !p.bot) {
      tickTutorial(w, p);
      tickRescue(w, p);
    }
    if (!p.bot && online) tryMovingUse(w,p);
    if (p.bot) {
      const hostile = soloBot(w, p) && p.relations[0] < 0;
      tickRival(w,p,hostile);
      if (w.t % dayTicks === 0 && (!soloBot(w, p) || hostile)) {
        const r = w.players
          .filter(
            (a) =>
              !a.bot && !a.offline &&
              a.buildings.length >= 3 &&
              a.defenses > 0 &&
              // Rival attacks can replace the next raid in the last eight hours of the recovery period.
              a.nextRaid <= w.t + dayTicks / 3 &&
              a.pacts[p.id] <= w.t,
          )
          .sort((a, b) => score(b) - score(a))[0];
        if (r) command(w, p, { op: "attack", i: r.id });
      }
    }
    if (p.craft && online) tickCraft(w,p);
    if (
      !p.dead &&
      (p.focus.startsWith("enemy-") ||
        (p.focus.startsWith("boar-") && canShoot(p)))
    )
      trackEnemy(w, p);
    else if (!p.dead && hunting(p.focus)) trackBoar(w, p);
    if(p.target&&p.focus.startsWith("social:")){
      const meeting=person(w,p.focus.slice(7));
      if(meeting?.zone===p.zone&&meeting.room===p.roomId)p.target={x:meeting.x,y:meeting.y};
      else {p.target=null;p.focus="";}
    }
    if (p.target && p.focus.startsWith("escort-")) {
      const r = p.residents.find((r) => r.id === Number(p.focus.slice(7)));
      if (r?.escort?.zone === p.zone) p.target = { x: r.x, y: r.y };
      else {
        p.target = null;
        p.focus = "";
      }
    }
    if (!p.dead && p.motion.rollUntil >= w.t) rollStep(w, p);
    else if (!p.dead && p.target) {
      if (dist(p, p.target) > 0)
        p.motion.dir = direction(p.target.x - p.x, p.target.y - p.y);
      const startX=p.x,startY=p.y;
      walk(
        p,
        crossingStep(w,p,p.target),
        10 *
          (1 + bonuses(p).speed / 100) *
          rates(p).move *
          cartPace(p) *
          pathBonus(pathsFor(w, p.zone), p, p.cart.hitched, p.zone, w.terrain) *
          fieldPace(w, p),
      );
      if (zoneType(p.zone) !== "indoor") Object.assign(p,crossingLand(w,p,p.x,p.y));
      if (p.x !== startX || p.y !== startY) {
        recordWalk(p,startX,startY);
        working(p,w.t,"Walking");
      }
      if (
        p.motion.jumpUntil <= w.t &&
        (dist(p, p.target) < 2 || (p.focus && dist(p, p.target) < 68))
      ) {
        const dest = p.target;
        p.target = null;
        if (p.focus) use(w, p, p.focus, dest);
        p.focus = "";
      }
    }
    if (p.harvest >= 0) {
      const n = w.nodes[p.harvest];
      if (
        !n ||
        n.ready ||
        p.dead ||
        p.zone !== n.zone ||
        dist(p, n) > interactionReach ||
        w.mobs.some((m) => m.zone === p.zone && dist(p, m) < 113)
      )
        p.harvest = -1;
      else if (
        w.t >= p.cool &&
        w.t >= p.motion.jumpUntil &&
        w.t >= p.motion.rollUntil
      ) {
        // Keep the node visible during the swing, but another hit requires
        // another command. AI workers do not have a pointer to hold.
        if (p.bot || p.harvestPending) {
          p.harvestPending = false;
          strike(w, p, n);
        } else p.harvest = -1;
      }
    }
    if (online) tickTactics(w,p);
    tickPlayerNeeds(w,p,online);
    if(online)tickRest(w,p);
    if (dist(p, exits.town[0]) >= interactionReach) p.guardingGate = false;
    else if (w.players.some((a) => a.name === p.zone && a.underAttack))
      p.guardingGate = true;
    // Travel happens only through use() on a selected exit or explicit
    // interaction. Crossing a path must never consume a different target.
    if (w.t % 16 === 0)
      for (const b of p.buildings.filter((b) => b.kind === "tower")) {
        const m = w.mobs.find((m) => m.zone === p.name && dist(m, b) < 340);
        if (m) {
          hitMob(
            w,
            m,
            towerDamage(w, m, 10 * b.level + (hostActive(p, "tower") ? 5 : 0)),
            p,
            true,
          );
        }
      }
  }
  for (const m of [...w.mobs]) {
    if (m.parentDen !== undefined && !w.mobs.includes(m)) continue;
    if (frozen?.has(m.zone)) continue;
    tickSporeClouds(w,m);
    if (fieldAI(w,m,connected)) continue;
    const owner = w.players.find((p) => p.name === m.zone);
    const h = w.players
      .filter(
        (p) =>
          !p.offline && !p.dead && (p.bot||!connected||connected.has(p.id))&&
          (m.threat?.target === p.id || p.invulnerable <= w.t) &&
          p.zone === m.zone &&
          (m.threat
            ? m.threat.target === p.id
            : dist(m, p) < homeRange(m,w.t)),
      )
      .sort((a, b) => dist(m, a) - dist(m, b))[0];
    const blocked = owner && owner.wallHP > 0;
    if (owner && raiderTurn(w, owner, m, connected)) continue;
    if (owner && engageGuard(w, owner, m)) continue;
    if (h && !blocked) {
      if (!owner && m.species && w.t % dayTicks >= daylightTicks)
        m.alert = w.t + 60;
      if (!interceptCompanion(w,m,h)) fight(w, m, h);
      continue;
    }
    if (!blocked && attackEscort(w, m, connected)) continue;
    delete m.threat;
    if(owner && !blocked && owner.underAttack && raidCrops(w,owner,m))continue;
    if (!owner && m.species && m.cd <= w.t &&
        w.players.some(a => !a.bot && !a.dead && !a.offline && a.zone === m.zone && (!connected || connected.has(a.id))))
      roamWilds(m, w.t);
    const building =
      owner && !blocked && !h ? nearestBuilding(owner, m) : undefined;
    const target = blocked ? wallTarget(m) : building;
    if (!target || !w.mobs.includes(m)) continue;
    if (dist(m, target) > 62) walk(m, target, 3);
    else if (w.t >= m.cd) {
      m.cd = w.t + 24;
      const damage = blocked
        ? Math.min(6, owner.wallHP)
        : Math.min(5, buildingMaxHP(building!) - (building!.raidDamage ?? 0));
      emit(w, { type: "hurt", zone: m.zone, x: target.x, y: target.y, damage });
      if (blocked) {
        owner.wallHP = Math.max(0, owner.wallHP - 6);
      } else if (owner && building) raidHit(w, owner, building);
    }
  }
  finishFences(w);tickDepartures(w);
  tickCivilians(w);
  for (const p of w.players) {
    if (p.offline) continue;
    if (p.dead && p.rescue.phase==="fighting") p.rescue=rescueState();
    succession(w,p);
    if (p.bot) observeRival(w,p);
    if (p.cart.hitched) Object.assign(p.cart, { zone: p.zone, x: p.x, y: p.y });
    if (p.openChest && !activeChest(w, p)) closeChest(p);
    syncStorage(p);
    syncPantry(p,w.t);
  }
  containCampFight(w);afterSleepTick(w,connected);
}
