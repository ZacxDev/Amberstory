import type { AtlasNode, Finding } from "./graph.ts";

type Cost = Record<string, number>;
type Recipe = { id: string; batches: number };
export type Plan = {
  steps: Recipe[];
  materials: Cost;
  surplus: Cost;
  ticks: number;
  alternatives: Record<string, string[]>;
};

// Expand a single finished batch in postorder. Reuse surplus from the
// preceding branch, so shared ingredients don't round up twice.
export function production(nodes: AtlasNode[], findings: Finding[]) {
  const recipes = nodes.filter((n) => n.kind === "recipe" || n.kind === "kit");
  const producers = new Map<string, AtlasNode[]>();
  for (const n of recipes) {
    const key = n.details.output;
    if (typeof key !== "string") continue;
    const list = producers.get(key) ?? [];
    list.push(n);
    producers.set(key, list);
  }
  for (const list of producers.values())
    list.sort(
      (a, b) =>
        Number(b.id.startsWith("recipe:hand:")) -
          Number(a.id.startsWith("recipe:hand:")) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    );
  for (const root of recipes) {
    const plan: Plan = {
      steps: [],
      materials: {},
      surplus: {},
      ticks: 0,
      alternatives: {},
    };
    const path = new Set<string>();
    function visit(n: AtlasNode, batches: number) {
      if (path.has(n.id))
        throw Error("Production cycle: " + [...path, n.id].join(" → "));
      path.add(n.id);
      for (const [key, quantity] of Object.entries(n.details.cost as Cost).sort(
        ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0),
      )) {
        const demand = batches * quantity - (plan.surplus[key] ?? 0);
        delete plan.surplus[key];
        if (demand <= 0) {
          if (demand < 0) plan.surplus[key] = -demand;
          continue;
        }
        const options = producers.get(key);
        if (!options) {
          plan.materials[key] = (plan.materials[key] ?? 0) + demand;
          continue;
        }
        if (options.length > 1)
          plan.alternatives[key] = options.map((r) => r.id);
        const producer = options[0],
          yieldCount = Number(producer.details.amount ?? 1);
        if (!(yieldCount > 0)) throw Error("Missing yield: " + producer.id);
        const runs = Math.ceil(demand / yieldCount);
        visit(producer, runs);
        if (runs * yieldCount > demand)
          plan.surplus[key] = runs * yieldCount - demand;
      }
      path.delete(n.id);
      plan.steps.push({ id: n.id, batches });
      plan.ticks += Number(n.details.ticks) * batches;
    }
    try {
      visit(root, 1);
      root.details.production = plan;
    } catch (error) {
      findings.push({ node: root.id, level: "error", message: String(error) });
    }
  }
}
