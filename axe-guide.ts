import type { Tool } from "./equipment.ts";
import { toolNames } from "./axe-model.ts";
import { available, materialName, type Material } from "./inventory.ts";
import { nextExit } from "./geography.ts";
import { flintDirection, looseDirection, questTargets } from "./journal.ts";
import type { RecipeTarget } from "./craft-guide.ts";
import type { Goal } from "./field-book.ts";
import type { Player, World } from "./world.ts";

const sources = {
  stone: "head",
  treeResin: "head",
  wood: "handle",
  flintStone: "head",
  fiber: "cord",
  driedSinew: "cord",
  binding: "cord",
} as const;
type Source = keyof typeof sources;
export type AxeSlot = (typeof sources)[Source];

// This is a temporary tracker, never part of the campaign or a quest award.
export function axeGuide(
  key: string,
  count?: number,
  tool: Tool = "axe",
): RecipeTarget | undefined {
  if (!Object.hasOwn(sources, key)) return;
  const source = key as Source;
  const n =
    count && Number.isSafeInteger(count) && count > 0
      ? Math.min(count, source === "fiber" || source === "stone" ? 198 : 99)
      : source === "fiber"
        ? 2
        : 1;
  return {
    name:
      toolNames[tool] +
      " · " +
      (source === "wood" ? "Handle" : materialName(source)),
    action: "findPart:" + source,
    assemblyTool: tool,
    axeSlot: sources[source],
    cost: { [source]: n },
  };
}

export function axeGuideGoal(p: Player, target: RecipeTarget, w?: World): Goal {
  const key = Object.keys(target.cost)[0] as Source;
  const total = target.cost[key]!;
  const current = Math.min(total, available(p, key));
  const result = (
    tip: string,
    hint?: Goal["hint"],
    gather: Material[] = [],
  ): Goal => ({
    title: target.name,
    detail: tip,
    tip,
    picture: key === "stone" ? "pebble" : key === "wood" ? "branch" : key,
    action: "guideRecipe",
    steps: [{ label: key, current, total }],
    hint,
    tool: target.assemblyTool ?? "axe",
    gather,
    reward: undefined,
    plan: undefined,
  });
  if (current === total)
    return result("Ready · Open Character to return to assembly.", "inventory");
  const home = () =>
    result(
      "Return home for supplies.",
      nextExit(p.zone, "town",w) as Goal["hint"],
    );
  if (p.zone.includes("/")) return home();

  if (key === "treeResin") {
    if (p.equipped.axe!=="axe" || !p.toolCondition.axe?.hp)
      return result("Equip a working axe to gather tree resin.", "inventory");
    if (w && !questTargets(w,p,[key],true).size) {
      if(p.zone!==p.name)return home();
      return result("No resin here. Look for pines in the Maplewilds or return after seven days.", "Outskirts");
    }
    return result("Inspect the amber beads on a standing pine. Loosen them with your axe, then gather them onto a leaf.", undefined, [key]);
  }
  if (key === "flintStone" && w) {
    const find = flintDirection(w, p);
    return result(find.tip, find.hint, find.gather);
  }
  if (key === "fiber" && w && !questTargets(w, p, [key], true).size) {
    const find = looseDirection(w, p, "fiber");
    return result(find.tip, find.hint, find.gather);
  }
  if (key === "driedSinew") {
    const rack = p.buildings.find((b) => b.kind === "rack" && b.batch?.sinew);
    if (rack?.batch || p.rawSinew || p.storage.rawSinew) {
      if (p.zone !== p.name) return home();
      if (rack?.batch)
        return result(
          rack.batch.ready <= (w?.t ?? 0)
            ? "Collect dried sinew at the rack."
            : "Sinew is drying on the rack.",
          "rack",
        );
      if (!p.rawSinew)
        return result("Move raw sinew from storage into your pack.");
      if (!p.buildings.some((b) => b.kind === "rack"))
        return result("Build a tanning rack to dry the sinew.");
      return result("Open the rack and dry your raw sinew.", "rack");
    }
    const drop =
      w && questTargets(w, p, ["rawSinew"], true).keys().next().value;
    if (drop)
      return result(
        drop.kind === "hide"
          ? "Harvest the boar for sinew."
          : "Pick up raw sinew.",
        undefined,
        ["rawSinew"],
      );
    if (p.zone !== p.name && p.zone !== "Outskirts") return home();
    if (
      p.zone === p.name &&
      w &&
      !w.boars.some((b) => b.zone === p.zone && b.hp > 0)
    )
      return result(
        "Follow the east trail to hunt in the Maplewilds.",
        "Outskirts",
      );
    return result("Hunt a boar, then harvest it for sinew.", "hunt");
  }
  if (key === "binding") {
    if (p.zone !== p.name) return home();
    if (!("patrol" in p.questHistory))
      return result("Finish Reed’s patrol to learn woven bindings.");
    if (!p.buildings.some((b) => b.kind === "bench"))
      return result("Build a Carpenter’s Bench to weave bindings.");
    if (
      p.buildings.some(
        (b) =>
          b.kind === "bench" && b.finished?.some((s) => s?.id === "binding"),
      )
    )
      return result("Collect the binding at the bench.", "bench");
    if (available(p, "fiber") < 2)
      return result("Gather two fibers for the bench.", undefined, ["fiber"]);
    return result("Weave a binding at the Carpenter’s Bench.", "bench");
  }
  if (w && !questTargets(w, p, [key], true).size) {
    if (p.zone !== p.name) return home();
    return result(
      "No patches left nearby. Check the market for emergency supplies.",
    );
  }
  return result(
    {
      stone: "Pick up loose pebbles or mine stone.",
      wood: "Pick up a fallen branch for the handle.",
      fiber: "Pull long grass for plant fiber.",
      flintStone: "Look for flint on the river gravel.",
    }[key],
    undefined,
    [key],
  );
}
