import {
  actions,
  actionList,
  assign,
  bindingFor,
  conflict,
  defaults,
  keyName,
  padKeys,
  readBindings,
  stick,
  validKey,
  type Action,
  type Device,
  type Slot,
} from "./control-map";
import { activeMenu, controllerMenus, menuStep } from "./control-menu";
import "./controls.css";
import "./pad-target.css";
import { bindLayout, layoutPanel } from "./secondary-actions";
export type { Action, Device } from "./control-map";
const storage = "maple.controls.1";
const prefs = (() => {
  try {
    return readBindings(localStorage.getItem(storage));
  } catch {
    return readBindings(null);
  }
})();
let device: Device = matchMedia("(max-width: 1040px) and (pointer: coarse)").matches ? "touch" : "keyboard";
let connected = false;
let notify = () => {};
type Capture = { action: Action; slot: Slot; swap?: string };
let capture: Capture | undefined;
let status = "";
let page: Device = "keyboard";
export function keyHint(action: Action, forDevice = device) {
  const row = prefs.map[action];
  if (forDevice === "touch") return "";
  if (forDevice === "gamepad")
    return row.pad || (action==="hub" && prefs.map.settings.pad==="Start" ? "Hold Start" :
      action==="guard" && prefs.map.lock.pad==="LT" ? "Hold LT" :
      action==="give" && prefs.map.pickup.pad==="X" ? "X" :
      action==="giveAll" && prefs.map.pickup.pad==="X" ? "LT + X" : action === "toggleWeapon" || action==="flip" ? prefs.map.toggleWeapon.pad||"LT + Y" : "");
  return row.primary || row.secondary;
}
const help = () =>
  capture
    ? capture.swap
      ? "Already assigned to " +
        actions[conflict(prefs.map, capture.slot, capture.swap)!.action] +
        ". Swap bindings?"
      : (capture.slot === "pad"
          ? "Press a controller button"
          : "Press a key or another mouse button") +
        " for " +
        actions[capture.action] +
        "."
    : status;
let query = "",
  filter = "";
