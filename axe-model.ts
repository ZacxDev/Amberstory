import type { Tool } from "./equipment.ts";
import type { Condition } from "./equipment.ts";
import type { Player } from "./world.ts";

// Compatible parts, texture layers and gameplay values are shared by
// simulation, crafting previews, inventory and the animated hand sprite.
export const toolHeads = {
  axe: "axeHead",
  pickaxe: "pickHead",
  hammer: "hammerHead",
  spear: "spearPoint",
} as const;
export type Head = (typeof toolHeads)[Tool];
export const headTool = {
  axeHead: "axe",
  pickHead: "pickaxe",
  hammerHead: "hammer",
  spearPoint: "spear",
} as const;
export const toolNames = {
  axe: "Flint axe",
  pickaxe: "Stone pickaxe",
  hammer: "Stone hammer",
  spear: "Flint hunting spear",
} as const;
export const isHead = (key: string): key is Head =>
  Object.hasOwn(headTool, key);
export const fromFlake = (tool: Tool) => tool === "axe" || tool === "spear";
export const axeTemplate = {
  slots: {
    head: ["axeHead", "pickHead", "hammerHead", "spearPoint"],
    handle: ["wood"],
    cord: ["plantCord", "sinewCord", "binding"],
  },
  parts: {
    pickHead: { life: 160, layer: "pickHead" },
    hammerHead: { life: 200, layer: "hammerHead" },
    spearPoint: { life: 120, layer: "spearPoint" },
    axeHead: { life: 160, layer: "axeHead" },
    wood: { life: 200, layer: "axe-branch" },
    plantCord: { life: 100, layer: "lash-plant", plankRate: 1 },
    sinewCord: { life: 130, layer: "lash-sinew", plankRate: 1.1 },
    binding: { life: 140, layer: "lash-woven", plankRate: 1.15 },
  },
} as const;
export const cords = axeTemplate.slots.cord;
export type Cord = (typeof cords)[number];
export const isCord = (id: string): id is Cord => cords.some((k) => k === id);
export const componentRecipes = {
  flake: { name: "Flint flake", cost: { flintStone: 1 }, ticks: 40 },
  pickHead: { name: "Pickaxe head", cost: { stone: 2 }, ticks: 60 },
  hammerHead: { name: "Hammer head", cost: { stone: 1 }, ticks: 60 },
  spearPoint: { name: "Flint spear point", cost: { flake: 1 }, ticks: 60 },
  axeHead: { name: "Flint axe head", cost: { flake: 1 }, ticks: 60 },
  plantCord: { name: "Plant cord", cost: { fiber: 2 }, ticks: 60 },
  sinewCord: { name: "Sinew cord", cost: { driedSinew: 1 }, ticks: 60 },
} as const;
export type ComponentKey = keyof typeof componentRecipes;
export const isComponent = (id: string): id is ComponentKey =>
  Object.hasOwn(componentRecipes, id);
