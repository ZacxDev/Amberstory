import {headTool,toolNames} from "./axe-model";
import { cords, freshPiece } from "./axe-model";
import { materialName } from "./inventory";
import { axeServiceLock } from "./tools";
import { cuttingRate } from "./woodworking";
import { axeIcon } from "./axe-art";
import { serviceTray, serviceSite } from "./work-slot-ui";
import { workSlotReason } from "./work-slot";
import type { Site } from "./world";
import { serviceCap, isStation } from "./stations";
import { setIcon } from "./field-data";
import { art } from "./icons";
import { questCue } from "./quest-cues";
import {
  Compass,
  LayoutGrid,
  Package,
  Shield,
  CircleCheck,
  ArrowDownWideNarrow,
  Gem as GemIcon,
} from "lucide";
import { icon } from "./icons";
import {
  gearStation,
  canService,
  serviceName,
  stationSite,
  serviceFor,
  requiredTier,
  type GearStation,
} from "./stations";
import { requirements as supplies, symbolFor } from "./material-ui";
import type { Material } from "./inventory";
import { currentContainer, storedKey } from "./storage";
import { equippedMelee, trainedDamage, isHaftWeapon } from "./weapons";
import { weaponSummary } from "./weapon-ui";
import { catalog, isTool, armor, type Item, type Slot } from "./equipment";
import { stockLocked, stockItemKey } from "./armory";
import {
  available,
  firstFree,
  space,
  isMaterial,
  type Stack,
} from "./inventory";
import type { RecipeTarget } from "./craft-guide";
import { hammerFactor, maxUses, toolLock, recipe, type ToolOp } from "./tools";
import { playerProgress, skillProgress, type Skill } from "./progression";
import {
  bonuses,
  equipReason,
  gearReason,
  uniqueBonus,
  gems,
  gemStats,
  upgradeLimit,
  smithArt,
  rarities,
  repairCost,
  improveCost,
  improvementRecipes,
  improvement,
  compatibleMod,
  compatibleGem,
  type Gem,
  type SetName,
  salvageValue,
  setBonuses,
  setCounts,
  statNames,
  stats,
  upgradeCost,
  type Gear,
  type Stat,
} from "./gear";
import type { Player } from "./world";
import "./gear-ui.css";

type Thumb = (id: Item) => string;
type Location =
  | { kind: "work"; index: -2 }
  | {
      kind: "pack" | "chest";
      index: number;
      storageSlot?: number;
      stockKey?: string;
    }
  | { kind: "worn"; slot: Slot };
type Piece = { id: Item; gear?: Gear; tool?: Stack["tool"] };
type Send = (
  op: string,
  key: string,
  index: number,
  x?: number,
  y?: number,
) => void;

const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const number = (stat: Stat, value: number) =>
  (value > 0 ? "+" : "") +
  Number(value.toFixed(2)) +
  (stat === "armor" || stat === "damage" ? "" : "%");
const format = ({ stat, value }: { stat: Stat; value: number }) =>
  number(stat, value) + " " + statNames[stat];
const button = (op: string, label: string, reason = "", cue = "") =>
  `<button data-op="${op}" ${reason ? `disabled aria-label="${escape(label + " · " + reason)}"` : ""}>${cue && !reason ? questCue(cue) : ""}${escape(label)}</button>`;

export function gearAttributes(g?: Gear) {
  return `data-inspect="" tabindex="0" role="button" ${g ? `data-gear="${escape(g.uid)}" data-rarity="${g.rarity}" aria-label="${escape(g.name)} · ${cap(g.rarity)} · Level ${g.level}"` : ""}`;
}
export function gearTitle(g: Gear) {
  return (
    escape(g.source === "Reed’s practice spear" ? g.source : g.name) +
    (g.upgrade ? " +" + g.upgrade : "")
  );
}

function worn(p: Player, slot: Slot): Piece | undefined {
  const id = p.equipped[slot];
  if (id)
    return {
      id,
      gear: p.wornGear[slot],
      tool: isTool(id) ? p.toolCondition[id] : undefined,
    };
}
function resolve(p: Player, ref: Location): Piece | undefined {
  if (ref.kind === "worn") return worn(p, ref.slot);
  if (ref.kind === "work") {
    const s = stationSite(p)?.workItem;
    if (s && !isMaterial(s.id)) return { ...s, id: s.id };
    return;
  }
  if (
    ref.kind === "chest" &&
    p.campaign &&
    (!ref.stockKey ||
      storedKey(p, ref.index) !== ref.stockKey ||
      currentContainer(p)?.slots[ref.storageSlot ?? -1]?.stockKey !==
        ref.stockKey)
  )
    return;
  const s = (ref.kind === "chest" ? p.gearChest : p.bag)[ref.index];
  if (s && !isMaterial(s.id)) return { ...s, id: s.id };
}
function location(el: HTMLElement): Location {
  if (el.hasAttribute("data-service-item")) return { kind: "work", index: -2 };
  if (el.dataset.workSlot)
    return { kind: "worn", slot: el.dataset.workSlot as Slot };
  if (el.dataset.chest !== undefined)
    return {
      kind: "chest",
      index: Number(el.dataset.chest),
      stockKey: el.dataset.stockKey,
      storageSlot: Number(el.dataset.storageSlot),
    };
  if (el.dataset.cell !== undefined)
    return { kind: "pack", index: Number(el.dataset.cell) };
  return { kind: "worn", slot: catalog[el.dataset.item as Item].slot };
}

