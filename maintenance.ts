import { craftFace, paintCraftRing } from "./craft-ring";
import { TriangleAlert, X } from "lucide";
import { art, icon } from "./icons";
import {
  freshPiece,
  isCord,
  isHead,
  toolNames,
  axeTemplate,
  type AxeParts,
  type Cord,
} from "./axe-model";
import {
  axeServiceLock,
  serviceTicks,
  residentServiceTool,
  maxUses,
} from "./tools";
import { type Condition, type Tool, toolSlots } from "./equipment";
import { available, materialName, firstFree, space } from "./inventory";
import type { Player } from "./world";
import { stationSite } from "./stations";
import { axeGuide } from "./axe-guide";
import type { RecipeTarget } from "./craft-guide";
import {
  bindingName,
  chooseBinding,
  componentPath,
  chooseAxePart,
  selectSlot,
} from "./axe-panel";
import { partArrow } from "./component-picker";
import "./maintenance.css";

const labels = { head: "Head", cord: "Binding", handle: "Handle" };
const order = ["head", "cord", "handle"] as const;
type Part = keyof AxeParts;
export type RepairTarget = {
  tool: Tool;
  index: number;
  residentSlot?: string;
  part?: Part;
  binding?: Cord;
};
export function alertLevel(hp: number, max: number) {
  return hp === 0 ? "broken" : hp <= max / 5 ? "low" : "ok";
}
export function wearLevel(tool: Tool, c: Condition) {
  if (!c.parts) return alertLevel(c.hp, maxUses(tool, c));
  return !c.hp
    ? "broken"
    : order.some((k) => c.parts![k].hp <= c.parts![k].max / 5)
      ? "low"
      : "ok";
}
export function conditionName(parts: AxeParts) {
  return order
    .map(
      (k) =>
        labels[k] +
        " " +
        (parts[k].hp ? parts[k].hp + "/" + parts[k].max : "worn out"),
    )
    .join(" · ");
}
export function partBars(parts: AxeParts) {
  const text = conditionName(parts);
  return `<span class="part-bars" role="img" aria-label="${text}" data-tip="${text}">${order
    .map((k) => {
      const { hp, max } = parts[k];
      return `<progress data-part-life="${k}" data-wear="${alertLevel(hp, max)}" value="${hp}" max="${max}"></progress>`;
    })
    .join("")}</span>`;
}
export function maintenanceWarning(p: Player) {
  const affected = toolSlots.filter((k) => {
    const c = p.toolCondition[k];
    return c && wearLevel(k, c) !== "ok";
  });
  if (!affected.length) return "";
  const broken = affected.some((k) => !p.toolCondition[k]!.hp);
  const description = affected
    .map(
      (k) =>
        k + " · " + (!p.toolCondition[k]!.hp ? "Worn out" : "Low durability"),
    )
    .join(", ");
  return `<button data-op="toolWarning" data-wear="${broken ? "broken" : "low"}" aria-label="Equipment · ${description}" data-tip="${description}">${icon(TriangleAlert)}${affected.length > 1 ? "<b>" + affected.length + "</b>" : ""}</button>`;
}
function condition(p: Player, t: RepairTarget) {
  if (t.residentSlot)
    return residentServiceTool(p, t.index, t.tool, t.residentSlot);
  if (t.index === -1)
    return p.equipped[t.tool] === t.tool && !p.wornGear[t.tool]
      ? p.toolCondition[t.tool]
      : undefined;
  const s = t.index === -2 ? stationSite(p)?.workItem : p.bag[t.index];
  return s?.id === t.tool && !s.gear ? s.tool : undefined;
}
function action(op: string, label: string, body = label, reason = "") {
  return `<button data-op="${op}" aria-label="${label}${reason ? " · " + reason : ""}" ${reason ? 'disabled data-tip="' + reason + '"' : ""}>${body}</button>`;
}
const slotFor = (k: string): Part =>
  isHead(k) ? "head" : k === "wood" ? "handle" : "cord";
