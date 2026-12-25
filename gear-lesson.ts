import { atStation, awaitingPickup } from "./craft-site.ts";
import { industryStatus } from "./industry.ts";
import { smithRecipes,workingEnds } from "./smith-patterns.ts";
import { available, type Material } from "./inventory.ts";
import { dist, type Player, type Site } from "./world.ts";
import { worksName } from "./works.ts";
import type { QuestId } from "./quest-rewards.ts";
import type { QuestHint } from "./journal.ts";

export const lessonTier = (id?: QuestId) =>
  id === "firstGear"
    ? 1
    : id === "copperGear"
      ? 2
      : id === "bronzeGear"
        ? 3
        : 0;

export function qualifies(key: string, tier: number) {
  const recipe = smithRecipes[key];
  return !!recipe && (tier === 1 || recipe.level === tier);
}

export function waitingGear(b: Site) {
  return b.lessonGear
    ? b.finished?.find((s) => s?.gear?.uid === b.lessonGear)?.gear
    : undefined;
}

export function lessonShop(p: Player, shops: Site[], tier: number) {
  const priority = (b: Site) => {
    if (b.industry?.queue.some((o) => qualifies(o.key, tier))) return 3;
    if (b.uid && p.activeWorkshop === b.uid && atStation(p, b)) return 2;
    return b.level >= tier ? 1 : 0;
  };
  return shops.sort(
    (a, b) =>
      priority(b) - priority(a) || b.level - a.level || dist(p, a) - dist(p, b),
  )[0];
}

type Advice = { tip: string; hint?: QuestHint; gather?: Material[] };
function ingredient(p: Player, k: Material, short: number): Advice {
  if (k === "treeResin") return {gather:[k],tip:"Inspect the amber patch on a standing pine for raw resin."};
  const head=workingEnds[k];
  if(head) {
    if(awaitingPickup(p,k))return {hint:"haft",tip:"Collect the "+head.name+" from the tray."};
    return {hint:"haft",tip:"Make "+head.name+" under Heads and weights. Move it ahead of the assembly order, then collect it."};
  }
  if (awaitingPickup(p, k))
    return {
      gather: [k],
      hint: k === "bronze" || k === "copper" ? "furnace" : "bench",
      tip: "Collect the " + k + " from the finished tray.",
    };
  switch (k) {
    case "binding":
      if (p.craft?.id === "binding")
        return {
          hint: "bench",
          gather: ["binding"],
          tip: "Finish twisting the binding, then collect it from the bench.",
        };
      return available(p, "fiber") < 2
        ? {
            tip: "Gather 2 fiber from grass to make a binding at the Carpenter’s Bench.",
            gather: ["fiber"],
          }
        : {
            hint: "bench",
            gather: ["binding"],
            tip: "Twist 2 fiber into a binding at the Carpenter’s Bench, then collect it.",
          };
    case "plantCord": return {hint:"inventory",tip:"Twist two plant fibers into cord in Character → Craft."};
    case "spearhead":
      return {
        hint: "bench",
        gather: ["spearhead"],
        tip: "Make a stone spearhead with 2 stone and 1 wood at the Carpenter’s Bench.",
      };
    case "plank":
      return {
        hint: "bench",
        gather: ["plank"],
        tip: "Turn 4 wood into planks at the Carpenter’s Bench, then collect them.",
      };
    case "leather":
      return {
        hint: "rack",
        tip: "Tan hides at the tanning rack and collect " + short + " leather.",
      };
    case "hide":
      return {
        hint: "hunt",
        gather: ["hide"],
        tip: "Hunt boars in the Maplewilds and collect hides.",
      };
    case "bronze":
    case "copper":
      return {
        hint: "furnace",
        tip: "Make and collect " + short + " more " + k + " at the furnace.",
      };
    default:
      return { gather: [k], tip: "Gather " + short + " more " + k + "." };
  }
}

export function gearLesson(p: Player, b: Site, tier: number) {
  const kind = b.kind as "haft" | "leatherworks";
  const title = worksName(b);
  const st = b.industry;
  const order = st?.queue.find((o) => qualifies(o.key, tier));
  const material =
    tier === 3
      ? "Bronze"
      : tier === 2
        ? "Copper"
        : kind === "haft"
          ? "stone"
          : "Wildwood";
  const advice = (step: string | Advice) => ({
    hint: typeof step === "string" ? kind : step.hint,
    gather: typeof step === "string" ? [] : (step.gather ?? []),
    tip: typeof step === "string" ? step : step.tip,
    order,
  });
  if (b.level < tier) {
    const need = b.level === 1 ? "1 copper" : "3 bronze";
    return advice(
      "Use the upgrade arrow at " +
        title +
        " to reach Tier " +
        (b.level + 1) +
        " with " +
        need +
        ".",
    );
  }
  if (order && st) {
    const recipe = smithRecipes[order.key];
    if (st.paused) return advice("Resume the paused queue at " + title + ".");
    if (st.queue[0] !== order)
      return advice("Finish the earlier orders before " + recipe.name + ".");
    const status = industryStatus(p, b);
    if (status === "Working")
      return advice(
        "Stay idle, then collect " +
          recipe.name +
          " from Finished items.",
      );
    if (status === "Assigned to crafting")
      return advice(
        "Your crafter will deliver " + recipe.name + " to town storage.",
      );
    if (status === "Assigned to Flint")
      return advice("Flint will deliver " + recipe.name + " to town storage.");
    if (status === "Resume work")
      return advice(
        "Select Work at " + title + " to resume " + recipe.name + ".",
      );
    if (status === "Return to this station")
      return advice(
        "Return to " +
          title +
          " and stay idle to finish " +
          recipe.name +
          ".",
      );
    if (!order.delegate && status.startsWith("Need ")) {
      for (const [key, n] of Object.entries(recipe.cost)) {
        const k = key as Material;
        if (available(p, k) < n) {
          const next = ingredient(p, k, n - available(p, k));
          return advice(next);
        }
      }
    }
    if (
      recipe.heat &&
      !st.heat &&
      !order.delegate &&
      status === "Add fuel or enable automatic fueling"
    )
      return advice(
        "Select wood or charcoal and press Light to heat the workshop.",
      );
    return advice(recipe.name + " · " + status + ".");
  }
  const options = Object.entries(smithRecipes).filter(
    ([, r]) => r.kind === kind && r.level === tier,
  );
  const missing = options.map(([, r]) =>
    Object.entries(r.cost).flatMap(([key, n]) => {
      const k = key as Material,
        short = n - available(p, k);
      return short > 0 ? [{ k, short }] : [];
    }),
  );
  const ready = missing.some((m) => !m.length);
  if (!ready) {
    // Only direct the player to a required ingredient. Wildwood gloves can
    // be stitched with hide and fiber alone, unlike most other patterns.
    for (const { k } of missing[0]) {
      const short = Math.min(
        ...missing.map((m) => m.find((item) => item.k === k)?.short ?? 0),
      );
      if (short) return advice(ingredient(p, k, short));
    }
    const gather = Array.from(
      new Set(
        missing
          .flat()
          .map((m) => m.k)
          .filter((k) => ["fiber", "wood", "stone", "hide"].includes(k)),
      ),
    );
    return advice({
      tip:
        "Choose any highlighted recipe at " +
        title +
        ". Use the compass to find its missing ingredients.",
      hint: kind,
      gather,
    });
  }
  return advice(
    "At " +
      title +
      ", press Make on any highlighted " +
      material +
      " recipe. " +
      (tier > 1
        ? "Light the hearth and stay idle."
        : "Stay idle to finish."),
  );
}
