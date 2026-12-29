import { craftFace } from "./craft-ring";
import { toolSlots, type Tool } from "./equipment";
import { partRecipes } from "./gear";
import { pickComponent, partArrow } from "./component-picker";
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
export const bindingName = (cord: Cord) =>
  cord === "binding" ? "Woven binding" : materialName(cord);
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
const choices = new Map<Tool, Cord>();
let preferenceKey: string;
export function loadPartChoices(scope: string) {
  preferenceKey = "maple.components.1." + scope;
  choices.clear();
  try {
    const saved = JSON.parse(localStorage.getItem(preferenceKey) || "{}");
    for (const tool of toolSlots)
      if (isCord(saved?.[tool])) choices.set(tool, saved[tool]);
  } catch {
    /* Keep the picker usable when device preferences are unavailable. */
  }
}
let picked: Slot | undefined;
let step: ComponentKey | undefined;

export function selectAssemblyCord(tool:Tool,cord:Cord) {
  choices.set(tool,cord);
}
export function assemblyCord(p: Player, tool: Tool): Cord {
  if (p.craft?.id === "plantCord" || p.craft?.id === "sinewCord")
    return p.craft.id;
  return (
    (p.craft?.id === tool ? p.craft.cord : undefined) ??
    choices.get(tool) ??
    cords.find((k) => available(p, k)) ??
    "plantCord"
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
  if (op === "partStep" && isComponent(key)) step = key;
  if (op === "makeComponent") selectSlot();
  if (op === "partCount" && isComponent(key))
    counts.set(key, Math.min(99, Math.max(1, count)));
}

function bindingSource(p: Player, k: Cord) {
  const count = available(p, k);
  if (count)
    return { ready: true, craftable: false, availability: count + " ready" };
  const woven = k === "binding";
  const cost = woven ? partRecipes.binding : componentRecipes[k].cost;
  const [input, amount] = Object.entries(cost)[0] as [Material, number];
  const hasInput = available(p, input) >= amount;
  const material = amount + " " + materialName(input).toLowerCase();
  const need = input === "driedSinew" ? "Dry sinew on a rack" : "Gather grass";
  if (woven && !("patrol" in p.questHistory))
    return {
      ready: false,
      craftable: false,
      availability: "Unlock after Reed’s patrol",
    };
  if (woven && !p.buildings.some((b) => b.kind === "bench"))
    return {
      ready: false,
      craftable: false,
      availability: "Build a Trestle Bench",
    };
  return {
    ready: false,
    craftable: hasInput,
    availability: !hasInput
      ? "Need " + material + " · " + need
      : (woven ? "At Trestle Bench" : "Craftable") + " · " + material,
  };
}

export function chooseBinding(
  trigger: HTMLButtonElement,
  p: Player,
  tool: Tool,
  refresh: () => void,
  repair?: {current:Cord; life:(id:Cord)=>number; choose:(id:Cord)=>void},
) {
  const selected = repair?.current ?? assemblyCord(p, tool);
  const life = repair?.life ?? ((id:Cord)=>assembleTool(tool,id,p).hp);
  const base = life(selected);
  const options = cords.map((id) => {
    const durability = life(id);
    const delta = durability - base;
    const change = delta
      ? ` <strong class="${delta > 0 ? "gain" : "loss"}">(${delta > 0 ? "+" : ""}${delta})</strong>`
      : "";
    const bonus = Math.round((axeTemplate.parts[id].plankRate - 1) * 100);
    const speed =
      tool === "axe" && bonus ? " · +" + bonus + "% plank speed" : "";
    return {
      id,
      name: bindingName(id),
      image: id,
      stats: "Durability " + durability + change + speed,
      ...bindingSource(p, id),
    };
  });
  const parent = trigger.closest("dialog")!;
  pickComponent(
    trigger,
    "Choose binding",
    options,
    selected,
    (id) => {
      const layer = parent.querySelector<HTMLElement>(
        '.axe-motion [data-piece="cord"] img',
      );
      if (!layer) return;
      layer.classList.toggle("preview-part", !!id);
      if (id)
        layer.style.setProperty(
          "--preview-layer",
          `url("/art/${axeTemplate.parts[id].layer}.webp")`,
        );
      else layer.style.removeProperty("--preview-layer");
    },
    (id) => {
      if (repair) {repair.choose(id);refresh();return;}
      choices.set(tool, id);
      try {
        localStorage.setItem(
          preferenceKey,
          JSON.stringify(Object.fromEntries(choices)),
        );
      } catch {
        /* Session only. */
      }
      selectSlot("cord");
      refresh();
      parent
        .querySelector<HTMLButtonElement>('[data-op="pickPart:cord"]')
        ?.focus({ preventScroll: true });
    },
  );
}

export function componentPath(
  p: Player,
  slot: Slot,
  cord: Cord,
  btn: Button,
  tool: Tool,
  replacement = false,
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
  const n =
    recipe && job === recipe
      ? (p.craft?.batches ?? 1)
      : recipe
        ? (counts.get(recipe) ?? 1)
        : 1;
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
    const owned = available(p, k) || (!replacement && wood && recovered(p, tool)?.handle);
    const note = wood
      ? "A branch fits as it is."
      : owned
        ? "Woven binding ready"
        : "Weave at the bench.";
    return `<div class="part-chain">${flow}<span class="part-note">${note}</span></div>
      ${owned ? "" : `<div class="part-buttons"><span></span>${find(k, 1)}</div>`}`;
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
  if (!replacement && !step && done && (!job || p.craft?.cord) && have < units)
    return `<div class="part-chain">${flow}</div><small class="part-ready">✓ ${head ? "Head" : "Binding"} ready</small>`;
  const label = verbs[recipe];
  const active = job === recipe;
  const action = active
    ? btn(
        "holdComponent:" + recipe,
        "Hold to continue · " + spec.name,
        craftFace(recipe, p.craft?.paused ? "Resume" : "", true),
      )
    : have < units && input !== "flake"
      ? find(input, qty)
      : have < units && input === "flake"
        ? btn("partStep:flake", "Make flake")
        : btn(
            "makeComponent:" + recipe + ":" + n,
            "Hold to " + label + " · " + spec.name,
            craftFace(recipe,"Hold to "+label.toLowerCase()),
            componentLock(p, recipe),
          );
  return `<div class="part-chain">${flow}</div>
    <div class="part-buttons">
      ${
        active
          ? `<div class="part-progress">
        ${btn("cancelCraft", "Cancel craft", "Cancel")}
        <div><span>${n} left</span> <output></output>
          <progress aria-label="${spec.name} progress" max="${spec.ticks}"></progress>
        </div>
      </div>`
          : `<div class="part-quantity">
      ${btn("partCount:" + recipe + ":" + (n - 1), "Fewer " + spec.name, "−", n === 1 ? "Minimum 1" : "")}
      <b>${n}</b>${btn("partCount:" + recipe + ":" + (n + 1), "More " + spec.name, "+", n === 99 ? "Maximum 99" : "")}
      <span class="part-price" data-short="${have < qty}">${art(input === "stone" ? "pebble" : input)}${have}/${qty} · ${(spec.ticks * n) / 20}s</span>
      </div>`
      }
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
  const cord = assemblyCord(p, tool);
  const preview = assembleTool(tool, cord, p);
  const slot = selectedSlot(p, tool);
  const ready = {
    head: !!recovered(p, tool)?.head || !!available(p, toolHeads[tool]),
    handle: !!recovered(p, tool)?.handle || !!available(p, "wood"),
    cord: !!available(p, cord),
  };
  const spear = tool === "spear";
  const resin = available(p, "treeResin");
  const total =
    Object.values(ready).filter(Boolean).length + Number(spear && resin > 0);
  const glue = !spear
    ? ""
    : `<div class="resin-input" data-ready="${resin > 0}">
    ${art("treeResin")}<span><b>Raw tree resin</b><small>Natural glue · Used on assembly</small></span>
    ${resin ? "<strong>1/1 ✓</strong>" : btn("findPart:treeResin:1", "Find tree resin", "Find resin")}
  </div>`;
  const options = {
    head: [toolHeads[tool]],
    cord: cords,
    handle: axeTemplate.slots.handle,
  };
  const locked = !!p.craft && (!!p.craft.cord || isComponent(p.craft.id));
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
            ? bindingName(cord)
            : "Branch";
      const arrow =
        options[key].length > 1 ? partArrow(key, slots[key], locked) : "";
      return `<div class="part-slot"><button class="axe-slot" data-op="axeSlot:${key}" data-ready="${ready[key]}" aria-pressed="${slot === key}"
      aria-label="${slots[key]} · ${title} · ${status}" data-tip="${title} · ${status} · Durability ${piece.hp}/${piece.max}">
      ${art(piece.id === "wood" ? "branch" : piece.id)}<span><b>${slots[key]}</b><small>${title}</small></span>
      <strong>${ready[key] ? "✓" : "+"}</strong>
    </button>${arrow}</div>`;
    })
    .join("");
  const assembling = p.craft?.id === tool && p.craft.cord;
  const showSpare =
    equip && (!p.craft || isComponent(p.craft.id) || assembling);
  const packAxe = showSpare && p.bag[availableToolIndex(p, tool)]?.tool?.parts;
  return `<div class="axe-plan" data-tool="${tool}" data-axe-cord="${cord}" data-slot="${slot}" data-job="${p.craft?.id ?? ""}" data-first="${!p.crafted[tool]}">
    <section class="tool-recipe ${suggested ? "suggested" : ""}">
      <div class="axe-title">${btn("axeBack", "Back to tools", "‹ Tools")}<b>${toolNames[tool]}</b><strong>${total}/${spear ? 4 : 3} ready</strong></div>
      ${showSpare ? `<div class="axe-result">${packAxe ? axeIcon(packAxe.cord.id, packAxe.head.id) : art("avatar-" + tool)}<b>${toolNames[tool]} in pack</b>${equip}</div>` : ""}
      <div class="axe-board"><div class="axe-slots">${chips}</div>
        <div class="axe-drawing">${axeMotion(p, cord, tool)}</div>
      </div>
      ${glue}
      <div class="axe-process-card">
        ${componentPath(p, slot, cord, btn, tool)}
      </div>
      <div class="tool-action">${recipePicture(tool, toolNames[tool], axeIcon(cord, toolHeads[tool]))}
        ${
          assembling
            ? `<div class="part-progress">
          ${btn("cancelCraft", "Cancel assembly", "Cancel")}
          <div><output></output><progress aria-label="Assembly progress" max="${assemblyTicks}"></progress></div>
        </div>`
            : `<span><b>Durability ${preview.hp}</b> · ${assemblyTicks / 20}s<small>${tool === "axe" ? Math.round(axeTemplate.parts[cord].plankRate * 100) + "% plank speed" : materialName(cord)}</small></span>`
        }
        ${
          assembling
            ? btn(
                "holdComponent:" + tool,
                "Hold to continue assembly",
                craftFace("avatar-"+tool,p.craft?.paused ? "Resume" : "",true),
              )
            : btn(
                "craftTool:" + tool,
                "Hold to assemble " + toolNames[tool],
                craftFace("avatar-"+tool,"Hold to assemble"),
                assemblyLock(p, cord, tool),
              )
        }
        ${guideButton(tool)}
      </div>
    </section>
  </div>`;
}
