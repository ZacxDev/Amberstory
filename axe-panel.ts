import type { Tool } from "./equipment";
import { recipePicture } from "./recipe-preview.ts";
import type { Player } from "./world";
import { art } from "./icons";
import { axeIcon } from "./axe-art";
import { axeMotion } from "./axe-motion";
import {
  axeTemplate,
  assembleTool,
  toolHeads,
  toolNames,
  fromFlake,
  isHead,
  recovered,
  componentRecipes,
  isComponent,
  cords,
  isCord,
  assemblyTicks,
  type Cord,
  type ComponentKey,
} from "./axe-model";
import { assemblyLock, componentLock, availableToolIndex } from "./tools";
import { available, materialName, type Material } from "./inventory";
import { guideButton } from "./craft-guide";
import "./axe-panel.css";

type Button = (
  op: string,
  label: string,
  body?: string,
  reason?: string,
) => string;
type Slot = "head" | "cord" | "handle";
const counts = new Map<ComponentKey, number>();
const names = { plantCord: "Plant", sinewCord: "Sinew", binding: "Woven" };
const verbs = {
  pickHead: "Shape",
  hammerHead: "Shape",
  spearPoint: "Shape",
  flake: "Knap",
  axeHead: "Shape",
  plantCord: "Twist",
  sinewCord: "Twist",
};
const slots = { head: "Head", cord: "Binding", handle: "Handle" };
let choice: Cord | undefined;
let picked: Slot | undefined;
let step: ComponentKey | undefined;

export function assemblyCord(p: Player): Cord {
  return (
    p.craft?.cord ?? choice ?? cords.find((k) => available(p, k)) ?? "plantCord"
  );
}
export function selectSlot(slot?: string) {
  picked =
    slot === "head" || slot === "cord" || slot === "handle" ? slot : undefined;
  step = undefined;
}
export function selectedSlot(p: Player, tool: Tool = "axe"): Slot {
  const job = p.craft?.id;
  if (job === "flake" || (job && isHead(job))) return "head";
  if (job === "sinewCord" || job === "plantCord") return "cord";
  if (picked) return picked;
  if (!recovered(p, tool)?.head && !available(p, toolHeads[tool]))
    return "head";
  if (!recovered(p, tool)?.handle && !available(p, "wood")) return "handle";
  return "cord";
}
export function chooseAxePart(op: string, key: string, count: number) {
  if (op === "axeCord" && isCord(key)) {
    choice = key;
    selectSlot("cord");
  }
  if (op === "partStep" && isComponent(key)) step = key;
  if (op === "makeComponent") selectSlot();
  if (op === "partCount" && isComponent(key))
    counts.set(key, Math.min(99, Math.max(1, count)));
}

function bindingChoices(p: Player, selected: Cord, tool: Tool) {
  const base = assembleTool(tool, selected, p).hp;

  const delta = (d: number) => {
    const n = Math.round(d);
    return n
      ? `<span class="delta ${n > 0 ? "gain" : "loss"}">${n > 0 ? "+" : ""}${n}</span>`
      : "";
  };
  return (
    '<div class="cord-select" role="group" aria-label="Compare bindings">' +
    cords
      .map((k) => {
        const { plankRate } = axeTemplate.parts[k];
        const life = assembleTool(tool, k).parts.cord.max;
        const uses = assembleTool(tool, k, p).hp;
        const have = available(p, k);
        const detail = `${materialName(k)} · ${life} cord life · ${uses} tool uses · ${tool === "axe" ? Math.round(plankRate * 100) + "% plank speed · " : ""}${have} ready`;
        return `<button data-op="axeCord:${k}" aria-pressed="${k === selected}" aria-label="${detail}" data-tip="${detail}">
      ${art(k)}<b>${names[k]}</b><small>${uses} uses ${delta(uses - base)}</small>
      ${tool === "axe" ? "<small>" + Math.round(plankRate * 100) + "% planks</small>" : ""}
      <small>${have ? have + " ready" : k === "binding" ? "At bench" : "Craft"}</small>
    </button>`;
      })
      .join("") +
    "</div>"
  );
}

