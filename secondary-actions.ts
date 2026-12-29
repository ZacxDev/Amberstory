import type { Action } from "./control-map";
import {
  Hand,
  Shield,
  Backpack,
  RotateCw,
  Swords,
  FlipHorizontal2,
} from "lucide";
import { icon } from "./icons";
import "./secondary-actions.css";

const storage = "maple.actions.1";
const labels = { roll: "Roll", jump: "Jump", toggleWeapon: "Weapon" };
type Secondary = keyof typeof labels;
const keys = Object.keys(labels) as Secondary[];
const icons = {
  roll: icon(RotateCw),
  jump: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13" cy="4" r="2" fill="currentColor"/><path d="M4 6l7 4 7-8M11 10l-2 5 6-1 3 5M9 15l-4 3-3-3M4 22h16"/></svg>`,
  toggleWeapon: icon(Swords),
};
const touchKeys = ["use", "pickup", "guard", ...keys] as const;
type Tile = (typeof touchKeys)[number];
type Layout = { order: Tile[]; hidden: Tile[] };
const tileNames = { use: "Use", pickup: "Pick up", guard: "Guard", ...labels };
const artwork = {
  use: icon(Hand),
  pickup: icon(Backpack),
  guard: icon(Shield),
  ...icons,
};
const keyFor = (touch: boolean) => (touch ? "maple.actions.touch.1" : storage);
function load(touch: boolean): Layout {
  const all: readonly Tile[] = touch ? touchKeys : keys;
  try {
    const saved = JSON.parse(localStorage.getItem(keyFor(touch)) || "null");
    if (
      Array.isArray(saved?.order) &&
      Array.isArray(saved.hidden) &&
      saved.order.length === all.length &&
      all.every((k) => saved.order.includes(k))
    )
      return {
        order: saved.order,
        hidden: all.filter((k) => saved.hidden.includes(k)),
      };
  } catch {}
  if (touch) {
    const old = load(false);
    return {
      order: ["use", "pickup", "guard", ...old.order],
      hidden: old.hidden,
    };
  }
  return { order: [...keys], hidden: [] };
}
const layouts = { touch: load(true), keyboard: load(false) };
export const secondaryButtons = (touch = false) =>
  keys
    .map(
      (k) =>
        `<button ${touch ? "data-touch-action" : "data-op"}="${k}" data-secondary="${k}" aria-label="${labels[k]}">${icons[k]}${k === "toggleWeapon" ? '<span class="weapon-pictures"></span>' : ""}<small></small></button>`,
    )
    .join("");
export function applyLayout() {
  for (const touch of [false, true]) {
    const layout = touch ? layouts.touch : layouts.keyboard;
    for (const el of document.querySelectorAll<HTMLButtonElement>(
      touch ? "#touch-pad [data-touch-action]" : "#moves [data-secondary]",
    )) {
      const key = (el.dataset.touchAction ?? el.dataset.secondary) as Tile;
      el.style.order = String(layout.order.indexOf(key));
      el.hidden = layout.hidden.includes(key);
    }
  }
}
export function layoutPanel(touch = false) {
  const layout = touch ? layouts.touch : layouts.keyboard;
  function lane(hidden: boolean) {
    const items = layout.order.filter(
      (k) => layout.hidden.includes(k) === hidden,
    );
    return `<div class="layout-lane" data-lane="${hidden ? "hidden" : "visible"}">
      <strong>${hidden ? "Hidden" : touch ? "Touch pad" : "Action bar"}</strong>
      <div>${items.map((k) => `<button type="button" data-tile="${k}" aria-pressed="false">${artwork[k]}<span>${tileNames[k]}</span></button>`).join("")}
      ${!items.length ? '<span class="layout-empty">Drop here</span>' : ""}</div>
      <button type="button" class="lane-end" data-end>${hidden ? "Hide" : "Show"}</button></div>`;
  }
  return `<div class="secondary-layout" data-layout="${touch ? "touch" : "keyboard"}">
    <div class="layout-title"><b>Action buttons</b><button data-reset-actions>Reset</button></div>
    <small role="status">Drag to rearrange, or select a button and its destination.</small>
    <div class="layout-board">${lane(false)}${lane(true)}</div></div>`;
}

