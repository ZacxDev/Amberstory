import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { kitRecipes } from "./armory.ts";
import { componentRecipes, toolHeads } from "./axe-model.ts";
import { campRecipes } from "./camp-cooking.ts";
import { speciesNames } from "./carcass.ts";
import { contentTables, recipeLinks, type LinkEntry, type TableEntry } from "./claims-coverage.ts";
import { gameTables } from "./claims-scan.ts";
import { claims, coverage, sourceIds, sources, verdicts, type Claim, type SourceId, type Verdict } from "./claims.ts";
import { catalog } from "./equipment.ts";
import { animals, beasts, goods, projects } from "./field-data.ts";
import { gems } from "./gear.ts";
import { industryRecipes } from "./industry.ts";
import { materials } from "./inventory.ts";
import { lampPlans } from "./lighting.ts";
import { surfaces } from "./paths.ts";
import { progressionRules } from "./progression-rules.ts";
import { publicKinds } from "./public-works.ts";
import { resources } from "./resource-calendar.ts";
import { furnishings } from "./rooms.ts";
import { works } from "./works.ts";
import { plans } from "./world.ts";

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
    plans: Object.keys(plans),
    items: Object.keys(catalog),
    furnishings: Object.entries(furnishings).flatMap(([site, list]) => list.map((_, i) => `${site} ${i}`)),
    creatures: Object.keys(beasts),
    animals: [...new Set(animals.map((a) => a.id))],
    species: Object.keys(speciesNames),
    resources: Object.keys(resources),
    gems: [...gems],
    lamps: Object.keys(lampPlans),
    paths: Object.keys(surfaces),
    publicWorks: [...publicKinds],
    links: links(),
    // Design-only names. One that leaves DESIGN.md must leave the ledger too.
    planned: ["Embersteel", "moonsteel"].filter((k) => design.includes(k)),
  };
}

// Every step from something a recipe, station or tool needs to what it makes.
export const links = () =>
  [...new Set(progressionRules().flatMap((r) => r.needs.map((n) => `${n} > ${r.makes}`)))];
const covers = (entry: LinkEntry, link: string) => {
  const [need, make] = link.split(" > ");
  return entry.needs.includes(need) && entry.makes.includes(make);
};
export const linkClaims = (link: string, entries = recipeLinks) =>
  [...new Set(entries.filter((e) => covers(e, link)).flatMap((e) => e.claims))];

// Identifies the text a reviewer read, sources included, without their verdict.
export function claimDigest(claim: Claim) {
  const { reviewed: _, note: __, ...text } = claim;
  const cited = claim.kind === "historical" ? claim.cites.map((c) => sources[c.source]) : [];
  return createHash("sha256").update(JSON.stringify([text, cited])).digest("hex").slice(0, 16);
}

export type Ledger = {
  claims: Record<string, Claim>;
  coverage: Record<string, Record<string, readonly string[]>>;
  sources: Record<string, { title: string; url: string; archive?: string }>; // from the lock's cites
  sourceIds: Record<string, string>; // what claims.ts files each URL under
  registries: Record<string, string[]>;
  entries: LinkEntry[];
  tables: Record<string, TableEntry>; // what claims-coverage.ts says
  found: string[]; // what the game's source has
};
export const ledger = (): Ledger => {
  const live = registries();
  return {
    claims,
    coverage: {
      ...coverage,
      links: Object.fromEntries(live.links.map((l) => [l, linkClaims(l)])),
    },
    sources,
    sourceIds,
    registries: live,
    entries: recipeLinks,
    tables: contentTables,
    found: gameTables(),
  };
};