function componentPath(
  p: Player,
  slot: Slot,
  cord: Cord,
  btn: Button,
  tool: Tool,
) {
  const head = slot === "head";
  const job = p.craft?.id;
  const output = toolHeads[tool];
  const recipe: ComponentKey | undefined = head
    ? job === "flake" || (job && isHead(job))
      ? job
      : step === "flake" || step === output
        ? step
        : !fromFlake(tool) || available(p, "flake")
          ? output
          : "flake"
    : slot === "cord" && cord !== "binding"
      ? cord
      : undefined;
  const n = recipe ? (counts.get(recipe) ?? 1) : 1;
  const path: [Material, string][] = head
    ? fromFlake(tool)
      ? [
          ["flintStone", "Flint"],
          ["flake", "Flake"],
          [output, "Head"],
        ]
      : [
          ["stone", "Stone"],
          [output, "Head"],
        ]
    : slot === "handle"
      ? [["wood", "Branch"]]
      : cord === "plantCord"
        ? [
            ["fiber", "Fiber"],
            ["plantCord", "Cord"],
          ]
        : cord === "binding"
          ? [["binding", "Binding"]]
          : [
              ["rawSinew", "Harvest"],
              ["driedSinew", "Dry"],
              ["sinewCord", "Twist"],
            ];
  const flow = path
    .map(([id, name]) => {
      const have = available(p, id);
      const label = materialName(id) + " · " + have + " ready";
      const icon = art(
        id === "wood" ? "branch" : id === "stone" ? "pebble" : id,
      );
      const content = `${icon}<span>${name}<small>${have} ${have ? "✓" : ""}</small></span>`;
      const attrs = `data-part="${id}" data-owned="${have > 0}" data-tip="${label}"`;
      return isComponent(id)
        ? `<button ${attrs} data-op="partStep:${id}" aria-pressed="${id === recipe}" aria-label="Make ${label}">${content}</button>`
        : `<span ${attrs} tabindex="0">${content}</span>`;
    })
    .join('<span class="part-arrow" aria-hidden="true">→</span>');
  const find = (id: Material, qty: number) => {
    const label =
      id === "stone"
        ? "Find stone"
        : id === "driedSinew"
          ? available(p, "rawSinew")
            ? "Dry on rack"
            : "Hunt boar"
          : id === "binding"
            ? "Find bench"
            : id === "fiber"
              ? "Find grass"
              : id === "wood"
                ? "Find branch"
                : "Find flint";
    return btn("findPart:" + id + ":" + qty, label);
  };
  if (!recipe) {
    const wood = slot === "handle";
    const k = wood ? "wood" : "binding";
    const owned = available(p, k) || (wood && recovered(p, tool)?.handle);
    return `<div class="part-chain">${flow}<span class="part-note">${wood ? "A branch fits as it is." : "Weave at the bench."}</span>${owned ? "" : find(k, 1)}</div>`;
  }
  const spec = componentRecipes[recipe];
  const [input, units] = Object.entries(spec.cost)[0] as [Material, number];
  const qty = units * n;
  const have = available(p, input);
  // Show the finished part before suggesting more gathering. A player
  // can still select a step in the chain to make spares.
  const done = head
    ? available(p, toolHeads[tool]) || recovered(p, tool)?.head
    : available(p, cord);
  if (!step && done && !job && have < units)
    return `<div class="part-chain">${flow}</div><small class="part-ready">✓ ${head ? "Head" : "Binding"} ready</small>`;
  const label = verbs[recipe];
  const action =
    have < units && input !== "flake"
      ? find(input, qty)
      : have < units && input === "flake"
        ? btn("partStep:flake", "Make flake")
        : btn(
            "makeComponent:" + recipe + ":" + n,
            label + " · " + spec.name,
            label,
            componentLock(p, recipe),
          );
  return `<div class="part-chain">${flow}</div>
    <div class="part-buttons">
      ${btn("partCount:" + recipe + ":" + (n - 1), "Fewer " + spec.name, "−", n === 1 ? "Minimum 1" : "")}
      <b>${n}</b>${btn("partCount:" + recipe + ":" + (n + 1), "More " + spec.name, "+", n === 99 ? "Maximum 99" : "")}
      <span class="part-price" data-short="${have < qty}">${art(input === "stone" ? "pebble" : input)}${have}/${qty} · ${(spec.ticks * n) / 20}s</span>
      ${action}
    </div>`;
}

