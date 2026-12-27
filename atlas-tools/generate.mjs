import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, gameSource, root, toolSource, validate } from "./history.mjs";
import { simulate } from "./simulation.ts";
import { evaluate, profiles, proposals } from "./playstyles.ts";
import { runStudies, seeded } from "./studies.mjs";
import { health } from "./health.ts";
import { journeys } from "./journeys.ts";
import { extract } from "./graph.ts";
import { scan } from "./scan.ts";
import { journey } from "./journey.ts";
import { claimView, foundation } from "./foundation.ts";

export function generate() {
  return seeded(assemble);
}
async function assemble() {
  const version = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8"),
  ).version;
  const sourceHash = gameSource();
  const generatorHash = toolSource();
  // Start the long studies first. The rest fits in while they run.
  const running = runStudies();
  const measurements = { ...(await simulate()), journeys: journeys() };
  const evidenceFiles = scan();
  const studies = await running;
  const run = studies.campaign;
  measurements.simulations.unshift({
    id:"sim:timeline", title:"Playtest timeline", system:"system:town",
    source:"playtest-history.ts:1",seeds:[5174],
    description:"Follow a fresh run, compare two towns over seven days, or inspect your own F8 playtest.",
    assumptions:["20 ticks per second. Each game day lasts 36,000 ticks."],
    rows:[{Run:"Automatic player", Quests:studies.automatic.quests.length}]
  });
  const file = "atlas-tools/campaign.ts";
  const line =
    readFileSync(join(root, file), "utf8")
      .split("\n")
      .findIndex((s) => s.includes("function route(")) + 1;
  if (!line) throw Error("Missing campaign route");
  measurements.journeys.push({
    preset: "fresh",
    quests: run.earned,
    source: file + ":" + line,
    ticks: run.elapsed,
  });
  const graph = await extract(measurements, evidenceFiles);
  const evidence = claimView(graph.nodes);
  const basis = foundation(evidence);
  const report = health(graph, run, studies);
  report.checks.push(...basis.checks, ...measurements.social.checks);
  const data = {
    schemaVersion: 1,
    automatic:studies.automatic,
    name: "Amberstory",
    version,
    sourceHash,
    generatorHash,
    health: { ...report, shortages: basis.shortages },
    claims: evidence.claims,
    claimsByRecord: evidence.byRecord,
    claimJourney: journey(graph.nodes, graph.edges, evidence.claims, evidence.byRecord),
    playstyles: profiles.map((p) =>
      p.scope === "baseline" ? evaluate(p, run.active) : studies["style:" + p.id],
    ),
    proposals,
    ...graph,
    ...measurements,
  };
  data.metrics.verifiedQuests = new Set(
    data.journeys.flatMap((j) => j.quests),
  ).size;
  data.metrics.claims = data.claims.length;
  data.metrics.reviewedClaims = data.claims.filter((c) => c.reviewed).length;
  data.metrics.curves = data.curves.length;
  data.metrics.simulations = data.simulations.length;
  // Strip undefined optional properties before validation and rendering.
  return validate(JSON.parse(canonical(data)));
}