export function bindLayout(root: HTMLElement) {
  let drag:
    | { tile: HTMLElement; x: number; y: number; id: number; moving: boolean }
    | undefined;
  const selected = (board: HTMLElement) =>
    board.querySelector<HTMLElement>("[data-tile][aria-pressed=true]");
  function update(
    board: HTMLElement,
    source?: HTMLElement,
    dest?: HTMLElement,
  ) {
    const touch = board.dataset.layout === "touch";
    const device = touch ? "touch" : "keyboard";
    const layout = layouts[device];
    const key = source?.dataset.tile as Tile;
    const target = dest?.dataset.tile as Tile;
    const lane = dest?.closest<HTMLElement>("[data-lane]");
    if (!source)
      layouts[device] = {
        order: touch ? [...touchKeys] : [...keys],
        hidden: [],
      };
    else if (!lane || key === target) return;
    else {
      const hide = lane.dataset.lane === "hidden";
      const i = layout.order.indexOf(key),
        j = layout.order.indexOf(target);
      layout.order.splice(i, 1);
      layout.order.splice(j < 0 ? layout.order.length : j, 0, key);
      layout.hidden = layout.hidden.filter((k) => k !== key);
      if (hide) layout.hidden.push(key);
    }
    try {
      // Snapshot the old shared layout before the first keyboard-only edit.
      if (!touch && !localStorage.getItem(keyFor(true)))
        localStorage.setItem(keyFor(true), JSON.stringify(layouts.touch));
      localStorage.setItem(keyFor(touch), JSON.stringify(layouts[device]));
    } catch {}
    applyLayout();
    const parent = board.parentElement!;
    board.outerHTML = layoutPanel(touch);
    parent
      .querySelector<HTMLElement>(
        key ? '[data-tile="' + key + '"]' : "[data-reset-actions]",
      )
      ?.focus({ preventScroll: true });
  }
  root.addEventListener("pointerdown", (e) => {
    const tile = (e.target as Element).closest<HTMLElement>("[data-tile]");
    if (!tile || e.button || drag) return;
    tile.setPointerCapture(e.pointerId);
    drag = { tile, x: e.clientX, y: e.clientY, id: e.pointerId, moving: false };
  });
  function destination(e: PointerEvent) {
    return document
      .elementFromPoint(e.clientX, e.clientY)
      ?.closest<HTMLElement>("[data-tile],[data-lane]");
  }
  root.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const x = e.clientX - drag.x,
      y = e.clientY - drag.y;
    if (!drag.moving && Math.hypot(x, y) < 6) return;
    drag.moving = true;
    drag.tile.classList.add("dragging");
    drag.tile.style.transform = "translate(" + x + "px," + y + "px)";
    root.querySelector(".layout-target")?.classList.remove("layout-target");
    destination(e)?.classList.add("layout-target");
  });
  function end(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return;
    const { tile, moving } = drag;
    drag = undefined;
    const dest = destination(e);
    root.querySelector(".layout-target")?.classList.remove("layout-target");
    tile.classList.remove("dragging");
    tile.style.transform = "";
    const board = tile.closest<HTMLElement>("[data-layout]");
    if (
      moving &&
      e.type === "pointerup" &&
      board &&
      dest &&
      board.contains(dest)
    )
      update(board, tile, dest);
  }
  for (const event of [
    "pointerup",
    "pointercancel",
    "lostpointercapture",
  ] as const)
    root.addEventListener(event, end);
  root.addEventListener("click", (e) => {
    const dest = (e.target as Element).closest<HTMLElement>(
      "[data-tile],[data-lane],[data-reset-actions]",
    );
    const board = dest?.closest<HTMLElement>("[data-layout]");
    if (!board || !dest) return;
    e.stopPropagation();
    if (dest.hasAttribute("data-reset-actions")) return update(board);
    const from = selected(board);
    if (from && from !== dest) return update(board, from, dest);
    if (!dest.dataset.tile) return;
    dest.setAttribute("aria-pressed", String(!from));
    board.classList.toggle("choosing", !from);
    board.querySelector("small")!.textContent = from
      ? "Drag or select a button to move it."
      : "Choose a new position, Hide or Show.";
  });
}
export function actionHints(
  hint: (a: Action) => string,
  keyboard: (a: Action) => string,
  flip: boolean,
  pad = false,
) {
  document
    .querySelectorAll<HTMLButtonElement>("[data-secondary]")
    .forEach((button) => {
      const k = button.dataset.secondary as Secondary;
      const action = flip && k === "toggleWeapon" ? "flip" : k;
      const title =
        action === "flip"
          ? "Flip"
          : k === "toggleWeapon"
            ? "Switch melee / ranged"
            : labels[k];
      const key = hint(action);
      button.dataset.tip =
        title +
        (key ? " (" + key + ")" : "") +
        (pad ? "" : " · Right-click to rebind");
      button.setAttribute("aria-label", title);
      button.setAttribute("aria-keyshortcuts", keyboard(action));
      button.querySelector("small")!.textContent = key;
      if (k === "toggleWeapon") {
        button.querySelector("svg")!.outerHTML =
          action === "flip" ? icon(FlipHorizontal2) : icons.toggleWeapon;
      }
    });
}
