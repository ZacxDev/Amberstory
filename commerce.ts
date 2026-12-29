import { agreed, politicalEvent, standing, vendorAdjustment } from "./diplomacy.ts";
import { actorId, residentId } from "./social-identity.ts";
import { civilianContact } from "./civilian-state.ts";
import { dayTicks, hourTicks, timeAt } from "./clock.ts";
import { isSpecial, validSlots } from "./chests.ts";
import { catalog, type Condition } from "./equipment.ts";
import { rarities, validGear } from "./gear.ts";
import { regions } from "./geography.ts";
import {
  addStack,
  firstFree,
  isMaterial,
  materialArt,
  roomFor,
  subtract,
  validAmount,
  wagonItem,
  type Stack,
} from "./inventory.ts";
import { lots, newSupplier, staples, type Staple } from "./market.ts";
import { aiStall, type PublicSite } from "./public-works.ts";
import { assignRegional } from "./regional-staff.ts";
import { syncStorage } from "./storage.ts";
import {
  dist,
  interactionReach,
  note,
  type Command,
  type Player,
  type Point,
  type World,
} from "./world.ts";

export type Listing = { id: number; stack: Stack; price: number };
export type Stall = {
  id: number;
  listings: Listing[];
  gold: number;
  open: number;
  close: number;
  offline: boolean;
};
type Demand = { zone: string; item: Stack["id"]; sold: number; day: number };
export const stallSlots = 12;
export function newCommerce() {
  return {
    next: 1,
    stalls: [] as Stall[],
    demand: [] as Demand[],
    supplier: newSupplier(0),
  };
}
function emptyStall(id: number): Stall {
  return { id, listings: [], gold: 0, open: 6, close: 22, offline: false };
}
export function stallFor(w: World, id: number) {
  return w.commerce.stalls.find((s) => s.id === id);
}
export function stallEmpty(w: World, id: number) {
  const stall = stallFor(w, id);
  return !stall || (!stall.listings.length && !stall.gold);
}
function register(w: World, id: number) {
  const current = stallFor(w, id);
  if (current) return current;
  const next = emptyStall(id);
  w.commerce.stalls.push(next);
  return next;
}
export function stallSite(w: World, id: number) {
  return w.publicWorks.sites.find((s) => s.id === id && s.kind === "stall");
}
export function travelerAt(w: World) {
  if (!timeAt(w.t).night) return {
   zone:"Crossroads", ...civilianContact(w.players[0],"traveler",{x:-145,y:72,name:"Traveling merchant"})
  };
}
function intact(s: PublicSite) {
  return s.built && !s.rubble && s.hp > 0;
}
export function isDefendedOffline(w: World, id: number) {
  const site = stallSite(w, id);
  return (
    !!site && (!!stallFor(w, id)?.offline || (site.battleUntil ?? 0) > w.t)
  );
}
export function stockedStalls(w: World) {
  return w.publicWorks.sites.filter(
    (s) =>
      s.kind === "stall" &&
      intact(s) &&
      (!w.players[s.owner]?.offline || isDefendedOffline(w, s.id)) &&
      !!stallFor(w, s.id)?.listings.length,
  );
}
export function stealStock(w: World, id: number) {
  if (!stockedStalls(w).some((s) => s.id === id)) return;
  return stallFor(w, id)!.listings.shift()?.stack;
}
export function dropStolen(
  w: World,
  owner: number,
  zone: string,
  at: Point,
  stack: Stack,
) {
  const drop = {
    id: w.nextDrop++,
    owner,
    zone,
    x: at.x,
    y: at.y,
    amount: stack.amount,
  };
  if (isMaterial(stack.id))
    w.drops.push({
      ...drop,
      kind: stack.id,
      source: materialArt[stack.id],
      returned: true,
    });
  else
    w.drops.push({
      ...drop,
      kind: "gear",
      source: stack.id,
      gear: stack.gear,
      tool: stack.tool,
    });
}