function repairBoard(parts: AxeParts, part: Part) {
  const rows = order.map((k) => {
    const c = parts[k],
      label = labels[k],
      level = alertLevel(c.hp, c.max);
    const text = c.hp ? c.hp + "/" + c.max : "Worn out";
    const image = c.id === "wood" ? "branch" : c.id;
    return `<button data-op="repairSlot:${k}" data-wear="${level}" aria-pressed="${k === part}">${art(image)}
      <span><b>${label}</b><small>${text}</small><progress value="${c.hp}" max="${c.max}"></progress></span></button>`;
  });
  const layers = order
    .map(
      (k) =>
        `<span data-piece="${k}" data-wear="${alertLevel(parts[k].hp, parts[k].max)}">${art(axeTemplate.parts[parts[k].id].layer)}</span>`,
    )
    .join("");
  return `<div class="axe-board"><div class="repair-slots">${rows.join("")}</div><div class="axe-drawing"><div class="axe-motion" aria-hidden="true">${layers}</div></div></div>`;
}

export function maintenance(
  parent: HTMLDialogElement,
  player: () => Player,
  send: (op: string, key: string, i: number, x?: number) => void,
  guide: (target: RecipeTarget) => void,
) {
  const dialog = document.createElement("dialog");
  dialog.className = "repair-dialog inventory-shell";
  document.body.append(dialog);
  let target: RepairTarget | undefined,
    part: Part = "cord",
    cord: Cord = "plantCord",
    confirm = false,
    last = "",
    holding = false;
  function close() {
    if (!target) return;
    target = undefined;
    dialog.close();
    dialog.innerHTML = "";
    last = "";
    holding = false;
  }
  function open(t: RepairTarget) {
    const c = condition(player(), t);
    if (!c?.parts) return;
    target = t;
    confirm = false;
    const parts = c.parts;
    part =
      t.part ??
      (c.service
        ? slotFor(c.service.key)
        : order.reduce((a, b) =>
            parts[a].hp / parts[a].max <= parts[b].hp / parts[b].max ? a : b,
          ));
    cord =
      t.binding ??
      (c.service && isCord(c.service.key) ? c.service.key : parts.cord.id);
    selectSlot();
    refresh();
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  function replace(active: boolean) {
    holding = active;
    if (!active) return send("stopService", "", -1);
    if (!target) return;
    const { tool, index, residentSlot } = target;
    const c = condition(player(), target);
    if (!c?.parts) return;
    const key = part === "cord" ? cord : c.parts[part].id;
    send(
      "serviceTool",
      tool + ":" + key + (residentSlot ? ":resident:" + residentSlot : ""),
      index,
    );
  }
  function refresh() {
    if (!target) return;
    const p = player(),
      c = condition(p, target);
    if (!c?.parts || !parent.open || p.dead) return close();
    const { tool, index, residentSlot } = target;
    const parts = c.parts,
      old = parts[part],
      key = part === "cord" ? cord : old.id;
    const title =
      key === "wood"
        ? "Branch"
        : isCord(key)
          ? bindingName(key)
          : materialName(key);
    const lock = axeServiceLock(p, key, index, tool, residentSlot);
    const full = old.hp === old.max && old.id === key;
    const next = freshPiece(key, false, tool);
    const limit = order.reduce((a, b) =>
      (a === part ? next.hp : parts[a].hp) <=
      (b === part ? next.hp : parts[b].hp)
        ? a
        : b,
    );
    const uses = limit === part ? next.hp : parts[limit].hp;
    const job = c.service?.key === key ? c.service : undefined;
    const owned = available(p, key);
    const reason = lock || (p.craft ? "Finish or cancel current work" : "");
    const canManage = !residentSlot && index !== -2;
    const removeLock = axeServiceLock(p, "disassemble", index, tool);
    const notice =
      c.service && !job
        ? "Changing parts resets unfinished installation."
        : full
          ? ""
          : part === "cord" && old.hp
            ? "The current binding will be consumed."
            : old.hp
              ? "The old " +
                labels[part].toLowerCase() +
                " keeps its wear for your next assembly."
              : "";
    const body = `<h2 id="repair-title">${toolNames[tool]}${action("backRepair", "Close", icon(X))}</h2>
      <div class="axe-plan" data-tool="${tool}"><section class="tool-recipe">
      ${repairBoard(parts, part)}
      <div class="repair-choice">${art(key === "wood" ? "branch" : key)}
      <span><b>${title}</b><small>${full ? "Full condition" : owned ? owned + " ready" : "Replacement needed"}</small></span>
      ${part === "cord" ? partArrow("cord", "Binding", !!p.craft) : ""}</div>
      ${!full && (!owned || p.craft) ? '<div class="axe-process-card">' + componentPath(p, part, cord, action, tool, true) + "</div>" : ""}
      ${notice ? '<small class="repair-notice">' + notice + "</small>" : ""}
      ${
        full
          ? ""
          : `<div class="install-part">
      <span><b>${uses} uses after repair</b><small>${labels[limit]} limits use${next.hp > uses ? " · " + (next.hp - uses) + " left on new " + labels[part].toLowerCase() : ""}</small></span>
      ${action("holdService:" + key, "Hold to replace " + title, craftFace(key === "wood" ? "branch" : key,holding && job ? "" : job ? "Resume" : "Hold to replace",!!job), reason)}
      <progress aria-label="Installation" max="${serviceTicks}"></progress>
      </div>`
      }
      ${reason && !full && lock !== "Missing replacement" && !p.craft ? '<small class="repair-notice">' + reason + "</small>" : ""}
      </section></div>
      ${
        canManage
          ? `<div class="gear-actions">${
              confirm
                ? "Discard the binding and worn-out parts?" +
                  action(
                    "axeService:disassemble",
                    "Confirm disassembly",
                    undefined,
                    removeLock,
                  ) +
                  action("keepParts", "Cancel")
                : action(
                    index === -1 ? "removeGear" : "wearGear",
                    index === -1 ? "Unequip" : "Equip",
                    undefined,
                    index === -1 && !space(p) ? "Free a pack slot" : "",
                  ) + action("askParts", "Disassemble", undefined, removeLock)
            }</div>`
          : ""
      }`;
    if (last !== body) {
      const focus =
        dialog.querySelector<HTMLButtonElement>("button:focus")?.dataset.op;
      dialog.innerHTML = last = body;
      if (focus)
        dialog
          .querySelector<HTMLButtonElement>(
            '[data-op="' + CSS.escape(focus) + '"]',
          )
          ?.focus({ preventScroll: true });
    }
    const bar = dialog.querySelector<HTMLProgressElement>(
      ".install-part progress",
    );
    if (bar) {bar.value = job?.elapsed ?? 0;paintCraftRing(dialog,bar.position);}
    const gauge = dialog.querySelector<HTMLProgressElement>(
      ".part-progress progress",
    );
    if (gauge && p.craft) {
      gauge.value = p.craft.elapsed;
      paintCraftRing(dialog,gauge.position);
      dialog.querySelector("output")!.value =
        Math.floor(gauge.position * 100) + "%";
    }
  }
  dialog.setAttribute("aria-labelledby", "repair-title");
  dialog.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  dialog.onkeydown = (e) => e.stopPropagation();
  parent.addEventListener("close", close);
  dialog.onclick = (e) => {
    e.stopPropagation();
    const button = (e.target as Element).closest("button");
    if (!button || button.disabled || !target) return;
    const [op, k, n] = button.dataset.op!.split(":");
    const { index, tool } = target,
      p = player();
    const c = condition(p, target);
    if (!c?.parts || op === "backRepair") return close();
    if (op === "repairSlot" && order.some((id) => id === k)) {
      part = k as Part;
      selectSlot();
    } else if (op === "pickPart") {
      const parts = c.parts;
      return chooseBinding(button, p, tool, refresh, {
        current: cord,
        life: (id) =>
          Math.min(
            parts.head.hp,
            parts.handle.hp,
            freshPiece(id, false, tool).max,
          ),
        choose: (id) => {
          cord = id;
          selectSlot();
        },
      });
    } else if (op === "partCount" || op === "partStep")
      chooseAxePart(op, k, Number(n));
    else if (op === "findPart") {
      const a = axeGuide(k, Number(n), tool);
      if (a) {
        a.repair = { ...target, part, binding: cord };
        close();
        guide(a);
      }
      return;
    } else if (op === "cancelCraft") send(op, "", -1);
    else if (op === "askParts" || op === "keepParts")
      confirm = op === "askParts";
    else if (op === "axeService" && confirm && k === "disassemble") {
      send("serviceTool", tool + ":disassemble", index);
      confirm = false;
    } else if (op === "wearGear" || op === "removeGear") {
      send(op === "wearGear" ? "equip" : "unequip", tool, index, firstFree(p));
      return close();
    }
    refresh();
  };
  return { active: () => !!target, refresh, open, close, replace };
}
