import type { Player } from "./world.ts";
import { jobGates, kitGates, knowledge, met, rescueNeed } from "./unlock-rules.ts";

export const rescueUnlocked = (p: Player) => met(p, rescueNeed);
export const jobUnlocked = (p: Player, key: string) =>
  p.bot || p.tutorial.legacy || key==="farm"&&p.fields?.established || (Object.hasOwn(jobGates, key) && met(p, jobGates[key].need));
export const kitUnlocked = (p: Player, id: string) =>
  p.bot || p.tutorial.legacy || (Object.hasOwn(kitGates, id) && met(p, kitGates[id].need));
export const knowsRecipe = (p: Player, id: string) => met(p, knowledge(id).need);
// The next thing to learn about, in the order the story introduces them, and
// the goal that leads there.
type Lesson = { id: string; say: string };
export function nextJob(p: Player): Lesson | undefined {
  const k = ["wood", "guard", "fiber", "archer", "fletcher", "farm"].find((k) => !jobUnlocked(p, k));
  return k ? { id: "job-" + k, say: jobGates[k].say } : undefined;
}
export function nextRecipe(p: Player): Lesson | undefined {
  const recipe = (k: string) => !knowsRecipe(p, k) && { id: "station-" + k, say: knowledge(k).say };
  const kit = (k: string) => !kitUnlocked(p, k) && { id: "kit-" + k, say: kitGates[k].say };
  return recipe("basket") || kit("basket") || kit("sickle") || recipe("arrow") || kit("bow") || kit("ironSpear") || undefined;
}
export const nextJobHint = (p: Player) => nextJob(p)?.say ?? "";
export const recipeHint = (p: Player) => nextRecipe(p)?.say ?? "";
