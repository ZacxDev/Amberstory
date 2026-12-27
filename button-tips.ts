import { positionPreview } from "./preview-placement";
// Menus re-render as the simulation advances. Resolve the live control at the
// pointer instead of attaching a separate handler to every generated button.
const tip = document.createElement("div");
tip.id = "control-tip";
tip.setAttribute("role", "tooltip");
tip.popover = "manual";
document.body.append(tip);

function control(target: EventTarget | null) {
  if (!(target instanceof Element)) return;
  const el = target.closest<HTMLElement>(
    'button[aria-label], [data-tip], [role="button"][aria-label]',
  );
  // These controls already show their own labels or previews.
  if (!el || el.closest("[data-inspect],[data-recipe-preview]") || el.matches(".worksite, .trail-sign")) return;
  return el;
}

let anchor: HTMLElement | undefined;
let rendered: HTMLElement | undefined;
let timer = 0;
let frame = 0;
let keyboard = false;
let x = 0,
  y = 0;

function dismiss() {
  window.clearTimeout(timer);
  cancelAnimationFrame(frame);
  if (tip.matches(":popover-open")) tip.hidePopover();
  anchor = undefined;
  rendered = undefined;
}

function display() {
  if (!anchor) return;
  if (!anchor.isConnected || anchor.hidden) {
    const next = control(
      keyboard ? document.activeElement : document.elementFromPoint(x, y),
    );
    if (!next || next.dataset.op !== anchor.dataset.op) return dismiss();
    anchor = next;
  }
  const label = anchor.matches("[data-vitals],#town-xp,#world-clock button,#playtest-bar button")
    ? anchor.dataset.tip || anchor.getAttribute("aria-label")
    : anchor.getAttribute("aria-label") || anchor.dataset.tip;
  if (!label) return dismiss();
  const box = anchor.getBoundingClientRect();
  if (
    !box.width ||
    !box.height ||
    (!keyboard &&
      (x < box.left || x > box.right || y < box.top || y > box.bottom))
  )
    return dismiss();
  // Keep the label in the active dialog's accessibility tree. The popover
  // still renders above clipped scroll areas and the modal backdrop.
  if (!tip.matches(":popover-open")) {
    const host = anchor.closest("nav,dialog") ?? document.body;
    if (tip.parentElement !== host) host.append(tip);
  }
  if (rendered !== anchor) {
    rendered = anchor;
    // Copy only unmet badges from the live invitation, including its
    // compatible bed count. Rebind when the dialog repaints under the pointer.
    const missing = anchor
      .closest(".invite-blocked")
      ?.closest(".invitation")
      ?.querySelectorAll(".invitation-checks .missing .invite-cost");
    tip.classList.toggle("shortfalls", !!missing?.length);
    if (missing?.length)
      tip.replaceChildren(...Array.from(missing, (el) => el.cloneNode(true)));
    else tip.textContent = label;
  }
  if (!tip.matches(":popover-open")) tip.showPopover();
  if (anchor.closest(".inventory-shell, .gear-inspect, .component-picker")) {
    positionPreview(tip,anchor);
    frame = requestAnimationFrame(display);
    return;
  }
  tip.style.transform="";
  tip.style.maxHeight="";
  const margin = 7;
  const left = box.left + (box.width - tip.offsetWidth) / 2;
  const requirements = tip.classList.contains("shortfalls")
    ? anchor.closest(".invitation")?.querySelector(".invitation-checks")
    : undefined;
  const above =
    (requirements?.getBoundingClientRect().top ?? box.top) -
    tip.offsetHeight -
    margin;
  tip.style.left =
    Math.round(
      Math.max(margin, Math.min(left, innerWidth - tip.offsetWidth - margin)),
    ) + "px";
  tip.style.top =
    Math.round(
      above >= margin
        ? above
        : Math.min(
            box.bottom + margin,
            innerHeight - tip.offsetHeight - margin,
          ),
    ) + "px";
  frame = requestAnimationFrame(display);
}

function point(e: PointerEvent) {
  if (e.pointerType === "touch" || e.buttons) return;
  x = e.clientX;
  y = e.clientY;
  const next = control(e.target);
  if (next === anchor && !keyboard) return;
  dismiss();
  keyboard = false;
  if (!next) return;
  anchor = next;
  timer = window.setTimeout(display, 225);
}
// Layout changes under a stationary cursor also fire pointerover, even after a tap.
document.addEventListener("pointermove", point, true);
document.addEventListener(
  "pointerout",
  (e) => {
    if (anchor && !keyboard && !anchor.contains(e.relatedTarget as Node | null))
      dismiss();
  },
  true,
);
document.addEventListener(
  "focusin",
  (e) => {
    const next = control(e.target);
    if (!keyboard || !next?.matches(":focus-visible")) return;
    dismiss();
    anchor = next;
    keyboard = true;
    timer = window.setTimeout(display, 100);
  },
  true,
);
document.addEventListener(
  "focusout",
  () => {
    if (keyboard) dismiss();
  },
  true,
);
document.addEventListener(
  "keydown",
  (e) => {
    keyboard = e.key === "Tab" || e.key.startsWith("Arrow");
    dismiss();
  },
  true,
);
document.addEventListener(
  "pointerdown",
  () => {
    keyboard = false;
    dismiss();
  },
  true,
);
// An automatic scroll into view may finish after the first pointermove.
// Pending tips recheck the pointer bounds in display().
document.addEventListener(
  "scroll",
  () => {
    if (tip.matches(":popover-open")) dismiss();
  },
  true,
);
window.addEventListener("blur", dismiss);
window.addEventListener("resize", dismiss);
