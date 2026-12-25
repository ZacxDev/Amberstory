// Historical sources, progression rules and material shortages for the Atlas.
import { claimDigest, ledger, problems } from "../claims-doc.ts";
import { claims, coverage, sources, type Claim } from "../claims.ts";
import { preset } from "../playtest.ts";
import {
  DeadEnd, mainProgression, thrifty, type Choice, type Delay,
} from "../progression-quantities.ts";
import { blockedRecipes, metalFaults, progressionRules, smeltingFaults } from "../progression-rules.ts";
import type { CampaignCheck } from "./campaign.ts";
import type { AtlasNode } from "./graph.ts";

export type ClaimRecord = Omit<Claim, "cites"> & {
  id: string;
  digest: string;
  period?: string;
  region?: string;
  cites: { title: string; url: string; read: string; archive?: string; quote: string }[];
  records: string[]; // Atlas IDs, those it labels first
  planned: string[]; // names that exist only in DESIGN.md
};
export type ClaimView = {
  claims: ClaimRecord[];
  // The first claim is a record's label. Later ones add context.
  byRecord: Record<string, string[]>;
};
const hand = (k: string) => "recipe:hand:" + k;
const recordIds: Record<string, (k: string, nodes: Map<string, AtlasNode>) => string[]> = {
  materials: (k) => ["material:" + k],
  industry: (k) => ["recipe:" + k],
  components: (k) => [hand(k)],
  assembly: (k, nodes) => [...nodes.keys()].filter((id) => id.startsWith(`recipe:assemble:${k}:`)),
  camp: (k) => ["recipe:" + (k === "food" ? "roastMeat" : k)],
  kit: (k) => ["kit:" + k],
  works: (k) => ["plan:" + k.split(" ")[0]],
  goods: (k) => ["good:" + k],
  projects: (k) => ["project:" + k],
};
const labelled = new Set(["material", "recipe", "kit", "good", "project"]);

export function claimView(list: AtlasNode[]): ClaimView {
  const nodes = new Map(list.map((n) => [n.id, n]));
  const byRecord: Record<string, string[]> = {}, planned: Record<string, string[]> = {};
  const add = (record: string, ids: readonly string[]) => {
    if (!nodes.has(record)) throw Error("No Atlas record for claimed " + record);
    byRecord[record] = [...new Set([...(byRecord[record] ?? []), ...ids])];
  };
  for (const [group, links] of Object.entries(coverage))
    for (const [key, ids] of Object.entries(links)) {
      if (group === "planned") {
        for (const id of ids) (planned[id] ??= []).push(key);
        continue;
      }
      const records = recordIds[group]?.(key, nodes) ?? [];
      if (!records.length) throw Error(`No Atlas record for ${group}.${key}`);
      for (const record of records) add(record, ids);
    }
  // Rack work has no registry of its own and shares its product's claims.
  for (const n of list)
    if (labelled.has(n.kind) && !byRecord[n.id]) {
      const product = byRecord["material:" + n.details.output];
      if (!product) throw Error("No historical claim for " + n.id);
      add(n.id, product);
    }
  const records = Object.entries(claims).map(([id, c]): ClaimRecord => {
    const users = Object.keys(byRecord).filter((r) => byRecord[r].includes(id)).sort();
    const first = (r: string) => Number(byRecord[r][0] !== id);
    return {
      ...c,
      id,
      digest: claimDigest(c),
      cites: c.kind === "historical"
        ? c.cites.map(({ source, quote }) => ({ ...sources[source], quote }))
        : [],
      records: users.sort((a, b) => first(a) - first(b)),
      planned: planned[id] ?? [],
    };
  });
  return { claims: records, byRecord };
}

export type Shortages = { id: string; title: string; delays: Delay[]; stopped?: string };
const routes: [string, string, Choice][] = [
  ["thrifty", "Spears", thrifty],
  ["hungriest", "Body armor", { first: "wildwoodBody", copper: "copperBody", bronze: "bronzeBody" }],
];

export function foundation(view: ClaimView) {
  const checks: CampaignCheck[] = [];
  const check = (id: string, title: string, faults: string[], holds: string) =>
    checks.push({
      id, title,
      status: faults.length ? "fail" : "pass",
      detail: faults.length ? faults.join(". ") + "." : holds,
    });
  check("gated-recipes", "Workshops and tools", blockedRecipes().map((id) => "No way to reach " + id),
    `All ${progressionRules().length} recipes, tools and building tiers can be reached from bare hands when stations, tiers and tools count as inputs. Quest gates count as granted and quantities are ignored.`);
  check("smelting-order", "Smelting order", smeltingFaults(),
    "Copper, tin and bronze need a furnace, bronze needs tin, and blue ore is only worked at a forge or furnace.");
  check("metal-balance", "Metal is never created", metalFaults(preset("build").world.players[0]),
    "Smelting, casting and salvage never return more metal than went in, at any rarity.");

  const shortages = routes.map(([id, title, choice]): Shortages & { steps: string[] } => {
    try {
      const { delays, rows } = mainProgression(choice);
      return { id, title, delays, steps: rows.map((r) => r.step) };
    } catch (error) {
      if (!(error instanceof DeadEnd)) throw error;
      return { id, title, delays: [], steps: [], stopped: error.message };
    }
  });
  const early = shortages.flatMap((r) =>
    r.delays.filter((d) => r.steps.indexOf(d.step) <= r.steps.indexOf("bronze gear"))
      .map((d) => `${r.title} · ${d.short} ${d.item} at ${d.step}`));
  const stopped = shortages.flatMap((r) => (r.stopped ? [r.title + " · " + r.stopped] : []));
  checks.push({
    id: "material-supply",
    title: "Enough materials for the main route",
    status: stopped.length ? "fail" : early.length ? "review" : "pass",
    detail: stopped.length
      ? "Dead end. " + stopped.join(". ")
      : early.length
        ? "Runs short before bronze gear. " + early.join(". ")
        : "Both gear routes reach the Ember blade, with nothing short up to the first bronze gear. Walking, combat and fatigue are ignored, so later shortages are the strictest case.",
  });

  const faults = problems(ledger());
  const open = view.claims.filter((c) => !c.reviewed).length;
  const weak = view.claims.filter((c) => c.check && !["supported", "single-source"].includes(c.check.verdict)).length;
  checks.push({
    id: "historical-sources",
    title: "Historical sources",
    status: faults.length ? "fail" : open ? "review" : "pass",
    detail: faults.length
      ? faults.join(". ")
      : `Every material and recipe has a cited claim or is labelled simplified or invented. ${open ? `${open} of ${view.claims.length} claims await review${weak ? `, and the evidence is disputed or missing for ${weak}` : ""}.` : "All claims are reviewed."}`,
  });
  return { checks, shortages: shortages.map(({ steps: _, ...r }) => r) };
}
