// What has to be covered by claims.ts beyond single items. Development and test data only.
//
// 1. recipeLinks: which claim stands behind each step from one thing to the next.
// 2. contentTables: every exported data table in the game, and who covers it.
//
// Both are checked against the running game, so anything new fails claims.test.ts
// and the Atlas until it is listed here.

// Keys are those of progression-rules.ts: "m:" materials, "t:" tools and gear,
// "k:" kit items and "s:" stations at a tier. An entry covers each pair of its
// needs and makes that some recipe really has. A pair may match several entries.
export type LinkEntry = { claims: string[]; needs: string[]; makes: string[] };
const stoneHeads = ["m:stoneEdge", "m:pickHead", "m:hammerHead", "m:stoneWeight"];
const copperHeads = ["m:copperAxeHead", "m:copperPickHead", "m:copperHammerHead", "m:copperPoint", "m:copperWeight"];
const bronzeHeads = ["m:bronzeAxeHead", "m:bronzePickHead", "m:bronzeHammerHead", "m:bronzePoint", "m:bronzeWeight"];
const hafted = ["t:axe", "t:pickaxe", "t:hammer", "t:spear", "t:club", "t:flail"];
const cords = ["m:plantCord", "m:sinewCord", "m:binding"];
const softWear = ["t:beret", "t:scout", "t:workGloves", "t:trail", "t:hikers"];
const metalWear = ["t:beret", "t:mail", "t:gauntlets", "t:greaves", "t:sabatons"];
const smallTools = ["k:hoe", "k:sickle", "k:fletcherKnife"];

