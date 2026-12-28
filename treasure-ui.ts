import {headTool,toolNames} from "./axe-model";
import { axeIcon } from "./axe-art";
import {makeAction} from "./order-picker";
import {orderRows} from "./industry-ui";
import {workMeter,seconds} from "./craft-progress";
import {stationTicks} from "./station-xp";
import {craftSite} from "./craft-site";
import { cargoControls } from "./market-ui";
import { freightWeight } from "./market";
import { place } from "./geography";
import { entry } from "./journal-entry";
import { carriedWheels } from "./cart";
import { wagonObjective } from "./wagon-objective";
export { wagonObjective };
import { Gem, ScrollText } from "lucide";
import { art, icon } from "./icons";
import { activeChest, type ChestSlot, type LootSpecial } from "./chests";
import { rewardText } from "./quest-rewards";
import {
  cartReason,
  wheelCost,
  cartCost,
  cartTicks,
  wheelTicks,
  nearCart,
} from "./cart";
import { catalog, type Item } from "./equipment";
import { gearTitle } from "./gear-ui";
import { isMaterial } from "./inventory";
import { materialSprite, requirements } from "./material-ui";
import { itemName } from "./pack-controls";
import { type World, type Player } from "./world";
import "./treasure-ui.css";

type Button = (
  op: string,
  title: string,
  body?: string,
  reason?: string,
) => string;
type Thumb = (id: Item) => string;

function special(s: LootSpecial) {
  switch (s.id) {
    case "gold":
      return {
        name: "Gold",
        sprite: art(materialSprite.gold),
        detail: "Goes to your purse",
      };
    case "gem":
      return {
        name: s.gem[0].toUpperCase() + s.gem.slice(1),
        sprite: icon(Gem),
        detail: "Goes to your gem collection",
      };
    case "recipe":
      return {
        name: catalog[s.recipe].name + " pattern",
        sprite: icon(ScrollText),
        detail: "Learn this forge pattern",
      };
  }
}

export function storedPrize(s: LootSpecial, slot: number, active: boolean) {
  const { name, sprite, detail } = special(s);
  const tag = active ? "button" : "div";
  return `<${tag} class="cell treasure-prize" data-prize="${s.id}" ${active ? `data-op="claimSpecial::${slot}" data-storage-slot="${slot}" aria-label="Claim ${name} · ${s.amount}"` : ""} data-tip="${name} · ${detail}">${sprite}<b>${s.amount}</b><small>${name}</small></${tag}>`;
}

function lootCell(s: ChestSlot | null | undefined, slot: number, thumb: Thumb) {
  const pos = `data-loot-slot="${slot}"`;
  if (!s) return `<div class="cell" ${pos} tabindex="-1" role="group" aria-label="Empty chest slot ${slot+1}"></div>`;
  const { name, sprite, detail, gear } =
    s.id === "gold" || s.id === "gem" || s.id === "recipe"
      ? { ...special(s), gear: undefined }
      : {
          name: s.tool?.parts ? toolNames[headTool[s.tool.parts.head.id]] : s.gear ? gearTitle(s.gear) : itemName(s.id),
          sprite: isMaterial(s.id) ? art(materialSprite[s.id]) : (s.tool?.parts ? axeIcon(s.tool.parts.cord.id,s.tool.parts.head.id) : thumb(s.id)),
          detail: s.gear
            ? `${s.gear.rarity} · Lv ${s.gear.level}`
            : "",
          gear: s.gear,
        };
  const label = `${name} ×${s.amount}${detail ? " · " + detail : ""}`;
  return `<div class="cell" ${pos} data-item="${s.id}" data-amount="${s.amount}" ${gear ? `data-rarity="${gear.rarity}"` : ""} role="button" tabindex="0" aria-label="Take ${label}">${sprite}${s.amount > 1 ? `<b>${s.amount}</b>` : ""}<small>${name}</small></div>`;
}

export function treasurePanel(w: World, p: Player, btn: Button, thumb: Thumb) {
  const chest = activeChest(w, p);
  if (!chest) return "";
  const count = chest.slots.filter(Boolean).length;
  const lock = cartReason(w, p, "loadCart");
  return `<div class="treasure contents">
    <div class="treasure-heading">${art("trail-open")}<strong>Shared chest</strong><span>${count} / ${chest.slots.length}</span></div>
    <div class="cells loot-slots">${chest.slots.map((s, i) => lootCell(s, i, thumb)).join("")}</div>
    <div class="loot-bar">${btn("takeAllLoot:" + chest.key, "Take all", "Take all", count ? "" : "Chest empty")}
    ${p.cart.built ? btn("loadCart:" + chest.key, "Load chest", art("handcart") + "Load chest", lock) : ""}
    ${p.cart.built && lock ? "<small>" + lock + "</small>" : ""}</div>
  </div>`;
}