function requirements(p: Player, g: Gear) {
  const check = (label: string, level: number, min: number) =>
    `<span class="${level >= min ? "met" : "missing"}">${level >= min ? "✓" : "×"} ${label} Lv ${min}</span>`;
  return (
    check("Player", playerProgress(p.xp).level, g.requiredLevel) +
    Object.entries(g.requiredSkills)
      .map(([key, min]) =>
        check(cap(key), skillProgress(p.skills[key as Skill]).level, min),
      )
      .join("")
  );
}

export function socketMark(gem: Gem | null) {
  const label = gem ? cap(gem) + " · " + format(gemStats[gem]) : "Empty socket";
  return `<span class="gear-socket" data-gem="${gem ?? ""}" role="img" title="${label}" aria-label="${label}">${icon(GemIcon)}</span>`;
}
export function socketStrip(g: Gear) {
  return g.sockets.length
    ? `<span class="socket-strip">${g.sockets.map(socketMark).join("")}</span>`
    : "";
}
function revealed(p: Player, name: SetName, count: number) {
  return setBonuses[name]
    .map((m, i) => {
      const threshold = (i + 1) * 2;
      if ((p.knownSets[name] ?? 0) < threshold) return "";
      return `<small class="${count >= threshold ? "active" : ""}">${threshold} pieces · ${format(m)}${count >= threshold ? " · Active" : ""}</small>`;
    })
    .join("");
}
function itemPicture(id: Item, g: Gear | undefined, thumb: Thumb) {
  const sprite = smithArt(g) ?? setIcon(g);
  return sprite ? art(sprite) : thumb(id);
}
function details(p: Player, piece: Piece, heading: string, thumb: Thumb) {
  const { id, gear: g, tool } = piece;
  const item = catalog[id];
  const durability =
    tool && isTool(id)
      ? tool.hp +
        "/" +
        maxUses(id, tool) +
        (tool.reinforced ? " · Reinforced" : "")
      : g?.maxDurability
        ? g.durability + "/" + g.maxDurability
        : "";
  const unique = g && uniqueBonus(g);
  const count = g?.set ? (setCounts(p)[g.set] ?? 0) : 0;
  return `<div class="gear-sheet" data-rarity="${g?.rarity ?? "common"}">
    <small>${heading}</small>
    <div class="gear-name">${tool?.parts ? axeIcon(tool.parts.cord.id,tool.parts.head.id) : itemPicture(id, g, thumb)}<div><b>${tool?.parts ? toolNames[headTool[tool.parts.head.id]] : g ? gearTitle(g) : item.name}</b>
      <small>${g ? cap(g.rarity) + " · Item Lv " + g.level : "Standard"} · ${item.slot === "spear" ? "Weapon" : cap(item.slot)}</small>
    </div></div>
    ${tool?.parts ? `<small>${materialName(tool.parts.head.id)} · Branch · ${materialName(tool.parts.cord.id)}${id==="axe" ? " · "+Math.round(100 * cuttingRate(undefined,tool))+"% plank speed":""}</small>` : id === "axe" && tool && !g ? `<small>Stone head · Wooden handle · ${tool.woven ? "Woven binding" : "Fiber cord"}</small>` : ""}
    ${id === "hammer" ? `<small>Hammer power · ${Number(hammerFactor(g, tool).toFixed(2))}× before equipment bonuses</small>` : ""}
    ${isTool(id) || isHaftWeapon(id) || id === "bow" ? `<small>${weaponSummary(p, id)}</small>` : ""}
    ${durability ? `<small>Durability · ${durability}</small>` : ""}
    ${item.armor ? `<div>+${item.armor} base armor</div>` : ""}
    ${
      g
        ? `<div class="gear-requires">${requirements(p, g)}</div>
      <div>${format({ ...g.base, value: g.base.value + g.upgrade })} bonus</div>
      ${g.mods.map((m) => `<div class="gear-affix">${format(m)}</div>`).join("")}
      ${g.unique ? `<div class="gear-unique">${escape(g.unique)}${unique ? " · " + format(unique) : ""}</div>` : ""}
      ${socketStrip(g)}
      ${g.set ? `<div class="gear-set"><b>${escape(g.set)}</b>${revealed(p, g.set, count)}</div>` : ""}
      <small class="gear-source">${escape(g.source)}</small>`
        : '<div class="gear-requires"><span class="met">✓ Player Lv 1</span></div>'
    }
    </div>`;
}