export const recipeLinks: LinkEntry[] = [
  // Raw materials
  { claims: ["flint-knapping"], needs: ["m:flintStone"], makes: ["m:flake"] },
  { claims: ["flint-knapping", "flint-axes"], needs: ["m:flake"], makes: ["m:axeHead", "m:spearPoint"] },
  { claims: ["flint-knife"], needs: ["m:flintStone", "m:fiber", "m:wood"], makes: ["m:huntingKnife"] },
  { claims: ["split-timber"], needs: ["m:wood"], makes: ["m:plank"] },
  { claims: ["plant-cord"], needs: ["m:fiber"], makes: ["m:plantCord", "m:binding"] },
  { claims: ["plant-bowstrings"], needs: ["m:fiber"], makes: ["m:bowstring"] },
  { claims: ["dried-sinew"], needs: ["m:rawSinew", "s:rack:1"], makes: ["m:driedSinew"] },
  { claims: ["raw-sinew"], needs: ["m:driedSinew"], makes: ["m:sinewCord"] },
  { claims: ["hide-frames", "split-timber", "plant-cord", "building-bills"], needs: ["m:plank", "m:plantCord","s:rack:1"], makes: ["m:rackCrossbar"] },
  { claims: ["bark-tanning", "early-hide-curing"], needs: ["m:hide", "s:rack:1"], makes: ["m:leather"] },
  { claims: ["cooked-meat"], needs: ["m:rawMeat"], makes: ["m:food"] },
  { claims: ["reed-and-fern-baskets", "old-basketry"], needs: ["m:reed", "m:fern", "s:weaver:1"], makes: ["m:basket", "k:basket"] },

  // Metal, in order
  { claims: ["copper-ore", "stone-before-copper"], needs: ["t:pickaxe"], makes: ["m:copperOre", "m:tinOre"] },
  { claims: ["bloomery-iron"], needs: ["t:pickaxe"], makes: ["m:ore"] },
  { claims: ["bloomery-iron", "bronze-before-iron"], needs: ["m:ore", "s:furnace:3"], makes: ["m:ironBloom"] },
  { claims: ["bloomery-charcoal"], needs: ["m:charcoal"], makes: ["m:ironBloom"] },
  { claims: ["smithing-blooms"], needs: ["m:ironBloom", "s:forge:1"], makes: ["m:ironBar"] },
  { claims: ["charcoal-burning"], needs: ["m:wood", "s:kiln:1"], makes: ["m:charcoal"] },
  { claims: ["copper-smelting", "crucible-smelting"], needs: ["m:copperOre", "s:furnace:1"], makes: ["m:copper"] },
  { claims: ["tin-smelting"], needs: ["m:tinOre", "s:furnace:2"], makes: ["m:tin"] },
  { claims: ["bronze-alloy", "copper-before-bronze"], needs: ["m:copper", "m:tin", "s:furnace:2"], makes: ["m:bronze"] },
  { claims: ["workshop-ladder", "copper-before-bronze"], needs: ["s:furnace:1", "m:copper"], makes: ["s:furnace:2"] },
  { claims: ["workshop-ladder", "bronze-before-iron"], needs: ["s:furnace:2", "m:bronze"], makes: ["s:furnace:3"] },
  { claims: ["fitting"], needs: ["m:copper", "m:wood", "s:bench:1"], makes: ["m:fitting"] },

  // Shaping working ends
  { claims: ["ground-stone-axes"], needs: ["m:stone"], makes: ["m:stoneEdge"] },
  { claims: ["stone-picks"], needs: ["m:stone"], makes: ["m:pickHead"] },
  { claims: ["hammerstones"], needs: ["m:stone"], makes: ["m:hammerHead"] },
  { claims: ["pierced-maces"], needs: ["m:stone"], makes: ["m:stoneWeight"] },
  { claims: ["stone-tipped-spears"], needs: ["m:stone", "m:wood", "s:bench:1"], makes: ["m:spearhead"] },
  { claims: ["copper-axe", "copper-pick-and-hammer"], needs: ["m:copper"], makes: copperHeads },
  { claims: ["bronze-casting"], needs: ["m:bronze"], makes: bronzeHeads },
  { claims: ["workshop-ladder", "stone-before-copper"], needs: ["s:haft:1"], makes: [...stoneHeads, ...hafted, "s:haft:2"] },
  { claims: ["workshop-ladder", "stone-beside-bronze"], needs: ["s:haft:2"], makes: [...copperHeads, ...hafted, "s:haft:3"] },
  { claims: ["workshop-ladder", "stone-beside-bronze"], needs: ["s:haft:3"], makes: [...bronzeHeads, ...hafted] },

  // Working end, handle and binding
  { claims: ["axe-hafts"], needs: ["m:axeHead", "m:stoneEdge", "m:wood"], makes: ["t:axe"] },
  { claims: ["copper-axe"], needs: ["m:copperAxeHead"], makes: ["t:axe"] },
  { claims: ["bent-hafts"], needs: ["m:bronzeAxeHead"], makes: ["t:axe"] },
  { claims: ["grooved-hammers"], needs: ["m:hammerHead", "m:wood"], makes: ["t:hammer"] },
  { claims: ["stone-picks", "grooved-hammers"], needs: ["m:pickHead", "m:wood"], makes: ["t:pickaxe"] },
  { claims: ["copper-pick-and-hammer"], needs: ["m:copperPickHead", "m:copperHammerHead"], makes: ["t:pickaxe", "t:hammer"] },
  { claims: ["bronze-picks"], needs: ["m:bronzePickHead"], makes: ["t:pickaxe"] },
  { claims: ["bronze-hammers"], needs: ["m:bronzeHammerHead"], makes: ["t:hammer"] },
  { claims: ["glued-points", "stone-tipped-spears"], needs: ["m:spearPoint", "m:spearhead", "m:wood"], makes: ["t:spear"] },
  { claims: ["glued-points", "pine-resin"], needs: ["m:treeResin"], makes: ["t:spear"] },
  { claims: ["copper-lance"], needs: ["m:copperPoint"], makes: ["t:spear"] },
  { claims: ["socketed-spears"], needs: ["m:bronzePoint"], makes: ["t:spear"] },
  { claims: ["pierced-maces"], needs: ["m:stoneWeight", "m:copperWeight", "m:bronzeWeight", "m:wood", "m:binding"], makes: ["t:club"] },
  { claims: ["tiered-flails", "threshing-flails"], needs: ["m:stoneWeight", "m:copperWeight", "m:bronzeWeight", "m:wood", "m:binding", "m:plantCord"], makes: ["t:flail"] },
  { claims: ["split-handles"], needs: ["m:plank"], makes: hafted },
  { claims: ["raw-sinew", "grooved-hammers", "cord-strength"], needs: cords, makes: ["t:axe", "t:pickaxe", "t:hammer", "t:spear"] },
  { claims: ["flint-axes", "roman-workbenches"], needs: ["s:bench:1"], makes: ["t:axe"] },
  { claims: ["roman-workbenches"], needs: ["s:bench:1"], makes: ["m:plank", "m:binding", "m:arrow", "m:arrowShaft", "m:arrowPoint", "m:fletching", "m:bowStave", "m:bowstring", "m:spearShaft", "t:bow", "k:bow", ...smallTools] },
  { claims: ["stone-hoe"], needs: ["m:flake", "m:wood", "m:plantCord"], makes: ["k:hoe"] },
  { claims: ["flint-sickle"], needs: ["m:flake", "m:wood", "m:plantCord"], makes: ["k:sickle"] },
  { claims: ["flint-knife"], needs: ["m:flake", "m:wood", "m:plantCord"], makes: ["k:fletcherKnife"] },

  // Bows, arrows and kit spears
  { claims: ["bound-arrows"], needs: ["m:wood"], makes: ["m:arrowShaft"] },
  { claims: ["bound-arrows", "flint-knapping"], needs: ["m:flake"], makes: ["m:arrowPoint"] },
  { claims: ["bound-arrows"], needs: ["m:flightFeather"], makes: ["m:fletching"] },
  { claims: ["bound-arrows"], needs: ["m:arrowShaft", "m:arrowPoint", "m:fletching", "m:fiber"], makes: ["m:arrow"] },
  { claims: ["pine-resin", "bound-arrows"], needs: ["m:treeResin"], makes: ["m:arrow"] },
  { claims: ["yew-bow", "heartwood-bows"], needs: ["m:wood"], makes: ["m:bowStave"] },
  { claims: ["yew-bow"], needs: ["m:bowStave"], makes: ["t:bow", "k:bow", "k:reinforcedBow"] },
  { claims: ["plant-bowstrings"], needs: ["m:bowstring"], makes: ["t:bow", "k:bow", "k:reinforcedBow"] },
  { claims: ["bow-grip"], needs: ["m:leather"], makes: ["t:bow", "k:bow", "k:reinforcedBow"] },
  { claims: ["bow-plate"], needs: ["m:ironBar", "m:plank", "s:forge:1"], makes: ["m:bowPlate"] },
  { claims: ["bow-plate"], needs: ["m:bowPlate", "s:forge:1"], makes: ["k:reinforcedBow"] },
  { claims: ["wooden-spears"], needs: ["m:wood"], makes: ["m:spearShaft"] },
  { claims: ["wooden-spears"], needs: ["m:spearShaft", "m:plantCord"], makes: ["k:woodenSpear"] },
  { claims: ["smithing-blooms", "bronze-before-iron"], needs: ["m:ironBar", "s:forge:1"], makes: ["m:ironPoint"] },
  { claims: ["smithing-blooms", "bronze-before-iron"], needs: ["m:spearShaft", "m:ironPoint", "m:binding", "s:forge:1"], makes: ["k:ironSpear"] },

  // Carts
  { claims: ["wooden-wheel"], needs: ["m:wood", "m:plank", "s:wagonshop:1"], makes: ["m:wheel"] },
  { claims: ["two-wheeled-cart", "handcart"], needs: ["m:wood", "m:plank", "m:leather", "s:wagonshop:1"], makes: ["m:handcart"] },

  // Clothing and armor
  { claims: ["hide-clothing", "raw-sinew"], needs: ["m:hide", "m:leather", "m:fiber", "m:binding"], makes: softWear },
  { claims: ["workshop-ladder"], needs: ["s:leatherworks:1"], makes: [...softWear, "s:leatherworks:2"] },
  { claims: ["workshop-ladder"], needs: ["s:leatherworks:2"], makes: [...metalWear, "s:leatherworks:3"] },
  { claims: ["workshop-ladder"], needs: ["s:leatherworks:3"], makes: metalWear },
  { claims: ["helmet-lining"], needs: ["m:leather", "m:binding"], makes: ["t:beret"] },
  { claims: ["armor-lining"], needs: ["m:leather", "m:binding"], makes: ["t:mail", "t:gauntlets", "t:greaves", "t:sabatons"] },
  { claims: ["copper-helmets", "unsupported-wear"], needs: ["m:copper"], makes: metalWear },
  { claims: ["bronze-armor", "bronze-helmet", "unsupported-wear"], needs: ["m:bronze"], makes: metalWear },
  { claims: ["iron-mail", "unsupported-wear"], needs: ["m:ironBar", "s:forge:1"], makes: metalWear },

  // Buildings. The claim says what such a building was. The bill of materials is a game balance.
  { claims: ["hide-frames", "building-bills"], needs: ["m:wood", "m:stone", "t:hammer"], makes: ["s:rack:1"] },
  { claims: ["hide-tents", "building-bills"], needs: ["m:wood", "m:leather", "t:hammer"], makes: ["s:tent:1"] },
  { claims: ["early-granaries", "building-bills"], needs: ["m:stone", "m:wood", "m:plank", "t:hammer"], makes: ["s:storehouse:1"] },
  { claims: ["old-basketry", "building-bills"], needs: ["m:wood", "m:fiber", "t:hammer"], makes: ["s:weaver:1"] },
  { claims: ["wooden-wheel", "building-bills"], needs: ["m:wood", "m:stone", "m:plank", "t:hammer"], makes: ["s:wagonshop:1"] },
  { claims: ["roman-workbenches", "building-bills"], needs: ["m:wood", "m:stone", "t:hammer"], makes: ["s:bench:1"] },
  { claims: ["workshop-ladder", "building-bills"], needs: ["m:wood", "m:stone", "m:fiber", "m:hide", "m:copper", "m:bronze", "t:hammer"], makes: ["s:haft:1", "s:haft:2", "s:haft:3", "s:leatherworks:1", "s:leatherworks:2", "s:leatherworks:3"] },
  { claims: ["copper-smelting", "building-bills"], needs: ["m:stone", "m:wood", "m:copper", "t:hammer"], makes: ["s:furnace:1", "s:furnace:2"] },
  { claims: ["bloomery-iron", "building-bills"], needs: ["m:stone", "m:wood", "t:hammer"], makes: ["s:furnace:3"] },
  { claims: ["charcoal-burning", "building-bills"], needs: ["m:stone", "m:wood", "t:hammer"], makes: ["s:kiln:1"] },
  { claims: ["bead-workshops", "building-bills"], needs: ["m:wood", "m:stone", "m:ironBar", "t:hammer"], makes: ["s:jeweler:1"] },
  { claims: ["egyptian-chests", "building-bills"], needs: ["m:wood", "t:hammer"], makes: ["s:crate:1"] },
  { claims: ["timber-longhouses", "building-bills"], needs: ["m:stone", "m:wood", "m:plank", "t:hammer"], makes: ["s:house:1"] },
  { claims: ["first-farming", "building-bills"], needs: ["m:stone", "m:wood", "m:plank", "t:hammer"], makes: ["s:farm:1"] },
  { claims: ["jericho-tower", "building-bills"], needs: ["m:stone", "m:wood", "m:plank", "t:hammer"], makes: ["s:tower:1"] },
  { claims: ["weighed-trade", "building-bills"], needs: ["m:stone", "m:wood", "m:plank", "t:hammer"], makes: ["s:market:1"] },
  { claims: ["smithing-blooms", "building-bills"], needs: ["m:stone", "m:wood", "m:plank", "t:hammer"], makes: ["s:forge:1"] },
  { claims: ["neolithic-halls", "building-bills"], needs: ["m:stone", "m:wood", "m:plank", "t:hammer"], makes: ["s:hall:1"] },
];

