import { craftFace } from "./craft-ring";
import { Plus, Minus, ChevronDown, X } from "lucide";
import { icon } from "./icons";
import { requirements } from "./material-ui";
import { available, type Material } from "./inventory";
import { plankYield } from "./woodworking";
import { stationAddress } from "./exchanges";
import { orderPace, seconds } from "./craft-progress";
import { stationTicks } from "./station-xp";
import {
  industryRecipes,
  manualOnly,
  orderCost,
  queueCapacity,
  queueLimit,
  recipeReason,
  townWorkshop,
} from "./industry";
import type { Player, Site } from "./world";
import "./order-picker.css";

export function makeAction(
  p: Player,
  b: Site,
  key: string,
  op = "industryQueue:" + key,
  delegate = false,
) {
  const r = industryRecipes[key];
  if (key === "basket") {
    const order = b.industry?.queue[0];
    const needed = Object.entries(r.cost).some(
      ([k, n]) =>
        available(p, k as Material) + (order?.load?.items[k as Material] ?? 0) <
        n,
    );
    const why =
      recipeReason(p, b, key) ||
      (b.industry?.paused
        ? "Resume the queue first"
        : order && order.mode !== "quantity"
          ? "Resident order"
          : order && needed
            ? "Waiting for supplies"
            : p.craft || p.cart.job
              ? "Finish the current craft first"
              : "");
    const label = b.industry?.manual
      ? "Hold to weave"
      : needed && !order
        ? "Queue basket"
        : order && needed
          ? "Queued"
          : "Hold to weave";
    return `<span class="make-split" data-queue-key="basket" data-delegate="0">
      <button type="button" data-op="craftBasket" aria-label="${label}${why ? " · " + why : ""}" ${why ? "disabled" : ""}>${craftFace("basket",b.industry?.manual ? "" : label,!!b.industry?.manual)}</button>
      <button type="button" data-op="orderOptions:basket" aria-label="Queue baskets" aria-haspopup="dialog">${icon(ChevronDown)}</button></span>`;
  }
  const why =
    recipeReason(p, b, key) ||
    (!queueCapacity(p, b, key, delegate) ? "Order limit reached" : "");
  return `<span class="make-split" data-queue-key="${key}" data-delegate="${Number(delegate)}">
 <button type="button" data-op="${op}" aria-label="Make ${r.name}${why ? " · " + why : ""}" ${why ? "disabled" : ""}>Make</button>
 <button type="button" data-op="orderOptions:${key}" aria-label="Order options for ${r.name}" aria-haspopup="dialog">${icon(ChevronDown)}</button></span>`;
}