const fix = "in claims-coverage.ts";
function tableProblems({ tables, found, registries, coverage }: Ledger) {
  const out = found.filter((t) => !Object.hasOwn(tables, t)).map((t) =>
    `${t} is a new data table: list it in contentTables ${fix} with its claims, or say why it needs none`);
  for (const [t, entry] of Object.entries(tables)) {
    if (!found.includes(t)) out.push(`${t} is listed in contentTables but is not in the game`);
    if ("claims" in entry && !(entry.claims in registries && entry.claims in coverage))
      out.push(`${t} names coverage group ${entry.claims}, which does not exist`);
    if ("same" in entry && !("claims" in (tables[entry.same] ?? {})))
      out.push(`${t} follows ${entry.same}, which has no claims of its own`);
    if ("none" in entry && !entry.none.trim()) out.push(`${t} needs no claims, but gives no reason`);
  }
  return out;
}
function linkProblems({ entries, registries: { links = [] } }: Ledger) {
  return entries.flatMap((e) => {
    const hit = links.filter((l) => covers(e, l)).map((l) => l.split(" > "));
    return [
      ...e.needs.filter((n) => !hit.some(([need]) => need === n)),
      ...e.makes.filter((m) => !hit.some(([, make]) => make === m)),
    ].map((k) => `recipeLinks lists ${k} for ${e.claims[0]}, but no recipe there uses it`);
  });
}

// Every problem is one readable line. An empty list means the ledger is sound.
export function problems(l: Ledger) {
  const out = [...tableProblems(l), ...linkProblems(l)];
  const used = new Set<string>(), cited = new Set<string>();
  for (const group of new Set([...Object.keys(l.registries), ...Object.keys(l.coverage)])) {
    const live = l.registries[group] ?? [], links = l.coverage[group] ?? {};
    for (const key of live)
      if (!Object.hasOwn(links, key) || !links[key].length)
        out.push(`${group}.${key} has no claim: add one ${group === "links" ? `to recipeLinks ${fix}` : "to coverage in claims.ts"}`);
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
  for (const id of new Set([...Object.values(l.sourceIds), ...Object.keys(l.sources)]))
    if (!cited.has(id)) out.push(`source ${id} is not cited`);
  for (const [id, s] of Object.entries(l.sources))
    if (s.archive !== undefined && !s.archive.startsWith("https://web.archive.org/web/"))
      out.push(`source ${id} has an unexpected archive link`);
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

// Links are listed by entry, not pair by pair.
export const linkText = (id: string) => recipeLinks.filter((e) => e.claims.includes(id)).map((e) => {
  const bare = (list: string[]) => list.map((k) => k.replace(/^[mtks]:/, "").replace(/:(\d)$/, " $1").replace(/[A-Z]/g, (c) => " " + c.toLowerCase())).join(", ");
  return `${bare(e.needs)} → ${bare(e.makes)}`;
});

export function render() {
  const all = Object.entries(claims);
  const count = (f: (c: Claim) => boolean) => all.filter(([, c]) => f(c)).length;
  const out = [
    "# Historical sources",
    "",
    "Generated from the Tangent claims pinned in [ground/claims.lock.json](ground/claims.lock.json) and the coverage in [claims.ts](claims.ts). Do not edit this file. Run `node --import tsx claims-doc.ts` after pulling the claims again with `ground/pull.sh`.",
    "",
    "Each material, recipe, building, furnishing, animal and creature points to a claim about the real world, or is marked as a simplification or an invention. So does each step inside a recipe, from what it needs to what it makes. Claims are ordered from least to most certain. They are kept in Tangent, and only you can mark them reviewed, on its claims page. In the Atlas served with the game, with `TANGENT_WEB_URL` set, each claim under **Sources** links to its page there. Or choose **Review claims**, download your marks and run `npm run claims:review -- FILE`, which lists the marks to make there.",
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
      if (keys.length) out.push(`- Used by: ${keys.join("; ")}`);
      const steps = linkText(id);
      if (steps.length) out.push(`- Stands behind: ${steps.join("; ")}`);
    }
  }
  return out.join("\n") + "\n";
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  writeFileSync(new URL("SOURCES.md", root), render());