function comparison(p: Player, piece: Piece, ref: Location, thumb: Thumb) {
  const slot = catalog[piece.id].slot;
  if (ref.kind === "work") return details(p, piece, "Work slot", thumb);
  if (ref.kind === "worn") return details(p, piece, "Equipped", thumb);
  const other = worn(p, slot);
  const equipped = { ...p.equipped, [slot]: piece.id };
  const preview: Player = {
    ...p,
    meleeSlot: slot === "spear" ? "spear" : p.meleeSlot,
    equipped,
    toolCondition: piece.tool
      ? { ...p.toolCondition, [slot]: piece.tool }
      : p.toolCondition,
    wornGear: { ...p.wornGear, [slot]: piece.gear },
  };
  const after = bonuses(preview, p.knownSets);
  const before = bonuses(p, p.knownSets);
  // Switching weapon families also changes the base hit and proficiency.
  const baseHit = (hero: Player) => {
    const weapon = equippedMelee(hero);
    return weapon ? trainedDamage(hero, weapon) : 10;
  };
  const meleeChange = baseHit(preview) - baseHit(p);
  const changes = stats
    .map((stat) => {
      const delta =
        after[stat] -
        before[stat] +
        (stat === "damage" ? meleeChange : 0) +
        (stat === "armor" ? armor(equipped) - armor(p.equipped) : 0);
      return delta
        ? `<span class="${delta > 0 ? "gain" : "loss"}">${number(stat, delta)} ${statNames[stat]}</span>`
        : "";
    })
    .join("");
  return `<div class="gear-pair">${details(p, piece, ref.kind === "chest" ? "In chest" : "In pack", thumb)}
    ${other ? details(p, other, "Equipped", thumb) : '<div class="gear-sheet"><small>Equipped</small>Empty slot</div>'}
    </div>
    <div class="gear-deltas"><b>If equipped</b>${changes || "No stat change"}</div>`;
}

export function equippedSummary(p: Player) {
  const b = bonuses(p);
  const counts = setCounts(p);
  return `<h3>Equipment bonuses</h3><div class="gear-bonuses">${stats
    .map((s) => {
      const v = b[s] + (s === "armor" ? armor(p.equipped) : 0);
      return v || s === "armor" ? `<b>${statNames[s]} ${number(s, v)}</b>` : "";
    })
    .join("")}</div>${(Object.keys(p.knownSets) as SetName[])
    .map(
      (name) =>
        `<div class="known-set"><b>${escape(name)} · ${counts[name] ?? 0} worn</b>${revealed(p, name, counts[name] ?? 0)}</div>`,
    )
    .join("")}`;
}