export function nearStall(p: Player, s: PublicSite) {
  return (
    !p.dead &&
    !p.offline &&
    p.zone === s.zone &&
    !p.roomId &&
    dist(p, s) <= interactionReach
  );
}
export function merchantAt(w: World, s: PublicSite) {
  return w.players[s.owner]?.residents.find(
    (r) =>
      r.assignment?.site === s.id &&
      r.assignment.role === "merchant" &&
      r.assignment.arrived &&
      !r.assignment.returning &&
      !r.assignment.resting &&
      r.escort?.zone === s.zone &&
      dist(r, s) <= interactionReach &&
      !r.controlled &&
      !r.fallen &&
      r.hp > 0,
  );
}
const hour = (n: number) => String(n).padStart(2, "0") + ":00";
export function hoursText(s: Stall) {
  return s.open === s.close ? "All day" : hour(s.open) + "–" + hour(s.close);
}
export function closedReason(w: World, s: PublicSite) {
  if (!intact(s)) return "Stall needs repair";
  if ((s.battleUntil ?? 0) > w.t) return "Under attack";
  const owner = w.players[s.owner],
    store = stallFor(w, s.id) ?? emptyStall(s.id);
  if (!owner || (owner.offline && !store.offline)) return "Owner offline";
  const h = timeAt(w.t).hour;
  if (
    store.open !== store.close &&
    (store.open < store.close
      ? h < store.open || h >= store.close
      : h < store.open && h >= store.close)
  )
    return "Closed · " + hoursText(store);
  if (!nearStall(owner, s) && !merchantAt(w, s))
    return "Waiting for a merchant";
  return "";
}
export function listingReason(stack: Stack) {
  if (stack.gear?.locked) return "Unlock this item in Character first";
  if (wagonItem(stack.id)) return "Keep wagon parts in your pack";
  if (stack.id === "bow" && !stack.gear) return "Keep Moss’s bow";
  return "";
}
// A player-set price is binding. Staff may refuse someone they fear when
// the owner is absent. AI merchants quote their own price before purchase.
export function stallTerms(w:World,s:PublicSite,buyer:Player){
 const seller=w.players[s.owner], worker=merchantAt(w,s);
 const id=worker?residentId(seller,worker):actorId(seller);
 const adjustment=vendorAdjustment(w,id,buyer);
 const denied=adjustment>0 && !seller.bot && !!worker && !nearStall(seller,s);
 return {id, adjustment:seller.bot?adjustment:0, reason:denied?"Merchant distrusts this buyer · Return when the owner is here":""};
}
export function quotePrice(l:Listing,adjustment:number){
 return Math.max(1,l.price+Math.sign(adjustment)*Math.ceil(l.price*.1));
}
export function purchaseReason(p: Player, l: Listing, pay = true) {
  if (pay && p.gold < l.price) return "Not enough gold";
  if (roomFor(p, l.stack.id) < l.stack.amount)
    return "Make room for the whole lot";
  return "";
}
function record(w: World, zone: string, item: Stack["id"], amount: number) {
  const day = Math.floor(w.t / dayTicks);
  const d = w.commerce.demand.find((d) => d.zone === zone && d.item === item);
  if (!d) w.commerce.demand.push({ zone, item, sold: amount, day });
  else {
    d.sold = Math.min(100, amount + d.sold * Math.pow(0.5, day - d.day));
    d.day = day;
  }
}
// Suggestions are per whole lot, never a floor on negotiated prices.
export function suggestedPrice(w: World, zone: string, stack: Stack) {
  const { id, amount, gear } = stack;
  const base = isMaterial(id)
    ? Object.hasOwn(lots, id)
      ? lots[id as Staple].buy / lots[id as Staple].amount
      : 3
    : gear
      ? (gear.level + 4) * (1 + rarities.indexOf(gear.rarity)) +
        gear.upgrade * 3
      : Math.max(6, catalog[id].gold);
  const trend = w.commerce.demand.find((d) => d.zone === zone && d.item === id);
  const sold = trend
    ? trend.sold * Math.pow(0.5, Math.floor(w.t / dayTicks) - trend.day)
    : 0;
  let offered = 0;
  for (const stall of w.commerce.stalls) {
    const site = stallSite(w, stall.id);
    if (site?.zone !== zone || !intact(site)) continue;
    for (const l of stall.listings)
      if (l.stack.id === id) offered += l.stack.amount;
  }
  return Math.max(
    1,
    Math.round(
      base *
        amount *
        (1 + Math.min(0.65, sold * 0.05) - Math.min(0.45, offered * 0.025)),
    ),
  );
}
function sale(
  w: World,
  s: PublicSite,
  store: Stall,
  l: Listing,
  buyer: Player,
  price=l.price,
) {
  if (buyer.gold < price || !Number.isSafeInteger(store.gold + price))
    return;
  const item = l.stack;
  if (buyer.bot) {
    if (!isMaterial(item.id)) return;
    buyer.storage[item.id] += item.amount;
    syncStorage(buyer);
  } else {
    if (purchaseReason(buyer, {...l,price})) return;
    receive(buyer, item);
  }
  buyer.gold -= price;
  store.gold += price;
  store.listings.splice(store.listings.indexOf(l), 1);
  record(w, s.zone, item.id, item.amount);
  politicalEvent(w,buyer,w.players[s.owner],"trade",stallTerms(w,s,buyer).id,s);
  return true;
}
function receive(p: Player, s: Stack) {
  if (isMaterial(s.id)) addStack(p, s.id, s.amount);
  else p.bag[firstFree(p)] = s;
}
const positive = (n: number) => Number.isSafeInteger(n) && n > 0;
const validHour = (n: number) => Number.isInteger(n) && n >= 0 && n < 24;
export const stallActions = [
  "stallBuy",
  "stallTake",
  "stallPrice",
  "stallCollect",
  "stallHours",
  "stallOffline",
  "stallList",
];
export function commerceCommand(w: World, p: Player, c: Command): boolean {
  const { op, key, i = -1, x = -1, y = 0 } = c;
  if (!stallActions.includes(op)) return false;
  const say = (msg: string) => {
    note(w, p, msg);
    return true;
  };
  const site = stallSite(w, i);
  if (!site || !nearStall(p, site)) return say("Stand beside the stall");
  if (!intact(site)) return say("Repair the stall first");
  const own = site.owner === p.id;
  if (op === "stallBuy" ? own : !own) return say("Check stall ownership");
  if (op === "stallBuy") {
    const store = stallFor(w, i);
    if (!store) return say("Listing unavailable");
    const closed = closedReason(w, site);
    if (closed) return say(closed);
    const l = store?.listings.find((l) => l.id === x);
    const terms=stallTerms(w,site,p);
    if(terms.reason)return say(terms.reason);
    if (!l || quotePrice(l,terms.adjustment) !== y)
      return say("Listing changed · Check the price again");
    const quote={...l,price:y};
    const reason = purchaseReason(p, quote);
    if (reason) return say(reason);
    return sale(w, site, store, l, p, y)
      ? say("Purchased · " + y + " gold")
      : say("Owner must collect proceeds first");
  }
  if ((site.battleUntil ?? 0) > w.t) return say("Wait until the attack ends");
  const store = register(w, i);
  if (op === "stallHours") {
    if (!validHour(x) || !validHour(y)) return say("Choose hours from 0 to 23");
    store.open = x;
    store.close = y;
    return say("Hours · " + hoursText(store));
  }
  if (op === "stallOffline") {
    if (x !== 0 && x !== 1) return say("Select an offline setting");
    store.offline = x === 1;
    return say(
      store.offline ? "Offline trade and risk enabled" : "Closes when offline",
    );
  }
  if (op === "stallCollect") {
    if (!store.gold || !Number.isSafeInteger(p.gold + store.gold))
      return say("Cannot collect proceeds");
    const gold = store.gold;
    store.gold = 0;
    p.gold += gold;
    return say("Collected " + gold + " gold");
  }
  if (op === "stallList") {
    if (!positive(y)) return say("Set a positive whole gold price");
    if (store.listings.length >= stallSlots) return say("Stall full");
    const stack = p.bag[x];
    if (!stack || (stack.gear?.uid ?? stack.id) !== key)
      return say("Select the pack item again");
    const reason = listingReason(stack);
    if (reason) return say(reason);
    if (
      c.cells !== undefined &&
      (!Array.isArray(c.cells) || c.cells.length !== 1)
    )
      return say("Choose a lot size");
    const amount = c.cells === undefined ? stack.amount : c.cells[0];
    if (!validAmount(stack.id, amount) || amount <= 0 || amount > stack.amount)
      return say("Check the quantity");
    const item = { ...stack, amount };
    subtract(p, x, amount);
    store.listings.push({ id: w.commerce.next++, stack: item, price: y });
    return say("Listed for " + y + " gold");
  }
  const l = store.listings.find((l) => l.id === x);
  if (!l) return say("This listing is no longer available");
  if (op === "stallPrice") {
    if (!positive(y)) return say("Set a positive whole gold price");
    l.price = y;
    return say("Price updated");
  }
  const reason = purchaseReason(p, l, false);
  if (reason) return say(reason);
  receive(p, l.stack);
  store.listings.splice(store.listings.indexOf(l), 1);
  return say("Returned to pack");
}

