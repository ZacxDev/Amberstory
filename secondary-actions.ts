import type { Action } from "./control-map";
import { ArrowUpFromLine, RotateCw, Swords, FlipHorizontal2 } from "lucide";
import { icon } from "./icons";
import "./secondary-actions.css";

const storage = "maple.actions.1";
const labels = { roll: "Roll", jump: "Jump", toggleWeapon: "Weapon" };
type Secondary = keyof typeof labels;
const keys = Object.keys(labels) as Secondary[];
const icons = {
  roll: icon(RotateCw),
  jump: icon(ArrowUpFromLine),
  toggleWeapon: icon(Swords),
};
const initial = () => ({ order: [...keys], hidden: [] as Secondary[] });
function load() {
  try {
    const parsed = JSON.parse(localStorage.getItem(storage) || "null");
    if (
      Array.isArray(parsed?.order) &&
      parsed.order.length === keys.length &&
      keys.every((k) => parsed.order.includes(k)) &&
      Array.isArray(parsed.hidden)
    )
      return {
        order: parsed.order as Secondary[],
        hidden: keys.filter((k) => parsed.hidden.includes(k)),
      };
  } catch {}
  return initial();
}
let prefs = load();
export const secondaryButtons = (touch = false) =>
  keys
    .map(
      (k) =>
        `<button ${touch ? "data-touch-action" : "data-op"}="${k}" data-secondary="${k}" aria-label="${labels[k]}">${icons[k]}<b>${labels[k]}</b><small></small></button>`,
    )
    .join("");
export function applyLayout() {
  document
    .querySelectorAll<HTMLButtonElement>("[data-secondary]")
    .forEach((el) => {
      const k = el.dataset.secondary as Secondary;
      el.style.order = String(prefs.order.indexOf(k));
      el.hidden = prefs.hidden.includes(k);
    });
}
export function layoutPanel() {
  return `<fieldset class="secondary-layout"><legend>Action buttons</legend>
    ${prefs.order
      .map(
        (
          k,
          i,
        ) => `<div><label><input type="checkbox" data-visible="${k}" ${prefs.hidden.includes(k) ? "" : "checked"}>${labels[k]}</label>
      <button data-shift="${k}" value="-1" aria-label="Move ${labels[k]} earlier" ${!i ? "disabled" : ""}>↑</button>
      <button data-shift="${k}" value="1" aria-label="Move ${labels[k]} later" ${i === keys.length - 1 ? "disabled" : ""}>↓</button></div>`,
      )
      .join("")}
      <button data-reset-actions>Reset buttons</button></fieldset>`;
}
export function changeLayout(el: HTMLButtonElement | HTMLInputElement) {
  if (el instanceof HTMLInputElement) {
    const k = el.dataset.visible as Secondary;
    prefs.hidden = prefs.hidden.filter((id) => id !== k);
    if (!el.checked) prefs.hidden.push(k);
  } else if (el.dataset.shift) {
    const i = prefs.order.indexOf(el.dataset.shift as Secondary),
      j = i + Number(el.value);
    if (i < 0 || !prefs.order[j]) return;
    [prefs.order[i], prefs.order[j]] = [prefs.order[j], prefs.order[i]];
  } else prefs = initial();
  try {
    localStorage.setItem(storage, JSON.stringify(prefs));
  } catch {}
  applyLayout();
}

export function actionHints(
  hint: (a: Action) => string,
  keyboard: (a: Action) => string,
  flip: boolean,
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
        title + (key ? " (" + key + ")" : "") + " · Right-click to rebind";
      button.setAttribute("aria-label", title);
      button.setAttribute("aria-keyshortcuts", keyboard(action));
      button.querySelector("small")!.textContent = key;
      if (k === "toggleWeapon") {
        button.querySelector("svg")!.outerHTML =
          action === "flip" ? icon(FlipHorizontal2) : icons.toggleWeapon;
        button.querySelector("b")!.textContent =
          action === "flip" ? "Flip" : labels[k];
      }
    });
}
