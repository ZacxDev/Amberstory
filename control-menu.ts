// Menu controls stay stable even after every field action has been remapped.
export function menuStep(dialog: HTMLElement, button: number) {
  const focusable =
    "button:enabled,a[href],input:enabled,select:enabled,summary,[tabindex='0']";
  const list = Array.from(
    dialog.querySelectorAll<HTMLElement>(focusable),
  ).filter(
    (el) =>
      el.getClientRects().length &&
      getComputedStyle(el).visibility === "visible" &&
      !el.closest("[inert]"),
  );
  if (!list.length) return;
  const current = list.find((el) => el === document.activeElement);
  const focus = (el: HTMLElement) => {
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
  };
  if (button === 0) {
    const el = current ?? list[0];
    if (!current) focus(el);
    if (el.dispatchEvent(new Event("padconfirm", { bubbles: true, cancelable: true }))) el.click();
    return;
  }
  if (button === 4 || button === 5) {
    const tabs = list.filter((el) =>
      el.closest(
        ".bag-tabs,.town-tabs,.book-tabs,.person-tabs,[role=tablist],.binding-tabs",
      ),
    );
    const items = tabs.length ? tabs : list;
    const i = items.findIndex((el) =>
      el.matches("[aria-pressed=true],[aria-selected=true],.active"),
    );
    const at = i < 0 ? items.indexOf(current!) : i;
    const next =
      items[(at + (button === 4 ? -1 : 1) + items.length) % items.length];
    focus(next);
    if (tabs.length) next.click();
    return;
  }
  if (!current) return focus(list[0]);
  if (
    current instanceof HTMLInputElement &&
    current.type === "range" &&
    button >= 14
  ) {
    button === 14 ? current.stepDown() : current.stepUp();
    current.dispatchEvent(new Event("input", { bubbles: true }));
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