// Settlement orders run once per game hour. A buyer can only buy for a real
// shortage and a seller contributes finite surplus from its own containers.
function botOrder(w: World, p: Player) {
  const wants: Partial<Record<Staple, number>> = {
    food: 20,
    wood: 24,
    stone: 16,
    ore: 6,
    fiber: 8,
  };
  const offers = stockedStalls(w)
    .flatMap((site) => {
      if (
        site.owner === p.id ||
        w.players[site.owner].bot ||
        p.relations[site.owner] < 0 ||
        closedReason(w, site)
      )
        return [];
      const terms=stallTerms(w,site,p);
      const politics=standing(w,p.id,site.owner);
      if(terms.reason || politics.grievances>=20 || vendorAdjustment(w,actorId(p),w.players[site.owner])>0)return [];
      const premium=agreed(w,p.id,site.owner,"trade")?.25:0;
      const store = stallFor(w, site.id)!;
      return store.listings.flatMap((l) => {
        const id = l.stack.id;
        if (
          !Object.hasOwn(wants, id) ||
          p.gold < l.price ||
          p.storage[id as Staple] >= (wants[id as Staple] ?? 0)
        )
          return [];
        const fair = suggestedPrice(w, site.zone, l.stack);
        if (l.price > Math.ceil(fair * (1.25+premium))) return [];
        return [{ site, store, l, ratio: l.price / fair }];
      });
    })
    .sort((a, b) => a.ratio - b.ratio || a.l.id - b.l.id);
  const best = offers[0];
  if (best) sale(w, best.site, best.store, best.l, p);
}
function botStall(w: World, p: Player) {
  const site = aiStall(w, p, "Crossroads");
  if (!site || !intact(site) || (site.battleUntil ?? 0) > w.t) return;
  const store = register(w, site.id);
  if (
    !p.residents.some(
      (r) => r.assignment?.site === site.id && r.assignment.role === "merchant",
    )
  ) {
    // A town with one pair of hands keeps them at home. Later arrivals serve
    // the counter so the first settlers stay at their work.
    const crew = p.residents.filter((r) => !r.specialty && !r.assignment);
    for (const r of crew.length > 1 ? crew.reverse() : []) {
      if (!r.assignment && !assignRegional(w, p, site.id, r.id, "merchant"))
        break;
    }
  }
  // A funded delivery can reach the counter before its worker. Keep the
  // stock at risk during the journey, but never make an unattended sale.
  if (
    !p.residents.some(
      (r) =>
        r.assignment?.site === site.id &&
        r.assignment.role === "merchant" &&
        !r.assignment.returning &&
        !r.fallen,
    )
  )
    return;
  if (
    merchantAt(w, site) &&
    store.gold &&
    Number.isSafeInteger(p.gold + store.gold)
  ) {
    p.gold += store.gold;
    store.gold = 0;
  }
  for (const k of ["wood", "stone", "food"] as const) {
    if (
      store.listings.length >= stallSlots ||
      store.listings.some((l) => l.stack.id === k)
    )
      continue;
    const amount = lots[k].amount;
    if (p.storage[k] < amount + 12) continue;
    const stack = { id: k, amount };
    const price = suggestedPrice(w, site.zone, stack);
    p.storage[k] -= amount;
    store.listings.push({ id: w.commerce.next++, price, stack });
  }
  syncStorage(p);
}
export function tickCommerce(w: World) {
  if ((w.t % 200 && w.t % hourTicks) || timeAt(w.t).night) return;
  for (const p of w.players) {
    if (!p.bot || p.dead || p.offline) continue;
    if (w.t % hourTicks === 0) botOrder(w, p);
    if (w.t % 200 === 0 && p.relations[0] >= 0) botStall(w, p);
  }
}
export function restoreCommerce(
  w: World,
  instance?: (id: string, g: unknown, tool?: Condition) => boolean,
) {
  const c = (w.commerce ??= newCommerce());
  const ids = new Set<number>(),
    shops = new Set<number>(),
    uids = new Set<string>();
  const bad = (): never => {
    throw Error("Invalid stall or merchant stock");
  };
  const valid =
    instance ??
    ((id, g) => {
      if (!validGear(g) || g.id !== id || uids.has(g.uid)) return false;
      uids.add(g.uid);
      return true;
    });
  const day = Math.floor(w.t / dayTicks);
  const integer = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const stock = c.supplier;
  if (
    !positive(c.next) ||
    !Array.isArray(c.stalls) ||
    !Array.isArray(c.demand) ||
    !stock ||
    !integer(stock.day) ||
    stock.day > day ||
    !integer(stock.gold) ||
    !stock.lots ||
    !staples.every((k) => integer(stock.lots[k]))
  )
    bad();
  for (const store of c.stalls) {
    if (
      !store ||
      shops.has(store.id) ||
      !stallSite(w, store.id) ||
      !integer(store.gold) ||
      !validHour(store.open) ||
      !validHour(store.close) ||
      typeof store.offline !== "boolean" ||
      !Array.isArray(store.listings) ||
      store.listings.length > stallSlots
    )
      bad();
    shops.add(store.id);
    for (const l of store.listings) {
      if (
        !l ||
        !positive(l.id) ||
        ids.has(l.id) ||
        l.id >= c.next ||
        !positive(l.price) ||
        !l.stack ||
        isSpecial(l.stack) ||
        listingReason(l.stack) ||
        !validSlots([l.stack], valid)
      )
        bad();
      ids.add(l.id);
    }
  }
  const keys = new Set<string>();
  for (const d of c.demand) {
    if (
      !d ||
      typeof d.zone !== "string" ||
      (!regions.some((z) => z === d.zone) &&
        !w.players.some((p) => p.name === d.zone)) ||
      typeof d.item !== "string" ||
      (!isMaterial(d.item) && !Object.hasOwn(catalog, d.item)) ||
      !Number.isFinite(d.sold) ||
      d.sold < 0 ||
      d.sold > 100 ||
      !integer(d.day) ||
      d.day > day
    )
      bad();
    const key = d.zone + "/" + d.item;
    if (keys.has(key)) bad();
    keys.add(key);
  }
}
