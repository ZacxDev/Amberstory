// Writes the ledger as one self-contained JSON file for readers outside the game.
// usage: npm run claims:export -- FILE
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { claimDigest, ledger, linkText, problems } from "./claims-doc.ts";
import { claims, coverage, sources } from "./claims.ts";
import type { Journey } from "./atlas-tools/journey.ts";

// Where in the game a player first meets a claim, in play order from 1.
export type Met = { order: number; stop: string; chapter: string; quests: string[] };
export function metIn(journey: Journey, title: (quest: string) => string) {
  return Object.fromEntries(journey.stops.flatMap((s, i) =>
    s.claims.map((id): [string, Met] => [id,
      // The last stop gathers every remaining quest, too many to name.
      { order: i + 1, stop: s.title, chapter: s.chapter, quests: s.id === "later" ? [] : s.quests.map(title) }])));
}

export function exportClaims(met: Record<string, Met> = {}) {
  const usedBy = new Map<string, string[]>();
  for (const [group, links] of Object.entries(coverage))
    for (const [key, ids] of Object.entries(links))
      for (const id of ids) usedBy.set(id, [...(usedBy.get(id) ?? []), `${group}.${key}`]);
  return {
    schema: 1,
    claims: Object.entries(claims).map(([id, c]) => ({
      id,
      // Changes with the claim's text or sources, so a copy can be compared.
      digest: claimDigest(c),
      kind: c.kind,
      statement: c.statement,
      period: c.kind === "historical" ? c.period : undefined,
      region: c.kind === "historical" ? c.region : undefined,
      verdict: c.check?.verdict,
      verdictReason: c.check?.summary,
      reviewed: c.reviewed,
      note: c.note,
      departs: c.departs,
      met: met[id],
      usedBy: usedBy.get(id) ?? [],
      // Steps inside recipes: what is needed → what it makes.
      steps: linkText(id),
      sources: c.kind === "historical" ? group(c.cites) : [],
    })),
  };
}

type Cites = Extract<(typeof claims)[string], { kind: "historical" }>["cites"];
function group(cites: Cites) {
  const quotes = new Map<Cites[number]["source"], string[]>();
  for (const { source, quote } of cites) quotes.set(source, [...(quotes.get(source) ?? []), quote]);
  return [...quotes].map(([id, q]) => {
    const s: { title: string; url: string; archive?: string } = sources[id];
    return { title: s.title, url: s.url, archive: s.archive, quotes: q };
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const file = process.argv[2];
  const bad = problems(ledger());
  if (!file || bad.length) {
    console.error(file ? bad.join("\n") : "usage: npm run claims:export -- FILE");
    process.exit(1);
  }
  const { extract } = await import("./atlas-tools/graph.ts");
  const { claimView } = await import("./atlas-tools/foundation.ts");
  const { journey } = await import("./atlas-tools/journey.ts");
  const { nodes, edges } = await extract();
  const view = claimView(nodes);
  const title = new Map(nodes.map((n) => [n.id, n.label]));
  const out = exportClaims(metIn(journey(nodes, edges, view.claims, view.byRecord), (q) => title.get(q)!));
  writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`Wrote ${out.claims.length} claims to ${file}`);
}
