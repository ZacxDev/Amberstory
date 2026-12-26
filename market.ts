import {actorId,merchantId} from "./social-identity.ts";
import {socialEvent} from "./social.ts";
import {vendorAdjustment} from "./diplomacy.ts";
import {travelerAt} from "./commerce.ts";
import { dayTicks } from "./clock.ts";
import { roomFor, available, materialName } from "./inventory.ts";
import { bonuses } from "./gear.ts";
import { covered, note, type World, type Player } from "./world.ts";
import { nearCart } from "./cart.ts";
import { handYield } from "./tools.ts";

// Each lot has a non-arbitrage spread, including the maximum merchant bonus.
// The market imports these goods. It never regrows a harvested node.
export const lots = {
  wood: { amount: 10, buy: 6, sell: 3 },
  stone: { amount: 10, buy: 10, sell: 5 },
  fiber: { amount: 10, buy: 6, sell: 3 },
  food: { amount: 5, buy: 5, sell: 2 },
  copperOre: { amount: 6, buy: 10, sell: 4 },
  tinOre: { amount: 3, buy: 9, sell: 4 },
  charcoal: { amount: 4, buy: 7, sell: 3 },
  ore: { amount: 5, buy: 14, sell: 7 },
  // Quarried far away and restocked at dawn.
  flintStone: { amount: 3, buy: 12, sell: 4 },
  reed: { amount: 3, buy: 6, sell: 3 },
  fern: { amount: 2, buy: 4, sell: 2 },
};
export type Staple = keyof typeof lots;
export const staples = Object.keys(lots) as Staple[];
// The day's imports and purchasing purse are shared by every visitor.
export function newSupplier(day:number) {
 return {day,gold:400,lots:Object.fromEntries(staples.map(k=>[k,32])) as Record<Staple,number>};
}
export function supplierAt(w:World) {
 const day=Math.floor(w.t/dayTicks);
 return w.commerce.supplier.day===day ? w.commerce.supplier : newSupplier(day);
}
export type Freight = Partial<Record<Staple, number>>;
export const freightLimit = 100;
export const freightWeight = (p: Player) =>
  Object.values(p.cart.freight ?? {}).reduce((a, b) => a + b, 0);
export function validFreight(p: Player) {
  const load = p.cart.freight;
  if (load === undefined) return true;
  return (
    !!load &&
    typeof load === "object" &&
    !Array.isArray(load) &&
    Object.entries(load).every(
      ([k, n]) => Object.hasOwn(lots, k) && Number.isSafeInteger(n) && n > 0,
    ) &&
    p.cart.built &&
    !p.cart.cargo &&
    freightWeight(p) > 0 &&
    freightWeight(p) <= freightLimit
  );
}
export const priceFor = (p: Player, k: Staple) =>
  Math.round(lots[k].buy * (1 - bonuses(p).trade / 100));
export function supplierTerms(w:World,p:Player){
 const trader=travelerAt(w);
 if(!trader)return {adjustment:0,reason:""};
 if(trader.hp<=0)return {adjustment:0,reason:"Merchant unavailable · Aid them or return for standing orders after dusk"};
 return {adjustment:vendorAdjustment(w,merchantId(w),p),reason:""};
}
export function supplierPrice(w:World,p:Player,k:Staple){
 return Math.max(lots[k].sell+1,priceFor(p,k)+supplierTerms(w,p).adjustment);
}
function supplierDeal(w:World,p:Player){
 const trader=travelerAt(w);
 if(trader)socialEvent(w,"trade",actorId(p),merchantId(w),trader);
}
export const canUseFreight = (p: Player) =>
  p.cart.built && !p.cart.cargo && (p.cart.hitched || nearCart(p));
export function freightAmount(p: Player, k: Staple, load: boolean) {
  if (!canUseFreight(p)) return 0;
  return load
    ? Math.min(20, p[k], freightLimit - freightWeight(p))
    : Math.min(20, p.cart.freight?.[k] ?? 0, roomFor(p, k));
}
function transferFreight(p: Player, k: Staple, amount: number) {
  const c = p.cart;
  const hold = (c.freight ??= {});
  hold[k] = (hold[k] ?? 0) + amount;
  if (!hold[k]) delete hold[k];
  if (!Object.keys(hold).length) delete c.freight;
}