export const cartGuide =
  "Use Trade in the Regional actions to haul up to 100 supplies. Or pull an empty handcart to a shared chest, load it with everything inside and walk home to place it as town storage. Unhitch to fight. Pulling doubles hunger while moving and slows you to 65% of walking speed, or 50% when loaded.";

export function cartStatus(p: Player, btn: Button) {
  const c = p.cart;
  if (p.handcart)
    return "<p>Handcart in pack · Hitch at the wagon workshop.</p>";
  if (!c.built) return "";
  const label = c.hitched
    ? "Hitched"
    : `Parked · ${place(c.zone)} (${Math.round(c.x)}, ${Math.round(c.y)})`;
  const cargo = c.cargo
    ? `${c.cargo.label} · ${c.cargo.slots.filter(Boolean).length} / ${c.cargo.slots.length} slots`
    : freightWeight(p)
      ? freightWeight(p) + " supplies"
      : "Empty";
  return `<div class="wagon-line">${art("handcart")}<div><b>${label}</b><small>${cargo}</small></div>${!p.dead && !c.hitched && !nearCart(p) && c.zone === p.zone ? btn("findCart", "Walk to handcart", "Find cart") : ""}</div>`;
}

export function wagonQuest(p: Player, btn: Button, tools: string) {
  const cart = cartStatus(p, btn);
  const task = wagonObjective(p);
  if (!task) return cart;
  const { goal, reward, title, built, shop } = task;
  const act =
    built || p.zone !== p.name
      ? ""
      : shop
        ? btn("findShop", "Visit wagon workshop", "Visit")
        : btn("build", "Open Build", "Build");
  return entry(
    "wagon",
    "<strong>Optional · " + title + "</strong>",
    `<div class="wagon-quest"><div class="wagon-line">${art(reward === "haul" ? "trail-closed" : reward)}<div><small>${goal}</small></div>${act}</div>
  <small>Haul a shared chest home for 12 extra storage slots.</small>
  ${Object.hasOwn(p.questHistory, reward) ? "" : `<div class="quest-prize">${rewardText(reward)}</div>`}</div>${cart}` +
      tools,
  );
}

export function wagonPanel(w: World, p: Player, btn: Button) {
  const c = p.cart;
  if (c.built || p.handcart) {
    return (
      cartStatus(p, btn) +
      cargoControls(p) +
      `<p>${cartGuide}</p>
    <div class="loot-bar">${c.hitched ? btn("unhitch", "Unhitch", undefined, cartReason(w, p, "unhitch")) : btn("hitch", "Hitch handcart", undefined, cartReason(w, p, "hitch"))}
    ${c.cargo ? btn("placeChest", "Place chest", undefined, cartReason(w, p, "placeChest")) : ""}</div>`
    );
  }
  const pattern = (wheel: boolean) => {
    const shop=craftSite(p,"wheel")!;
    const key=wheel?"wheel":"handcart";
    const op = wheel ? "craftWheel" : "craftCart";
    const reason = cartReason(w, p, op);
    return `<div class="wagon-recipe"><div class="wagon-line">${art(wheel ? "wheel" : "handcart")}<div><b>${wheel ? "Wooden wheel · " + seconds(stationTicks(craftSite(p,"wheel"),wheelTicks)) : "Handcart · " + seconds(stationTicks(craftSite(p,"cart"),cartTicks))}</b><small>${wheel ? `${carriedWheels(p)} / 2 collected` : "Collect two wheels first"}</small></div>
    ${makeAction(p,shop,key,op)}</div>
    ${requirements(p, wheel ? wheelCost : cartCost)}
    ${reason && !c.job ? `<small>${reason}</small>` : ""}${orderRows(p,shop,key)}</div>`;
  };

  return `<p>Fit two wheels to a handcart to haul a whole chest home.</p>
  ${c.job ? `<div class="wagon-line">${workMeter(p,craftSite(p,c.job,c.station),c.job,"cart",c.job==="wheel"?"Making a wheel":"Building a handcart")}${btn("cancelCart", "Cancel", "Cancel")}</div>` : ""}
  ${pattern(true)}${pattern(false)}`;
}

export function cartHud(w: World, p: Player, btn: Button, placing: boolean) {
  if (!p.cart.hitched || p.dead) return "";
  return (
    btn("unhitch", "Unhitch handcart", art("handcart") + "Unhitch") +
    (!placing && !p.cart.cargo
      ? btn("natural::4", "Cart supplies", art("crate") + " Cargo")
      : "") +
    (!placing && p.cart.cargo && p.zone === p.name
      ? btn(
          "placeChest",
          "Place chest",
          art("trail-closed") + "Place",
          cartReason(w, p, "placeChest"),
        )
      : "")
  );
}