const filters = {
  materials: "Materials",
  all: "All",
  gear: "Gear",
  usable: "Usable",
};
const filterIcons = {
  all: LayoutGrid,
  materials: Package,
  gear: Shield,
  usable: CircleCheck,
};
const orders = ["Slot", "Rarity", "Level", "Name"] as const;
// Keep the inventory's physical slots unchanged. Sorting only changes their
// display order, and every command carries the original index and item UID.
export function gearControls(
  modal: HTMLDialogElement,
  player: () => Player,
  send: Send,
  thumb: Thumb,
  refreshPanel: () => void,
  startGuide: (target: RecipeTarget) => void,
  visitStation: (kind: GearStation, level: number, upgrade: boolean) => void,
  endGuide: () => void,
) {
  const sortKey = "maple.inventory.sort";
  let filter: keyof typeof filters = "all",
    sort = 0;
  try {
    const saved = Number(localStorage.getItem(sortKey));
    if (Number.isInteger(saved) && orders[saved]) sort = saved;
  } catch {
    /* Preferences may be disabled in private browsing. */
  }
  let selected:
    | {
        ref: Location;
        uid: string;
        dialog: HTMLDialogElement;
        confirmParts?: boolean;
        html: string;
      }
    | undefined;
  let tooltip: HTMLElement | undefined;
  function hideTip() {
    tooltip?.remove();
    tooltip = undefined;
  }
  function close() {
    hideTip();
    if (!selected) return;
    selected.dialog.close();
    selected.dialog.remove();
    selected = undefined;
  }
  function reset() {
    currentWork = undefined;
    close();
    filter = "all";
  }

  function renderBag(
    items: (Stack | null | undefined)[],
    chest: boolean,
    tile: (s: Stack | null | undefined, i: number) => string,
  ) {
    const p = player();
    const list = items
      .map((s, i) => ({ s, i }))
      .filter(
        ({ s }) =>
          filter === "all" ||
          (filter === "materials" && !!s && isMaterial(s.id)) ||
          (!!s &&
            !isMaterial(s.id) &&
            filter !== "materials" &&
            (filter === "gear" || !s.gear || !equipReason(p, s.gear))),
      );
    if (sort)
      list.sort((a, b) => {
        if (!a.s || !b.s) return Number(!!b.s) - Number(!!a.s);
        if (sort === 1)
          return (
            rarities.indexOf(b.s.gear?.rarity ?? "common") -
            rarities.indexOf(a.s.gear?.rarity ?? "common")
          );
        if (sort === 2) return (b.s.gear?.level ?? 0) - (a.s.gear?.level ?? 0);
        return (a.s.gear?.name ?? a.s.id).localeCompare(
          b.s.gear?.name ?? b.s.id,
        );
      });
    const cells = list
      .map(({ s, i }) => {
        if (!chest) return tile(s, i);
        if (!s || isMaterial(s.id)) return "";
        return `<div class="cell" data-chest="${i}" ${gearAttributes(s.gear)} ${stockLocked(s) ? "data-locked" : ""}>${s.tool?.parts ? axeIcon(s.tool.parts.cord.id,s.tool.parts.head.id) : itemPicture(s.id, s.gear, thumb)}<small>${s.tool?.parts ? toolNames[headTool[s.tool.parts.head.id]] : s.gear ? gearTitle(s.gear) : catalog[s.id].name}</small></div>`;
      })
      .join("");
    const controls = chest
      ? ""
      : `<div class="gear-filters" role="group" aria-label="Pack filters">
      ${(["all", "materials", "gear", "usable"] as const)
        .map(
          (key) =>
            `<button data-op="filterGear:${key}" aria-label="${filters[key]}" aria-pressed="${filter === key}">${icon(filterIcons[key])}</button>`,
        )
        .join("")}
      <button data-op="sortGear" aria-label="Sort · ${orders[sort]}">${icon(ArrowDownWideNarrow)}<span>${orders[sort]}</span></button></div>`;
    return (
      controls +
      (cells
        ? '<div class="cells">' + cells + "</div>"
        : '<p class="gear-empty">' +
          (chest && !items.length ? "Empty" : "No matching items") +
          "</p>")
    );
  }
  function toolbar(op: string, key: string) {
    if (op === "filterGear" && Object.hasOwn(filters, key))
      filter = key as keyof typeof filters;
    else if (op === "sortGear") {
      sort = (sort + 1) % orders.length;
      try {
        localStorage.setItem(sortKey, String(sort));
      } catch {
        /* Session preference only. */
      }
    } else return false;
    hideTip();
    return true;
  }
  function chestPanel() {
    const p = player();
    return `<div class="pack-summary"><strong>Equipment chest</strong><b>${p.gearChest.length} stored</b></div><small>Click gear in your pack to store it for residents.</small>
      ${renderBag(p.gearChest, true, () => "")}`;
  }
  function service(p: Player, ref: Location, item: Piece) {
    if (ref.kind === "chest") return "";
    const i = ref.kind === "worn" ? -1 : ref.index,
      id = item.id;
    if (item.gear) {
      const g = item.gear;
      const here = gearStation(p);
      const target = here && canService(g, here) ? here : serviceFor(g);
      const price = repairCost(g, item.tool);
      const row = (
        op: "repairGear" | "upgradeGear",
        label: string,
        cost: ReturnType<typeof repairCost>,
      ) => {
        const reason = gearReason(p, { op, key: g.uid, i });
        const missing = Object.entries(cost).some(
          ([k, n]) => available(p, k as Material) < n,
        );
        const cue =
          op === "repairGear" &&
          g.source === "Reed’s practice spear" &&
          !("repair" in p.questHistory)
            ? "binding"
            : op === "upgradeGear" &&
                target === "forge" &&
                "blade" in p.questHistory &&
                !("enhance" in p.questHistory)
              ? "fitting"
              : "";
        return (
          '<div class="tool-service">' +
          supplies(p, cost) +
          button(op + "::" + i, label, reason, cue) +
          (missing
            ? `<button class="guide-recipe" data-op="guideService:${op}" aria-label="Guide me · ${escape(label)}">${icon(Compass)}</button>`
            : "") +
          "</div>"
        );
      };
      if (!here || !canService(g, here)) return "";
      return (
        '<div class="care-panel">' +
        (price.binding
          ? row("repairGear", "Repair", price)
          : "<small>Full durability</small>") +
        (g.upgrade >= upgradeLimit(g)
          ? g.material && g.level < 3
            ? "<small>Craft the " +
              (g.level === 1 ? "copper" : "bronze") +
              " version at Lv " +
              (g.level + 1) +
              " for more power.</small>"
            : "<small>Fully upgraded</small>"
          : "<small>" +
            format({ ...g.base, value: g.base.value + g.upgrade }) +
            " → " +
            number(g.base.stat, g.base.value + g.upgrade + 1) +
            (g.base.stat === "armor" ? " · +10 durability" : "") +
            "</small>" +
            row("upgradeGear", "Upgrade +" + (g.upgrade + 1), upgradeCost(g))) +
        "</div>"
      );
    }
    if (!isTool(id) || !item.tool) return "";
    const option = (op: ToolOp, label: string) => {
      const cost = recipe(op, id),
        reason = toolLock(p, op, id, i);
      const missing = Object.entries(cost).some(
        ([k, n]) => available(p, k as Material) < n,
      );
      return (
        '<div class="tool-service">' +
        supplies(p, cost) +
        button(op + ":" + id, label, reason) +
        (missing
          ? `<button class="guide-recipe" data-op="guideService:${op}" aria-label="Guide me · ${escape(label)}">${icon(Compass)}</button>`
          : "") +
        (op === "bindAxe"
          ? `<small>Fit a stone head with a woven binding · Durability ${maxUses("axe", { ...item.tool!, woven: true })}</small>`
          : op === "repairTool" && id === "axe"
          ? `<small>Keep the handle. Fit a stone head and fiber cord · Durability ${maxUses("axe", { ...item.tool!, woven: undefined })}${item.tool?.woven ? " · Removes woven binding" : ""}</small>`
          : op === "upgradeTool"
          ? item.tool?.parts ? "<small>Double the handle’s lifetime. The head and cord keep their wear.</small>" : "<small>At a Carpenter’s Bench, double maximum durability and fully restore this tool." +
            (id === "hammer" ? " Adds one level of hammer power." : "") +
            "</small>"
          : "") +
        "</div>"
      );
    };
    if (item.tool.parts) {
      const {head, handle, cord} = item.tool.parts;
      const row = (part: typeof head | typeof handle | typeof cord) => {
        const name = part.id === "wood" ? "Handle" : materialName(part.id);
        const swap = (key: typeof part.id, label: string) =>
          button("axeService:" + key, label, axeServiceLock(p,key,i,id));
        const replace = part.id === "wood" || part.id === head.id
          ? part.hp === part.max ? "" : swap(part.id, "Replace")
          : cords.filter(k => k === part.id || available(p,k)).map(k =>
            k === part.id && part.hp === part.max ? "" :
            swap(k, (k === part.id ? "Retie" : materialName(k)) + " · " + freshPiece(k,false,id).max)
          ).join("");
        return `<div class="tool-service">${symbolFor(part.id)}<b>${name}</b>
          <span>${part.hp}/${part.max}</span>${replace}
          ${part.id==="wood" && item.tool?.reinforced && replace ? "<small>Replacing the handle removes reinforcement.</small>" : ""}</div>`;
      };
      const disassemble = ref.kind === "work" ?
        (item.tool.reinforced ? "" : option("upgradeTool","Reinforce handle")) :
        selected?.confirmParts
          ? '<small>Lose the cord and broken parts. Usable worn pieces go into your next tool of this type.</small>' +
            button("axeService:disassemble","Confirm disassembly",axeServiceLock(p,"disassemble",i,id)) +
            button("keepParts","Cancel")
          : button("askParts","Disassemble",axeServiceLock(p,"disassemble",i,id));
      return row(head)+row(handle)+row(cord)+disassemble;
    }
    const worn = item.tool.hp < maxUses(id, item.tool);
    return (
      (worn
        ? option("repairTool", "Repair") +
          ("ember" in p.questHistory ? option("oreRepair", "Ore repair") : "")
        : "") +
      (id === "axe" && (worn || !item.tool.woven) &&
        (item.tool.woven || available(p, "binding") || "patrol" in p.questHistory)
        ? option("bindAxe", item.tool.woven ? "Repair with binding" : "Fit woven binding")
        : "") +
      (ref.kind === "work" && !item.tool.reinforced
        ? option("upgradeTool", "Reinforce")
        : "")
    );
  }
  function actions(p: Player, ref: Location, piece: Piece) {
    const g = piece.gear;
    const index = ref.kind === "worn" ? -1 : ref.index;
    const reason = ref.kind === "pack" && g ? equipReason(p, g) : "";
    const equip =
      ref.kind === "chest"
        ? ""
        : ref.kind === "worn"
          ? button("removeGear", "Unequip", space(p) ? "" : "Free a pack slot")
          : button("wearGear", "Equip", reason);
    if (ref.kind === "chest") {
      const take = p.campaign
        ? "takeItem::" + ref.storageSlot
        : g
          ? "takeGear::" + index
          : "reclaim";
      return button(
        take,
        "Take to pack",
        !space(p)
          ? "Free a pack slot"
          : !p.campaign && stockLocked(p.gearChest[index])
            ? "Unlock in Town equipment"
            : "",
      );
    }
    return `${reason ? `<div class="gear-issue">${escape(reason)}</div>` : ""}
      <div class="gear-actions">${equip}</div>
      ${(piece.tool?.parts || piece.id === "axe") && !g ? service(p, ref, piece) : ""}`;
  }
  const identity = (piece: Piece) => piece.gear?.uid ?? piece.id;
  let currentWork:
    { site: Site; key: string; mod: number; confirm: boolean } | undefined;
  function workPanel(site: Site) {
    const item = site.workItem;
    if (!item || isMaterial(item.id) || !isStation(site.kind)) {
      currentWork = undefined;
      return serviceTray(player(), site, "");
    }
    const key = item.gear?.uid ?? item.id;
    if (currentWork?.key !== key || currentWork.site.uid !== site.uid)
      currentWork = { site, key, mod: -1, confirm: false };
    const { mod, confirm } = currentWork;
    const care = confirm
      ? ""
      : service(
          player(),
          { kind: "work", index: -2 },
          { ...item, id: item.id },
        );
    const extra = item.gear
      ? gearWork(player(), item.gear, -2, site.kind, mod, confirm)
      : "";
    return serviceTray(player(), site, care + extra);
  }

  function staging(
    p: Player,
    ref: Location,
    item: Piece,
    station: GearStation,
  ) {
    const b = stationSite(p)!;
    const reason = workSlotReason(p, {
      op: "putWork",
      i: ref.kind === "worn" ? -1 : ref.index,
      key: identity(item),
      x: b.uid,
    });
    const g = item.gear,
      cap = serviceCap(station, b.level);
    const over = g && g.level > cap;
    const at = g && !canService(g, station) && over ? serviceFor(g) : station;
    const tier = g ? requiredTier(at, g.level) : undefined;
    const upgrade = over && tier && at === station && !b.workItem;
    const visit = g && at !== station && !b.workItem;
    const detail =
      over && !b.workItem
        ? (tier ? serviceName(at) + " · Tier " + tier + " required. " : "") +
          "This station supports gear up to level " +
          cap +
          "."
        : reason;
    return (
      '<div class="care-panel">' +
      (detail ? "<small>" + escape(detail) + "</small>" : "") +
      (upgrade
        ? button("goStation:" + station + ":upgrade", "Upgrade station")
        : visit
          ? button("goStation:" + at, "Visit " + serviceName(at))
          : button("putWork", "Place in work slot", reason)) +
      "</div>"
    );
  }

  modal.addEventListener("click", (e) => {
    const target = (e.target as Element).closest<HTMLButtonElement>(
      ".work-tray button[data-op]",
    );
    if (!target || target.disabled || !currentWork) return;
    e.stopPropagation();
    const p = player(),
      b = stationSite(p),
      item = b?.workItem;
    if (
      !b ||
      !item ||
      isMaterial(item.id) ||
      b.uid !== currentWork.site.uid ||
      (item.gear?.uid ?? item.id) !== currentWork.key
    )
      return;
    const [op, k, , recipeIndex] = target.dataset.op!.split(":");
    const key = currentWork.key;
    if (op === "axeService" && item.tool?.parts) send("serviceTool",item.id+":"+k,-2);
    else if (op === "selectMod")
      currentWork.mod = currentWork.mod === Number(k) ? -1 : Number(k);
    else if (op === "salvageGear" || op === "keepGear")
      currentWork.confirm = op === "salvageGear";
    else if (op === "confirmGear" && currentWork.confirm)
      send("salvageGear", key, -2, 1);
    else if (op === "takeWork" || op === "equipWork")
      send(op, key, -2, b.uid ?? 0);
    else if (op === "guideService") {
      const cost = item.gear
        ? k === "upgradeGear"
          ? upgradeCost(item.gear)
          : repairCost(item.gear, item.tool)
        : isTool(item.id)
          ? recipe(k as ToolOp, item.id)
          : {};
      return startGuide({
        name:
          (k.startsWith("upgrade") ? "Upgrade " : "Repair ") +
          (item.gear?.name ?? catalog[item.id].name),
        cost,
        station: b.kind as GearStation,
        worksite: b.uid,
        inspect: item.gear
          ? '[data-service-item][data-gear="' + key + '"]'
          : '[data-service-item][data-item="' + item.id + '"]',
        action: k + ":" + item.id,
      });
    } else if (
      [
        "repairTool",
        "bindAxe",
        "oreRepair",
        "upgradeTool",
        "repairGear",
        "upgradeGear",
        "improveGear",
        "socketGear",
      ].includes(op)
    ) {
      send(
        op,
        key,
        -2,
        op === "socketGear" || op === "improveGear" ? Number(k) : 0,
        op === "improveGear" ? Number(recipeIndex) + 2 : 0,
      );
      if (op === "improveGear") currentWork.mod = -1;
      endGuide();
    }
    requestAnimationFrame(refreshPanel);
  });
  function refresh() {
    if (!selected) return;
    const { ref, uid, dialog } = selected;
    const p = player();
    const item = resolve(p, ref);
    if (!item || identity(item) !== uid) return close();
    const station = serviceSite(p, modal.dataset.panel ?? "")?.kind;
    if (modal.dataset.panel === "workshop" && !station) return close();
    const handRepair =
      modal.dataset.handCraft === "true" &&
      !item.gear &&
      item.tool &&
      isTool(item.id) &&
      item.tool.hp < maxUses(item.id, item.tool);
    const html = handRepair
      ? `<h2>Repair ${item.id} ${button("closeGear", "Back")}</h2><div class="gear-management">${service(p, ref, item)}</div>`
      : station && isStation(station) && ref.kind !== "chest"
        ? `<h2>${ref.kind === "work" ? "Work slot" : "Equipment"} ${button("closeGear", "Back")}</h2>
        ${comparison(p, item, ref, thumb)}
        <div class="gear-management">${ref.kind === "work" ? "" : staging(p, ref, item, station)}</div>`
        : `<h2>Equipment ${button("closeGear", "Close")}</h2>${comparison(p, item, ref, thumb)}
      <div class="gear-management">${actions(p, ref, item)}</div>`;
    if (selected.html !== html) {
      const focused =
        dialog.querySelector<HTMLButtonElement>("button:focus")?.dataset.op;
      selected.html = html;
      dialog.innerHTML = html;
      if (focused)
        dialog
          .querySelector<HTMLButtonElement>(
            '[data-op="' + CSS.escape(focused) + '"]',
          )
          ?.focus({ preventScroll: true });
    }
  }
  function inspect(source: HTMLElement) {
    if (!modal.classList.contains("inventory-shell")) return;
    const ref = location(source),
      item = resolve(player(), ref);
    if (!item) return;
    close();
    const dialog = document.createElement("dialog");
    dialog.className = "gear-inspect";
    selected = {
      ref,
      uid: identity(item),
      dialog,
      html: "",
    };
    dialog.oncancel = (e) => {
      e.preventDefault();
      close();
    };
    dialog.onclick = (e) => {
      e.stopPropagation();
      if (e.target === dialog) {
        const r = dialog.getBoundingClientRect();
        if (
          e.clientX < r.left ||
          e.clientX > r.right ||
          e.clientY < r.top ||
          e.clientY > r.bottom
        )
          close();
      }
      const target = (e.target as Element).closest("button");
      if (!target || target.disabled || !selected) return;
      requestAnimationFrame(refreshPanel);
      const [op, key] = target.dataset.op!.split(":");
      if (op === "closeGear") return close();
      const p = player(),
        current = resolve(p, ref);
      if (!current || identity(current) !== selected.uid) return close();
      const i = ref.kind === "worn" ? -1 : ref.index;
      if (current.tool?.parts && ref.kind !== "chest" && ref.kind !== "work") {
        if (op === "askParts" || op === "keepParts") {
          selected.confirmParts = op === "askParts";
          return refresh();
        }
        if (op === "axeService") {
          if (key === "disassemble" && !selected.confirmParts) return;
          selected.confirmParts = false;
          send("serviceTool",current.id+":"+key,i);
          return refresh();
        }
      }
      if (op === "putWork" && ref.kind !== "work" && ref.kind !== "chest") {
        send("putWork", selected.uid, i, stationSite(p)?.uid ?? 0);
        close();
        modal.querySelector(".context-scroll")?.scrollTo(0, 0);
        return;
      }
      if (op === "goStation" && current.gear) {
        close();
        visitStation(
          key as GearStation,
          current.gear.level,
          target.dataset.op!.endsWith(":upgrade"),
        );
        return;
      }
      if (op === "guideService" && ref.kind !== "chest") {
        const cost = current.gear
          ? key === "upgradeGear"
            ? upgradeCost(current.gear)
            : repairCost(current.gear, current.tool)
          : isTool(current.id)
            ? recipe(key as ToolOp, current.id)
            : {};
        const inspect = current.gear
          ? '[data-gear="' + current.gear.uid + '"]'
          : ref.kind === "worn"
            ? '[data-tool-slot="' + current.id + '"][data-item]'
            : '[data-cell="' + i + '"][data-item="' + current.id + '"]';
        close();
        startGuide({
          name:
            (key === "upgradeTool"
              ? "Reinforce "
              : key === "upgradeGear"
                ? "Upgrade "
                : "Repair ") + (current.gear?.name ?? catalog[current.id].name),
          cost,
          inspect,
          action: key + ":" + current.id,
        });
        return;
      }
      if (
        (op === "repairTool" || op === "bindAxe" || op === "oreRepair" || op === "upgradeTool") &&
        ref.kind !== "chest" &&
        !current.gear &&
        isTool(current.id)
      ) {
        send(op, current.id, i);
        endGuide();
        refresh();
        return;
      }
      if (op === "repairGear" || op === "upgradeGear") endGuide();
      if (op === "takeItem" && ref.kind === "chest" && ref.stockKey) {
        send("takeItem", ref.stockKey, ref.storageSlot!, -1);
        close();
        return;
      }
      if (op === "reclaim" && ref.kind === "chest") {
        send(op, stockItemKey(p.gearChest[i]), i);
        close();
        return;
      }
      if (op === "wearGear" || op === "removeGear") {
        send(
          op === "wearGear" ? "equip" : "unequip",
          current.id,
          i,
          firstFree(p),
        );
        close();
        return;
      }
      if (op === "takeGear" && ref.kind === "chest") {
        send(op, selected.uid, i, 0, 1);
        close();
      }
    };
    document.body.append(dialog);
    refresh();
    dialog.showModal();
  }
  function sourceAt(e: Event) {
    return (e.target as Element).closest<HTMLElement>("[data-inspect]");
  }
  modal.addEventListener("pointerover", (e) => {
    if (
      e.pointerType === "touch" ||
      e.buttons ||
      selected ||
      !modal.classList.contains("inventory-shell")
    )
      return;
    const source = sourceAt(e);
    if (!source || source.contains(e.relatedTarget as Node | null)) return;
    const ref = location(source),
      piece = resolve(player(), ref);
    if (!piece) return;
    hideTip();
    const tip = (tooltip = document.createElement("div"));
    tip.className = "gear-tooltip";
    tip.innerHTML = comparison(player(), piece, ref, thumb);
    modal.append(tip);
    const r = source.getBoundingClientRect();
    const left =
      r.left > tip.offsetWidth + 12
        ? r.left - tip.offsetWidth - 10
        : r.right + 10;
    tip.style.left =
      Math.max(6, Math.min(innerWidth - tip.offsetWidth - 6, left)) + "px";
    tip.style.top =
      Math.max(6, Math.min(innerHeight - tip.offsetHeight - 6, r.top - 12)) +
      "px";
  });
  modal.addEventListener("pointerout", (e) => {
    if (!sourceAt(e)?.contains(e.relatedTarget as Node | null)) hideTip();
  });
  modal.addEventListener("pointerdown", hideTip, true);
  modal.addEventListener("scroll", hideTip, true);
  modal.addEventListener("click", (e) => {
    const source = sourceAt(e);
    if (
      (e.detail === 0 &&
        source &&
        source.closest(".inventory-grid") &&
        modal.querySelector(".work-tray")) ||
      source?.hasAttribute("data-work") ||
      (source?.dataset.chest !== undefined && !source.dataset.stockKey)
    )
      inspect(source);
  });
  modal.addEventListener("keydown", (e) => {
    const source = sourceAt(e);
    if (
      source &&
      modal.dataset.panel !== "loot" &&
      (e.key === "Enter" || e.key === " ")
    ) {
      e.preventDefault();
      e.stopPropagation();
      inspect(source);
    }
  });
  return {
    inspect,
    workPanel,
    refresh,
    reset,
    close,
    renderBag,
    chestPanel,
    toolbar,
    active: () => !!selected,
  };
}

