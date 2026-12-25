import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { kitRecipes } from "./armory.ts";
import { componentRecipes, toolHeads } from "./axe-model.ts";
import { campRecipes } from "./camp-cooking.ts";
import { claims, coverage, sources, verdicts, type Claim, type SourceId, type Verdict } from "./claims.ts";
import { goods, projects } from "./field-data.ts";
import { industryRecipes } from "./industry.ts";
import { materials } from "./inventory.ts";
import { works } from "./works.ts";

const root = new URL("./", import.meta.url);

// Keys come from the running game, so a new recipe appears here by itself.
export function registries(): Record<string, string[]> {
  const design = readFileSync(new URL("DESIGN.md", root), "utf8");
  return {
    materials: [...materials],
    industry: Object.keys(industryRecipes),
    components: Object.keys(componentRecipes),
    assembly: Object.keys(toolHeads),
    camp: Object.keys(campRecipes),
    kit: Object.keys(kitRecipes),
    works: Object.entries(works).flatMap(([kind, tiers]) =>
      tiers.map((_, i) => `${kind} ${i + 1}`),
    ),
    goods: Object.keys(goods),
    projects: Object.keys(projects),
    // Design-only names. One that leaves DESIGN.md must leave the ledger too.
    planned: ["Embersteel", "moonsteel"].filter((k) => design.includes(k)),
  };
}

// Identifies the text a reviewer read, sources included, without their verdict.
export function claimDigest(claim: Claim) {
  const { reviewed: _, note: __, ...text } = claim;
  const cited = claim.kind === "historical" ? claim.cites.map((c) => sources[c.source]) : [];
  return createHash("sha256").update(JSON.stringify([text, cited])).digest("hex").slice(0, 16);
}

export type Ledger = {
  claims: Record<string, Claim>;
  coverage: Record<string, Record<string, readonly string[]>>;
  sources: Record<string, { title: string; url: string; archive?: string }>;
  registries: Record<string, string[]>;
};
export const ledger = (): Ledger => ({
  claims,
  coverage,
  sources,
  registries: registries(),
});

