import { controlStudy } from "./control-study.ts";
import type { AtlasNode, AtlasEdge } from "./graph.ts";
import type { CampaignCheck, campaign as runCampaign } from "./campaign.ts";
import { recovery } from "./recovery.ts";
import type { preparedStudy, townStudy } from "./town-study.ts";

// Monotone closure considers every producer, including alternatives that
// break a cycle. This intentionally ignores quantities and timing.
type Recipe = { id: string; inputs: string[]; output?: string };
export function reachable(recipes: Recipe[], sources: string[]) {
  const supply = new Set(sources),
    reached = new Set<string>();
  let previous = -1;
  while (previous !== reached.size) {
    previous = reached.size;
    for (const r of recipes)
      if (!reached.has(r.id) && r.inputs.every((k) => supply.has(k))) {
        reached.add(r.id);
        if (r.output) supply.add(r.output);
      }
  }
  return reached;
}
export function dependencies(nodes: AtlasNode[], edges: AtlasEdge[]) {
  const recipes = nodes
    .filter((n) => n.kind === "recipe" || n.kind === "kit")
    .map((n) => ({
      id: n.id,
      inputs: Object.keys(n.details.cost as object),
      output:
        typeof n.details.output === "string" ? n.details.output : undefined,
    }));
  const sources = [
    ...new Set(
      edges
        .filter(
          (e) =>
            ["yields", "rewards"].includes(e.kind) &&
            e.to.startsWith("material:"),
        )
        .map((e) => e.to.slice(9)),
    ),
  ].sort();
  const all = reachable(recipes, sources);
  const blocked = recipes.filter((r) => !all.has(r.id)).map((r) => r.id);
  const exposure = sources
    .map((key) => {
      const available = reachable(
        recipes,
        sources.filter((x) => x !== key),
      );
      return {
        key,
        affected: [...all].filter((id) => !available.has(id)).sort(),
      };
    })
    .filter((r) => r.affected.length)
    .sort((a, b) => b.affected.length - a.affected.length);
  return { total: recipes.length, blocked, exposure };
}
export function health(
  graph: { nodes: AtlasNode[]; edges: AtlasEdge[] },
  campaign: ReturnType<typeof runCampaign>,
  {
    town,
    prepared,
    delegator,
  }: {
    town: ReturnType<typeof townStudy>;
    prepared: ReturnType<typeof preparedStudy>;
    delegator: CampaignCheck;
  },
) {
  const recoveryStudy = recovery();
  const supply = dependencies(graph.nodes, graph.edges);
  const systems = graph.nodes
    .filter((n) => n.kind === "system" && n.depth?.progression === 0)
    .map((n) => n.label);
  const checks: CampaignCheck[] = [
    ...campaign.checks,
    ...recoveryStudy.checks,
    ...town.checks,
    ...prepared.checks,
    {
      id: "first-winter",
      title: "First winter and the spring harvest",
      status:
        !prepared.winter.shortage &&
        !prepared.winter.lost &&
        prepared.winter.daily.every((d) => !d.fallen && d.able > 0) &&
        town.winter.shortage > 0 &&
        town.winter.daily.at(-1)!.food > 0 &&
        !town.winter.daily.at(-1)!.hungry &&
        town.winter.daily.at(-1)!.able > 0 &&
        !town.winter.lost &&
        !town.winter.events.length &&
        !prepared.winter.events.length &&
        town.winter.daily.every((d) => !d.fallen)
          ? "pass"
          : "fail",
      detail: `Two equally defended towns, each with a cellar and the same wood. Starting with ${prepared.winter.start} dried portions, the stocked town ends winter with ${prepared.winter.daily[6].food}. Starting with ${town.winter.start}, the other spends ${(town.winter.shortage / 1500).toFixed(1)} hours hungry and holds ${town.winter.daily.at(-1)!.food} portions after the first spring day. Both towns use stored wood and five carried fiber to repair broken spears at the spring dawn. Compare both in Playtest timeline → First winter.`,
    },
    delegator,
    ...controlStudy(),
    {
      id: "supply-chain",
      title: "Recipe inputs",
      status: supply.blocked.length ? "review" : "pass",
      detail: supply.blocked.length
        ? "No mapped route to " + supply.blocked.join(", ")
        : "All " +
          supply.total +
          " recipes and kits can be reached from mapped yields and rewards when every producer is considered. This assumes unlimited quantities, available stations and unlocked rewards.",
    },
    {
      id: "quest-depth",
      title: "Systems without a linked milestone",
      status: systems.length ? "review" : "pass",
      detail: systems.length
        ? systems.join(", ") +
          ". Review whether these systems need onboarding or better quest links. Optional systems can stand alone."
        : "Every system has at least one linked milestone.",
    },
  ];
  return {
    checks,
    seed: campaign.seed,
    next: campaign.next,
    town: town.town,
    preparedTown: prepared.town,
    winter: { stocked: prepared.winter, lean: town.winter },
    freshTown: campaign.town,
    supply,
    milestones: [...campaign.milestones, ...recoveryStudy.milestones],
  };
}
