// The mirror and the inspector preview only borrow the player's appearance.
// Trying on an item never issues an inventory command or edits a live slot.
import { renderAvatar, type Frame } from "./avatar";
import { appearanceKey, type AvatarGear } from "./worn-detail";
import { playerAppearance } from "./player-appearance";
import { catalog, isTool, type Item, type Slot } from "./equipment";
import type { Gear } from "./gear";
import { isMaterial, type Stack } from "./inventory";
import { maxUses } from "./tools";
import type { Player } from "./world";

type Candidate = { id: Item; gear?: Gear; tool?: Stack["tool"] };
function tryOn(base: AvatarGear, item: Candidate): AvatarGear {
  const { id, gear, tool } = item;
  const slot = catalog[id].slot;
  const condition =
    gear?.maxDurability && gear.durability !== undefined
      ? gear.durability / gear.maxDurability
      : tool && isTool(id)
        ? tool.hp / maxUses(id, tool)
        : 1;
  return {
    ...base,
    equipped: { ...base.equipped, [slot]: id },
    worn: { ...base.worn, [slot]: gear },
    wear: { ...base.wear, [slot]: condition },
    cords: { ...base.cords, [slot]: tool?.parts?.cord.id },
    bow: id === "bow" ? id : base.bow,
    melee: slot === "spear" || isTool(id) ? id : base.melee,
  };
}
const views = ["front", "side", "back"] as const;
const poses = ["idle", "walk", "ready"] as const;
type Pose = (typeof poses)[number];

export const mirrorMarkup = `<div class="mirror" aria-label="Drop equipment on your character">
  <canvas width="560" height="316" class="doll-avatar" role="img" aria-label="Equipped character"></canvas>
</div>`;
export const mirrorTools = `<div class="mirror-tools">
  <div class="mirror-turn">
    <button type="button" data-turn="-1" aria-label="Previous angle">‹</button>
    <span aria-live="polite">Front</span>
    <button type="button" data-turn="1" aria-label="Next angle">›</button>
  </div>
  <div role="group" aria-label="Character pose">
    ${poses.map((pose, i) => `<button type="button" data-pose="${pose}" aria-pressed="${!i}">${["Idle", "Walk", "Ready"][i]}</button>`).join("")}
  </div>
</div>`;

// Fit the actual painted bounds inside the arch, preserving the canvas aspect
// ratio. Wide bows and spears need extra room on one side of the character.
function fit(canvas: HTMLCanvasElement) {
  const { width: w, height: h } = canvas;
  const pixels = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  let min = w,
    max = 0;
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; y++) {
      if (pixels[(y * w + x) * 4 + 3] < 36) continue;
      min = Math.min(min, x);
      max = Math.max(max, x);
      break;
    }
  return { left: min, right: max };
}
function frames(
  p: Player,
  item: Candidate | undefined,
  view: Frame["view"],
  pose: Pose,
) {
  const { look, gear: base } = playerAppearance(p);
  const gear = item ? tryOn(base, item) : base;
  gear.rangedReady =
    item?.id === "bow" || (!item && p.weaponMode === "ranged" && !!gear.bow);
  const action = pose === "ready" ? "ready" : "";
  const key = [appearanceKey(look, gear), view, pose, action].join("|");
  function build() {
    const steps = pose === "walk" ? [0, 1, -1] : [0];
    const images = steps.map((step) =>
      renderAvatar(look, { view, step, phase: 0, action }, gear),
    );
    const bounds = images.map(fit);
    const left = Math.min(...bounds.map((b) => b.left));
    const right = Math.max(...bounds.map((b) => b.right));
    const width = Math.min(images[0].width, Math.max(100, right - left + 12));
    return { key, images, width, x: (left + right - width) / 2 };
  }
  return { key, build };
}
type Film = ReturnType<ReturnType<typeof frames>["build"]>;
function paint(canvas: HTMLCanvasElement, film: Film, index: number) {
  const src = film.images[index];
  canvas.width = film.width;
  canvas.height = src.height;
  canvas.getContext("2d")!.drawImage(src, -film.x, 0);
  canvas.dataset.frame = String(index);
}

export function inspectPreview(
  dialog: HTMLDialogElement,
  p: Player,
  item: Candidate,
) {
  const details = document.createElement("details");
  details.className = "try-gear";
  details.innerHTML = "<summary>Try on</summary><div></div>";
  details.ontoggle = () => {
    if (!details.open || details.querySelector("canvas")) return;
    for (const view of views) {
      const canvas = document.createElement("canvas");
      const pose =
        item.id === "bow" ||
        isTool(item.id) ||
        catalog[item.id].slot === "spear"
          ? "ready"
          : "idle";
      paint(canvas, frames(p, item, view, pose).build(), 0);
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", view + " preview");
      details.querySelector("div")!.append(canvas);
    }
  };
  dialog.querySelector(".gear-management")?.before(details);
}

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let viewIndex = 0,
  pose: Pose = "idle",
  film: Film | undefined;