// Every problem is one readable line. An empty list means the ledger is sound.
export function problems(l: Ledger) {
  const out: string[] = [];
  const used = new Set<string>(), cited = new Set<string>();
  for (const group of new Set([...Object.keys(l.registries), ...Object.keys(l.coverage)])) {
    const live = l.registries[group] ?? [], links = l.coverage[group] ?? {};
    for (const key of live)
      if (!Object.hasOwn(links, key) || !links[key].length)
        out.push(`${group}.${key} has no claim`);
    for (const [key, ids] of Object.entries(links)) {
      if (!live.includes(key)) out.push(`${group}.${key} is not in the game`);
      for (const id of ids) {
        used.add(id);
        if (!Object.hasOwn(l.claims, id))
          out.push(`${group}.${key} uses unknown claim ${id}`);
      }
    }
  }
  for (const [id, claim] of Object.entries(l.claims)) {
    if (!used.has(id)) out.push(`${id} is not used by any key`);
    if (!claim.statement.trim() || !claim.departs.trim())
      out.push(`${id} is missing its statement or its note on the game`);
    if (claim.check && !claim.check.summary.trim())
      out.push(`${id} has an evidence verdict without a reason`);
    if (claim.check?.verdict === "supported" && claim.kind === "historical" && claim.cites.length < 2)
      out.push(`${id} is called supported on one source, use single-source`);
    if (claim.reviewed && claim.note !== undefined)
      out.push(`${id} is reviewed but still asks for a change`);
    if (claim.kind !== "historical") {
      for (const field of ["cites", "period", "region"])
        if (Object.hasOwn(claim, field))
          out.push(`${id} is ${claim.kind} but is presented as historical by its ${field}`);
      continue;
    }
    if (!claim.cites?.length) out.push(`${id} is historical but has no source`);
    for (const { source, quote } of claim.cites ?? []) {
      cited.add(source);
      if (!/^https:\/\/[^\s/]+\.[^\s/]+\//.test(l.sources[source]?.url ?? ""))
        out.push(`${id} is historical but source ${source} has no URL`);
      if (!l.sources[source]?.title) out.push(`${id} cites untitled source ${source}`);
      if (!quote.trim()) out.push(`${id} cites ${source} without an excerpt`);
    }
  }
  for (const [id, s] of Object.entries(l.sources)) {
    if (!cited.has(id)) out.push(`source ${id} is not cited`);
    if (s.archive !== undefined && !s.archive.startsWith("https://web.archive.org/web/"))
      out.push(`source ${id} has an unexpected archive link`);
  }
  return out;
}

export const verdictText: Record<Verdict, string> = {
  unsupported: "Not supported",
  disputed: "Disputed",
  "single-source": "One source",
  supported: "Supported",
};
const levels = ["low", "medium", "high"] as const;
const kinds = ["historical", "abstraction", "fiction"] as const;
const intro = {
  low: "Nothing read supports these well. Start here.",
  medium: "Supported, but by an analogy, an older text, an abstract or a single page.",
  high: "Directly supported, or plainly invented.",
};

export function render() {
  const all = Object.entries(claims);
  const count = (f: (c: Claim) => boolean) => all.filter(([, c]) => f(c)).length;
  const out = [
    "# Historical sources",
    "",
    "Generated from [claims.ts](claims.ts). Do not edit this file. Run `node --import tsx claims-doc.ts` after changing a claim.",
    "",
    "Each material and recipe points to a claim about the real world, or is marked as a simplification or an invention. Claims are ordered from least to most certain. To review them, open **Sources** in the Atlas, choose **Review claims**, download your marks and run `npm run claims:review -- FILE`.",
    "",
    `**${count((c) => !c.reviewed)} of ${all.length} claims still need your review.**`,
    "",
    "| Kind | Low | Medium | High |",
    "| --- | --- | --- | --- |",
    ...kinds.map((k) => `| ${k} | ${levels.map((v) =>
      count((c) => c.kind === k && c.confidence === v)).join(" | ")} |`),
  ];
  for (const level of levels) {
    out.push("", `## ${level[0].toUpperCase() + level.slice(1)} confidence`, "", intro[level]);
    const doubt = (c: Claim) => (c.check ? verdicts.indexOf(c.check.verdict) : verdicts.length);
    for (const [id, c] of [...all].sort(([, a], [, b]) => doubt(a) - doubt(b))) {
      if (c.confidence !== level) continue;
      const keys = Object.entries(coverage).flatMap(([group, links]) => {
        const hit = Object.keys(links).filter((k) => links[k].includes(id));
        return hit.length ? [`${group}: ${hit.join(", ")}`] : [];
      });
      out.push("", `### ${id}`, "", `**${c.kind}**${c.reviewed ? " · reviewed" : ""} · ${c.statement}`, "");
      if (c.kind === "historical") {
        const when = [c.period, c.region].filter(Boolean).join(" · ");
        if (when) out.push(`- When and where: ${when}`);
        for (const { source, quote } of c.cites) {
          const s: Ledger["sources"][string] & { read: string } = sources[source as SourceId];
          const copy = s.archive ? `, [archived copy](${s.archive})` : "";
          out.push(`- Source: [${s.title}](${s.url})${copy} (${s.read} read). “${quote}”`);
        }
      }
      if (c.check) out.push(`- Evidence check: **${verdictText[c.check.verdict]}.** ${c.check.summary}`);
      out.push(`- In the game: ${c.departs}`);
      if (c.note) out.push(`- **Needs changes:** ${c.note}`);
      if (c.options) out.push(`- Options: ${c.options.map((o, i) => `(${i + 1}) ${o}`).join(" ")}`);
      out.push(`- Used by: ${keys.join("; ")}`);
    }
  }
  return out.join("\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  writeFileSync(new URL("SOURCES.md", root), render());
