import { isWorks } from "./works.ts";
import type { Player, World } from "./world.ts";
import type { Resident } from "./residents.ts";

export const isMineOre = (kind: string): kind is "copperOre" | "tinOre" =>
  kind === "copperOre" || kind === "tinOre";

// Keep the physical veins on the dry banks, off the home trail and clear
// of the causeway. This list is append-only to preserve saved harvest IDs.
export function miningNodes() {
  const bank = (kind: "copperOre" | "tinOre", x: number, y: number) => ({
    zone: "Willowfen",
    kind,
    x,
    y,
    level: x < 0 ? 1 : 2,
    hits: 0,
    ready: 0,
  });
  return [
    bank("copperOre", -667, -224),
    bank("copperOre", -414, -267),
    bank("copperOre", -206, -372),
    bank("copperOre", 507, -355),
    bank("copperOre", 599, 290),
    bank("tinOre", 609, 6),
    bank("tinOre", 712, -188),
    bank("tinOre", 790, 230),
  ];
}

export function flintWorkplace(p: Player) {
  return p.buildings.find((b) => isWorks(b.kind));
}

export function flintAssigned(p: Player, worker?: Resident) {
  const r = worker ?? p.residents.find((a) => a.specialty === "flint");
  return (
    !!r &&
    r.specialty === "flint" &&
    !r.escort &&
    p.specialists.includes("flint")
  );
}

type OreNode = ReturnType<typeof miningNodes>[number];
const veinKey = (n: Pick<World["nodes"][number], "kind" | "x" | "y">) =>
  "vein." + n.kind + "." + n.x + "." + n.y;
export function surveyVeins(p: Player, nodes: World["nodes"], range: number) {
  if (p.zone !== "Willowfen") return;
  for (const n of nodes) {
    if (
      n.zone !== p.zone ||
      !isMineOre(n.kind) ||
      Math.hypot(n.x - p.x, n.y - p.y) >= range
    )
      continue;
    const key = veinKey(n);
    if (!p.discoveries.includes(key)) p.discoveries.push(key);
  }
}

// One marker per bank and metal keeps nearby deposits legible on the atlas.
// Only reveal veins the player has personally seen, even in a shared world.
export function surveyedVeins(p: Player, nodes: World["nodes"]) {
  const groups = new Map<string, OreNode[]>();
  for (const n of nodes) {
    if (n.zone !== "Willowfen" || !isMineOre(n.kind)) continue;
    const vein = { ...n, kind: n.kind };
    if (!p.discoveries.includes(veinKey(vein))) continue;
    const group = n.kind + n.level;
    const list = groups.get(group) ?? [];
    list.push(vein);
    groups.set(group, list);
  }
  return [...groups.values()].map((veins) => {
    const next = veins.sort((a, b) => a.ready - b.ready || a.y - b.y)[0];
    return {
      next,
      available: veins.filter((v) => !v.ready).length,
      count: veins.length,
    };
  });
}