const modes = ["Quantity", "Keep in stock", "Process all"];
type Send = (op: string, key: string, i: number, x: number, y: number) => void;
export function bindOrders(
  modal: HTMLDialogElement,
  player: () => Player,
  station: () => Site | undefined,
  send: Send,
  refresh: () => void,
) {
  // A stable top-layer element preserves typed values while the inventory refreshes.
  const picker = document.createElement("dialog");
  picker.className = "order-picker";
  picker.setAttribute("aria-labelledby", "order-title");
  document.body.append(picker);
  picker.addEventListener("keydown", (e) => e.stopPropagation());
  modal.addEventListener("close", () => picker.close());
  modal.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>(
      "button:enabled",
    );
    const split = button?.closest<HTMLElement>("[data-queue-key]");
    if (!split || !button) return;
    e.stopPropagation();
    const b = station(),
      key = split.dataset.queueKey!;
    if (!b || button.dataset.op === "craftBasket") return;
    const address = stationAddress(player(), b),
      r = industryRecipes[key];
    let mode = 0;
    const delegate = () =>
      split.dataset.delegate === "1" || (!!mode && townWorkshop(b.kind));
    const current = () => {
      const site = station();
      return site && modal.open && stationAddress(player(), site) === address
        ? site
        : undefined;
    };
    const order = (n: number) => {
      const site = current();
      if (!site) return;
      const selector = '[data-queue-key="' + key + '"]';
      const top = modal.querySelector(selector)?.getBoundingClientRect().top;
      send(
        ["industryQueue", "industryMaintain", "industryProcess"][mode],
        key,
        n,
        Number(delegate()),
        address,
      );
      refresh();
      // Rendering the first queue row replaces the pane. Keep Make under the
      // pointer so a second click on the same spot adds another batch.
      const next = modal.querySelector<HTMLElement>(selector);
      const view = next?.closest<HTMLElement>(".context-scroll");
      if (view && next && top !== undefined && top > 0)
        view.scrollTop += next.getBoundingClientRect().top - top;
    };
    if (!button.dataset.op?.startsWith("orderOptions:")) {
      order(1);
      return;
    }
    const supportsModes =
      !manualOnly(key) &&
      b.kind !== "wagonshop" &&
      (!townWorkshop(b.kind) || !!player().workers);
    picker.innerHTML = `<form>
 <div class="order-heading"><strong id="order-title">${r.name}</strong><button type="button" data-order="close" aria-label="Close options">${icon(X)}</button></div>
 ${supportsModes ? `<div class="order-modes">${modes.map((label, i) => `<button type="button" data-mode="${i}">${label}</button>`).join("")}</div>` : ""}
 <div class="order-stepper"><button type="button" data-order="less" aria-label="Decrease">${icon(Minus)}</button>
 <input type="number" required inputmode="numeric" aria-label="Quantity" min="1" max="99" value="1" step="1">
 <button type="button" data-order="more" aria-label="Increase">${icon(Plus)}</button>
 ${[1, 5, 10, "Max"].map((n) => `<button type="button" data-quantity="${n}">${n}</button>`).join("")}</div>
 <div class="order-total" aria-live="polite"></div>
 <button class="primary" type="submit" data-order="submit">Queue</button></form>`;
    const count = picker.querySelector("input")!;
    const submit = picker.querySelector<HTMLButtonElement>(
      "[data-order=submit]",
    )!;
    const total = picker.querySelector<HTMLElement>(".order-total")!;
    let limit = 0,
      maximum = 0;
    function update() {
      const site = current();
      if (!site) {
        picker.close();
        return;
      }
      const p = player(),
        worker = delegate(),
        cost = orderCost(p, key);
      const terms = Object.entries(cost) as [Material, number][];
      const capacity = mode
        ? (site.industry?.queue.length ?? 0) >= queueLimit
          ? 0
          : 99
        : queueCapacity(p, site, key, worker);
      const amount = key === "plank" ? plankYield(site) : r.amount;
      limit = capacity;
      maximum = Math.min(
        limit,
        ...terms
          .filter(([, n]) => n > 0)
          .map(([id, n]) =>
            Math.floor((worker ? p.storage[id] : available(p, id)) / n),
          ),
      );
      count.max = String(Math.max(1, limit));
      const n = mode === 2 ? 1 : count.valueAsNumber;
      const valid = Number.isSafeInteger(n) && n >= 1 && n <= limit;
      const batches =
        mode === 2 ? maximum : mode === 1 ? Math.ceil(n / amount) : n;
      picker.querySelector<HTMLElement>(".order-stepper")!.hidden = mode === 2;
      count.disabled = mode === 2;
      picker
        .querySelectorAll<HTMLButtonElement>("[data-mode]")
        .forEach((b) =>
          b.setAttribute(
            "aria-pressed",
            String(Number(b.dataset.mode) === mode),
          ),
        );
      picker
        .querySelectorAll<HTMLButtonElement>("[data-quantity]")
        .forEach(
          (b) =>
            (b.disabled =
              b.dataset.quantity === "Max"
                ? !maximum
                : Number(b.dataset.quantity) > limit),
        );
      const why =
        recipeReason(p, site, key) ||
        (!capacity
          ? "Order limit reached"
          : !valid
            ? "Enter 1 to " + limit
            : "");
      submit.disabled = !!why;
      submit.textContent = mode ? modes[mode] : valid ? "Queue ×" + n : "Queue";
      const duration =
        (stationTicks(site, r.ticks) * batches) /
        orderPace(p, key, worker, site);
      const materials = Object.fromEntries(
        terms.map(([k, value]) => [k, value * batches]),
      );
      const html =
        why ||
        `${mode === 1 ? "Stock target " + n + " · Up to " : mode === 2 ? "Available now · " : ""}${batches * amount} × ${r.name} · ${seconds(duration)}
 ${batches ? requirements(p, materials, worker ? p.storage : undefined) : ""}${worker ? "<small>From town storage</small>" : ""}`;
      if (total.innerHTML !== html) total.innerHTML = html;
    }
    picker.oninput = update;
    picker.onclick = (event) => {
      event.stopPropagation();
      const el = (event.target as Element).closest<HTMLButtonElement>("button");
      if (event.target === picker || el?.dataset.order === "close") {
        picker.close();
        return;
      }
      if (!el) return;
      const { order, mode: which, quantity } = el.dataset;
      if (which !== undefined) mode = Number(which);
      else if (quantity)
        count.value = String(quantity === "Max" ? maximum : quantity);
      else if (order === "more" || order === "less")
        count.value = String(
          Math.min(
            limit,
            Math.max(
              1,
              (count.valueAsNumber || 0) + (order === "more" ? 1 : -1),
            ),
          ),
        );
      update();
    };
    picker.querySelector("form")!.onsubmit = (event) => {
      event.preventDefault();
      update();
      if (submit.disabled || !picker.open) return;
      picker.close();
      order(mode === 2 ? 1 : count.valueAsNumber);
    };
    update();
    picker.showModal();
    const rect = button.getBoundingClientRect();
    picker.style.left =
      Math.max(
        8,
        Math.min(
          innerWidth - picker.offsetWidth - 8,
          rect.right - picker.offsetWidth,
        ),
      ) + "px";
    picker.style.top =
      Math.max(
        8,
        Math.min(innerHeight - picker.offsetHeight - 12, rect.bottom + 4),
      ) + "px";
    count.focus({ preventScroll: true });
    count.select();
    const timer = window.setInterval(update, 400);
    picker.addEventListener("close", () => clearInterval(timer), {
      once: true,
    });
  });
}
