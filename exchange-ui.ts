import {headTool,toolNames} from "./axe-model";
import { axeIcon } from "./axe-art";
import { smithArt } from "./gear";
import {
  atStation,
  outputSlots,
  craftSite,
  type CraftItem,
} from "./craft-site";
import {
  nearResident,
  personalSlots,
  stackKey,
  stationAddress,
} from "./exchanges";
import { visiblePackSlots, isMaterial, type Stack } from "./inventory";
import { art } from "./icons";
import { materialSprite } from "./material-ui";
import { itemName } from "./pack-controls";
import { thumb } from "./thumbnail";
import { gearTitle } from "./gear-ui";
import type { Resident } from "./residents";
import type { Player, Site } from "./world";
import "./exchange.css";

function grid(
  title: string,
  side: string,
  slots: (Stack | null)[],
  size: number,
  enabled: boolean,
) {
  const cells = Array.from({ length: size }, (_, i) => {
    const s = slots[i];
    const start = `<div class="cell" data-side="${side}" data-exchange-slot="${i}"`;
    if (!s) return start + "></div>";
    const name = s.tool?.parts ? toolNames[headTool[s.tool.parts.head.id]] : s.gear ? gearTitle(s.gear) : itemName(s.id);
    const label =
      name + " ×" + s.amount + (s.tool ? " · Durability " + s.tool.hp : "");
    const action = enabled
      ? `role="button" tabindex="0" data-item="${s.id}" data-stack-key="${stackKey(s)}" data-amount="${s.amount}"`
      : "";
    return `${start} data-occupied ${action} aria-label="${label}" data-tip="${label}">${isMaterial(s.id) ? art(materialSprite[s.id]) : smithArt(s.gear) ? art(smithArt(s.gear)!) : (s.tool?.parts ? axeIcon(s.tool.parts.cord.id,s.tool.parts.head.id) : thumb(s.id))}${s.amount > 1 ? "<b>" + s.amount + "</b>" : ""}<small>${name}</small></div>`;
  }).join("");
  return `<div class="exchange-bag"><strong>${title}<small>${slots.filter(Boolean).length} / ${size}</small></strong><div class="cells">${cells}</div></div>`;
}
function pair(
  p: Player,
  address: number,
  title: string,
  slots: (Stack | null)[],
  enabled: boolean,
  help: string,
) {
  return `<div class="exchange" data-exchange="resident" data-address="${address}">
 <div class="exchange-hint">${help}</div>
 ${grid(title, "other", slots, personalSlots, enabled)}
 ${grid("Your pack", "pack", p.bag, visiblePackSlots(p), enabled)}</div>`;
}
export function stationInventory(p: Player, item: CraftItem) {
  const b = craftSite(p, item);
  return b ? finishedInventory(p, b) : "";
}
export function finishedInventory(p: Player, b: Site) {
  if (!atStation(p, b) || !b.finished) return "";
  return `<div class="exchange station-output" data-exchange="station" data-address="${stationAddress(p, b)}">
    ${grid("Finished items", "other", b.finished, outputSlots, true)}</div>`;
}
export function residentInventory(p: Player, r: Resident) {
  const close = nearResident(p, r);
  const help = r.companion && !close
    ? "Move closer to your companion to transfer items."
    : r.escort && !r.companion ? "Inspect only · Wait for arrival before trading."
    : close
      ? '<span class="pointer-help">Drag between inventories, Shift-click or tap a stack to transfer.</span><span class="pad-help">Press A on a stack to transfer it.</span>'
      : r.status === "Resting" && r.home
        ? "Resting at home · Move closer to their bed to transfer."
        : p.zone === p.name
          ? `Inspect only · Move closer to transfer. <button data-op="walkToResident">Walk to ${r.name}</button>`
          : "Inspect only · Meet in your clearing to transfer.";
  return (
    pair(p, r.id, r.name + "’s inventory", r.personal ?? [], close, help) +
    (r.kit.tool?.id === "basket"
      ? `<div class="issued">${art("basket")} Basket equipped</div>`
      : "")
  );
}
