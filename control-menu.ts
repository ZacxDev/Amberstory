const takeAll = '[data-op^="takeAllLoot:"]';
const chestSlot = "[data-loot] [data-loot-slot]";
const packSlot = "[data-loot] [data-cell]";
const slot = chestSlot + "," + packSlot;
const focusable =
  "button:enabled,a[href],input:enabled,select:enabled,textarea:enabled,summary,[tabindex='0']";
const tabs =
  ".bag-tabs,.town-tabs,.book-tabs,.person-tabs,[role=tablist],.binding-tabs";
const visible = (el: HTMLElement) =>
  !el.matches(":disabled,[aria-disabled=true],[role=img]") &&
  !el.closest("[inert],[hidden]") &&
  el.getClientRects().length > 0 &&
  getComputedStyle(el).visibility === "visible";
function choices(dialog: HTMLElement) {
  return Array.from(
    dialog.querySelectorAll<HTMLElement>(focusable + "," + slot),
  ).filter(visible);
}
function craftAction(list: HTMLElement[]) {
  const inPlan = (selector: string) => list.find(el=>el.matches(".axe-plan "+selector));
  return inPlan('button[data-op^="holdComponent:"]') ??
    inPlan('button[data-op^="holdService:"]') ??
    inPlan('button[data-op^="craftTool:"]') ??
    inPlan('button[data-op^="makeComponent:"]') ??
    inPlan('.part-buttons > button[data-op^="partStep:"]') ??
    inPlan('.part-buttons > button[data-op^="findPart:"]');
}
export function focusCraftAction(dialog: HTMLElement) {
  if (!document.documentElement.classList.contains("pad-mode")) return false;
  const action = craftAction(choices(dialog));
  if (!action) return false;
  focus(action);
  return true;
}
// A live queue redraw may replace the grid several times per second.
// Keep the selected stack if the station and slot are still the same.
export function rememberStationFocus(dialog: HTMLElement) {
  if (!document.documentElement.classList.contains("pad-mode")) return;
  const grid = dialog.querySelector<HTMLElement>(".inventory-grid:has([data-service-drop],[data-rack])");
  const selected = grid?.querySelector<HTMLElement>("[data-cell]:focus,[data-service-worn]:focus");
  if (!grid || !selected) return;
  const key = selected.hasAttribute("data-cell") ? "data-cell" : "data-service-worn";
  const value = selected.getAttribute(key)!;
  const selector = '.inventory-grid[data-view="'+grid.dataset.view+'"] ['+key+'="'+CSS.escape(value)+'"]';
  return () => {
    const next = dialog.querySelector<HTMLElement>(selector);
    if (next && next.dataset.item === selected.dataset.item && visible(next))
      next.focus({preventScroll:true});
  };
}
function firstAction(list: HTMLElement[]) {
  const find = (selector: string) => list.find((el) => el.matches(selector));
  // Prefer the objective or an already occupied slot. Keep secondary links,
  // navigation, reset and destructive actions out of the initial selection.
  return (
    find('.game-settings [data-op=closeSettings]') ??
    find('.binding-grid.pad [data-bind-action]') ??
    find(takeAll) ??
    find(chestSlot) ??
    find('[data-hub][data-return]') ??
    find('[data-hub]') ??
    find('.pack-pane .cell[data-cell][data-fit="true"]') ??
    find('[data-service-worn][data-fit="true"]') ??
    find('[data-service-drop].occupied button:enabled,[data-rack]') ??
    craftAction(list) ??
    find(
      "[autofocus], [data-op=controls], [data-stick], .quantity input, .order-stepper input",
    ) ??
    find(
      "button:has(.quest-cue),.resident-target button,.guided-action button.primary",
    ) ??
    find(
      ".gear-management button:not([data-op^=drop]):not([data-op^=destroy]):not([data-op^=discard]),.part-option[aria-pressed=true],.cell[data-occupied],.cell[data-item][data-fit=true]",
    ) ??
    find(
      "[data-loot-slot][data-item],.pack-pane .cell[data-item],.equipment-pane [data-inspect][data-item]",
    ) ??
    find("button.primary,button[type=submit]") ??
    list.find(
      (el) =>
        !el.closest(
          tabs + ",h2,.multi-head,.atlas-bar,.gear-filters,.plan-filters",
        ) &&
        el.matches("button,input,select,summary,[role=button]") &&
        !el.matches(
          "[data-atlas],.atlas-corner,[data-op^=cancel],[data-op^=drop],[data-op^=delete],[data-op^=destroy],[data-binding=reset],[data-bind-reset]",
        ),
    ) ??
    list[0]
  );
}
function focus(el: HTMLElement) {
  el.focus({ preventScroll: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
}
// Preserve the physical slot when a transfer or room snapshot replaces the
// markup, even when the item occupying that slot has changed or disappeared.
export function rememberLootFocus(dialog: HTMLElement) {
  if (!document.documentElement.classList.contains("pad-mode")) return;
  const before = dialog.querySelector<HTMLElement>("[data-loot]")?.dataset.loot;
  const current = dialog.querySelector<HTMLElement>(".cell:focus");
  if (before && !current) return; // normal button restoration handles the toolbar
  const side = current?.hasAttribute("data-loot-slot")
    ? "data-loot-slot"
    : "data-cell";
  const index = current?.getAttribute(side);
  return () => {
    const grid = dialog.querySelector<HTMLElement>("[data-loot]");
    if (!grid) return;
    const same =
      before === grid.dataset.loot && index != null
        ? grid.querySelector<HTMLElement>(`[${side}="${CSS.escape(index)}"]`)
        : null;
    const next =
      same ??
      grid.querySelector<HTMLElement>(takeAll + ":enabled") ??
      grid.querySelector<HTMLElement>("[data-loot-slot]");
    next?.focus({ preventScroll: true });
  };
}

function lootStep(list: HTMLElement[], current: HTMLElement, button: number) {
  if (!current.closest("[data-loot]")) return false;
  const chest = list.filter((el) => el.matches(chestSlot));
  const pack = list.filter((el) => el.matches(packSlot));
  const inPack = current.matches(packSlot);
  const slots = inPack ? pack : chest;
  const index = slots.indexOf(current);
  const bar = !!current.closest(".loot-bar");
  if (index < 0 && !bar) return false;
  // Bumpers visit every physical slot, including gaps, without activating it.
  if (button === 4 || button === 5) {
    if (!slots.length) return true;
    const next = bar
      ? button === 4
        ? slots.length - 1
        : 0
      : (index + (button === 4 ? -1 : 1) + slots.length) % slots.length;
    focus(slots[next]);
    return true;
  }
  const take = list.find((el) => el.matches(takeAll));
  if (bar) {
    if (button === 13 && pack.length) {
      focus(pack[0]);
      return true;
    }
    if (button === 12 && chest.length) {
      focus(chest.find((el) => el.offsetTop === chest.at(-1)!.offsetTop)!);
      return true;
    }
    return false;
  }
  // The responsive layout changes the number of columns and stacks panels
  // on phones. Use the actual rows instead of assuming six slots per row.
  const columns = slots.findIndex((el) => el.offsetTop !== slots[0].offsetTop);
  const width = columns < 0 ? slots.length : columns;
  const column = index % width;
  if (button === 12 && index >= width) {
    focus(slots[index - width]);
    return true;
  }
  if (button === 13) {
    if (index + width < slots.length) focus(slots[index + width]);
    else if (inPack) return false;
    else if (take) focus(take);
    else if (pack.length) focus(pack[0]);
    else return false;
    return true;
  }
  if (button === 14 && column > 0) {
    focus(slots[index - 1]);
    return true;
  }
  if (button === 15 && column + 1 < width && index + 1 < slots.length) {
    focus(slots[index + 1]);
    return true;
  }
  if (button === 14 && inPack && chest.length) {
    focus(chest.at(-1)!);
    return true;
  }
  if (button === 15 && !inPack && pack.length) {
    focus(pack[0]);
    return true;
  }
  return false;
}

export function activeMenu() {
  return (
    document.activeElement?.closest<HTMLDialogElement>("dialog[open]") ??
    Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")).at(
      -1,
    )
  );
}

// Native dialogs focus their first focusable child. Repair that choice on
// opening, and only restore a default on redraw if the old focus was lost.
export function controllerMenus() {
  let frame = 0,
    entering = false;
  function schedule(fresh = false) {
    entering ||= fresh;
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      const menu = activeMenu(),
        initial = entering;
      entering = false;
      if (!menu) return;
      const current = document.activeElement;
      if (
        !initial &&
        current instanceof HTMLElement &&
        current !== menu &&
        menu.contains(current) &&
        visible(current)
      )
        return;
      const next = firstAction(choices(menu));
      if (next && next !== current) focus(next);
    });
  }
  const observer = new MutationObserver((records) => {
    let changed = false,
      opened = false;
    for (const r of records) {
      if (!(r.target instanceof Element) || !r.target.closest("dialog"))
        continue;
      if (
        r.attributeName === "open" &&
        r.target instanceof HTMLDialogElement &&
        r.target.open
      )
        opened = true;
      if (
        r.type === "attributes" ||
        r.target instanceof HTMLDialogElement ||
        document.activeElement === document.body
      )
        changed = true;
    }
    if (changed) schedule(opened);
  });
  return (enabled: boolean) => {
    document.documentElement.classList.toggle("pad-mode", enabled);
    if (enabled) {
      observer.observe(document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ["open", "disabled", "data-panel"],
      });
      const menu = activeMenu();
      if (menu?.querySelector("[data-loot]")) {
        const next = firstAction(choices(menu));
        if (next) focus(next);
      } else schedule(true);
    } else {
      observer.disconnect();
      cancelAnimationFrame(frame);
      frame = 0;
      entering = false;
    }
  };
}