export function axePanel(
  p: Player,
  suggested: boolean,
  equip: string,
  btn: Button,
  tool: Tool = "axe",
) {
  const cord = assemblyCord(p);
  const preview = assembleTool(tool, cord, p);
  const slot = selectedSlot(p, tool);
  const ready = {
    head: !!recovered(p, tool)?.head || !!available(p, toolHeads[tool]),
    handle: !!recovered(p, tool)?.handle || !!available(p, "wood"),
    cord: !!available(p, cord),
  };
  const total = Object.values(ready).filter(Boolean).length;
  const chips = (Object.keys(slots) as Slot[])
    .map((key) => {
      const piece = preview.parts[key];
      const reused = key !== "cord" && recovered(p, tool)?.[key];
      const status = reused
        ? "Reused · " + piece.hp + " left"
        : ready[key]
          ? "Ready"
          : "Needed";
      const title =
        key === "head"
          ? materialName(toolHeads[tool])
          : key === "cord"
            ? materialName(cord)
            : "Branch";
      return `<button class="axe-slot" data-op="axeSlot:${key}" data-ready="${ready[key]}" aria-pressed="${slot === key}"
      aria-label="${slots[key]} · ${title} · ${status}" data-tip="${title} · ${piece.hp} uses">
      ${art(piece.id === "wood" ? "branch" : piece.id)}<span><b>${slots[key]}</b><small>${status}</small></span>
      <strong>${ready[key] ? "✓" : "+"}</strong>
    </button>`;
    })
    .join("");
  const packAxe =
    equip && !p.craft && p.bag[availableToolIndex(p, tool)]?.tool?.parts;
  return `<div class="axe-plan" data-tool="${tool}" data-axe-cord="${cord}" data-slot="${slot}" data-job="${p.craft?.id ?? ""}" data-first="${!p.crafted[tool]}">
    <section class="tool-recipe ${suggested ? "suggested" : ""}">
      <div class="axe-title">${btn("axeBack", "Back to tools", "‹ Tools")}<b>${toolNames[tool]}</b><strong>${total}/3 ready</strong></div>
      ${equip && !p.craft ? `<div class="axe-result">${packAxe ? axeIcon(packAxe.cord.id, packAxe.head.id) : art("avatar-" + tool)}<b>${toolNames[tool]} in pack</b>${equip}</div>` : ""}
      <div class="axe-board"><div class="axe-slots">${chips}</div>
        <div class="axe-drawing">${axeMotion(p, cord, tool)}</div>
      </div>
      <div class="axe-process-card">
        ${slot === "cord" ? bindingChoices(p, cord, tool) : ""}
        ${componentPath(p, slot, cord, btn, tool)}
      </div>
      <div class="tool-action">${recipePicture(tool, toolNames[tool], axeIcon(cord, toolHeads[tool]))}<span><b>${preview.hp} uses</b> · ${assemblyTicks / 20}s<small>${tool === "axe" ? Math.round(axeTemplate.parts[cord].plankRate * 100) + "% plank speed" : materialName(cord)}</small></span>
        ${btn("craftTool:" + tool, "Assemble " + toolNames[tool], "Assemble", assemblyLock(p, cord, tool))}${guideButton(tool)}
      </div>
    </section>
  </div>`;
}
