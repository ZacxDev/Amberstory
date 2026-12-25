import {
  actions,
  actionList,
  assign,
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
import { menuStep } from "./control-menu";
import "./controls.css";
export type { Action, Device } from "./control-map";
const storage = "maple.controls.1";
const prefs = (() => {
  try {
    return readBindings(localStorage.getItem(storage));
  } catch {
    return readBindings(null);
  }
})();
let device: Device = "keyboard";
let connected = false;
let notify = () => {};
type Capture = { action: Action; slot: Slot; swap?: string };
let capture: Capture | undefined;
let status = "";
let page: Device = "keyboard";
export function keyHint(action: Action, forDevice = device) {
  const row = prefs.map[action];
  if (forDevice === "touch") return "";
  return forDevice === "gamepad" ? row.pad : row.primary || row.secondary;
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
function panel() {
  const pads = page === "gamepad";
  const slots: Slot[] = pads ? ["pad"] : ["primary", "secondary"];
  return `<div class="binding-tabs">${(["keyboard", "gamepad", "touch"] as const).map((d, i) => `<button data-bind-tab="${d}" aria-pressed="${d === page}">${["Keyboard", "Controller", "Touch"][i]}</button>`).join("")}</div>
 ${
   page === "touch"
     ? ""
     : `<div class="binding-tools">
 <div role="status">${help() || (pads ? (connected ? "Controller connected" : "Press a controller button to connect") : "Choose a binding. Press a key or mouse button 2–5. Delete clears it.")}</div>
 ${capture ? `${capture.swap ? '<button data-binding="swap">Swap</button>' : ""}<button data-binding="clear">Clear</button><button data-binding="cancel">Cancel</button>` : '<button data-binding="reset">Reset all</button>'}
 </div>${
   pads
     ? `<label class="binding-zone">Stick dead zone <input aria-label="Stick dead zone" type="range" min="5" max="60" step="5" value="${Math.round(prefs.deadzone * 100)}" data-stick><output>${Math.round(prefs.deadzone * 100)}%</output></label>
 <p>Left stick moves, right stick aims. In menus use the D-pad or stick, A to choose, B to go back and LB / RB for tabs.</p>`
     : ""
 }
 <div class="binding-grid ${pads ? "pad" : ""}">
 <b>Action</b>${pads ? "<b>Button</b>" : "<b>Primary</b><b>Alternate</b>"}<span></span>
 ${actionList
   .map(
     (action) =>
       `<span>${actions[action]}</span>${slots
         .map((slot) => {
           const active = capture?.action === action && capture.slot === slot;
           const key = prefs.map[action][slot];
           const label = key.startsWith("Arrow") ? key.slice(5) : key;
           return `<button aria-pressed="${active}" data-bind-action="${action}" data-bind-slot="${slot}" aria-label="${actions[action]} ${slot} · ${key || "Unbound"}">${active ? capture?.swap || "…" : label || "—"}</button>`;
         })
         .join(
           "",
         )}<button data-bind-reset="${action}" aria-label="Reset ${actions[action]}">↺</button>`,
   )
   .join("")}</div>`
 }`;
}
// Keep the surrounding game panel's cache key independent of capture,
// focus and range changes. Only replace the binding picker itself.
export function controlsPanel(touchHTML = "") {
  return `<section class="binding-panel"><div data-bindings></div><div data-bind-touch hidden>${touchHTML}</div></section>`;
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
  (pane.nextElementSibling as HTMLElement).hidden = page !== "touch";
  if (lastFocus)
    pane.querySelector<HTMLElement>(lastFocus)?.focus({ preventScroll: true });
  dialog.scrollTop = scroll;
}
export function keyboardAction(e: KeyboardEvent) {
  if (capture || e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
  return conflict(prefs.map, "primary", keyName(e.key))?.action;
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
  const other = conflict(prefs.map, slot, key);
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
  const mount = () => {
    const pane = root.querySelector("[data-bindings]");
    if (!pane) {
      capture = undefined;
      return;
    }
    if (!pane.childElementCount) refresh();
  };
  new MutationObserver(mount).observe(root, { childList: true });
  mount();
  root.addEventListener("click", (e) => {
    const el = (e.target as HTMLElement).closest<HTMLButtonElement>(
      "[data-bindings] button",
    );
    if (!el) return;
    e.stopPropagation();
    const { bindTab, bindAction, bindSlot, binding, bindReset } = el.dataset;
    status = "";
    if (binding === "swap" && capture?.swap) return captureKey(capture.swap);
    if (binding === "clear") return captureKey("");
    capture = undefined;
    if (bindTab) {
      page = bindTab as Device;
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
  root.addEventListener("input", (e) => {
    const input = e.target as HTMLInputElement;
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
    lastFocus = "";
    capture = undefined;
    status = "";
  });
}
type Hooks = {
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
  function clear() {
    for (const id of heldKeys.keys()) release(id);
    moveStick = stick();
    aimStick = stick();
  }
  notify = () => {
    clear();
    hooks.changed();
  };
  function switchDevice(next: Device) {
    if (device === next) return;
    device = next;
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
      const match = conflict(prefs.map, "primary", key);
      if (
        !match ||
        !(e.target instanceof Element) ||
        !e.target.closest("#game,#places")
      )
        return;
      switchDevice("keyboard");
      if (down(key, match.action)) {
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
    const key = keyName(e.key);
    const binding = keyboardAction(e);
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
    const menu = Array.from(
      document.querySelectorAll<HTMLDialogElement>("dialog[open]"),
    ).at(-1);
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
      if ([0, 4, 5, 12, 13, 14, 15].includes(i)) return menuStep(menu, i);
    }
    if (i === 1 && hooks.placing?.()) {
      down("pad" + i, "cancel");
      return;
    }
    // Keep all standard buttons available and allow an explicit binding to replace the chord.
    if (i===3 && pressed.has(6) && !menu && !prefs.map.toggleWeapon.pad) {
      down("pad"+i,"toggleWeapon");
      return;
    }
    const match = conflict(prefs.map, "pad", padKeys[i]);
    if (match) down("pad" + i, match.action);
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
    if (l.dx || l.dy || r.dx || r.dy) switchDevice("gamepad");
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
    for (let i = 0; i < padKeys.length; i++) {
      const btn = pad.buttons[i];
      if (btn?.pressed || btn?.value > 0.55) {
        if (menu && i >= 12 && !(capture?.slot === "pad" && !capture.swap))
          dir = i;
        if (!pressed.has(i)) {
          pressed.add(i);
          switchDevice("gamepad");
          if (dir !== i) padButton(i);
        }
      } else if (pressed.delete(i)) {
        if (i === 0) window.dispatchEvent(new Event("padrelease"));
        release("pad" + i);
      }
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
