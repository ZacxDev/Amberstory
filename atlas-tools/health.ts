import { controlStudy } from "./control-study.ts";
import { handoff } from "./delegator.ts";
import { beforeBronze } from "./campaign.ts";
import { preset } from "../playtest.ts";
import type { AtlasNode, AtlasEdge } from "./graph.ts";
import type { CampaignCheck, campaign as runCampaign } from "./campaign.ts";
import { recovery } from "./recovery.ts";
import type { townStudy } from "./town-study.ts";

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
function delegator(): CampaignCheck {
  const w = preset("fresh").world;
  try {
    beforeBronze(w, new Set(), {
      tour: false,
      diplomacy: "neutral",
      challenge: false,
    });
    return handoff(w);
  } catch (error) {
    return {
      id: "delegator",
      title: "Delegator",
      status: "review",
      detail: "Builder route stalled · " + String(error),
    };
  }
}
export function health(
  graph: { nodes: AtlasNode[]; edges: AtlasEdge[] },
  campaign: ReturnType<typeof runCampaign>,
  town: ReturnType<typeof townStudy>,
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
    delegator(),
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
    freshTown: campaign.town,
    supply,
    milestones: [...campaign.milestones, ...recoveryStudy.milestones],
  };
}
