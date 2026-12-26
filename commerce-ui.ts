import { art } from "./icons";
import { thumb } from "./thumbnail";
import { materialSprite } from "./material-ui";
import { isMaterial, materialName, type Stack } from "./inventory";
import { catalog } from "./equipment";
import { commerce } from "./market-ui";
import { place } from "./geography";
import {
  closedReason,
  hoursText,
  listingReason,
  merchantAt,
  nearStall,
  purchaseReason,stallTerms,quotePrice,
  stallFor,
  stallSite,
  stallSlots,
  suggestedPrice,
  travelerAt,
} from "./commerce";
import type { World, Player } from "./world";
import "./commerce.css";

const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const coin = (n: number) =>
  `<span class="counter-gold">${art("gold")} ${n}</span>`;
const action = (data: string, name: string, lock = "") =>
  `<button data-op="${data}" ${lock ? `disabled data-tip="${escape(lock)}"` : ""}>${name}</button>`;
function item(s: Stack, price: number) {
  const { id, gear, tool } = s;
  const title = escape(
    isMaterial(id) ? materialName(id) : (gear?.name ?? catalog[id].name),
  );
  const picture = isMaterial(id) ? art(materialSprite[id]) : thumb(id);
  const detail = [
    gear && `${gear.rarity} · Lv ${gear.level}`,
    gear?.upgrade && "+" + gear.upgrade,
    gear?.durability !== undefined &&
      `${gear.durability}/${gear.maxDurability} durability`,
    tool && `${tool.hp} uses`,
    tool?.parts && materialName(tool.parts.cord.id),
  ]
    .filter(Boolean)
    .join(" · ");
  return `<div class="counter-item">${picture}<span><b>${title} ×${s.amount}</b>${detail ? `<small>${detail}</small>` : ""}<small>Local estimate ${coin(price)}</small></span></div>`;
}
function amountInput(
  id: string,
  title: string,
  n: number,
  limit?: number,
  step = 1,
) {
  return `<label>${title}<input id="${id}" data-counter-price type="number" inputmode="${step === 1 ? "numeric" : "decimal"}" min="${step}" step="${step}" ${limit === undefined ? "" : `max="${limit}"`} value="${n}"></label>`;
}
function hourInput(id: string, label: string, n: number) {
  return `<label>${label}<select id="${id}">${Array.from({ length: 24 }, (_, i) => `<option value="${i}" ${i === n ? "selected" : ""}>${String(i).padStart(2, "0")}:00</option>`).join("")}</select></label>`;
}
export function commercePanel(w: World, p: Player, id: number) {
  if (id === -1)
    return `<div class="counter" data-scroll="stall-panel">${travelerAt(w) ? "<h3>Traveling merchant</h3>" : "<h3>Standing orders</h3><p>The merchant returns at dawn.</p>"}${commerce(w, p)}</div>`;
  const site = stallSite(w, id);
  if (!site || !nearStall(p, site))
    return "<p>Stand beside the stall to trade.</p>";
  const store = stallFor(w, id) ?? {
    open: 6,
    close: 22,
    listings: [],
    gold: 0,
    offline: false,
    id,
  };
  const own = site.owner === p.id;
  const closed = closedReason(w, site);
  const lock =
    (site.battleUntil ?? 0) > w.t
      ? "Under attack"
      : site.rubble || !site.built || !site.hp
        ? "Needs repair"
        : "";
  const seller = w.players[site.owner];
  const merchant = merchantAt(w, site);
  const staff = merchant
    ? escape(merchant.name)
    : nearStall(seller, site)
      ? "Owner present"
      : "Unstaffed";
  const terms=stallTerms(w,site,p);
  const list = store.listings
    .map((l) => {
      const {stack}=l;
      const price=own?l.price:quotePrice(l,terms.adjustment);
      return `<div class="counter-row">${item(stack, suggestedPrice(w, site.zone, stack))}
    <div class="counter-actions">${
      own
        ? amountInput("ask-" + l.id, "Gold", price) +
          action("stallPrice:" + id + ":" + l.id, "Update", lock) +
          action(
            "stallTake:" + id + ":" + l.id,
            "Take back",
            lock || purchaseReason(p, l, false),
          )
        : action(
            "stallBuy:" + id + ":" + l.id + ":" + price,
            "Buy · " + coin(price),
            closed || terms.reason || purchaseReason(p, {...l,price}),
          )
    }
    </div></div>`;
    })
    .join("");
  const pack = own
    ? p.bag
        .map((s, index) => {
          if (!s) return "";
          const hint = suggestedPrice(w, site.zone, s);
          const key = s.gear?.uid ?? s.id;
          return `<div class="counter-row">${item(s, hint)}<div class="counter-actions">
   ${s.amount > 1 ? amountInput("units-" + index, "Qty", s.amount, s.amount, s.id === "huntingKnife" ? 0.25 : 1) : ""}
   ${amountInput("price-" + index, "Gold", hint)}
   ${action("stallList:" + id + ":" + index + ":" + key, "List", lock || listingReason(s) || (store.listings.length >= stallSlots ? "Stall full" : ""))}
  </div></div>`;
        })
        .join("")
    : "";
  return `<div class="counter" data-scroll="stall-panel">
 <div class="counter-head">${art("produce-stall")}<span><b>${escape(seller.name)} · ${escape(place(site.zone))}</b><small>${hoursText(store)} · ${staff}</small></span>${coin(p.gold)}</div>
 <p class="counter-status" data-closed="${!!closed}">${closed || (!own && terms.reason) || "Open for trade"}</p>
 ${!own && terms.adjustment ? "<p>"+(terms.adjustment>0?"Merchant is wary · 10% premium":"Merchant trusts you · 10% discount")+" rounded up to whole gold.</p>":""}
 ${own ? `<div class="counter-actions counter-till"><b>Proceeds ${coin(store.gold)}</b>${action("stallCollect:" + id, "Collect", lock || (!store.gold ? "No proceeds" : ""))}</div>` : ""}
 <h3>For sale · ${store.listings.length}/${stallSlots}</h3>
 ${list || "<p>Nothing listed yet.</p>"}
 ${
   own
     ? `
 <h3>List from your pack</h3>
 <p>Enter the total price for the whole lot. Local estimates reflect supply and recent sales. No fees.</p>
 <div data-scroll="stall-pack" class="counter-pack">${pack || "<p>No items in your pack.</p>"}</div>
 <h3>Trading hours</h3>
 <div class="counter-actions">${hourInput("stall-start", "Open", store.open)}${hourInput("stall-end", "Close", store.close)}${action("stallHours:" + id, "Save hours", lock)}</div>
 <p>Matching hours mean all day. Stand here or station a merchant to sell while away.</p>
 ${action("stallOffline:" + id + ":" + Number(!store.offline), store.offline ? "Disable offline trade" : "Allow offline trade", lock)}
 <p>Offline trade keeps the staffed stall open during trading hours. Goods are exposed to theft and attacks even while you are offline.</p>`
     : "<p>Prices are for the whole lot. Purchased items go into your pack.</p>"
 }
 </div>`;
}
type Send = (
  op: string,
  key?: string,
  i?: number,
  x?: number,
  y?: number,
  cells?: number[],
) => void;
export function commerceAction(data: string, send: Send) {
  const [op, id, ref, arg] = data.split(":");
  const read = (name: string) => {
    const input = document.getElementById(name);
    return input instanceof HTMLInputElement
      ? input.valueAsNumber
      : input instanceof HTMLSelectElement
        ? Number(input.value)
        : NaN;
  };
  switch (op) {
    case "stallList":
      send(
        op,
        arg,
        +id,
        +ref,
        read("price-" + ref),
        document.getElementById("units-" + ref)
          ? [read("units-" + ref)]
          : undefined,
      );
      break;
    case "stallPrice":
      send(op, "", +id, +ref, read("ask-" + ref));
      break;
    case "stallBuy":
      send(op, "", +id, +ref, +arg);
      break;
    case "stallHours":
      send(op, "", +id, read("stall-start"), read("stall-end"));
      break;
    case "stallCollect":
      send(op, "", +id);
      break;
    case "stallTake":
    case "stallOffline":
      send(op, "", +id, +ref);
      break;
    default:
      return false;
  }
  return true;
}
