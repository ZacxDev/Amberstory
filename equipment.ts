import { toolNames } from "./axe-model.ts";
import type { Look } from "./appearance.ts";
export const toolSlots = ["axe", "pickaxe", "hammer", "spear"] as const;
export type Tool = (typeof toolSlots)[number];
export const isTool = (id: string): id is Tool =>
  toolSlots.some((tool) => tool === id);
export type Condition = { hp: number; reinforced: boolean; woven?: true; parts?: import("./axe-model.ts").AxeParts; service?: { key: string; elapsed: number } };
export const clothingSlots = [
  "hat",
  "accessory",
  "body",
  "gloves",
  "pants",
  "boots",
] as const;
export const slots = [...clothingSlots, ...toolSlots, "ranged"] as const;
export type Slot = (typeof slots)[number];
function piece(
  slot: Slot,
  name: string,
  style: number,
  gold: number,
  armor = 0,
) {
  return { slot, name, style, gold, armor };
}
export const catalog = {
  bow: piece("ranged", "Moss’s bow", 0, 0),
  axe: piece("axe", toolNames.axe, 0, 0),
  pickaxe: piece("pickaxe", toolNames.pickaxe, 0, 0),
  hammer: piece("hammer", toolNames.hammer, 0, 0),
  spear: piece("spear", toolNames.spear, 0, 0),
  club: piece("spear", "Stone club", 0, 0),
  flail: piece("spear", "Stone flail", 0, 0),
  beanie: piece("hat", "Cream beanie", 0, 4),
  beret: piece("hat", "Forest beret", 1, 5),
  straw: piece("hat", "Sun hat", 2, 5),
  sailorCap: piece("hat", "Sailor cap", 3, 5),
  sprout: piece("accessory", "Sprout pin", 0, 2),
  flower: piece("accessory", "Flower pin", 1, 2),
  wardenPin: piece("accessory", "Warden’s plume", 2, 0, 1),
  feather: piece("accessory", "Feather pin", 2, 2),
  scout: piece("body", "Scout tunic", 0, 8),
  sailor: piece("body", "Sailor shirt", 1, 8),
  plum: piece("body", "Plum robe", 3, 8),
  mail: piece("body", "Maple cuirass", 2, 25, 2),
  workGloves: piece("gloves", "Work gloves", 0, 4),
  mitts: piece("gloves", "Plum gloves", 3, 4),
  gauntlets: piece("gloves", "Gauntlets", 2, 12, 1),
  trail: piece("pants", "Trail pants", 0, 5),
  navy: piece("pants", "Navy pants", 1, 5),
  purple: piece("pants", "Plum pants", 3, 5),
  greaves: piece("pants", "Greaves", 2, 15, 1),
  hikers: piece("boots", "Trail boots", 0, 6),
  deck: piece("boots", "Deck boots", 1, 6),
  dusk: piece("boots", "Dusk boots", 3, 6),
  sabatons: piece("boots", "Guard boots", 2, 12, 1),
};
export type Item = keyof typeof catalog;
export type Equipped = Partial<Record<Slot, Item>>;
export const itemsList = Object.keys(catalog) as Item[];
export function starter(look: Look): Equipped {
  const sets: Equipped[] = [
    { body: "scout", gloves: "workGloves", pants: "trail", boots: "hikers" },
    { body: "sailor", gloves: "workGloves", pants: "navy", boots: "deck" },
    { body: "plum", gloves: "mitts", pants: "purple", boots: "dusk" },
  ];
  const gear = { ...sets[look.outfit] };
  const hat = (["beanie", "beret", "straw", "sailorCap"] as const)[look.hat];
  const pin = (["sprout", "flower", "feather"] as const)[look.accessory];
  if (hat) gear.hat = hat;
  if (pin) gear.accessory = pin;
  return gear;
}
export const gearKey = (gear: Equipped) =>
  slots.map((s) => gear[s] ?? "-").join("/");
export const armor = (gear: Equipped) =>
  Object.values(gear).reduce((sum, id) => sum + catalog[id].armor, 0);
export const style = (gear: Equipped, slot: Slot) =>
  gear[slot] ? catalog[gear[slot]].style : -1;