// "file.ts:name" of every exported data table, and what covers it:
//   { claims: group }  its keys are a coverage group in claims.ts
//   { same: table }    repeats the keys of a table that is covered
//   { none: reason }   says nothing about the real world
export type TableEntry = { claims: string } | { same: string } | { none: string };
const none = (reason: string, tables: string) =>
  Object.fromEntries(tables.trim().split(/\s+/).map((t): [string, TableEntry] => [t, { none: reason }]));
const claims = (group: string): TableEntry => ({ claims: group });
const same = (table: string): TableEntry => ({ same: table });

export const contentTables: Record<string, TableEntry> = {
  "inventory.ts:materials": claims("materials"),
  "inventory.ts:materialArt": same("inventory.ts:materials"),
  "industry.ts:industryRecipes": claims("industry"),
  "smith-patterns.ts:smithRecipes": same("industry.ts:industryRecipes"),
  "smith-patterns.ts:workingEnds": same("inventory.ts:materials"),
  "axe-model.ts:componentRecipes": claims("components"),
  "axe-model.ts:toolHeads": claims("assembly"),
  "camp-cooking.ts:campRecipes": claims("camp"),
  "armory.ts:kitRecipes": claims("kit"),
  "works.ts:works": claims("works"),
  "field-data.ts:goods": claims("goods"),
  "field-data.ts:goodKeys": same("field-data.ts:goods"),
  "field-data.ts:profession": same("field-data.ts:goods"),
  "field-data.ts:patches": same("field-data.ts:goods"),
  "field-data.ts:patchKeys": same("field-data.ts:goods"),
  "field-data.ts:sources": same("field-data.ts:goods"),
  "field-data.ts:projects": claims("projects"),
  "field-data.ts:projectKeys": same("field-data.ts:projects"),
  "world.ts:plans": claims("plans"),
  "building-outlines.ts:outlines": same("world.ts:plans"),
  "equipment.ts:catalog": claims("items"),
  "equipment.ts:itemsList": same("equipment.ts:catalog"),
  "rooms.ts:furnishings": claims("furnishings"),
  "field-data.ts:beasts": claims("creatures"),
  "field-data.ts:nightBeasts": same("field-data.ts:beasts"),
  "field-data.ts:nightVisitors": same("field-data.ts:beasts"),
  "field-data.ts:dens": same("field-data.ts:beasts"),
  "field-data.ts:animals": claims("animals"),
  "field-data.ts:quarry": same("field-data.ts:animals"),
  "carcass.ts:speciesNames": claims("species"),
  "resource-calendar.ts:resources": claims("resources"),
  "resource-calendar.ts:patchDays": same("resource-calendar.ts:resources"),
  "resource-calendar.ts:flintDays": same("resource-calendar.ts:resources"),
  "growth.ts:growthSprites": same("resource-calendar.ts:resources"),
  "gear.ts:gems": claims("gems"),
  "gear.ts:gemStats": same("gear.ts:gems"),
  "lighting.ts:lampPlans": claims("lamps"),
  "lighting.ts:lampKinds": same("lighting.ts:lampPlans"),
  "lighting.ts:lightArt": same("lighting.ts:lampPlans"),
  "paths.ts:surfaces": claims("paths"),
  "public-works.ts:publicKinds": claims("publicWorks"),
  "public-works.ts:publicTitle": same("public-works.ts:publicKinds"),
  "public-works.ts:publicAsset": same("public-works.ts:publicKinds"),
  "public-works.ts:publicStages": same("public-works.ts:publicKinds"),
  "public-works.ts:storeMaterials": same("inventory.ts:materials"),
  "carcass.ts:gameBodies": same("carcass.ts:speciesNames"),
  "cart.ts:wheelCost": same("industry.ts:industryRecipes"),
  "cart.ts:cartCost": same("industry.ts:industryRecipes"),
  "woodworking.ts:sawCost": same("industry.ts:industryRecipes"),
  "weaving-data.ts:basketCost": same("industry.ts:industryRecipes"),
  "gear.ts:forgeItems": same("industry.ts:industryRecipes"),
  "gear.ts:forgeRecipes": same("industry.ts:industryRecipes"),
  "gear.ts:partRecipes": same("industry.ts:industryRecipes"),
  "industry.ts:fuelTicks": same("inventory.ts:materials"),
  "market.ts:lots": same("inventory.ts:materials"),
  "market.ts:staples": same("inventory.ts:materials"),
  "material-ui.ts:materialSprite": same("inventory.ts:materials"),
  "workshop-parts.ts:benchParts": same("inventory.ts:materials"),
  "workshop-parts.ts:forgeParts": same("inventory.ts:materials"),
  "workshop-parts.ts:headMaterials": same("inventory.ts:materials"),
  "workshop-parts.ts:partNames": same("inventory.ts:materials"),
  "workshop-parts.ts:workshopParts": same("inventory.ts:materials"),
  "workshop-parts.ts:partArt": same("inventory.ts:materials"),
  "workshop-parts.ts:arrowParts": same("inventory.ts:materials"),
  "workshop-parts.ts:arrowKeys": same("inventory.ts:materials"),
  "workshop-parts.ts:arrowCost": same("industry.ts:industryRecipes"),
  "workshop-parts.ts:bowCost": same("industry.ts:industryRecipes"),
  "axe-craft.ts:axeCost": same("axe-model.ts:toolHeads"),
  "axe-craft.ts:axeRepairCost": same("axe-model.ts:toolHeads"),
  "axe-craft.ts:wovenAxeCost": same("axe-model.ts:toolHeads"),
  "axe-model.ts:cords": same("inventory.ts:materials"),
  "axe-model.ts:headTool": same("axe-model.ts:toolHeads"),
  "axe-model.ts:toolNames": same("axe-model.ts:toolHeads"),
  "equipment.ts:toolSlots": same("axe-model.ts:toolHeads"),
  "tools.ts:toolSpecs": same("axe-model.ts:toolHeads"),
  "kit-weapons.ts:weapons": same("equipment.ts:catalog"),
  "weapons.ts:weaponFamilies": same("equipment.ts:catalog"),
  "weapons.ts:weaponNames": same("equipment.ts:catalog"),
  "construction.ts:recipes": same("industry.ts:industryRecipes"),
  "town.ts:townRewards": same("equipment.ts:catalog"),

  ...none("drawing, animation and layout", `
    appearance.ts:choices appearance.ts:features atlas.ts:atlas avatar.ts:standing
    avatar-sources.ts:sheets avatar-sources.ts:implementsList avatar-sources.ts:avatarSources
    axe-craft.ts:axeStages axe-model.ts:axeTemplate creature-motion.ts:strideArt path-ui.ts:pathTool
    tent.ts:tent hive-ui.ts:flowerNames`),
  ...none("test worlds for playtesting", "playtest.ts:scenarios playtest.ts:scenarioGroups playtest.ts:speeds"),
  ...none("controls, labels and menus", `
    fields-ui.ts:fieldTool
    recipe-book.ts:labels recipe-book.ts:statusNames recipe-book.ts:acquisition
    social.ts:descriptions social-ui.ts:socialPage
    commerce.ts:stallActions armory.ts:kitSlots civic-ui.ts:workNotes control-map.ts:actions control-map.ts:actionList
    control-map.ts:slots control-map.ts:padKeys equipment.ts:clothingSlots equipment.ts:slots
    party.ts:fieldLabels party.ts:fieldJobs regional.ts:postLabels stations.ts:serviceNames workshop-ui.ts:stationTitle
    multiplayer-client.ts:namesOnline telemetry.ts:local`),
  ...none("numbers that balance the game", `
    tanning.ts:crossbarCost tanning.ts:crossbarRefund
    carcass.ts:sizeProfiles progression.ts:growingSkills
    archery.ts:ranges field-data.ts:respawnSeconds gear.ts:rarities gear.ts:rarityColor raider-roles.ts:roleTint gear.ts:stats
    gear.ts:statNames gear.ts:statCaps gear.ts:setBonuses gear.ts:setNames gear.ts:improvementRecipes
    inventory.ts:packs inventory.ts:carryingMilestones regional.ts:postCosts tools.ts:repairCost
    tools.ts:upgradeCost axe-craft.ts:axeTicks
    construction.ts:hammerTicks lighting.ts:nightFuel regional.ts:marketCycle treasure.ts:refillTicks treasure.ts:zoneLoot treasure.ts:lootTables colonies.ts:hive lighting.ts:townSamples`),
  ...none("which quest, person or building opens what", `
    unlock-rules.ts:planGates unlock-rules.ts:cobbleGate unlock-rules.ts:sawGate
    unlock-rules.ts:rescueNeed unlock-rules.ts:practiceNeed unlock-rules.ts:jobGates unlock-rules.ts:workplaces
    unlock-rules.ts:kitGates unlock-rules.ts:serviceGates unlock-rules.ts:contactRules unlock-rules.ts:questRules`),
  ...none("invented places, people, quests and stories", `
    atlas-links.ts:villagers atlas-links.ts:characters
    chapters.ts:chapters field-book.ts:book field-data.ts:provinces field-data.ts:partNames
    field-data.ts:skins field-data.ts:specialties field-guide.ts:guide geography.ts:names
    geography.ts:valley geography.ts:regions geography.ts:trails geography.ts:settlementTrails geography.ts:bridgeSite military.ts:rallyPoints raider-roles.ts:raiderRoles raider-roles.ts:raiderNames
    progression.ts:skillNames quest-rewards.ts:quests quest-rewards.ts:buildQuests quest-rewards.ts:questIds
    recruitment.ts:gate regional.ts:postSite rescue.ts:mossSpot residents.ts:workerJobs
    rooms.ts:reed rooms.ts:specialists rooms.ts:contacts rooms.ts:hosts rooms.ts:stations
    rooms.ts:hostSpot rooms.ts:rampart rooms.ts:trees terrain.ts:riverCourse terrain.ts:riverStart terrain.ts:riverBends
    terrain.ts:bounds terrain.ts:terrainSurfaces treasure.ts:locations tutorial.ts:mossCamp
    weaving-data.ts:outskirtsGrass world.ts:exits`),
};
