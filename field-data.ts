import type { Region } from "./geography.ts";
import type { Item } from "./equipment.ts";
import type { SetName, Gear } from "./gear.ts";

export const goods = {
  honey: "Honeycomb",
  flax: "Flax",
  sap: "Maple sap",
  heartwood: "Heartwood",
  fur: "Fine fur",
  flour: "Milled flour",
  cloth: "Dyed cloth",
  brass: "Brass fittings",
  lily: "Moonlily",
  bogiron: "Bog iron",
  bark: "Willow bark",
  jelly: "Slime jelly",
  elderwood: "Ancient wood",
  glowcap: "Glowcap",
  vine: "Living vine",
  resin: "Spirit resin",
  iron: "Iron ore",
  silver: "Silver ore",
  moonstone: "Moonstone",
  wool: "Mountain wool",
};
export type Good = keyof typeof goods;
export const goodKeys = Object.keys(goods) as Good[];
export const provinces: Record<
  Region,
  {
    set: SetName;
    prefix: string;
    level: number;
    goods: Good[];
    pieces: Item[];
    clue: string;
    reward: string;
  }
> = {
  town: {
    set: "Timberland Pioneer",
    prefix: "pioneer",
    level: 1,
    goods: ["honey", "flax"],
    pieces: ["straw", "scout", "workGloves", "hikers"],
    clue: "Find the beehive and flax patch beyond the northern trees.",
    reward: "Gather honeycomb and flax, then welcome your first resident.",
  },
  Outskirts: {
    set: "Autumn Ranger",
    prefix: "ranger",
    level: 2,
    goods: ["sap", "heartwood", "fur"],
    pieces: ["beret", "scout", "workGloves", "hikers"],
    clue: "Follow the amber tracks into the northeastern maple grove.",
    reward: "Defeat the Amber Tusker.",
  },
  Crossroads: {
    set: "Merchant's Fortune",
    prefix: "merchant",
    level: 3,
    goods: ["flour", "cloth", "brass"],
    pieces: ["beret", "sailor", "mitts", "deck"],
    clue: "Look for the striped stalls on market day.",
    reward: "Complete a Market Day delivery.",
  },
  Willowfen: {
    set: "Fenwalker",
    prefix: "fen",
    level: 4,
    goods: ["lily", "bogiron", "bark", "jelly"],
    pieces: ["straw", "scout", "workGloves", "deck"],
    clue: "Look for an island that moves on the southeastern bank.",
    reward: "Defeat the Mossback Matriarch.",
  },
  Deepwood: {
    set: "Deepwood Hunter",
    prefix: "hunter",
    level: 7,
    goods: ["elderwood", "glowcap", "vine", "resin"],
    pieces: ["beanie", "plum", "mitts", "dusk"],
    clue: "Follow the thornvines northwest to the old roots.",
    reward: "Defeat the Briar King.",
  },
  Ridge: {
    set: "Iron Sentinel",
    prefix: "sentinel",
    level: 9,
    goods: ["iron", "silver", "moonstone", "wool"],
    pieces: ["sailorCap", "mail", "gauntlets", "sabatons"],
    clue: "Seek the living geode east of the mine.",
    reward: "Defeat the Geode Titan.",
  },
};
export const partNames = ["Hood", "Coat", "Gloves", "Boots"];
const parts = ["hat", "body", "gloves", "boots"];
export function setIcon(g?: Gear) {
  if (!g?.set) return;
  const def = Object.values(provinces).find((a) => a.set === g.set);
  const i = def?.pieces.indexOf(g.id) ?? -1;
  return def && i >= 0 ? def.prefix + "-" + parts[i] : undefined;
}
export const projects = {
  longbow: [
    "Hunter’s longbow",
    "Ranged attacks gain 3 damage.",
    ["heartwood", "vine", "iron"],
  ],
  rucksack: [
    "Expedition pack lining",
    "Permanently add 6 pack slots.",
    ["fur", "flax", "brass", "wool"],
  ],
  tonic: [
    "Healing tonic",
    "Restore 40 HP and clear poison on use.",
    ["lily", "honey", "bark"],
  ],
  crystalpick: [
    "Crystal pick head",
    "Ironstone yields an extra unit.",
    ["iron", "moonstone", "bogiron"],
  ],
  rainboots: [
    "Waterproof soles",
    "Ignore marsh mud.",
    ["jelly", "cloth", "bark"],
  ],
  lantern: [
    "Enchanted lantern",
    "Record discoveries from twice as far.",
    ["glowcap", "resin", "silver"],
  ],
  provision: [
    "Trail cakes",
    "Restore 50 hunger on use.",
    ["flour", "honey", "sap"],
  ],
  stocks: [
    "Reinforced shaft",
    "Gain 2 melee damage.",
    ["elderwood", "bogiron", "sap"],
  ],
} as const satisfies Record<string, readonly [string, string, readonly Good[]]>;
export type Project = keyof typeof projects;
export const projectKeys = Object.keys(projects) as Project[];
export const profession: Record<Good, string> = {
  honey: "Beekeeping",
  flax: "Weaving",
  sap: "Forestry",
  heartwood: "Forestry",
  fur: "Hunting",
  flour: "Trading",
  cloth: "Trading",
  brass: "Trading",
  lily: "Herbalism",
  bogiron: "Mining",
  bark: "Forestry",
  jelly: "Hunting",
  elderwood: "Forestry",
  glowcap: "Herbalism",
  vine: "Weaving",
  resin: "Herbalism",
  iron: "Mining",
  silver: "Mining",
  moonstone: "Mining",
  wool: "Weaving",
};
export const patches: Partial<Record<Good, [Region, number, number, string]>> =
  {
    honey: ["town", 204, -318, "beehive"],
    flax: ["town", -125, -315, "flax"],
    sap: ["Outskirts", 318, -230, "autumn-maple"],
    heartwood: ["Outskirts", 568, 157, "heartwood"],
    lily: ["Willowfen", -370, 247, "lily"],
    bogiron: ["Willowfen", 465, 280, "bogiron"],
    bark: ["Willowfen", -288, -225, "willow"],
    elderwood: ["Deepwood", -375, -167, "elderwood"],
    glowcap: ["Deepwood", 235, 176, "glowcap"],
    vine: ["Deepwood", 353, -236, "vine"],
    iron: ["Ridge", -287, 82, "iron"],
    silver: ["Ridge", -440, -195, "silver"],
    moonstone: ["Ridge", 483, -160, "moonstone"],
    wool: ["Ridge", 550, 191, "wool"],
  };
