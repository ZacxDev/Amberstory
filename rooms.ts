// Positions use the same foot coordinates as the world. A room spans 1246 x 828.
export const reed = {
  name: "Reed",
  role: "Spearman",
  kind: "reed",
  sprite: "npc7",
  zone: "Outskirts",
  x: -170,
  y: -80,
  bonus: "I’ll bring my wooden spear. Assign me to patrol your town.",
};
export const specialists = [
  {
    name: "Pip",
    role: "Farmer",
    kind: "farm",
    sprite: "npc0",
    zone: "Crossroads",
    x: 172,
    y: 68,
    bonus: "Delivers food to storage",
  },
  {
    name: "Ember",
    role: "Smith",
    kind: "forge",
    sprite: "npc1",
    zone: "Outskirts",
    x: 210,
    y: 106,
    bonus: "Unlock the ember blade quest",
  },
  {
    name: "Saffron",
    role: "Merchant",
    kind: "market",
    sprite: "npc2",
    zone: "Crossroads",
    x: -95,
    y: 20,
    bonus: "Earns gold at the market",
  },
  {
    name: "Rowan",
    role: "Warden",
    kind: "tower",
    sprite: "npc3",
    zone: "Deepwood",
    x: -290,
    y: 85,
    bonus: "Add five damage to each tower shot",
  },
  {
    name: "Flint",
    role: "Metalsmith",
    kind: "flint",
    sprite: "npc9",
    zone: "Willowfen",
    x: -450,
    y: -166,
    bonus: "I’ll tend the kiln and furnace and make parts from town supplies. Find copper on the north bank and tin beyond the causeway.",
  },
];
// Reed becomes a general worker. Only specialists require workplace assignments.
export const contacts = [reed, ...specialists];
// Room and item IDs stay stable even when two objects share painted artwork.
const aliases = new Map([
  ["storehouse", "house"],
  ["room-storehouse", "room-timber"],
  ["tent-0", "bedroll"],
  ["tent-1", "hide-pouch"],
  ["storehouse-0", "peg-shelf"],
  ["storehouse-1", "peg-shelf"],
]);
export const roomArt = (name: string) => aliases.get(name) ?? name;

export const furnishings: Record<string, string[]> = {
  tent: ["Bedroll", "Pouch"],
  storehouse: ["Shelf", "Storage rack"],
  house: ["Bed", "Hearth", "Chest"],
  forge: ["Stone anvil", "Furnace", "Weapon rack"],
  market: ["Potions", "Scales", "Treasury"],
  farm: ["Straw sheaves", "Seed sacks", "Produce"],
  tower: ["Shields", "Battle map", "Targets"],
  hall: ["Library", "Throne", "Ledger"],
};
export const hosts: Record<
  string,
  { name: string; sprite: string; words: string }
> = {
  house: {
    name: "Fern",
    sprite: "npc5",
    words:
      "We can welcome another family if there’s a free bed. I can also put the settlers to work.",
  },
  forge: {
    name: "Ember",
    sprite: "npc1",
    words:
      "Bring me two bars of iron. Smelt ironstone from Whisperwood in a bloomery, then hammer the blooms on my anvil. I’ll forge a blade that burns bright against the night.",
  },
  market: {
    name: "Saffron",
    sprite: "npc2",
    words: "I keep the best provisions under the counter. What do you need?",
  },
  farm: {
    name: "Pip",
    sprite: "npc0",
    words:
      "I’ll bring produce to storage. Our other workers can gather food for the road.",
  },
  tower: {
    name: "Rowan",
    sprite: "npc3",
    words:
      "My archers will shoot from every tower. Check the gate before the next wave.",
  },
  hall: {
    name: "Elder Ash",
    sprite: "npc4",
    words:
      "The council awaits your orders. Neighboring towns may be willing to trade.",
  },
};
export const stations = [
  { x: -410, y: 72 },
  { x: 0, y: 36 },
  { x: 410, y: 56 },
];
export const hostSpot = { x: 206, y: 167 };
export const rampart = { x: 412, y: 150 };
export const trees = [
  [-490, -115, 184],
  [-396, -145, 144],
  [-505, -65, 170],
  [-282, -207, 158],
  [120, -210, 155],
  [335, -178, 149],
  [506, -64, 158],
  [-541, 209, 130],
  [525, 325, 163],
  [-315, 333, 172],
  [-76, 330, 160],
  [334, 341, 142],
];
let seed = 43;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
// A staggered forest fringe keeps each crown reachable from the clearing.
for (let row = 0; row < 16; row++)
  for (let col = 0; col < 20; col++) {
    const x = Math.round(-893 + col * 92 + (row % 2) * 40 + random() * 20);
    const y = Math.round(-565 + row * 74 + random() * 19);
    if (Math.abs(x) < 578 && y > -300 && y < 400) continue;
    if (Math.abs(y - 25 - x * 0.42) < 72 || Math.abs(y - 30 + x * 0.5) < 65)
      continue;
    trees.push([x, y, Math.round(123 + random() * 80)]);
  }