// Workshop actions always resolve the selected UID again in the simulation.
// Keep repairs and upgrades at the workstation.
function gearWork(
  p: Player,
  g: Gear,
  index: number,
  station: NonNullable<ReturnType<typeof gearStation>>,
  mod: number,
  confirm: boolean,
) {
  const action = (
    op: string,
    label: string,
    x?: number,
    recipe?: number,
    block = "",
  ) => {
    const reason =
      block ||
      gearReason(p, {
        op,
        i: index,
        key: g.uid,
        x: op === "salvageGear" ? 1 : x,
        y: recipe === undefined ? 0 : recipe + 2,
      });
    const name =
      op +
      ":" +
      (x ?? "") +
      ":" +
      index +
      (recipe === undefined ? "" : ":" + recipe);
    const spare = g.source === "Reed’s practice spear";
    const cue =
      spare && op === "repairGear" && !("repair" in p.questHistory)
        ? "binding"
        : spare && op === "salvageGear" && !("salvage" in p.questHistory)
          ? "spearhead"
          : op === "upgradeGear" &&
              "blade" in p.questHistory &&
              !("enhance" in p.questHistory)
            ? "fitting"
            : "";
    return button(name, label, reason, cue);
  };
  if (station === "jeweler") {
    const sockets = g.sockets
      .map(
        (gem, i) =>
          `<div class="gem-seat">${socketMark(gem)}${gem ? cap(gem) + " · " + format(gemStats[gem]) : "Slot " + (i + 1) + " · Empty"}</div>`,
      )
      .join("");
    const options = gems
      .map((gem, i) =>
        compatibleGem(g, gem)
          ? `<div class="gem-choice">${socketMark(gem)}<div><b>${cap(gem)} ×${p.gems[gem]}</b><small>${format(gemStats[gem])}</small></div>${action("socketGear", "Insert " + cap(gem), i)}</div>`
          : "",
      )
      .join("");
    if (!g.sockets.length) return "";
    return `<strong>Sockets</strong>${sockets}${g.sockets.includes(null) ? `<p>Choose a gem for slot ${g.sockets.indexOf(null) + 1}. Salvaging the item returns its gems.</p>${options || "No compatible gems."}` : ""}`;
  }

  const salvage = Object.entries(salvageValue(g))
    .map(([k, n]) => `<span>${n} ${symbolFor(k as Material)} ${k}</span>`)
    .join(" ");
  if (confirm) {
    return `<div class="gear-confirm"><strong>Salvage ${gearTitle(g)}?</strong>
      <p>This destroys the item. You recover ${salvage}${g.sockets.some(Boolean) ? " and its socketed gems" : ""}.</p>
      ${button("keepGear", "Keep item")}${button("confirmGear::" + index, "Confirm salvage", gearReason(p, { op: "salvageGear", key: g.uid, i: index, x: 1 }))}</div>`;
  }
  const practice =
    g.source === "Reed’s practice spear" &&
    !Object.hasOwn(p.questHistory, "repair");
  if (g.material && serviceFor(g) !== station) return "";
  const maintenance =
    station === "bench" || g.material
      ? `<strong>Maintenance</strong>

    ${index !== -1 ? `<div class="gear-service">${action("salvageGear", "Salvage", undefined, undefined, practice ? "Repair this spear first" : "")}<small>Recover ${salvage}</small></div>` : "<small>Unequip before salvaging.</small>"}
    ${practice ? "<small>Make a binding to repair Reed’s spare before salvaging it.</small>" : ""}`
      : "";
  const options = improvementRecipes
    .map((recipe, i) => {
      if (
        (!g.material && recipe.station !== station) ||
        !Object.hasOwn(p.questHistory, recipe.quest) ||
        !compatibleMod(g, recipe.stat) ||
        recipe.stat === g.base.stat ||
        g.mods.some(
          (m, j) =>
            m.stat === recipe.stat &&
            (j !== mod || m.value >= improvement(g, i).value),
        )
      )
        return "";
      return action(
        "improveGear",
        recipe.name + " · " + format(improvement(g, i)),
        mod,
        i,
      );
    })
    .join("");
  if (
    !g.mods.length ||
    !improvementRecipes.some(
      (recipe) =>
        (g.material || recipe.station === station) &&
        Object.hasOwn(p.questHistory, recipe.quest) &&
        compatibleMod(g, recipe.stat),
    )
  )
    return maintenance;
  const picks = g.mods
    .map((m, i) =>
      button("selectMod:" + i, (i === mod ? "✓ " : "") + format(m)),
    )
    .join("");
  return (
    maintenance +
    `<div class="gear-work"><strong>Replace a modifier</strong>
    <small>Select the bonus to remove.</small>
    <div class="gear-actions">${picks}</div>
    ${mod >= 0 && g.mods[mod] ? `<div class="gear-replace"><b>Replace ${format(g.mods[mod])} with</b><div class="gear-actions">${options || "<small>No compatible improvement learned.</small>"}</div>${options ? supplies(p, improveCost(g)) : ""}</div>` : ""}</div>`
  );
}