export const patchKeys = Object.keys(patches) as Good[];
export const sources: Partial<Record<Good, string>> = {
  honey: "Inspect the hive and harvest capped honeycomb. Leave the colony its reserve. Run away if bees give chase.",
  fur: "Hunt foxes in the maple grove.",
  jelly: "Defeat a Bog Slime.",
  resin: "Defeat a Barkbound Guardian or Thornvine.",
  flour: "Market Day contracts",
  cloth: "Market Day contracts",
  brass: "Market Day contracts",
};
// Keep habitat indices stable. Only these wild species can be targeted.
export const quarry = {
  squirrel: 5, chipmunk: 4, bluebird: 4, pigeon: 5, duck: 8,
  fox: 12, otter: 10, frog: 3, heron: 10, muskrat: 7, turtle: 12,
  hare: 7, owl: 8, goat: 10, marmot: 8, eagle: 12,
};
export type Quarry = keyof typeof quarry;
export function huntable(id: string): id is Quarry {
  return Object.hasOwn(quarry, id);
}
export const airborne = (id: string) =>
  ["bluebird","pigeon","duck","heron","owl","eagle"].includes(id);
export type Animal = {
  id: string;
  name: string;
  zone: Region;
  x: number;
  y: number;
  size: number;
  hunt: boolean;
  rare?: boolean;
};
function fauna(
  zone: Region,
  rows: [string, string, number, number, number, boolean?][],
): Animal[] {
  return rows.map(([id, name, x, y, size, rare]) => ({
    id,
    name,
    zone,
    x,
    y,
    size,
    hunt: huntable(id),
    rare,
  }));
}
export const animals = [
  ...fauna("town", [
    ["squirrel", "Red squirrel", -267, 137, 31],
    ["hen", "Meadow hen", 248, -58, 37],
    ["bee", "Honeybee", 207, -320, 21],
    ["bluebird", "Bluebird", -200, -111, 28],
    ["goldenhare", "Golden rabbit", 389, -213, 35, true],
  ]),
  ...fauna("Outskirts", [
    ["fox", "Red fox", 260, -150, 56],
    ["chipmunk", "Chipmunk", -128, 114, 30],
  ]),
  ...fauna("Crossroads", [
    ["pigeon", "Pigeon", 80, 92, 30],
    ["duck", "River duck", -250, 322, 38],
    ["cat", "Town cat", -172, 48, 37],
    ["mule", "Pack mule", 227, -198, 81],
    ["horse", "Cart horse", -160, -182, 91],
    ["otter", "River otter", 121, 353, 43],
  ]),
  ...fauna("Willowfen", [
    ["frog", "Marsh frog", -220, -75, 27],
    ["heron", "Great heron", -292, 303, 76],
    ["muskrat", "Muskrat", -112, 230, 40],
    ["turtle", "Pond turtle", 262, 116, 41],
    ["dragonfly", "Dragonfly", -360, 238, 27],
    ["butterfly", "Azure butterfly", 280, -109, 42, true],
  ]),
  ...fauna("Deepwood", [
    ["stag", "Silver stag", -330, 45, 95, true],
    ["hare", "Snowshoe hare", 183, 180, 35],
    ["owl", "Great owl", -194, -85, 47],
  ]),
  ...fauna("Ridge", [
    ["goat", "Mountain goat", -335, 163, 64],
    ["marmot", "Marmot", -180, -150, 35],
    ["eagle", "Golden eagle", 346, -121, 67],
  ]),
];
// Night visitors have separate identities from daytime dens. Never replace a
// persistent guardian simply because the clock entered another phase.
export const nightBeasts = {
  shadowslime: [
    "Shadow Slime",
    "Slam",
    "Slow but sticky. Roll away from its landing.",
  ],
  duskrat: [
    "Duskrat",
    "Bash",
    "Tries to steal a meal from town storage. Intercept it early.",
  ],
  nightcrawler: [
    "Nightcrawler",
    "Pounce",
    "Closes quickly on an isolated worker. Guard the paths home.",
  ],
  gloomwisp: ["Gloom Wisp", "Spark", "Step out of the spark to avoid slowing."],
  duskmoth: [
    "Duskmoth",
    "Spores",
    "Drifts toward lights and scatters slowing dust.",
  ],
  hollowhound: [
    "Hollow Hound",
    "Pounce",
    "Seeks travelers far from the settlement.",
  ],
  drownedlantern: [
    "Drowned Lantern",
    "Spark",
    "A false light on the water. Keep moving.",
  ],
  mooncap: [
    "Mooncap",
    "Spores",
    "Drowsy spores linger after a hit. Dodge the circle.",
  ],
  nightfang: [
    "Nightfang",
    "Pounce",
    "Alerts the pack when struck. Fight apart from the den.",
  ],
  phantom: [
    "Crystal Phantom",
    "Spark",
    "Guards the crystal seams. Move between volleys.",
  ],
} as const;
export type NightSpecies = keyof typeof nightBeasts;
export const nightVisitors: Record<Region, NightSpecies[]> = {
  town: ["shadowslime", "duskrat", "nightcrawler", "gloomwisp"],
  Outskirts: ["duskmoth", "hollowhound"],
  Willowfen: ["drownedlantern"],
  Deepwood: ["mooncap", "nightfang"],
  Ridge: ["phantom"],
  Crossroads: ["duskrat","nightcrawler","shadowslime"],
};
export const beasts = {
  ...nightBeasts,
  sapling: ["Sapling Slime", "Slam", "Roll clear of its sticky landing."],
  briarback: [
    "Briarback",
    "Charge",
    "Evade the rush and attack during recovery.",
  ],
  hollow: ["Hollow Stump", "Bash", "Watch for eyes in the bark."],
  bogslime: ["Bog Slime", "Slam", "Splits into two droplets when defeated."],
  sporecap: ["Sporecap", "Spores", "Leave the poison circle before it blooms."],
  reedlurker: ["Reedlurker", "Pounce", "Dodge the lunge from the reeds."],
  wisp: ["Lantern Wisp", "Spark", "Stay mobile to evade its spark."],
  direcap: ["Direcap", "Spores", "Summons smaller caps when wounded."],
  timberwolf: ["Timber wolf", "Pounce", "Howls for nearby packmates."],
  bear: ["Black bear", "Bash", "Give its den a wide berth."],
  thornvine: [
    "Thornvine",
    "Roots",
    "Rooted in place. Step aside before its vines close.",
  ],
  barkbound: ["Barkbound Guardian", "Bash", "Armored until it swings."],
  ram: ["Rockback Ram", "Charge", "Step sideways to avoid knockback."],
  leopard: [
    "Snow leopard",
    "Pounce",
    "Stalks the high pass. Roll before it leaps.",
  ],
  crawler: ["Crystal Crawler", "Bash", "Burrows near the ore seam."],
  golem: ["Stone Golem", "Slam", "Slow to recover after slamming."],
  shardwing: ["Shardwing", "Spark", "Circle beneath its ranged attack."],
  tusker: ["Amber Tusker", "Charge", "Draw its charge into a tree to stun it."],
  matriarch: [
    "Mossback Matriarch",
    "Sweep",
    "Strike its flank or wait until after a sweep.",
  ],
  briarking: [
    "Briar King",
    "Roots",
    "Destroy the rootlings to expose the heart after a slam.",
  ],
  titan: [
    "Geode Titan",
    "Slam",
    "Shatter the crystal clusters first. A working pickaxe helps.",
  ],
  rootling: [
    "Heart root",
    "Roots",
    "Break this root to weaken the Briar King.",
  ],
  cluster: [
    "Geode cluster",
    "Spark",
    "Break this crystal to weaken the Titan.",
  ],
  droplet: ["Bog droplet", "Slam", "Small and short lived."],
  sproutcap: ["Cap sprout", "Spores", "Dodge its spores."],
} as const;
export type Species = keyof typeof beasts;
export const skins: Partial<Record<Species, string>> = {
  rootling: "thornvine",
  cluster: "moonstone",
  droplet: "bogslime",
  sproutcap: "direcap",
};
export type Den = {
  id: Species;
  zone: Region;
  x: number;
  y: number;
  level: number;
  rank: "trail" | "wild" | "elite" | "guardian";
  guard?: string;
};
function den(
  zone: Region,
  id: Species,
  x: number,
  y: number,
  level: number,
  rank: Den["rank"] = "wild",
  guard?: string,
): Den {
  return { zone, id, x, y, level, rank, guard };
}
export const dens = [
  den("Deepwood", "timberwolf", 250, 50, 9, "wild", "cache-wolf"),
  den("Deepwood", "direcap", -130, -115, 7, "trail"),
  den("Outskirts", "sapling", 100, -100, 3, "trail", "cache-slime"),
  den("Willowfen", "bogslime", -90, 130, 4, "trail"),
  den("Willowfen", "sporecap", 390, -130, 6),
  den("Ridge", "leopard", -175, -205, 10),
  den("Ridge", "golem", 340, 63, 12, "elite"),
  den("Ridge", "crawler", 77, 169, 9, "trail"),
  den("Outskirts", "briarback", 560, -87, 3),
  den("Outskirts", "hollow", 575, 210, 3, "elite"),
  den("Outskirts", "tusker", 689, -375, 3, "guardian"),
  den("Willowfen", "reedlurker", -475, 149, 5),
  den("Willowfen", "wisp", 445, 145, 6, "elite"),
  den("Willowfen", "matriarch", 694, 326, 6, "guardian"),
  den("Deepwood", "timberwolf", 395, 175, 8),
  den("Deepwood", "bear", -493, -104, 8),
  den("Deepwood", "thornvine", -526, -297, 8),
  den("Deepwood", "barkbound", 478, -349, 9, "elite"),
  den("Deepwood", "briarking", -712, -416, 9, "guardian"),
  den("Ridge", "ram", -518, 141, 10),
  den("Ridge", "shardwing", 450, -237, 11),
  den("Ridge", "titan", 718, -385, 12, "guardian"),
];
export const specialties: Partial<Record<Species, Good>> = {
  sapling: "sap",
  hollow: "heartwood",
  briarback: "fur",
  bogslime: "jelly",
  sporecap: "lily",
  wisp: "bogiron",
  reedlurker: "bark",
  bear: "fur",
  timberwolf: "fur",
  direcap: "glowcap",
  thornvine: "resin",
  barkbound: "resin",
  crawler: "iron",
  ram: "wool",
  leopard: "fur",
  golem: "moonstone",
  shardwing: "silver",
  tusker: "heartwood",
  matriarch: "jelly",
  briarking: "resin",
  titan: "moonstone",
};
export const respawnSeconds = {
  trail: 600,
  wild: 1200,
  elite: 3600,
  guardian: 12600,
};
export const artFor = (id: Species) => skins[id] ?? id;