export const assemblyTicks = 60;
const partSpecs = axeTemplate.parts;
export type ToolPiece<T extends keyof typeof partSpecs> = {
  id: T;
  hp: number;
  max: number;
};
export type AxeParts = {
  head: ToolPiece<(typeof axeTemplate.slots.head)[number]>;
  handle: ToolPiece<(typeof axeTemplate.slots.handle)[number]>;
  cord: ToolPiece<Cord>;
};
export type Recovered = Partial<Pick<AxeParts, "handle" | "head">>;
// Binding wear differs by tool. Retain the original working life of each
// starter tool with plant cord, and apply the same relative upgrades.
const baseUses = { axe: 100, pickaxe: 100, hammer: 150, spear: 80 };
function life(id: keyof typeof partSpecs, tool: Tool) {
  return isCord(id)
    ? Math.round((partSpecs[id].life * baseUses[tool]) / 100)
    : partSpecs[id].life;
}
export function freshPiece<T extends keyof typeof partSpecs>(
  id: T,
  reinforced = false,
  tool: Tool = "axe",
): ToolPiece<T> {
  const max = life(id, tool) * (reinforced ? 2 : 1);
  return { id, hp: max, max };
}
export function recovered(p: Player | undefined, tool: Tool) {
  return tool === "axe" ? p?.recoveredAxe : p?.recoveredTools?.[tool];
}
export function setRecovered(p: Player, tool: Tool, set?: Recovered) {
  if (tool === "axe") p.recoveredAxe = set;
  else if (set) (p.recoveredTools ??= {})[tool] = set;
  else if (p.recoveredTools) delete p.recoveredTools[tool];
}
// One worn set per tool is kept. Fill its gaps, then keep the better piece.
export function inheritParts(p: Player, from: Pick<Player, "recoveredAxe" | "recoveredTools">) {
  for (const tool of ["axe", ...Object.keys(from.recoveredTools ?? {})] as Tool[]) {
    const given = tool === "axe" ? from.recoveredAxe : from.recoveredTools?.[tool];
    if (!given) continue;
    const mine = recovered(p, tool);
    const better = <T extends { hp: number }>(a?: T, b?: T) => (!a || (b && b.hp > a.hp) ? b : a);
    const head = better(mine?.head, given.head), handle = better(mine?.handle, given.handle);
    setRecovered(p, tool, { ...(head && { head }), ...(handle && { handle }) });
  }
}
export function assemblyCost(cord: Cord, p?: Player, tool: Tool = "axe") {
  const saved = recovered(p, tool);
  return {
    ...(!saved?.head && { [toolHeads[tool]]: 1 }),
    ...(!saved?.handle && { wood: 1 }),
    [cord]: 1,
    ...(tool === "spear" && { treeResin: 1 }),
  };
}
export function weakest(parts: AxeParts, value: "hp" | "max" = "hp") {
  return Math.min(parts.head[value], parts.handle[value], parts.cord[value]);
}
export function flintAxe(cord: Cord, p?: Player) {
  return assembleTool("axe", cord, p);
}
export function assembleTool(
  tool: Tool,
  cord: Cord,
  p?: Player,
): Condition & { parts: AxeParts } {
  const parts = {
    head: recovered(p, tool)?.head ?? freshPiece(toolHeads[tool]),
    handle: recovered(p, tool)?.handle ?? freshPiece("wood"),
    cord: freshPiece(cord, false, tool),
  };
  return {
    parts,
    hp: weakest(parts),
    reinforced: parts.handle.max > partSpecs.wood.life,
  };
}
export function validPiece<T extends keyof typeof partSpecs>(
  piece: ToolPiece<T>,
  id: T,
  reinforced = false,
  tool: Tool = "axe",
) {
  return (
    piece?.id === id &&
    piece.max === life(id, tool) * (reinforced ? 2 : 1) &&
    Number.isSafeInteger(piece.hp) &&
    piece.hp >= 0 &&
    piece.hp <= piece.max
  );
}
export function validRecovered(set?: Recovered, tool: Tool = "axe") {
  if (set === undefined) return true;
  if (!set || (!set.head && !set.handle)) return false;
  const { head, handle } = set;
  return (
    (head === undefined ||
      (head?.hp > 0 && validPiece(head, toolHeads[tool]))) &&
    (handle === undefined ||
      (handle?.hp > 0 &&
        validPiece(handle, "wood", handle.max > partSpecs.wood.life)))
  );
}
export function validFlintAxe(state: Condition, tool: Tool = "axe") {
  const parts = state.parts;
  return (
    !!parts &&
    !state.woven &&
    validPiece(parts.head, toolHeads[tool]) &&
    validPiece(parts.handle, "wood", state.reinforced) &&
    isCord(parts.cord?.id) &&
    validPiece(parts.cord, parts.cord.id, false, tool) &&
    state.hp === weakest(parts)
  );
}
export function wearCondition(state: Condition) {
  if (state.hp <= 0) return;
  if (state.parts) {
    state.parts.head.hp--;
    state.parts.handle.hp--;
    state.parts.cord.hp--;
  }
  state.hp--;
}