const groups: Record<string, Action[]> = {
  Movement: ["up", "down", "left", "right", "jump", "roll"],
  Combat: ["guard", "toggleWeapon", "attack", "lock", "previous", "next"],
  Interaction: ["give", "giveAll", "use", "pickup", "flip", "grid", "cancel"],
  Character: [
    "inventory",
    "skills",
    "character",
    "party",
    "roster",
    "nextMember",
    "previousMember",
  ],
  Menus: [
    "hub",
    "map",
    "town",
    "build",
    "journal",
    "guide",
    "lights",
    "craft",
    "diplomacy",
    "defense",
    "settings",
    "playtest",
  ],
};
const common: Action[] = ["use","pickup","attack","roll","lock","guard","toggleWeapon","jump","inventory","map","hub","settings"];
function filterRows(pane: Element) {
  let shown = 0;
  pane.querySelectorAll<HTMLElement>("[data-binding-row]").forEach((row) => {
    const action = row.dataset.bindingRow as Action;
    const visible =
      (!filter || (filter==="Common" ? common : groups[filter]).includes(action)) &&
      (
        actions[action] +
        " " +
        Array.from(
          row.querySelectorAll("[data-bind-action]"),
          (el) => el.textContent,
        ).join(" ")
      )
        .toLowerCase()
        .includes(query.trim().toLowerCase());
    row.hidden = !visible;
    if (visible) shown++;
  });
  const empty = pane.querySelector<HTMLElement>("[data-empty]");
  if (empty) empty.hidden = !!shown;
}
function panel() {
  const pads = page === "gamepad";
  const slots: Slot[] = pads ? ["pad"] : ["primary", "secondary"];
  return `<div class="binding-tabs">${(["keyboard", "gamepad", "touch"] as const).map((d, i) => `<button data-bind-tab="${d}" aria-pressed="${d === page}">${["Keyboard", "Controller", "Touch"][i]}</button>`).join("")}</div>
 ${
   page === "touch"
     ? layoutPanel(true)
     : `<div class="binding-tools">
 <div role="status">${help() || (pads ? (connected ? "Controller connected" : "Press a controller button to connect") : "Choose a binding. Press a key or mouse button 2–5. Delete clears it.")}</div>
 ${capture ? `${capture.swap ? '<button data-binding="swap">Swap</button>' : ""}<button data-binding="clear">Clear</button><button data-binding="cancel">Cancel</button>` : `<button data-binding="reset">Reset all</button>${pads ? "" : '<button data-binding="classic" data-tip="Space to work, J to jump and E to switch weapons">Classic</button>'}`}
 </div>${
   pads
     ? `<label class="binding-zone">Stick dead zone <input aria-label="Stick dead zone" type="range" min="5" max="60" step="5" value="${Math.round(prefs.deadzone * 100)}" data-stick><output>${Math.round(prefs.deadzone * 100)}%</output></label>
 <div class="pad-guide"><span><kbd>LS</kbd> Move</span><span><kbd>RS</kbd> Aim</span><span><kbd>Y</kbd> Station action</span><span><kbd>A</kbd> Select</span><span><kbd>B</kbd> Back</span><span><kbd>LB RB</kbd> Tabs</span></div>`
     : ""
 }
 <div class="binding-tools binding-filter">${pads ? "<b>Bindings</b>" : '<input type="search" data-bind-search placeholder="Find an action or key" aria-label="Search controls">'}
 <select data-bind-group aria-label="Control category">${pads ? '<option value="Common">Common actions</option>' : ""}<option value="">All actions</option>${Object.keys(
   groups,
 )
   .map(
     (label) =>
       `<option ${label === filter ? "selected" : ""}>${label}</option>`,
   )
   .join("")}</select></div>
 ${pads ? "" : layoutPanel()}
 <div class="binding-grid ${pads ? "pad" : ""}">
 ${pads ? "" : "<b>Action</b><b>Primary</b><b>Alternate</b><span></span>"}
 ${actionList
   .map(
     (action) =>
       `<div data-binding-row="${action}"><span>${pads && action==="pickup" ? "Interact / pick up" : actions[action]}</span>${slots
         .map((slot) => {
           const active = capture?.action === action && capture.slot === slot;
           const key = prefs.map[action][slot];
           const label = key.startsWith("Arrow")
             ? key.slice(5)
             : pads
               ? keyHint(action, "gamepad")
               : key;
           return `<button aria-pressed="${active}" data-bind-action="${action}" data-bind-slot="${slot}" aria-label="${actions[action]} ${slot} · ${key || "Unbound"}">${active ? capture?.swap || "…" : label || "—"}</button>`;
         })
         .join(
           "",
         )}<button data-bind-reset="${action}" aria-label="Reset ${actions[action]}">↺</button></div>`,
   )
   .join("")}</div><p data-empty hidden>No matching controls.</p>`
 }`;
}
// Keep the surrounding game panel's cache key independent of capture,
// focus and range changes. Only replace the binding picker itself.
export function controlsPanel(touchHTML = "") {
  return `<div class="binding-panel"><div data-bindings></div><div data-bind-touch hidden>${touchHTML}</div></div>`;
}
let lastFocus = "";
function refresh() {
  const pane = document.querySelector<HTMLElement>(
    "dialog[open] [data-bindings]",
  );
  if (!pane) return;
  const dialog = pane.closest("dialog")!;
  const scroll = dialog.scrollTop;
  pane.innerHTML = panel();
  const search = pane.querySelector<HTMLInputElement>("[data-bind-search]");
  if (search) search.value = query;
  const category = pane.querySelector<HTMLSelectElement>("[data-bind-group]");
  if (category) category.value = filter;
  filterRows(pane);
  (pane.nextElementSibling as HTMLElement).hidden = page !== "touch";
  if (lastFocus)
    pane.querySelector<HTMLElement>(lastFocus)?.focus({ preventScroll: true });
  dialog.scrollTop = scroll;
}
export function rebindAction(action: Action) {
  page = "keyboard";
  filter = "";
  query = actions[action];
  capture = { action, slot: "primary" };
  lastFocus = `[data-bind-action="${action}"][data-bind-slot="primary"]`;
  refresh();
  document
    .querySelector("dialog[open] " + lastFocus)
    ?.scrollIntoView({ block: "nearest" });
}
export function keyboardAction(e: KeyboardEvent, placing = false) {
  if (capture || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  return bindingFor(prefs.map, "primary", keyName(e.key), placing);
}
function save() {
  status = "Saved on this device.";
  try {
    localStorage.setItem(storage, JSON.stringify(prefs));
  } catch {
    status = "Storage full. Changes apply until reload.";
  }
  capture = undefined;
  refresh();
  notify();
}
function captureKey(key: string) {
  if (!capture) return;
  const { action, slot } = capture;
  const other = conflict(prefs.map, slot, key, action);
  if (other && other.action !== action && capture.swap !== key) {
    capture.swap = key;
    refresh();
    document
      .querySelector<HTMLElement>('[data-binding="swap"]')
      ?.focus({ preventScroll: true });
    return;
  }
  assign(prefs.map, action, slot, key);
  save();
}
export function bindControlsPanel(root: HTMLElement) {
  bindLayout(root);
  const mount = () => {
    const pane = root.querySelector("[data-bindings]");
    if (!pane) {
      capture = undefined;
      return;
    }
    if (!pane.childElementCount) {
      if (!capture) {
        page=device;
        query=lastFocus=status="";
        filter=page==="gamepad"?"Common":"";
      }
      refresh();
    }
  };
  new MutationObserver(mount).observe(root, { childList: true });
  mount();
  root.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-bindings] button",
    );
    if (!el || el.closest("[data-layout]")) return;
    e.stopPropagation();
    const { bindTab, bindAction, bindSlot, binding, bindReset } = el.dataset;
    status = "";
    if (binding === "swap" && capture?.swap) return captureKey(capture.swap);
    if (binding === "clear") return captureKey("");
    capture = undefined;
    if (binding === "classic") {
      const preset=defaults(true);
      for (const action of actionList) {
        const classic = preset[action];
        prefs.map[action].primary = classic.primary;
        prefs.map[action].secondary = classic.secondary;
      }
      lastFocus = '[data-binding="classic"]';
      return save();
    }
    if (bindTab) {
      filter = query = "";
      page = bindTab as Device;
      if(page==="gamepad")filter="Common";
      lastFocus = `[data-bind-tab="${page}"]`;
      root.scrollTop = 0;
    }
    if (bindAction)
      lastFocus = `[data-bind-action="${bindAction}"][data-bind-slot="${bindSlot}"]`;
    if (bindReset) lastFocus = `[data-bind-reset="${bindReset}"]`;
    if (bindAction)
      capture = { action: bindAction as Action, slot: bindSlot as Slot };
    if (binding === "reset") {
      lastFocus = '[data-binding="reset"]';
      prefs.map = defaults();
      prefs.deadzone = 0.2;
      return save();
    }
    if (bindReset) {
      const action = bindReset as Action;
      const fresh = defaults();
      for (const slot of page === "keyboard"
        ? (["primary", "secondary"] as const)
        : (["pad"] as const))
        assign(prefs.map, action, slot, fresh[action][slot]);
      return save();
    }
    refresh();
  });
  root.addEventListener("change", e => {
    const el=e.target as HTMLSelectElement;
    if(el.matches("[data-bind-group]")){ filter=el.value;filterRows(root); }
  });
  root.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;

    if (input.matches("[data-bind-search],[data-bind-group]")) {
      if (input.matches("[data-bind-search]")) query = input.value;
      else filter = input.value;
      filterRows(root);
      return;
    }
    if (!input.matches("[data-stick]")) return;
    prefs.deadzone = Number(input.value) / 100;
    input.nextElementSibling!.textContent = input.value + "%";
    try {
      localStorage.setItem(storage, JSON.stringify(prefs));
    } catch {
      status = "Storage full";
    }
  });
  root.addEventListener("close", () => {
    query = filter = "";
    lastFocus = "";
    capture = undefined;
    status = "";
  });
}
type Hooks = {
  controllerInput: () => void;
  canGuard: () => boolean;
  press: (action: Action) => void | boolean;
  release: (action: Action) => void;
  changed: () => void;
  inMenu: () => boolean;
  placing?: () => boolean;
};
export function createControls(hooks: Hooks) {
  const heldKeys = new Map<string, Action>();
  const held = (action: Action) =>
    Array.from(heldKeys.values()).includes(action);
  function release(id: string) {
    const action = heldKeys.get(id);
    heldKeys.delete(id);
    if (action && !held(action)) hooks.release(action);
  }
  let moveStick = stick(),
    aimStick = stick();
  // Release a short press as the original binding. Once the long action
  // fires (or a chord wins), never play the short action on release.
  let startAt: number | undefined, lockAt: number | undefined;
  function cancelTrigger() {
    lockAt = undefined;
    release("pad6");
  }
  function clear() {
    startAt = lockAt = undefined;
    for (const id of heldKeys.keys()) release(id);
    moveStick = stick();
    aimStick = stick();
  }
  notify = () => {
    clear();
    hooks.changed();
  };
  const menus=controllerMenus();
  let cursorTimer: number | undefined;
  function endPointerPreview() {
    clearTimeout(cursorTimer);
    cursorTimer = undefined;
    document.documentElement.classList.remove("pad-pointer");
  }
  function switchDevice(next: Device) {
    if (device === next) return;
    endPointerPreview();
    device = next;
    menus(device==="gamepad");
    // A device hint change must not release a physically held key.
    hooks.changed();
  }
  const movement = new Set<Action>(["up", "down", "left", "right"]);
  function down(id: string, action: Action) {
    if (heldKeys.has(id)) return true;
    const already = held(action);
    // A movement press can dismiss the hive or flower dialog. Register
    // that direction after show() clears input from the preceding context.
    if (movement.has(action)) {
      if (!already && hooks.press(action) === false) return false;
      heldKeys.set(id, action);
      return true;
    }
    heldKeys.set(id, action);
    if (!already && hooks.press(action) === false) {
      heldKeys.delete(id);
      return false;
    }
    return true;
  }
  function capturing() {
    if (capture && !document.querySelector("dialog[open] [data-bindings]"))
      capture = undefined;
    return !!capture;
  }
  window.addEventListener(
    "pointerdown",
    (e) => switchDevice(e.pointerType === "touch" ? "touch" : "keyboard"),
    true,
  );
  // Movement reveals the cursor without dropping controller focus. A click
  // or a real keystroke still switches to persistent desktop controls.
  window.addEventListener("pointermove", (e) => {
    if (device !== "gamepad" || !e.isTrusted || e.pointerType !== "mouse" ||
        !(e.movementX || e.movementY)) return;
    document.documentElement.classList.add("pad-pointer");
    clearTimeout(cursorTimer);
    cursorTimer = window.setTimeout(endPointerPreview, 2000);
  }, true);
  window.addEventListener("keydown",e=>{
    if(e.isTrusted && !capturing() && device==="gamepad")switchDevice("keyboard");
  },true);
  // Left click belongs to picking sprites and normal UI activation.
  const mouseKey = (button: number) =>
    ["", "Mouse3", "Mouse2", "Mouse4", "Mouse5"][button];
  let suppressMenu = false;
  window.addEventListener(
    "mousedown",
    (e) => {
      const key = mouseKey(e.button);
      if (!key) {
        suppressMenu = false;
        return;
      }
      if (capturing() && capture?.slot !== "pad") {
        e.preventDefault();
        suppressMenu = e.button === 2;
        captureKey(key);
        return;
      }
      const match = bindingFor(prefs.map, "primary", key, hooks.placing?.());
      if (
        !match ||
        !(e.target instanceof Element) ||
        !e.target.closest("#game,#places")
      )
        return;
      switchDevice("keyboard");
      if (down(key, match)) {
        suppressMenu = e.button === 2;
        e.preventDefault();
      }
    },
    true,
  );
  window.addEventListener("mouseup", (e) => release(mouseKey(e.button)), true);
  window.addEventListener(
    "contextmenu",
    (e) => {
      if (suppressMenu) e.preventDefault();
      suppressMenu = false;
    },
    true,
  );
  window.addEventListener(
    "keydown",
    (e) => {
      if (!capturing()) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (e.repeat) return;
      const key = keyName(e.key);
      if (key === "Escape") {
        capture = undefined;
        refresh();
      } else if (key === "Delete") captureKey("");
      else if (capture?.swap && key === "Enter") captureKey(capture.swap);
      else if (
        capture?.slot !== "pad" &&
        validKey(key) &&
        !(e.ctrlKey || e.altKey || e.metaKey)
      )
        captureKey(key);
    },
    true,
  );
  window.addEventListener("keydown", (e) => {
    if (
      e.defaultPrevented ||
      e.isComposing ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      (e.target instanceof Element &&
        e.target.closest("input,select,textarea,[contenteditable=true]"))
    )
      return;
    const next = e.key.toLowerCase() === "n" && !e.shiftKey &&
      activeMenu()?.querySelector<HTMLButtonElement>("[data-station-next]");
    if (next) {
      e.preventDefault();
      if (!e.repeat) next.click();
      return;
    }
    const key = keyName(e.key);
    const binding = keyboardAction(e, hooks.placing?.());
    if (!binding) return;
    if (
      (key === "Space" || key === "Shift") &&
      e.target instanceof Element &&
      e.target.closest(".tracker, .trail-sign, dialog button, summary")
    )
      return;
    if (hooks.inMenu() && movement.has(binding) && key.startsWith("Arrow"))
      return;
    const id = "key" + (e.code || key);
    if (e.repeat) {
      if (heldKeys.has(id)) e.preventDefault();
      return;
    }
    switchDevice("keyboard");
    if (down(id, binding)) e.preventDefault();
  });
  window.addEventListener(
    "keyup",
    (e) => release("key" + (e.code || keyName(e.key))),
    true,
  );
  let blurred = false;
  window.addEventListener("blur", () => {
    blurred = true;
    endPointerPreview();
    clear();
  });
  window.addEventListener("focus", () => {
    blurred = false;
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) clear();
  });
  window.addEventListener("pagehide", (e) => {
    if (e.isTrusted) clear();
  });
  const pressed = new Set<number>();
  let lastDirection = -1,
    repeat = 0;
  function padButton(i: number) {
    if (capturing() && capture?.slot === "pad" && !capture.swap) {
      captureKey(padKeys[i]);
      return;
    }
    const menu = activeMenu();
    if (menu) {
      if (i === 1) {
        if (capturing()) {
          capture = undefined;
          refresh();
          return;
        }
        if (menu.dispatchEvent(new Event("cancel", { cancelable: true })))
          menu.close();
        return;
      }
      if (i === 3) {
        const next = menu.querySelector<HTMLButtonElement>("[data-station-next]");
        if (next) return next.click();
      }
      if (i===2) return menuStep(menu,0);
      if ([0, 4, 5, 12, 13, 14, 15].includes(i)) return menuStep(menu, i);
    }
    if (i === 1 && hooks.placing?.()) {
      down("pad" + i, "cancel");
      return;
    }
    // Keep all standard buttons available and allow an explicit binding to replace the chord.
    if (i === 3 && pressed.has(6) && !menu && !prefs.map.toggleWeapon.pad) {
      down("pad" + i, "toggleWeapon");
      return;
    }
    const match = bindingFor(prefs.map, "pad", padKeys[i], hooks.placing?.());
    if (match) down("pad" + i, match === "pickup" && !hooks.placing?.() ? "use" : match);
  }
  function poll(now: number) {
    if (document.hidden || blurred) {
      requestAnimationFrame(poll);
      return;
    }
    let pad: Gamepad | null | undefined;
    try {
      pad = navigator.getGamepads().find((p) => !!p && p.connected !== false);
    } catch {
      // Embedded clients may disallow controller access via Permissions Policy.
      return;
    }
    requestAnimationFrame(poll);
    if (connected !== !!pad) {
      connected = !!pad;
      if (!connected) {
        startAt = lockAt = undefined;
        for (const i of pressed) release("pad" + i);
        window.dispatchEvent(new Event("padrelease"));
        pressed.clear();
        moveStick = stick();
        aimStick = stick();
        lastDirection = -1;
        if (device === "gamepad") switchDevice("keyboard");
      }
      if (page === "gamepad") refresh();
    }
    if (!pad) return;
    const [x, y, a, b] = pad.axes;
    const l = stick(x, y, prefs.deadzone),
      r = stick(a, b, prefs.deadzone);
    if (l.dx || l.dy || r.dx || r.dy) {
      if (device !== "gamepad") hooks.controllerInput();
      switchDevice("gamepad");
    }
    const menu = hooks.inMenu() || !!document.querySelector("dialog[open]");
    moveStick = menu ? stick() : l;
    aimStick = menu ? stick() : r;
    let dir =
      menu && Math.max(Math.abs(l.dx), Math.abs(l.dy)) > 0.45
        ? Math.abs(l.dx) > Math.abs(l.dy)
          ? l.dx < 0
            ? 14
            : 15
          : l.dy < 0
            ? 12
            : 13
        : -1;
    const leftTrigger = pad.buttons[6]?.pressed || pad.buttons[6]?.value > 0.55;
    for (let i = 0; i < padKeys.length; i++) {
      const btn = pad.buttons[i];
      if (btn?.pressed || btn?.value > 0.55) {
        if (menu && i >= 12 && !(capture?.slot === "pad" && !capture.swap))
          dir = i;
        if (!pressed.has(i)) {
          pressed.add(i);
          hooks.controllerInput();
          endPointerPreview();
          switchDevice("gamepad");
          if (!menu && !hooks.placing?.() && i === 9 && prefs.map.settings.pad === "Start" && !prefs.map.hub.pad) {
            startAt = now;
          } else if (!menu && !hooks.placing?.() && i === 6 && prefs.map.lock.pad === "LT" && !prefs.map.guard.pad) {
            lockAt = now;
          } else if (i === 3 && leftTrigger && !menu && !prefs.map.toggleWeapon.pad) {
            cancelTrigger();
            pressed.add(6);
            down("pad3","toggleWeapon");
          } else if (i === 2 && leftTrigger && !menu && !prefs.map.giveAll.pad && prefs.map.pickup.pad==="X" && hooks.press("giveAll")) {
            cancelTrigger();
            pressed.add(6);
          } else if (i === 2 && !menu && !prefs.map.give.pad && prefs.map.pickup.pad==="X" && hooks.press("give")) {
            // A transfer consumes the press before it can interact or attack.
          } else if (dir !== i) padButton(i);
        }
      } else if (pressed.delete(i)) {
        if (i===9 && startAt !== undefined) {
          startAt = undefined;
          if (!menu) padButton(i);
        }
        if (i===6 && lockAt !== undefined) {
          lockAt = undefined;
          if (!menu) padButton(i);
        }
        if (i === 0 || i===2) window.dispatchEvent(new Event("padrelease"));
        release("pad" + i);
      }
    }
    if (menu) startAt = lockAt = undefined;
    if (startAt !== undefined && now - startAt >= 450) {
      startAt = undefined;
      down("pad9", "hub");
    }
    if (lockAt !== undefined && now - lockAt >= 180) {
      lockAt = undefined;
      down("pad6", hooks.canGuard() ? "guard" : "lock");
    }
    if (dir >= 0 && (dir !== lastDirection || now >= repeat)) {
      padButton(dir);
      repeat = now + (dir === lastDirection ? 160 : 380);
    }
    lastDirection = dir;
  }
  if ("getGamepads" in navigator) requestAnimationFrame(poll);
  return {
    held,
    clear,
    reset: clear,
    device: () => device,
    aim: () => aimStick,
    move: () => {
      const dx = Number(held("right")) - Number(held("left")),
        dy = Number(held("down")) - Number(held("up"));
      return dx || dy ? { dx, dy } : moveStick;
    },
  };
}
