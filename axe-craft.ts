import { planComponents } from "./component-plan.ts";

// Prepared pieces stay with the job. The saved work clock is enough to recover
// them, so pausing and cancelling never create loose items or reserve stock.
export const axeStages = [
  {
    id: "flake",
    label: "Knap a flake",
    detail: "Strike the pebble for a sharp flake. Keep the core.",
    inputs: ["stone"],
    outputs: ["flake", "core"],
  },
  {
    id: "handle",
    label: "Trim a handle",
    detail: "Use the flake to trim and notch the branch.",
    inputs: ["flake", "wood"],
    outputs: ["handle"],
  },
  {
    id: "head",
    label: "Shape the head",
    detail: "Chip the remaining core into a wedge.",
    inputs: ["core"],
    outputs: ["head"],
  },
  {
    id: "cord",
    label: "Twist cord",
    detail: "Twist grass fibers into strong cord.",
    inputs: ["fiber"],
    outputs: ["cord"],
  },
  {
    id: "assemble",
    label: "Bind the axe",
    detail: "Seat the head in the notch and lash it tight.",
    inputs: ["handle", "head", "cord"],
    outputs: ["axe"],
  },
] as const;
export const axeStageTicks = 16;
export const axeTicks = axeStages.length * axeStageTicks;
export function axeStage(elapsed: number) {
  const index = Math.floor(elapsed / axeStageTicks);
  return axeStages[Math.min(axeStages.length - 1, Math.max(0, index))];
}

// A new head still needs a stone core even when the handle is retained.
const raw = ["wood", "stone", "fiber", "binding"] as const;
export const axeCost = planComponents(axeStages, "axe", raw).cost;
export const axeRepairCost = planComponents(axeStages, "axe", raw, {
  handle: null,
}).cost;
export const wovenAxeCost = planComponents(axeStages, "axe", raw, {
  handle: null,
  cord: "binding",
}).cost;