let current: Player;
let painted: HTMLCanvasElement | undefined;
let timer = 0;
function update(modal: HTMLDialogElement, source?: HTMLElement) {
  const canvas = modal.querySelector<HTMLCanvasElement>(".doll-avatar");
  if (!canvas || !modal.open) return;
  let item: Candidate | undefined;
  let slot: Slot | undefined;
  if (source?.dataset.item && !isMaterial(source.dataset.item)) {
    const stack = current.bag[Number(source.dataset.cell)];
    if (
      stack &&
      stack.id === source.dataset.item &&
      !isMaterial(stack.id) &&
      stack.gear?.uid === source.dataset.gear
    ) {
      item = { ...stack, id: stack.id };
      slot = catalog[item.id].slot;
    }
  }
  const action =
    item && (item.id === "bow" || isTool(item.id) || slot === "spear")
      ? "ready"
      : pose;
  const view = views[viewIndex];
  const next = frames(current, item, view, action);
  const changed =
    canvas !== painted ||
    film?.key !== next.key ||
    canvas.dataset.candidate !== source?.dataset.cell;
  if (!changed) return;
  clearInterval(timer);
  painted = canvas;
  if (!film || film.key !== next.key) film = next.build();
  const animation = film;
  paint(canvas, animation, 0);
  if (action === "walk" && !reduced.matches) {
    let step = 0;
    timer = window.setInterval(() => {
      if (!modal.open || !canvas.isConnected || reduced.matches) {
        clearInterval(timer);
        return;
      }
      paint(canvas, animation, [0, 1, 0, 2][++step % 4]);
    }, 160);
  }
  if (item) canvas.dataset.candidate = source!.dataset.cell!;
  else delete canvas.dataset.candidate;
  canvas.dataset.pose = action;
  canvas.dataset.view = view;
  canvas.setAttribute(
    "aria-label",
    item ? "Preview · " + catalog[item.id].name : "Equipped character",
  );
  modal.querySelector(".doll-heading strong")!.textContent = item ? "Preview" : "Equipped";
  modal.querySelector(".mirror-turn span")!.textContent =
    view[0].toUpperCase() + view.slice(1);
  for (const button of modal.querySelectorAll<HTMLElement>(
    ".mirror-tools [data-pose]",
  ))
    button.setAttribute("aria-pressed", String(button.dataset.pose === action));
  for (const target of modal.querySelectorAll<HTMLElement>(
    ".equipment-pane .slot",
  ))
    target.classList.toggle(
      "try-slot",
      !!slot && (target.dataset.equipSlot ?? target.dataset.toolSlot) === slot,
    );
}

const packCell = ".pack-pane [data-cell][data-inspect]";
let bound = false;
let candidate: HTMLElement | undefined;
export function updateEquipmentPreview(modal: HTMLDialogElement, p: Player) {
  current = p;
  if (!bound) {
    bound = true;
    function preview(source?: HTMLElement) {
      candidate = source;
      update(modal, candidate);
    }
    modal.addEventListener("click", (e) => {
      const button = (e.target as Element).closest<HTMLElement>(
        ".mirror-tools button",
      );
      if (!button) return;
      if (button.dataset.turn)
        viewIndex =
          (viewIndex + Number(button.dataset.turn) + views.length) %
          views.length;
      if (button.dataset.pose) pose = button.dataset.pose as Pose;
      preview();
    });
    modal.addEventListener("pointerover", (e) => {
      if (e.pointerType === "touch" || e.buttons) return;
      const source = (e.target as Element).closest<HTMLElement>(packCell);
      if (source) preview(source);
    });
    modal.addEventListener("pointerout", (e) => {
      if (candidate && !candidate.contains(e.relatedTarget as Node | null))
        preview();
    });
    modal.addEventListener("focusin", (e) => {
      const cell = (e.target as Element).closest<HTMLElement>(packCell);
      if (cell) preview(cell);
    });
    modal.addEventListener("focusout", () => {
      if (candidate) preview();
    });
    modal.addEventListener(
      "pointerdown",
      () => {
        if (candidate) preview();
      },
      true,
    );
    modal.addEventListener("close", () => {
      clearInterval(timer);
      film = painted = candidate = undefined;
      viewIndex = 0;
      pose = "idle";
    });
  }
  if (!candidate?.isConnected) candidate = undefined;
  update(modal, candidate);
}
