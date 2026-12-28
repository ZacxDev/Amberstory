import {headTool,toolNames} from "./axe-model";
import { axeIcon } from "./axe-art";
import { slots, catalog, isTool, type Slot, type Item } from "./equipment";
import { art } from "./icons";
import { smithArt, type Gear } from "./gear";
import { setIcon } from "./field-data";
import { isMaterial } from "./inventory";
import { stationSite, isStation } from "./stations";
import { thumb } from "./thumbnail";
import { maxUses } from "./tools";
import { workSlotReason } from "./work-slot";
import type { Player, Site } from "./world";
import "./work-slot.css";

const titles: Record<Slot, string> = {
  hat: "Hat",
  body: "Outfit",
  gloves: "Gloves",
  pants: "Pants",
  boots: "Boots",
  accessory: "Pin",
  axe: "Axe",
  pickaxe: "Pick",
  hammer: "Hammer",
  spear: "Weapon",
  ranged: "Bow",
};
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const image = (id: Item, g?: Gear) => {
  const key = smithArt(g) ?? setIcon(g);
  return key ? art(key) : thumb(id);
};
export function serviceSite(p: Player, view: string) {
  if (view !== "workshop" && view !== "industry") return;
  const b = stationSite(p);
  if (b && isStation(b.kind)) return b;
}
export function serviceEquipment(p: Player, b: Site) {
  return `<details class="service-equipment" open><summary>Equipped</summary><div class="service-loadout">${slots
    .map((slot) => {
      const id = p.equipped[slot],
        gear = p.wornGear[slot];
      if (!id) return `<div class="service-empty">${titles[slot]}</div>`;
      const key = gear?.uid ?? id;
      const label = isTool(id) && p.toolCondition[id]?.parts ? toolNames[id] : escape(gear?.name ?? catalog[id].name);
      const reason = workSlotReason(p, { op: "putWork", key, i: -1, x: b.uid });
      const condition = isTool(id) ? p.toolCondition[id] : undefined;
      const hp = condition?.hp ?? gear?.durability;
      const max =
        condition && isTool(id) ? maxUses(id, condition) : gear?.maxDurability;
      return `<div class="service-equipped" data-service-worn="${slot}" data-work-slot="${slot}" data-inspect data-item="${id}" data-amount="1" ${gear ? `data-gear="${escape(gear.uid)}" data-rarity="${gear.rarity}"` : ""} data-fit="${!reason}" role="button" tabindex="0" aria-label="${titles[slot]} · ${label}">${condition?.parts ? axeIcon(condition.parts.cord.id,condition.parts.head.id) : image(id, gear)}<small>${titles[slot]}</small>${hp !== undefined && max ? `<progress class="${hp <= max / 5 ? "low" : ""}" aria-label="${label} durability" value="${hp}" max="${max}"></progress>` : ""}</div>`;
    })
    .join(
      "",
    )}</div></details><strong class="service-pack-label">Backpack</strong>`;
}

const workInputs = {
  bench: ["axe", "Hand tools and low-level weapons or armor"],
  forge: ["mail", "Weapons and armor"],
  jeweler: ["sprout", "Accessories, unique gear and socketed items"],
  haft: ["spear", "Workshop tools and weapons"],
  leatherworks: ["scout", "Crafted leather armor"],
} as const;
export function serviceTray(p: Player, b: Site, actions: string) {
  const item = b.workItem;
  const [sample, accepts] = workInputs[isStation(b.kind) ? b.kind : "bench"];
  const header =
    '<div class="work-tray gear-management" data-site="' + (b.uid ?? 0) + '">';
  if (!item || isMaterial(item.id))
    return (
      header +
      `<div class="service-drop" data-service-drop><div class="service-socket">${thumb(sample)}</div><div><b>Work slot</b><small class="service-accepts">${accepts}</small><small class="pad-help">Choose equipment and press A to inspect it.</small><small class="pointer-help">${matchMedia("(any-pointer: coarse)").matches ? "Tap equipment, then tap this slot." : "Drag equipment here or Shift-click it."}</small></div></div></div>`
    );
  const { gear, tool, id } = item;
  const hp = tool?.hp ?? gear?.durability;
  const max = tool && isTool(id) ? maxUses(id, tool) : gear?.maxDurability;
  const key = gear?.uid ?? id;
  const take = workSlotReason(p, { op: "takeWork", key, x: b.uid });
  const equip = workSlotReason(p, { op: "equipWork", key, x: b.uid });
  return (
    header +
    `<div class="service-drop occupied" data-service-drop>
 <button type="button" class="service-socket" data-service-item data-item="${id}" data-amount="1" data-inspect ${gear ? `data-gear="${escape(gear.uid)}" data-rarity="${gear.rarity}"` : ""} aria-label="Inspect work item">${tool?.parts ? axeIcon(tool.parts.cord.id,tool.parts.head.id) : image(id, gear)}</button>
 <div><b>${tool?.parts ? toolNames[headTool[tool.parts.head.id]] : escape(gear?.name ?? catalog[id].name)}${gear?.upgrade ? " +" + gear.upgrade : ""}</b>
 <small>${gear ? gear.rarity + " · Lv " + gear.level : tool?.reinforced ? "Reinforced" : "Basic tool"}</small>
 ${max && hp !== undefined ? `<div class="service-wear"><progress value="${hp}" max="${max}" aria-label="Durability"></progress><small>${hp} / ${max}</small></div>` : ""}</div>
 </div>
 <div class="service-returns">${b.workOrigin && !p.equipped[b.workOrigin] ? `<button data-op="equipWork" ${equip ? `disabled data-tip="${escape(equip)}"` : ""}>Re-equip</button>` : ""}<button data-op="takeWork" ${take ? `disabled data-tip="${escape(take)}"` : ""}>Take item</button>${take ? `<small>${escape(take)}</small>` : ""}</div>
 ${actions}</div>`
  );
}
export function workKey(el: HTMLElement) {
  return el.dataset.gear ?? el.dataset.item!;
}
export function loadReason(p: Player, source: HTMLElement) {
  return workSlotReason(p, {
    op: "putWork",
    i: Number(source.dataset.cell ?? -1),
    key: workKey(source),
    x: stationSite(p)?.uid,
  });
}
