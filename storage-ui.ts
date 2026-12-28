import { axeIcon } from "./axe-art";
import { storedPrize } from "./treasure-ui";
import { LocateFixed, Layers, Archive, Warehouse } from "lucide";
import { icon, art } from "./icons";
import {
  containerRoom,
  containers,
  currentContainer,
  type Container,
  type Stored,
} from "./storage";
import { stock, stockLocked, kitLife, kitName } from "./armory";
import { roomArt } from "./rooms";
import { gearAttributes, gearTitle } from "./gear-ui";
import { itemName } from "./pack-controls";
import { isMaterial, materials, maxStack } from "./inventory";
import { materialSprite } from "./material-ui";
import type { Item } from "./equipment";
import type { Player } from "./world";
import "./storage-ui.css";

type Button = (
  op: string,
  title: string,
  body?: string,
  reason?: string,
) => string;
type Thumb = (id: Item) => string;

function containerArt(p: Player, c: Container) {
  if (c.id === "overflow") return art("market-2");
  const site = p.buildings.find((b) => b.uid === c.uid);
  if (site?.hauled) return art("trail-open");
  const index = site?.placed?.[Number(c.id.split("-")[1])]?.index;
  return art(
    site && index !== undefined ? roomArt(site.kind + "-" + index) : "crate",
  );
}
function occupied(c: Container) {
  return c.slots.filter(Boolean).length;
}
function usage(used: number, capacity: number) {
  return `<div class="storage-usage${used >= capacity ? " full" : ""}" data-used="${used}" data-total="${capacity}">
  <div><b>${used} / ${capacity} slots</b> <small>${capacity - used} free</small></div>
  <progress aria-label="Used slots" value="${used}" max="${Math.max(1, capacity)}"></progress></div>`;
}

function contents(p: Player, thumb: Thumb) {
  const gear = new Map(
    stock(p).map(({ item, key }, index) => [key, { item, index }]),
  );
  return (entry: Stored | null, slot: number, active: boolean) => {
    const pos = active ? `data-storage-slot="${slot}"` : "";
    if (!entry) return `<div class="cell" ${pos}></div>`;
    if (entry.special) return storedPrize(entry.special, slot, active);
    const { id, amount, stockKey } = entry;
    if (!stockKey && isMaterial(id)) {
      const name = itemName(id);
      const attrs = active
        ? `data-stock="${slot}" data-item="${id}" data-amount="${amount}" role="button" tabindex="0" aria-label="Take ${name} · ${amount}"`
        : "";
      return `<div class="cell" ${pos} ${attrs} data-tip="${name} · ${amount}">
        ${art(materialSprite[id])}<b>${amount}</b><small>${name}</small></div>`;
    }
    const record = stockKey && gear.get(stockKey);
    if (!record) return "";
    const { item, index } = record;
    const playerItem = "amount" in item;
    const name = playerItem && item.gear ? gearTitle(item.gear) : kitName(item);
    const sprite =
      playerItem && !isMaterial(item.id)
        ? (item.tool?.parts ? axeIcon(item.tool.parts.cord.id,item.tool.parts.head.id) : thumb(item.id))
        : art(item.id === "basket" ? "basket" : "kit-" + item.id);
    const attrs =
      active && playerItem
        ? `data-stock="${slot}" data-stock-key="${stockKey}" data-chest="${index}" data-item="${id}" data-amount="1" ${gearAttributes(item.gear)}`
        : "";
    const worn = kitLife(item);
    const label = `${name}${worn ? " · " + worn : ""}${!playerItem ? " · Residents only" : ""}`;
    return `<div class="cell stored-kit" ${pos} ${attrs} ${stockLocked(item) ? "data-locked" : ""} title="${label}">
      ${sprite}<small>${name}</small></div>`;
  };
}

export function storageOverview(p: Player) {
  if (!p.campaign) return "";
  const all = containers(p);
  const physical = all.filter((c) => c.capacity > 0);
  const total = physical.reduce((n, c) => n + c.capacity, 0);
  const used = physical.reduce((n, c) => n + occupied(c), 0);
  const pending = all.find((c) => c.id === "overflow");
  return (
    `<span data-metric="storage" data-tip="Town storage">${art("house-2")}${used} / ${total} slots · ${total - used} free</span>` +
    (pending
      ? `<span class="town-need">${occupied(pending)} awaiting space</span>`
      : "")
  );
}

