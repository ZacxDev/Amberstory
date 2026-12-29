import { stationNext } from "./station-next";
import { decorateAtlas } from "./atlas-links";
import { loadReason, workKey } from "./work-slot-ui";
import { stationSite } from "./stations";
import { catalog } from "./equipment";
import { equipReason } from "./gear";
import { containerRoom, currentContainer } from "./storage";
import type { Player } from "./world";
import {
  materialName,
  isMaterial,
  maxStack,
  roomFor,
  type Stack,
} from "./inventory";

export const itemName = (id: Stack["id"]) =>
  isMaterial(id) ? materialName(id) : catalog[id].name;

export function packControls(
  modal: HTMLDialogElement,
  inspect: (source: HTMLElement) => void,
  send: (op: string, key: string, i: number, x: number, y: number) => void,
  player: () => Player,
  refresh: () => void,
  showMaterial: (key:string) => void,
) {
  let drag:
    | {
        source: HTMLElement;
        ghost: HTMLElement;
        pointer: number;
        x: number;
        y: number;
      }
    | undefined;
  let prompt: HTMLDialogElement | undefined;
  let scrollTimer = 0;
  const workDrop = () =>
    modal.querySelector<HTMLElement>("[data-service-drop]");
  const candidate = (el: HTMLElement) =>
    el.matches("[data-service-worn],.cell[data-cell][data-inspect]") &&
    !el.dataset.side;
  function stage(source: HTMLElement) {
    const p = player(),
      i = Number(source.dataset.cell ?? -1);
    if (loadReason(p, source)) return inspect(source);
    send("putWork", workKey(source), i, stationSite(p)?.uid ?? 0, 0);
    modal.querySelector(".context-scroll")?.scrollTo(0, 0);
    requestAnimationFrame(refresh);
  }
  const rackSlot = () => modal.querySelector<HTMLElement>("[data-rack]");
  const rackItem = (id?: string) => id === "hide" || id === "rawSinew";
  function loadRack(source: HTMLElement, rack = rackSlot()) {
    const i = Number(source.dataset.cell), id = source.dataset.item;
    if (!rack || !rackItem(id) || player().bag[i]?.id !== id) return;
    send("tan", id === "hide" ? "load" : "dry", Number(rack.dataset.rack), i, Number(rack.dataset.rail??0));
    requestAnimationFrame(refresh);
  }
  let pending: HTMLElement | undefined;
  function unselect() {
    pending?.classList.remove("selected-work");
    pending = undefined;
  }
  modal.addEventListener("close", unselect);
  modal.addEventListener("click", (e) => {
    if (!e.detail && rackSlot()) {
      const source = (e.target as Element).closest<HTMLElement>(".pack-pane [data-cell][data-item]");
      if (source) {
        loadRack(source);
        return;
      }
    }
    const level = (e.target as HTMLElement).closest<HTMLElement>(
      ".station-benefits",
    );
    if (level)
      level.setAttribute(
        "aria-expanded",
        String(level.getAttribute("aria-expanded") !== "true"),
      );
    if (!pending && (e.target as Element).closest("[data-rack]")) {
      const source = modal.querySelector<HTMLElement>(".pack-pane .cell[data-fit=true]");
      if (source) source.focus();
      else modal.querySelector<HTMLElement>(".rack-hint")!.textContent = "Bring hide or raw sinew from a hunt.";
      return;
    }
    if (pending && (e.target as Element).closest("[data-rack]")) {
      if (modal.contains(pending)) loadRack(pending,(e.target as Element).closest<HTMLElement>("[data-rack]"));
      unselect();
      return;
    }
    if (
      !(e.target as Element).closest("[data-service-drop]:not(.occupied)") ||
      !pending
    )
      return;
    if (modal.contains(pending)) stage(pending);
    unselect();
  });
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!(e.target as Element).closest(".station-benefits"))
        modal
          .querySelector(".station-benefits")
          ?.setAttribute("aria-expanded", "false");
      if (
        pending &&
        !(e.target as Element).closest("[data-service-drop],[data-rack],.selected-work")
      )
        unselect();
    },
    true,
  );
  function decorate() {
    const drop = workDrop(), rack = rackSlot();
    if (!drop && !rack) { unselect(); return; }
    if (rack) {
      for (const cell of modal.querySelectorAll<HTMLElement>(".pack-pane .cell[data-cell][data-item]")) {
        const fits = rackItem(cell.dataset.item);
        cell.dataset.fit = String(fits);
        cell.dataset.tip = (cell.dataset.tip || cell.getAttribute("aria-label") || "") +
          (fits ? " · Fits the rack" : " · Rack accepts hide or raw sinew");
      }
    }
    const p = player();
    if (drop) {
      for (const el of modal.querySelectorAll<HTMLElement>(
        ".pack-pane .cell[data-cell][data-item], [data-service-worn]",
      )) {
        const reason = isMaterial(el.dataset.item ?? "") ? "Materials go into recipes" : loadReason(p, el);
        el.dataset.fit = String(!reason);
        el.dataset.tip = (el.dataset.tip || el.getAttribute("aria-label") || el.dataset.item) +
          " · " + (reason || "Fits the work slot");
      }
    }
    if (drop && !drop.classList.contains("occupied")) {
      const tip = drop.querySelector<HTMLElement>(".pad-help");
      if (tip) tip.textContent = modal.querySelector('.pack-pane [data-cell][data-fit="true"]')
        ? "Choose a matching item and press A to inspect it."
        : "No compatible item in your backpack. Check equipped gear or the recipes below.";
    }
    if (rack && !modal.querySelector('.pack-pane [data-cell][data-fit="true"]')) {
      const hint = modal.querySelector<HTMLElement>(".rack-hint");
      if (hint) hint.textContent = "Bring hide or raw sinew from a hunt.";
    }
    if (pending && !pending.isConnected) {
      const key = workKey(pending);
      const selector = pending.dataset.serviceWorn
        ? '[data-service-worn="' + pending.dataset.serviceWorn + '"]'
        : '[data-cell="' + pending.dataset.cell + '"]';
      pending = modal.querySelector<HTMLElement>(selector) ?? undefined;
      if (pending && workKey(pending) === key)
        pending.classList.add("selected-work");
      else pending = undefined;
    }
  }
  const equipmentSlot = "[data-equip-slot],[data-tool-slot]";
  const recipes =
    ".camp-recipe,.station-recipe,.tool-recipe,.ammo-recipe,.wagon-recipe,section:has([data-op='replaceBow'])";
  function matchingRecipes(id: string) {
    return Array.from(modal.querySelectorAll<HTMLElement>(recipes)).filter(
      (row) => row.querySelector('.ingredient [data-material="' + id + '"]'),
    );
  }
  function selectRecipe(row: HTMLElement) {
    modal
      .querySelector(".selected-recipe")
      ?.classList.remove("selected-recipe");
    row.classList.add("selected-recipe");
    row.tabIndex = -1;
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: "nearest" });
  }
  function highlight(source: HTMLElement) {
    if (rackSlot()) {
      rackSlot()!.classList.add(rackItem(source.dataset.item) ? "drop-compatible" : "invalid-drop");
      return;
    }
    if (workDrop() && candidate(source)) {
      workDrop()!.classList.add(
        loadReason(player(), source) ? "invalid-drop" : "drop-compatible",
      );
    }
    if (source.hasAttribute("data-service-item")) {
      for (const dest of modal.querySelectorAll(
        ".pack-pane .cell[data-cell]:not([data-item])",
      ))
        dest.classList.add("drop-compatible");
      return;
    }
    if (source.dataset.cell === undefined || !source.closest(".pack-pane"))
      return;
    const id = source.dataset.item as Stack["id"];
    if (isMaterial(id)) {
      for (const row of matchingRecipes(id))
        row.classList.add("drop-compatible");
      return;
    }
    const gear = player().bag[Number(source.dataset.cell)]?.gear;
    if (gear && equipReason(player(), gear)) return;
    for (const slot of modal.querySelectorAll<HTMLElement>(equipmentSlot)) {
      if (
        (slot.dataset.equipSlot ?? slot.dataset.toolSlot) === catalog[id].slot
      )
        slot.classList.add("drop-compatible");
    }
  }
  function cancelDrag() {
    window.clearInterval(scrollTimer);
    rackSlot()?.classList.remove("invalid-drop");
    workDrop()?.classList.remove("invalid-drop");
    drag?.ghost.remove();
    drag?.source.classList.remove("dragging");
    modal.querySelector(".receiving")?.classList.remove("receiving");
    modal
      .querySelectorAll(".drop-compatible")
      .forEach((el) => el.classList.remove("drop-compatible"));
    drag = undefined;
  }
  function lootTransfer(source: HTMLElement, target?: HTMLElement, qty = 0) {
    const key = source.closest<HTMLElement>("[data-loot]")?.dataset.loot;
    if (!key || key !== player().openChest) return;
    const from = source.dataset.lootSlot,
      chest = target?.dataset.lootSlot,
      cell = target?.dataset.cell;
    if (from !== undefined) {
      send(
        chest === undefined ? "takeLoot" : "moveLoot",
        key,
        Number(from),
        Number(chest ?? cell ?? -1),
        qty,
      );
    } else if (cell !== undefined) {
      send(
        "moveStack",
        source.dataset.item!,
        Number(source.dataset.cell),
        Number(cell),
        0,
      );
    } else {
      send(
        "putLoot",
        key,
        Number(source.dataset.cell),
        Number(chest ?? -1),
        qty,
      );
    }
  }
  function exchangeItem(source: HTMLElement, target?: HTMLElement) {
    const panel = source.closest<HTMLElement>("[data-exchange]");
    if (!panel || !source.dataset.stackKey) return;
    const give = source.dataset.side === "pack";
    const station = panel.dataset.exchange === "station";
    if (
      target &&
      (station
        ? !target.matches(".pack-pane .cell[data-cell]") ||
          !panel.closest(".inventory-grid")?.contains(target)
        : !panel.contains(target) ||
          !target.dataset.side ||
          target.dataset.side === source.dataset.side)
    )
      return;
    if (station && give) return;
    send(
      station ? "collectCraft" : give ? "givePersonal" : "takePersonal",
      source.dataset.stackKey,
      Number(source.dataset.exchangeSlot),
      Number(target?.dataset.exchangeSlot ?? target?.dataset.cell ?? -1),
      Number(panel.dataset.address),
    );
    requestAnimationFrame(refresh);
  }
  function quantity(
    source: HTMLElement,
    action: "Split" | "Drop" | "Take" | "Store",
  ) {
    if (prompt) return;
    const { item, cell, amount } = source.dataset;
    const id = item as Stack["id"];
    const p = player(),
      container = currentContainer(p);
    const loot = modal.dataset.panel === "loot";
    const transfer = action === "Take" || action === "Store";
    const limit = loot
      ? Number(amount)
      : action === "Store" && container && isMaterial(id)
        ? containerRoom(container, id)
        : action === "Take"
          ? Math.min(maxStack(id), roomFor(p, id))
          : Number(amount);
    const max = Math.min(Number(amount) - Number(action === "Split"), limit);
    if (max < 1) {
      if (transfer)
        send(
          action === "Take" ? "take" : "store",
          id,
          Number(cell ?? source.dataset.stock ?? -1),
          -1,
          0,
        );
      return;
    }
    const box = document.createElement("dialog");
    prompt = box;
    box.className = "quantity";
    box.innerHTML =
      "<form><h2>" +
      action +
      " " +
      itemName(id) +
      "</h2><label>Quantity (1–" +
      max +
      ')<input required type="number" min="1" step="1" max="' +
      max +
      '" value="' +
      (action === "Split" ? Math.ceil(max / 2) : max) +
      '"></label><p>' +
      (action === "Split"
        ? "Move to the first empty slot."
        : action === "Drop"
          ? "Anyone nearby can pick this up."
          : action === "Store"
            ? "Move to the open container."
            : "Move to your pack.") +
      '</p><button type="button">Cancel</button> <button type="submit">' +
      action +
      "</button></form>";
    decorateAtlas(box);
    document.body.append(box);
    box.onclose = () => {
      box.remove();
      if (prompt === box) prompt = undefined;
      refresh();
    };
    box.querySelector("button")!.onclick = () => box.close();
    if (isMaterial(id) && modal.dataset.panel === "inventory") {
      const uses = document.createElement("button");
      uses.type = "button";
      uses.textContent = "Used in recipes";
      uses.onclick = () => { box.close(); showMaterial(id); };
      box.append(uses);
    }
    const input = box.querySelector("input")!;
    box.querySelector("form")!.onsubmit = (e) => {
      e.preventDefault();
      if (loot) {
        lootTransfer(source, undefined, input.valueAsNumber);
        box.close();
        return;
      }
      const op =
        action === "Split"
          ? "split"
          : action === "Take"
            ? "take"
            : action === "Store"
              ? "store"
              : "dropStack";
      if (
        transfer &&
        p.campaign &&
        container?.id !== currentContainer(player())?.id
      ) {
        box.close();
        return;
      }
      send(
        op,
        id,
        Number(cell ?? source.dataset.storageSlot ?? -1),
        transfer ? -1 : 0,
        input.valueAsNumber,
      );
      box.close();
    };
    box.showModal();
    input.select();
  }
  modal.oncontextmenu = (e) => {
    const source = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-item]",
    );
    if (!source) return;
    e.preventDefault();
    if (source.dataset.side || modal.dataset.panel === "tanning") return;
    if (modal.dataset.panel === "loot") {
      if (
        isMaterial(source.dataset.item ?? "") &&
        Number(source.dataset.amount) > 1
      )
        quantity(
          source,
          source.hasAttribute("data-loot-slot") ? "Take" : "Store",
        );
      return;
    }
    if (source.dataset.stockKey) inspect(source);
    else if (source.hasAttribute("data-stock")) quantity(source, "Take");
    else if (Number(source.dataset.amount) > 1) quantity(source, "Split");
  };
  function transfer(source: HTMLElement) {
    if (modal.dataset.containerOpen !== "true") {
      const row = matchingRecipes(source.dataset.item!)[0];
      if (row) selectRecipe(row);
      else if (modal.dataset.panel==="inventory" && isMaterial(source.dataset.item??"")) showMaterial(source.dataset.item!);
      return;
    }
    if (!isMaterial(source.dataset.item ?? "") || !currentContainer(player()))
      return;
    quantity(source, source.hasAttribute("data-stock") ? "Take" : "Store");
  }
  modal.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const source = (e.target as Element).closest<HTMLElement>("[data-item]");
    if (source && rackSlot()) {
      e.preventDefault();
      if (!e.repeat) loadRack(source);
      return;
    }
    if (source?.dataset.side) {
      e.preventDefault();
      if (!e.repeat) exchangeItem(source);
      return;
    }
    if (source && modal.dataset.panel === "loot") {
      e.preventDefault();
      if (!e.repeat) lootTransfer(source);
      return;
    }
    if (!source || !isMaterial(source.dataset.item ?? "")) return;
    e.preventDefault();
    transfer(source);
  });
  modal.onpointerdown = (e) => {
    const source = (e.target as HTMLElement).closest<HTMLElement>(
      "[data-item]",
    );
    if (e.button !== 0 || !source || drag || prompt) return;
    e.preventDefault();
    modal.setPointerCapture(e.pointerId);
    const ghost = document.createElement("div");
    ghost.className = "held";
    ghost.append(source.querySelector("img,svg")!.cloneNode(true));
    modal.append(ghost);
    source.classList.add("dragging");
    highlight(source);
    drag = { source, ghost, pointer: e.pointerId, x: e.clientX, y: e.clientY };
    move(e);
  };
  function targetAt(e: PointerEvent) {
    const under = document.elementFromPoint(e.clientX, e.clientY);
    if (!under || !modal.contains(under) || !drag) return;
    const source = drag.source;
    const tray = under.closest<HTMLElement>("[data-service-drop]");
    if (tray && candidate(source)) return tray;
    const slot = under.closest<HTMLElement>(equipmentSlot);
    if (slot) return slot.matches(".drop-compatible") ? slot : undefined;
    if (source.dataset.side)
      return under.closest<HTMLElement>(
        "[data-exchange-slot],.pack-pane .cell[data-cell]",
      );
    const cell = under.closest<HTMLElement>(
      ".cell[data-cell],[data-loot-slot],[data-storage-slot],.store-zone,[data-rack]",
    );
    if (cell) return cell;
    if (
      source.dataset.cell === undefined ||
      !source.closest(".pack-pane") ||
      !under.closest(".inventory-context")
    )
      return;
    const mirror = under.closest<HTMLElement>(".mirror");
    if (mirror)
      return modal.querySelector(".drop-compatible.slot") ? mirror : undefined;
    if (isMaterial(source.dataset.item!)) {
      const recipe = under.closest<HTMLElement>(recipes);
      if (recipe)
        return recipe.matches(".drop-compatible") ? recipe : undefined;
      return modal.querySelector<HTMLElement>(".drop-compatible");
    }
    if (
      modal.dataset.panel === "workshop" ||
      modal.dataset.panel === "industry"
    )
      return under.closest<HTMLElement>(".inventory-context");
  }
  function move(e: PointerEvent) {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { ghost } = drag;
    ghost.style.left = e.clientX + "px";
    ghost.style.top = e.clientY + "px";
    modal.querySelector(".receiving")?.classList.remove("receiving");
    const target = targetAt(e);
    if (target && target !== drag.source) target.classList.add("receiving");
    let scroll = document.elementFromPoint(e.clientX, e.clientY);
    while (
      scroll &&
      scroll !== modal &&
      (scroll.scrollHeight <= scroll.clientHeight ||
        !/auto|scroll/.test(getComputedStyle(scroll).overflowY))
    )
      scroll = scroll.parentElement;
    const pane = scroll && modal.contains(scroll) ? scroll : modal;
    const r = pane.getBoundingClientRect();
    window.clearInterval(scrollTimer);
    const dy =
      e.clientY > r.bottom - 36 ? 12 : e.clientY < r.top + 36 ? -12 : 0;
    if (dy && e.clientX >= r.left && e.clientX <= r.right) {
      scrollTimer = window.setInterval(() => {
        pane.scrollTop += dy;
        modal.querySelector(".receiving")?.classList.remove("receiving");
        targetAt(e)?.classList.add("receiving");
      }, 24);
    }
  }
  modal.onpointermove = move;
  modal.onlostpointercapture = cancelDrag;
  modal.onpointercancel = cancelDrag;
  modal.onpointerup = (e) => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const { source, x, y } = drag;
    const { item, cell, stock } = source.dataset;
    const id = item as Stack["id"];
    const i = cell === undefined ? -1 : Number(cell);
    const target = targetAt(e);
    cancelDrag();
    // A craft or transfer may have changed the physical slot during the drag.
    if (i >= 0 && source.closest(".pack-pane")) {
      const stack = player().bag[i];
      if (stack?.id !== id || stack.gear?.uid !== source.dataset.gear) {
        refresh();
        return;
      }
    }
    const click = Math.hypot(e.clientX - x, e.clientY - y) < 6;
    if (workDrop()) {
      if (source.hasAttribute("data-service-item")) {
        if (
          (click && e.shiftKey) ||
          (!click &&
            target?.matches(".pack-pane .cell[data-cell]:not([data-item])"))
        ) {
          send(
            "takeWork",
            workKey(source),
            -2,
            stationSite(player())?.uid ?? 0,
            0,
          );
          requestAnimationFrame(refresh);
        } else if (click) inspect(source);
        return;
      }
      if (candidate(source)) {
        if (
          (click && e.shiftKey) ||
          (!click && target?.hasAttribute("data-service-drop"))
        ) {
          unselect();
          stage(source);
          return;
        }
        if (
          click &&
          e.pointerType === "touch" &&
          pending !== source &&
          !loadReason(player(), source)
        ) {
          unselect();
          pending = source;
          source.classList.add("selected-work");
          modal.querySelector(".context-scroll")?.scrollTo(0, 0);
          return;
        }
        if (click) unselect();
      }
    }
    if (source.dataset.side) {
      if (click && (e.shiftKey || e.pointerType === "touch"))
        exchangeItem(source);
      else if (!click && target) exchangeItem(source, target);
      return;
    }
    if (
      click &&
      e.shiftKey &&
      modal.dataset.containerOpen === "true" &&
      currentContainer(player()) &&
      (stock !== undefined || i >= 0)
    ) {
      send(
        stock !== undefined
          ? source.dataset.stockKey
            ? "takeItem"
            : "take"
          : isMaterial(id)
            ? "store"
            : "stashItem",
        source.dataset.stockKey ?? id,
        Number(source.dataset.storageSlot ?? i),
        -1,
        0,
      );
      requestAnimationFrame(refresh);
      return;
    }
    if (modal.dataset.panel === "loot") {
      if (click) lootTransfer(source);
      else if (target && source !== target) lootTransfer(source, target);
      requestAnimationFrame(refresh);
      return;
    }
    if (modal.dataset.panel === "tanning") {
      const slot = rackSlot();
      if (!slot || i < 0) return;
      const message = modal.querySelector<HTMLElement>(".rack-hint")!;
      unselect();
      if (!rackItem(id)) message.textContent = "Only hide and raw sinew fit this rack.";
      else if (target?.dataset.rack || (click && e.shiftKey)) loadRack(source,target?.dataset.rack ? target : slot);
      else if (click) {
        pending = source;
        source.classList.add("selected-work");
        message.textContent = itemName(id) + " selected · Tap the slot to load.";
        slot.scrollIntoView({block:"nearest"});
      }
      return;
    }
    if (click) {
      if (
        modal.dataset.equipmentChest === "true" &&
        i >= 0 &&
        !isMaterial(id)
      ) {
        send("stashItem", id, i, -1, 0);
        requestAnimationFrame(refresh);
        return;
      }
      if (source.hasAttribute("data-inspect")) inspect(source);
      else transfer(source);
      return;
    }
    if (target?.matches(recipes)) {
      selectRecipe(target);
      return;
    }
    if (target?.matches(".inventory-context")) {
      inspect(source);
      return;
    }
    requestAnimationFrame(refresh);
    const r = modal.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    ) {
      if (stock !== undefined) return;
      if (source.hasAttribute("data-locked") || id === "bow") inspect(source);
      else if (stock === undefined) quantity(source, "Drop");
      return;
    }
    if (!target || source === target) return;
    if (
      source.dataset.storageSlot !== undefined &&
      target.dataset.storageSlot !== undefined
    ) {
      send(
        "moveStored",
        source.dataset.stockKey ?? id,
        Number(source.dataset.storageSlot),
        Number(target.dataset.storageSlot),
        0,
      );
      return;
    }
    if (target.dataset.cell !== undefined) {
      const op = stock !== undefined ? "take" : i < 0 ? "unequip" : "moveStack";
      send(
        source.dataset.stockKey ? "takeItem" : op,
        source.dataset.stockKey ?? id,
        Number(source.dataset.storageSlot ?? i),
        Number(target.dataset.cell),
        0,
      );
    } else if (i >= 0) {
      if (target.matches(equipmentSlot + ",.mirror")) {
        if (!isMaterial(id)) send("equip", id, i, 0, 0);
        return;
      }
      if (!target.matches(".store-zone,[data-storage-slot]")) return;
      if (player().campaign) {
        if (modal.dataset.containerOpen !== "true") return;
        send(
          isMaterial(id) ? "store" : "stashItem",
          id,
          i,
          Number(target.dataset.storageSlot ?? -1),
          0,
        );
      } else send("store", id, i, 0, 0);
    }
  };
  const next = stationNext(modal, player, exchangeItem, stage, loadRack);
  return {
    decorate() { decorate(); next(); },
    busy: () => !!drag || !!prompt,
    reset: () => {
      unselect();
      cancelDrag();
      prompt?.close();
    },
  };
}
