import { Check, ChevronDown, X } from "lucide";
import { art, icon } from "./icons";
import "./component-picker.css";

export type PartOption<T extends string> = {
  id: T;
  name: string;
  image: string;
  stats: string;
  availability: string;
  ready: boolean;
  craftable: boolean;
};

export function partArrow(slot: string, label: string, locked: boolean) {
  const tip = locked
    ? "Finish or cancel the current craft first"
    : "Choose " + label.toLowerCase();
  return `<button type="button" class="part-arrow-button" data-op="pickPart:${slot}"
    aria-haspopup="dialog" aria-label="${tip}" data-tip="${tip}" ${locked ? "disabled" : ""}>${icon(ChevronDown)}</button>`;
}

// A separate dialog keeps comparisons out of the recipe's layout and prevents
// a dismissing tap from beginning a hold on the surface underneath it.
export function pickComponent<T extends string>(
  trigger: HTMLButtonElement,
  title: string,
  options: PartOption<T>[],
  current: T,
  preview: (id?: T) => void,
  select: (id: T) => void,
) {
  const parent = trigger.closest("dialog")!;
  const picker = document.createElement("dialog");
  picker.className = "component-picker";
  picker.setAttribute("aria-label", title);
  picker.innerHTML = `<h2>${title}<button type="button" data-close aria-label="Close">${icon(X)}</button></h2>
    <div class="material-choices">${options
      .map(
        (o) =>
          `<button type="button" class="part-option" data-choice="${o.id}" aria-pressed="${o.id === current}">
        ${art(o.image)}
        <span><b>${o.name}</b><small>${o.stats}</small>
        <small class="part-source" data-available="${o.ready || o.craftable}">${o.availability}</small></span>
        ${o.id === current ? icon(Check) : ""}
      </button>`,
      )
      .join("")}</div>`;
  document.body.append(picker);
  const buttons = [
    ...picker.querySelectorAll<HTMLButtonElement>("[data-choice]"),
  ];
  const selected = buttons.find((b) => b.dataset.choice === current)!;
  selected.autofocus = true;
  const close = () => picker.close();
  const position = () => {
    if (!trigger.isConnected) return close();
    const box = trigger.getBoundingClientRect();
    const mobile = innerWidth <= 660;
    const left = mobile
      ? (innerWidth - picker.offsetWidth) / 2
      : box.left + box.width / 2 - picker.offsetWidth / 2;
    const bottom = innerHeight - picker.offsetHeight - 10;
    picker.style.left =
      Math.round(
        Math.max(8, Math.min(left, innerWidth - picker.offsetWidth - 8)),
      ) + "px";
    picker.style.top =
      Math.round(mobile ? bottom : Math.min(box.bottom + 6, bottom)) + "px";
  };
  parent.addEventListener("close", close);
  window.addEventListener("resize", position);
  picker.onclose = () => {
    preview();
    parent.removeEventListener("close", close);
    window.removeEventListener("resize", position);
    picker.remove();
  };
  picker.onclick = (e) => {
    e.stopPropagation();
    if (e.target === picker || (e.target as Element).closest("[data-close]"))
      close();
  };
  picker.onkeydown = (e) => {
    e.stopPropagation();
    const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      buttons[
        (i + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length
      ].focus();
    }
  };
  buttons.forEach((button, i) => {
    const id = options[i].id;
    button.onfocus = () => preview(id);
    button.onpointerenter = (e) => {
      if (e.pointerType !== "touch") preview(id);
    };
    button.onpointerleave = () => preview();
    button.onblur = () => preview();
    button.onclick = () => {
      close();
      select(id);
    };
  });
  picker.showModal();
  position();
}
