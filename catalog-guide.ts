import {
  type Entry,
  inspectRecipe,
  acquisition,
  labels,
  makeBook,
  stock,
} from "./recipe-book";
import { isMaterial } from "./inventory";
import { isTool } from "./equipment";
import { type Cord } from "./axe-model";
import type { Goal } from "./field-book";
import { nextExit } from "./geography";
import type { Player, World, Kind } from "./world";
import { needsCraftHammer, industryRecipes } from "./industry";
import { toolError } from "./tools";

let shared: ReturnType<typeof makeBook> | undefined;
export const recipeBook = () => (shared ??= makeBook());

export function nextCraft(p: Player, target: Entry, cord?: Cord) {
  const book = recipeBook();
  let step = target;
  const seen = new Set<Entry>();
  while (!seen.has(step)) {
    seen.add(step);
    const s = inspectRecipe(p, step, step === target ? cord : undefined);
    if (s.status === "pickup" || s.status === "locked")
      return { step, tip: s.reason };
    if (step.site && !s.site) {
      const build = book.byId.get("plan-" + step.site)!;
      return {
        step: build,
        tip:
          "Build " +
          build.name +
          " for " +
          step.name +
          ". " +
          inspectRecipe(p, build).reason,
      };
    }
    if (s.status === "station") return { step, tip: s.reason };
    const m = s.missing[0];
    if (!m) {
      const tool =
        step.family === "station" &&
        needsCraftHammer(industryRecipes[step.key]) &&
        toolError(p, "hammer");
      return {
        step,
        tip: tool
          ? "Bring a working hammer to " + step.station + "."
          : s.status === "ready"
            ? "Make " + step.name + " · " + step.station + "."
            : s.reason,
      };
    }
    const candidates = book.makes.get(m) ?? [];
    const child =
      candidates.find((r) => inspectRecipe(p, r).status === "pickup") ??
      candidates.find((r) => inspectRecipe(p, r).status === "ready") ??
      candidates[0];
    if (child && !acquisition[m]) {
      step = child;
      continue;
    }
    const n = s.inputs[m] - stock(p, step, m, s.site);
    return {
      step,
      material: m,
      tip: "Need " + n + " " + labels[m].toLowerCase() + ". " + acquisition[m],
    };
  }
  return { step, tip: "Inspect the recipe requirements." };
}

export function catalogGoal(
  p: Player,
  w: World,
  target: Entry,
  cord?: Cord,
): Goal {
  const { step, tip, material } = nextCraft(p, target, cord);
  const plan = step.family === "plan" ? (step.key as Kind) : undefined;
  const gather = material && isMaterial(material) ? [material] : [];
  const returning = p.zone !== p.name && (!!step.site || !!plan) && !material;
  const hint = returning
    ? nextExit(p.zone, "town", w)
    : material
      ? undefined
      : step.site;
  return {
    title: target.name,
    detail: tip,
    tip: returning ? "Follow the marked trail home. " + tip : tip,
    picture: "fieldbook",
    action: "guideRecipe",
    steps: [],
    plan: returning ? undefined : plan,
    hint: hint as Goal["hint"],
    gather,
    tool: undefined,
    reward: undefined,
  };
}
