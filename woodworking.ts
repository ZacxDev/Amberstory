import { locked, sawGate } from "./unlock-rules.ts";
import { axeTemplate } from "./axe-model.ts";
import { awardStation } from "./station-xp.ts";
import { finishAt, outputReason, outputSite } from "./craft-site.ts";
import { available, spend } from "./inventory.ts";
import { completeQuest } from "./quest-rewards.ts";
import { stationSite } from "./stations.ts";
import { toolError, wearTool } from "./tools.ts";
import { awardTown } from "./town.ts";
import { note, type Player, type Site, type World } from "./world.ts";

import { recipes } from "./construction.ts";
export const sawCost = { bronze: 2, wood: 1 } as const;
export const plankYield = (b: Site) => (b.bronzeSaw ? 4 : recipes.plank.yield);
export const woodworkingBench = (p: Player) =>
  p.buildings.find((b) => b.kind === "bench" && b.bronzeSaw) ??
  p.buildings.find((b) => b.kind === "bench");

// A faster tool adds work rather than changing the goal mid-batch.
export function cuttingRate(material?: string, condition?: import("./equipment.ts").Condition) {
  const cord = condition?.parts?.cord.id;
  if (cord) return axeTemplate.parts[cord].plankRate;
  return material === "copper" || material === "bronze" ? 2 : 1;
}

export function plankReason(p: Player) {
  const bench = outputSite(p, "plank");
  const uid = p.craft?.id === "plank" && p.craft.station;
  if (!bench || (uid && uid !== bench.uid)) return "Visit your workbench";
  return (
    outputReason(p, "plank") ||
    (!bench.bronzeSaw && toolError(p, "axe")) ||
    (available(p, "wood") < recipes.plank.cost ? "Gather 4 wood" : "")
  );
}

export function sawReason(p: Player) {
  const bench = stationSite(p);
  if (bench?.kind !== "bench") return "Visit your workbench";
  if (bench.bronzeSaw) return "Bronze saw already installed";
  const lock = locked(p, [sawGate]);
  if (lock) return lock;
  if (p.craft) return "Finish or cancel the current craft";
  return (
    toolError(p, "hammer") ||
    (available(p, "bronze") < sawCost.bronze ||
    available(p, "wood") < sawCost.wood
      ? "Need 2 bronze and 1 wood"
      : "")
  );
}

export function woodwork(w: World, p: Player, install: boolean) {
  const bench = stationSite(p);
  if (bench?.kind !== "bench") return note(w, p, "Visit your workbench");
  if (p.craft) return note(w, p, "Finish or cancel the current craft");
  const blocked = install ? sawReason(p) : plankReason(p);
  if (blocked) return note(w, p, blocked);
  if (install) {
    if (!spend(p, sawCost)) return;
    bench.bronzeSaw = true;
    awardStation(bench);
    wearTool(w, p, "hammer");
    completeQuest(w, p, "bronzeSaw");
    note(w, p, "Bronze saw installed · 4 wood makes 4 planks here");
    return;
  }
  bench.uid ??= p.nextSite++;
  p.craft = {
    id: "plank",
    station: bench.uid,
    elapsed: 0,
    paused: "",
    resumeAt: w.t,
  };
}

export function finishPlanks(w: World, p: Player) {
  const bench = outputSite(p, "plank")!;
  if (plankReason(p) || !spend(p, { wood: recipes.plank.cost })) return;
  const amount = plankYield(bench);
  finishAt(p, "plank", { id: "plank", amount });
  p.craft = null;
  if (!bench.bronzeSaw) wearTool(w, p, "axe");
  awardTown(p, "plank");
  p.xp++;
  completeQuest(w, p, "firstPlanks");
  note(w, p, "Collect " + amount + " planks at the bench");
}
