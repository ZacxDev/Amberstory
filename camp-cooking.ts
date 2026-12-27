import { labelFood } from "./pantry.ts";
import { holdComponent } from "./active-craft.ts";
import {
  addStack,
  available,
  roomFor,
  spend,
  type Material,
} from "./inventory.ts";
import { lampOn } from "./lighting.ts";
import { freesSlot } from "./tools.ts";
import {
  dist,
  interactionReach,
  note,
  type Player,
  type World,
} from "./world.ts";

// Knife stacks measure remaining sharpness. Transfers, storage, and partial
// pickups therefore conserve the exact balance without a separate equipment slot.
export const campRecipes = {
  huntingKnife: {
    name: "Hunting knife",
    ticks: 60,
    cost: { flintStone: 1, wood: 1, fiber: 1 },
    amount: 20,
  },
  food: { name: "Roast meat", ticks: 80, cost: { rawMeat: 1 }, amount: 2 },
} as const;
export type CampCraft = keyof typeof campRecipes;
export const isCampCraft = (key: string): key is CampCraft =>
  key === "food" || key === "huntingKnife";
export const hasHuntingKnife = (p: Player) => p.huntingKnife > 0;
export function wearHuntingKnife(p: Player, amount = 1) {
  if (hasHuntingKnife(p)) p.huntingKnife = Math.max(0, p.huntingKnife - amount);
}
export function cookingFire(p: Player) {
  return (
    p.lighting.fixtures.find(
      (f) =>
        (f.zone ?? p.name) === p.zone && f.kind === "campfire" && dist(p, f) < interactionReach && lampOn(p, f),
    )
  );
}
export function campReason(p: Player, key: CampCraft) {
  if (key === "huntingKnife" && p.huntingKnife > 0)
    return "Use the knife in your pack first";
  if (key === "food" && !cookingFire(p)) {
    const fires = p.lighting.fixtures.filter((f) => (f.zone ?? p.name) === p.zone && f.kind === "campfire");
    if (!fires.length) return "Place a campfire in Build → Lighting";
    if (!fires.some((f) => lampOn(p, f)))
      return "Refuel a campfire in Lighting";
    return "Move next to a fueled campfire";
  }
  const { cost, amount } = campRecipes[key];
  for (const [id, n] of Object.entries(cost))
    if (available(p, id as Material) < n)
      return key === "food"
        ? "Collect raw meat from a hunt"
        : "Gather flint, wood and fiber";
  if (roomFor(p, key) < amount && !freesSlot(p, cost))
    return "Free a pack slot";
  return "";
}
export function startCampCraft(w: World, p: Player, key: string) {
  if (!p.customized || !isCampCraft(key)) return;
  const blocked =
    p.craft || p.cart.job
      ? "Finish or cancel the current craft"
      : campReason(p, key);
  if (blocked) return note(w, p, blocked);
  p.craft = { id: key, elapsed: 0, paused: "", resumeAt: w.t };
  holdComponent(p, true);
}
export function finishCampCraft(w: World, p: Player, key: CampCraft) {
  const recipe = campRecipes[key];
  if (!spend(p, recipe.cost)) return;
  if(key==="food")labelFood(p,w.t,"pack","roast",recipe.amount);
  addStack(p, key, recipe.amount);
  p.craft = null;
  note(
    w,
    p,
    key === "food"
      ? "Roasted meat · +2 food"
      : "Hunting knife ready · " + recipe.amount + " durability",
  );
}