// Menu controls stay stable even after every field action has been remapped.
export function menuStep(dialog: HTMLElement, button: number) {
  const list = choices(dialog);
  if (!list.length) return;
  const current = list.find((el) => el === document.activeElement);
  if (current && button !== 0 && lootStep(list, current, button)) return;
  if (button === 0) {
    const el = current ?? firstAction(list);
    if (!current) focus(el);
    if (el.matches(slot) && !el.hasAttribute("data-item")) return;
    if (
      !el.dispatchEvent(
        new Event("padconfirm", { bubbles: true, cancelable: true }),
      )
    )
      return;
    // Item cells use the same Enter path as keyboard users for inspection,
    // rack loading, and stack transfers. Never dispatch both Enter and click.
    if (
      el.matches("[data-item],[data-inspect]") &&
      !el.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          bubbles: true,
          cancelable: true,
        }),
      )
    )
      return;
    el.click();
    return;
  }
  if (button === 4 || button === 5) {
    const tabButtons = list.filter((el) => el.closest(tabs));
    const items = tabButtons.length ? tabButtons : list;
    const i = items.findIndex((el) =>
      el.matches("[aria-pressed=true],[aria-selected=true],.active"),
    );
    const at = i < 0 ? items.indexOf(current!) : i;
    const next =
      items[(at + (button === 4 ? -1 : 1) + items.length) % items.length];
    focus(next);
    if (tabButtons.length) {
      next.click();
      const pane = dialog.querySelector<HTMLElement>("[data-settings-page]:not([hidden])");
      const entry = pane?.querySelector<HTMLElement>("[data-volume]") ?? pane?.querySelector<HTMLElement>("button:enabled, a[href]");
      if (entry) focus(entry);
    }
    return;
  }
  if (!current) return focus(firstAction(list));
  if (
    current instanceof HTMLInputElement &&
    current.type === "range" &&
    button >= 14
  ) {
    const amount=current.dataset.volume ? 5 : 1;
    button === 14 ? current.stepDown(amount) : current.stepUp(amount);
    current.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  if (
    current instanceof HTMLInputElement &&
    current.type === "number" &&
    button >= 14
  ) {
    if (button === 14) current.stepDown();
    else current.stepUp();
    current.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  if (current instanceof HTMLInputElement && current.type === "time" && button >= 14) {
    const minutes = current.valueAsNumber / 60000;
    current.valueAsNumber = ((minutes + (button===14 ? -15 : 15) + 1440) % 1440) * 60000;
    current.dispatchEvent(new Event("change",{bubbles:true}));
    return;
  }
  if (current instanceof HTMLSelectElement && button >= 14) {
    current.selectedIndex = Math.max(
      0,
      Math.min(
        current.length - 1,
        current.selectedIndex + (button === 14 ? -1 : 1),
      ),
    );
    current.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  const r = current.getBoundingClientRect();
  let best = Infinity,
    next: HTMLElement | undefined;
  for (const el of list) {
    const b = el.getBoundingClientRect();
    const x = b.x + b.width / 2 - r.x - r.width / 2,
      y = b.y + b.height / 2 - r.y - r.height / 2;
    const ahead = [-y, y, -x, x][button - 12];
    const side = Math.abs(button < 14 ? x : y);
    if (ahead < 3) continue;
    const score = ahead + side * 2 + (side * side) / ahead;
    if (score < best) {
      best = score;
      next = el;
    }
  }
  if (next) focus(next);
}