// The Town ledger only locates buildings. It has no draggable sources and
// never exposes an inventory transfer command, even when a container is open.
export function townStorage(p: Player, btn: Button, thumb: Thumb) {
  const cell = contents(p, thumb);
  if (!p.campaign) {
    const stacks = materials
      .filter((id) => p.storage[id])
      .map((id) => ({ id, amount: p.storage[id] }));
    const gear = stock(p).map(({ item, key }) => ({
      id: item.id,
      amount: 1,
      stockKey: key,
    }));
    return `<div class="town-storage"><h3>Town storage</h3><div class="cells">${[...stacks, ...gear].map((s, i) => cell(s, i, false)).join("") || "<small>Empty</small>"}</div></div>`;
  }
  const all = containers(p);
  const capacity = all.reduce((n, c) => n + c.capacity, 0);
  const used = all.reduce((n, c) => n + (c.capacity ? occupied(c) : 0), 0);
  return `<div class="town-storage">
    <div class="storage-heading"><strong>Town storage</strong>${usage(used, capacity)}${btn("inventory", "Back to pack", "Pack")}</div>
    ${all.length ? "" : "<p>No containers yet. Finish a tent to open a storage pouch.</p>"}
    ${all
      .map((c) => {
        const pending = c.id === "overflow";
        const count = occupied(c);
        const site = p.buildings.find((b) => b.uid === c.uid);
        const place = site?.kind === "storehouse" ? "Storehouse · " : "";
        const locate = pending
          ? ""
          : btn(
              "locateHome:" + c.uid,
              "Locate " + c.label,
              icon(LocateFixed),
              p.zone !== p.name ? "Visible outside in your town" : "",
            );
        return `<div class="storage-record${pending ? " waiting" : ""}" data-container="${c.id}">
        <div class="storage-heading">${containerArt(p, c)}<b>${place}${c.label}</b>
        ${pending ? "<small>Moves to storage when space opens.</small>" : usage(count, c.capacity)}${locate}</div>
        ${count ? `<div class="cells">${c.slots.map((s, i) => (s ? cell(s, i, false) : "")).join("")}</div>` : ""}
      </div>`;
      })
      .join("")}
  </div>`;
}

export function containerPanel(p: Player, btn: Button, thumb: Thumb) {
  const c = currentContainer(p);
  if (!c)
    return `<div class="storage-hint"><small>Open a container nearby to transfer items.</small>${btn("townPage:storage", "Locate storage", "Storage")}</div>`;
  const cell = contents(p, thumb);
  const bank = p.buildings.some((b) => b.uid === c.uid && b.kind === "house")
    ? btn(
        "bankGold",
        p.savings ? "Withdraw 10 gold" : "Store 10 gold",
        undefined,
        !p.savings && p.gold < 10 ? "Need 10 gold" : "",
      )
    : "";
  const canStore = p.bag.some(
    (s) => s && isMaterial(s.id) && containerRoom(c, s.id) > 0,
  );
  const matching = p.bag.some(
    (s) =>
      s &&
      isMaterial(s.id) &&
      c.slots.some(
        (t) => t && !t.stockKey && t.id === s.id && t.amount < maxStack(s.id),
      ),
  );
  return `<div class="store-zone physical-storage" data-container="${c.id}">
    <div class="storage-heading">${containerArt(p, c)}<strong>${c.label}</strong>${usage(occupied(c), c.capacity)}${btn("townPage:storage", "View all storage", icon(Warehouse))}</div>
    <small><span class="pointer-help">Drag or Shift-click to transfer.</span><span class="pad-help">Select a stack with A to transfer.</span> Residents can use stored gear.</small>
    <div class="cells">${c.slots.map((s, i) => cell(s, i, true)).join("")}</div>
    <div class="storage-heading">
    ${bank}
    ${btn("quickStack", "Fill matching stacks", icon(Layers), matching ? "" : "No matching partial stacks")}
    ${btn("storeAll", "Store all materials", icon(Archive), canStore ? "" : "No matching space or supplies")}</div>
    </div>`;
}
