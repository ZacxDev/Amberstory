import {boarDuel} from "./tactical-study.ts";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { canonical, gameSource, root, toolSource, validate } from "./history.mjs";
import { materialArt, materialName, materials } from "../inventory.ts";
import { skillNames } from "../progression.ts";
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
  measurements.simulations.splice(1,0,{
    id:"sim:rivals", title:"Rival settlements", system:"system:town",
    source:"atlas-tools/rival-study.ts:1", seeds:[5174],
    description:"Track both leaders, compare their supplies and see why they leave home.",
    assumptions:["A timber shortage tests the shared forest reserve. Four consecutive weeks follow a prepared town with its founder idle."],
    rows:studies.rivals.map(r=>({Run:r.scenario,Trees:r.frames.at(-1).forest.standing,Events:r.events.length}))
  });
  measurements.simulations.splice(2,0,{
    id:"sim:boar-duel",title:"Spear and boar",system:"system:combat",
    source:"atlas-tools/tactical-study.ts:1",seeds:[5174],
    description:"Compare repeated attacks with a timed block and a fresh counter.",
    assumptions:["Same starting spear, boar, 100-unit distance and open ground. The practiced fighter raises guard four ticks before the charge lands.","Damage is HP lost by the player. Stamina is total spent. Each run ends on victory, death or eight seconds."],
    rows:[boarDuel(false),boarDuel(true)]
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
  const winter = studies.rivals.find(r => r.scenario === "winter");
  const towns = winter.frames.at(-1).towns.slice(1).map((town, i) => ({
    start: winter.frames[0].towns[i + 1].people,
    up: town.people - town.fallen,
    left: town.left - winter.frames[0].towns[i + 1].left,
  }));
  report.checks.push({
    id: "rival-winter",
    title: "Rival towns through the first winter",
    status: towns.length === 2 && towns.every(t => t.start > 0 && t.up * 2 > t.start) ? "pass" : "fail",
    detail: "Seed 5174 · " + towns.map((t,i) =>
      ["Willowmere", "Briar Glen"][i] + " began with " + t.start +
      " residents and ended with " + t.up + " on their feet. Departures during winter · " + t.left
    ).join(". ") + ". See Simulations → Rival settlements → Winter.",
  }, ...basis.checks, ...measurements.social.checks);
  const data = {
    schemaVersion: 1,
    automatic:studies.automatic,
    rivalStudy:studies.rivals,
    rivalSkills:skillNames,
    rivalSupplies:Object.fromEntries([...materials,"gold"].map(k=>[k,[
      materialName(k),({wood:"logs",fiber:"fiber",gold:"gold",ironBloom:"iron-bloom",ironBar:"iron-bar"})[k] ?? materialArt[k]
    ]])),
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