// A once-daily rescue basket replaces only missing hand supplies for basic tools.
// Require exhaustion of the matching accessible patches, no gold or gear payout.
export function recoveryNeeds(w: World, p: Player) {
  const needs: Partial<Record<"wood" | "stone" | "fiber", number>> = {};
  if (p.zone !== p.name || p.field.lastRelief === Math.floor(w.t / dayTicks))
    return needs;
  for (const k of ["wood", "stone", "fiber"] as const) {
    const short = (k === "stone" || (k === "fiber" && !available(p,"plantCord")) ? 2 : 1) - available(p, k);
    if (
      short <= 0 ||
      w.nodes.some(
        (n) =>
          n.zone === p.name &&
          !n.ready &&
          handYield(n.kind) === k &&
          !covered(w, n),
      )
    )
      continue;
    needs[k] = short;
  }
  return needs;
}
export function marketCommand(w: World, p: Player, op: string, key: string) {
  if (op === "fieldRelief") {
    const needs = recoveryNeeds(w, p);
    const keys = Object.keys(needs) as (keyof typeof needs)[];
    if (!keys.length)
      return note(w, p, "Gather nearby branches, pebbles and grass first");
    let received = 0;
    for (const k of keys) {
      const n = Math.min(roomFor(p, k), needs[k]!);
      p[k] += n;
      received += n;
    }
    if (!received) return note(w, p, "Free a pack slot");
    p.field.lastRelief = Math.floor(w.t / dayTicks);
    return note(w, p, "Emergency supplies · Check your pack");
  }
  if (!Object.hasOwn(lots, key)) return;
  const k = key as Staple;
  if (op === "fieldLoad" || op === "fieldUnload") {
    const load = op === "fieldLoad";
    const amount = freightAmount(p, k, load);
    if (!amount)
      return note(w, p, "Check the cart, nearby supplies and free space");
    const delta = load ? amount : -amount;
    p[k] -= delta;
    transferFreight(p, k, delta);
    return note(
      w,
      p,
      (load ? "Loaded " : "Unloaded ") +
        amount +
        " " +
        materialName(k).toLowerCase(),
    );
  }
  if (p.zone !== "Crossroads") return note(w, p, "Visit King’s Crossing");
  const blocked=supplierTerms(w,p).reason;
  if(blocked)return note(w,p,blocked);
  const supplier=w.commerce.supplier=supplierAt(w);
  const lot = lots[k],
    price = supplierPrice(w,p,k);
  if (op === "fieldSell") {
    if (p[k] < lot.amount)
      return note(w, p, "Bring a full trade bundle in your pack");
    if(supplier.gold < lot.sell)return note(w,p,"Supplier out of gold · Returns at dawn");
    supplier.gold-=lot.sell;
    supplier.lots[k]++;
    p[k] -= lot.amount;
    p.gold += lot.sell;
    supplierDeal(w,p);
    return note(
      w,
      p,
      "Sold " +
        lot.amount +
        " " +
        materialName(k).toLowerCase() +
        " · +" +
        lot.sell +
        " gold",
    );
  }
  if (op !== "fieldImport" && op !== "fieldImportCart") return;
  if (!supplier.lots[k])return note(w,p,"Sold out · Returns at dawn");
  if (p.gold < price) return note(w, p, "Not enough gold");
  if (op === "fieldImportCart") {
    if (!canUseFreight(p) || freightWeight(p) + lot.amount > freightLimit)
      return note(w, p, "Bring an empty or partly loaded cart");
    transferFreight(p, k, lot.amount);
  } else {
    if (roomFor(p, k) < lot.amount) return note(w, p, "Free a pack slot");
    p[k] += lot.amount;
  }
  supplier.lots[k]--;
  supplier.gold+=price;
  p.gold -= price;
  supplierDeal(w,p);
  note(
    w,
    p,
    "Bought " +
      lot.amount +
      " " +
      materialName(k).toLowerCase() +
      (op === "fieldImportCart" ? " · In cart" : " · In pack"),
  );
}
