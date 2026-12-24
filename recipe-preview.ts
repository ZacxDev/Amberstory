import { isCord } from "./axe-model";
import { recipeStats } from "./recipe-stats";
import type { Player } from "./world";
import "./recipe-preview.css";

export function recipePicture(key: string, label: string, html: string) {
  return html.replace(
    "<img ",
    `<img role="button" data-recipe-preview="${key}" tabindex="0" aria-label="Compare ${label}" `,
  );
}

// Keep the preview in the top layer so scrolling recipe panels never clip it.
// A fresh render may replace the image, especially while a batch is running.
export function bindRecipePreview(
  modal: HTMLDialogElement,
  player: () => Player,
) {
  const tip = document.createElement("div");
  tip.id = "recipe-preview";
  tip.popover = "manual";
  tip.setAttribute("role", "tooltip");
  document.body.append(tip);
  let target: HTMLElement | undefined,
    pinned = false;
  const source = (e: Event) =>
    e.target instanceof Element
      ? e.target.closest<HTMLElement>("[data-recipe-preview]")
      : null;
  function close() {
    target?.removeAttribute("aria-describedby");
    target = undefined;
    pinned = false;
    if (tip.matches(":popover-open")) tip.hidePopover();
  }
  function line(tag: string, text: string, kind = "") {
    const el = document.createElement(tag);
    if (kind) el.className = kind;
    el.textContent = text;
    tip.append(el);
  }
  function show(img: HTMLElement) {
    const cord = img.closest<HTMLElement>("[data-axe-cord]")?.dataset.axeCord;
    const info = recipeStats(player(), img.dataset.recipePreview!, cord && isCord(cord) ? cord : undefined);
    if (!info) return;
    if (target !== img) close();
    target = img;
    img.setAttribute("aria-describedby", tip.id);
    tip.replaceChildren();
    line("strong", info.name);
    line("small", info.detail);
    if (info.equipped) {
      line("div", "Equipped · " + info.equipped, "equipped");
      const grid = document.createElement("div");
      grid.className = "recipe-values";
      function cell(text: string, cls = "") {
        const el = document.createElement("span");
        el.textContent = text;
        el.className = cls;
        grid.append(el);
      }
      cell("Stat", "label");
      cell("Worn", "label");
      cell("Recipe", "label");
      for (const row of info.rows) {
        cell(row.label);
        cell(row.old);
        cell(row.now, row.delta > 0 ? "gain" : row.delta < 0 ? "loss" : "");
      }
      tip.append(grid);
    }
    if (info.note) line("small", info.note);
    if (info.ranges.length) line("small", info.ranges.join(" · "), "rolls");
    if (!tip.matches(":popover-open")) tip.showPopover();
    const box = img.getBoundingClientRect();
    const right = box.right + 10;
    const left = box.left - tip.offsetWidth - 10;
    const x =
      right + tip.offsetWidth < innerWidth - 8
        ? right
        : left > 8
          ? left
          : Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, box.left));
    const beside = x > box.right || x + tip.offsetWidth < box.left;
    const y = beside
      ? box.top
      : box.top > tip.offsetHeight + 12
        ? box.top - tip.offsetHeight - 8
        : box.bottom + 8;
    tip.style.left = x + "px";
    tip.style.top =
      Math.max(8, Math.min(innerHeight - tip.offsetHeight - 8, y)) + "px";
  }
  modal.addEventListener("pointerover", (e) => {
    const img = source(e);
    if (img && !pinned && e.pointerType !== "touch") show(img);
  });
  modal.addEventListener("pointerout", (e) => {
    if (!pinned && source(e) === target && document.activeElement !== target)
      close();
  });
  modal.addEventListener("focusin", (e) => {
    const img = source(e);
    if (img) show(img);
    else close();
  });
  modal.addEventListener("focusout", (e) => {
    if (source(e) === target) close();
  });
  modal.addEventListener("pointerdown", (e) => {
    if (source(e) !== target) close();
  });
  modal.addEventListener("click", (e) => {
    const img = source(e);
    if (!img) return;
    e.stopPropagation();
    if (pinned && img === target) close();
    else {
      show(img);
      pinned = true;
    }
  });
  modal.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && target) {
      close();
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    const img = source(e);
    if (!img || !["Enter", " "].includes(e.key)) return;
    e.stopPropagation();
    e.preventDefault();
    if (!e.repeat) img.click();
  });
  modal.addEventListener("close", close);
  modal.addEventListener("scroll", close, true);
  window.addEventListener("resize", close);
  new MutationObserver(() => {
    if (!target || target.isConnected) return;
    const img = modal.querySelector<HTMLElement>(
      '[data-recipe-preview="' + target.dataset.recipePreview + '"]',
    );
    if (!img) return close();
    const keep = pinned;
    show(img);
    pinned = keep;
  }).observe(modal, { childList: true, subtree: true });
}
