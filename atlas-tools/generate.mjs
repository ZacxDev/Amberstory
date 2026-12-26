import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, gameSource, root, toolSource, validate } from "./history.mjs";
import { simulate } from "./simulation.ts";
import { playstyles, proposals } from "./playstyles.ts";
import { campaign } from "./campaign.ts";
import { health } from "./health.ts";
import { journeys } from "./journeys.ts";
import { extract } from "./graph.ts";
import { journey } from "./journey.ts";
import { claimView, foundation } from "./foundation.ts";

export async function generate() {
  const version = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8"),
  ).version;
  const sourceHash = gameSource();
  const generatorHash = toolSource();
  const originalRandom = Math.random;
  Math.random = () => {
    throw Error("Use a fixed seed in atlas probes");
  };
  try {
    const measurements = { ...(await simulate()), journeys: journeys() };
    const run = campaign();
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
    const graph = await extract(measurements);
    const evidence = claimView(graph.nodes);
    const basis = foundation(evidence);
    const report = health(graph, run);
    report.checks.push(...basis.checks, ...measurements.social.checks);
    const data = {
      schemaVersion: 1,
      name: "Amberstory",
      version,
      sourceHash,
      generatorHash,
      health: { ...report, shortages: basis.shortages },
      claims: evidence.claims,
      claimsByRecord: evidence.byRecord,
      claimJourney: journey(graph.nodes, graph.edges, evidence.claims, evidence.byRecord),
      playstyles: playstyles(run.active),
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
  } finally {
    Math.random = originalRandom;
  }
}
