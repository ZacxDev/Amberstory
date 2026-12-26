import type { Cord } from "./axe-model";
import { recipeGoal, type RecipeTarget } from "./craft-guide";
import type { Goal } from "./field-book";
import { inspectRecipe, type Entry } from "./recipe-book";
import { pathGuide, recipeBook, resolvePath } from "./unlock-path";
import type { Player, World } from "./world";
export { recipeBook };

// The entry to open next on the way to another.
export function nextCraft(p: Player, target: Entry, cord?: Cord) {
  const { next } = resolvePath(p, target.id, cord);
  const step = next?.entry ?? target;
  return { step, tip: next && !next.entry ? next.label : inspectRecipe(p, step, step === target ? cord : undefined).reason };
}
export const catalogGoal = (p: Player, w: World, target: Entry, cord?: Cord): Goal =>
  pathGuide(w, p, target.id, cord).goal;

// The catalog entry behind a recipe tracked from a workshop or from Craft.
export function catalogId({ action, axeSlot, inspect, repair }: RecipeTarget) {
  if (axeSlot || inspect || repair) return;
  const [op, key] = action.split(":");
  const id = op === "industryQueue" || op === "craftPart" || op === "craftGear" ? "station-" + key
    : op === "craftTool" ? "hand-" + key
    : { craftBasket: "station-basket", craftArrows: "station-arrow", saw: "station-plank", replaceBow: "station-bow" }[op];
  return id && recipeBook().byId.has(id) ? id : undefined;
}
// Close to a recipe its own guide knows the finer steps. Anything further off,
// such as a missing workshop, a quest or a person, comes from the path.
export const further = /^(build|tier|furnish|quest|person|assign|pattern|bed|town|residents|home)-/;
export function guideGoal(p: Player, target: RecipeTarget, w?: World): Goal {
  const id = w && catalogId(target);
  if (!id || target.action === "craftArrows" || target.action.startsWith("craftTool:")) return recipeGoal(p, target, w);
  const guide = pathGuide(w, p, id);
  return guide.steps.some((s) => further.test(s.id)) ? guide.goal : recipeGoal(p, target, w);
}
