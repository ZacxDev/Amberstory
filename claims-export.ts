// Writes the ledger as one self-contained JSON file for readers outside the game.
// usage: npm run claims:export -- FILE
import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { claimDigest, ledger, linkText, problems } from "./claims-doc.ts";
import { claims, coverage, sources } from "./claims.ts";

export function exportClaims() {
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
  const out = exportClaims();
  writeFileSync(file, `${JSON.stringify(out, null, 1)}\n`);
  console.log(`Wrote ${out.claims.length} claims to ${file}`);
}
