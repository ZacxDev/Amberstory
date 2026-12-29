import { recordCraft } from "./rival-activity.ts";
import { working } from "./activity.ts";
import { craftInterruption } from "./active-craft.ts";
import { rates } from "./clock.ts";
import { awardStation, stationStep } from "./station-xp.ts";
import { type Freight, freightWeight, validFreight } from "./market.ts";
import { place } from "./geography.ts";
import { emit } from "./feedback.ts";
import {
  craftSite,
  finishAt,
  outputReason,
  outputSite,
  awaitingPickup,
} from "./craft-site.ts";
import { detachChest, haulReason, type Chest } from "./chests.ts";
import { installChest } from "./storage.ts";
import { completeQuest } from "./quest-rewards.ts";
import { available, spend, type Material } from "./inventory.ts";
import { onLand } from "./terrain.ts";
import {
  dist,
  interactionReach,
  isBuildable,
  note,
  names,
  type Player,
  type World,
  type Command,
  type Point,
} from "./world.ts";

export const wheelCost = { wood: 2, plank: 1 } as const;
export const cartCost = { wood: 4, plank: 2, leather: 1 } as const;
export const wheelTicks = 80,
  cartTicks = 120;
export function cartState() {
  return {
    wheels: 0,
    operator: undefined as number|undefined,
    station: undefined as number | undefined,
    job: "" as "" | "wheel" | "cart",
    batches: undefined as number | undefined,
    remaining: 0,
    paused: "",
    manualPause: undefined as boolean | undefined,
    built: false,
    hitched: false,
    zone: "",
    x: 0,
    y: 0,
    cargo: undefined as Chest | undefined,
    freight: undefined as Freight | undefined,
  };
}

// Wheels in older saves were held directly by the workshop.
export const carriedWheels = (p: Player) => p.cart.wheels + p.wheel;
export function parkedParts(p:Player,k:"wheel"|"handcart"){
  let total=0;
  for(const r of p.founder?[p.founder,...p.residents]:p.residents){
    if(!r.body) continue;
    for(const bag of [r.personal??[],r.body.reserve])for(const item of bag)if(item?.id===k)total+=item.amount;
  }
  return total;
}
export const waitingWheels = (p: Player) =>
  parkedParts(p,"wheel") +
  p.storage.wheel +
  p.pending.wheel +
  [...p.buildings,...(p.rubble??[])].reduce(
    (n, b) => n + (b.finished?.filter((s) => s?.id === "wheel").length ?? 0),
    0,
  );
export function validCart(p: Player) {
  const c = p.cart;
  if (
    !c ||
    !validFreight(p) ||
    (c.cargo !== undefined && (!c.cargo || typeof c.cargo !== "object")) ||
    typeof c.built !== "boolean" ||
    typeof c.hitched !== "boolean" ||
    !Number.isInteger(c.wheels) ||
    c.wheels < 0 ||
    c.wheels > 2 ||
    (c.station !== undefined &&
      (!Number.isSafeInteger(c.station) || c.station <= 0)) ||
    (c.batches !== undefined && (c.job !== "wheel" || ![1,2].includes(c.batches))) ||
    !Number.isSafeInteger(c.remaining) ||
    typeof c.paused !== "string" ||
    (c.manualPause !== undefined && typeof c.manualPause !== "boolean") ||
    !Number.isFinite(c.x) ||
    !Number.isFinite(c.y) ||
    typeof c.zone !== "string"
  )
    return false;
  if (c.built) {
    const valid = onLand(c.x, c.y);
    return (
      c.job === "" &&
      !c.remaining &&
      !c.wheels &&
      (names.includes(c.zone) ||
        ["Outskirts", "Deepwood", "Crossroads", "Willowfen", "Ridge"].includes(
          c.zone,
        )) &&
      valid.x === c.x &&
      valid.y === c.y &&
      (!c.hitched || (!p.dead && p.zone === c.zone))
    );
  }
  if (c.cargo || c.hitched || c.zone) return false;
  return c.job === ""
    ? c.remaining === 0
    : c.remaining > 0 &&
        (c.job === "wheel"
          ? c.remaining <= wheelTicks && carriedWheels(p) < 2
          : c.job === "cart" &&
            c.remaining <= cartTicks &&
            carriedWheels(p)+parkedParts(p,"wheel") === 2);
}

export function nearWorkshop(p: Player) {
  return (
    p.zone === p.name &&
    p.buildings.some(
      (b) => b.kind === "wagonshop" && dist(p, b) < interactionReach,
    )
  );
}
export function nearCart(p: Player) {
  return (
    p.cart.built && p.zone === p.cart.zone && dist(p, p.cart) < interactionReach
  );
}
export function cartPace(p: Player) {
  return p.cart.hitched ? (p.cart.cargo || freightWeight(p) ? 0.5 : 0.65) : 1;
}
function workReason(p: Player, wheel: boolean) {
  const c = p.cart;
  if (c.built) return "Your handcart is already built";
  if (!nearWorkshop(p)) return "Visit your wagon workshop";
  if (p.craft) return "Finish your current craft first";
  if (
    p.handcart || parkedParts(p,"handcart") ||
    p.storage.handcart ||
    p.pending.handcart ||
    p.rubble?.some(b=>b.finished?.some(s=>s?.id==="handcart")) ||
    awaitingPickup(p, "handcart")
  )
    return "Collect and hitch your handcart";
  const blocked = outputReason(p, wheel ? "wheel" : "cart");
  if (blocked) return blocked;
  if (wheel && carriedWheels(p) + waitingWheels(p) >= 2)
    return "Both wheels are ready";
  if (!wheel && carriedWheels(p) !== 2)
    return "Make and collect two wheels first";
  const cost = wheel ? wheelCost : cartCost;
  if (Object.entries(cost).some(([k, n]) => available(p, k as Material) < n))
    return "Gather the missing materials";
  return "";
}
export function cartReason(w: World, p: Player, op: string) {
  const c = p.cart;
  if (p.dead) return "Respawn first";
  if (op === "craftWheel" || op === "craftCart") {
    if (c.job) return "Finish or cancel the current job";
    return workReason(p, op === "craftWheel");
  }
  if (op === "cancelCart") return c.job ? "" : "No active job";
  if (op === "hitch" && !c.built && p.handcart && nearWorkshop(p))
    return p.craft ? "Finish your action first" : "";
  if (!c.built) return "Build a handcart first";
  if (op === "hitch") {
    if (c.hitched) return "Already pulling the handcart";
    if (!nearCart(p)) return "Move closer to your handcart in " + place(c.zone);
    if (p.motion.jumpUntil > w.t || p.motion.rollUntil > w.t || p.craft)
      return "Finish your action first";
    return "";
  }
  if (!c.hitched) return "Hitch your handcart first";
  if (op === "unhitch") return "";
  if (op === "loadCart")
    return freightWeight(p)
      ? "Unload the supplies first"
      : c.cargo
        ? "The cart already carries a chest"
        : haulReason(w, p);
  if (op === "placeChest") {
    if (!c.cargo) return "Load a chest first";
    if (p.zone !== p.name) return "Follow the trails back to your town";
    if (!p.campaign) return "Physical storage requires a campaign";
    if (p.buildings.length + p.projects.filter((j) => !j.upgrade).length >= 24)
      return "Your town has reached its building limit";
    return "";
  }
  return "Unknown wagon action";
}
export function canPlaceChest(w: World, p: Player, at: Point) {
  return (
    !cartReason(w, p, "placeChest") &&
    dist(p, at) < interactionReach &&
    isBuildable(w, p, at, "crate")
  );
}
function stop(p: Player) {
  p.focus = "";
  p.harvest = -1;
  p.target = null;
}
export function parkCart(p: Player) {
  if (!p.cart.hitched) return;
  Object.assign(p.cart, { hitched: false, zone: p.zone, x: p.x, y: p.y });
  stop(p);
}
export function openCart(w: World, p: Player) {
  if (!nearCart(p)) return note(w, p, "Move closer to your handcart");
  p.interaction = "cart";
  p.interacted++;
}
const ops = new Set([
  "craftWheel",
  "craftCart",
  "cancelCart",
  "hitch",
  "unhitch",
  "loadCart",
  "placeChest",
]);
export function cartCommand(w: World, p: Player, command: Command) {
  const { op, key, x = 0, y = 0 } = command;
  if (!ops.has(op)) return false;
  const c = p.cart;
  const reason = cartReason(w, p, op);
  if (reason) {
    note(w, p, reason);
    return true;
  }
  switch (op) {
    case "craftWheel":
    case "craftCart":
      stop(p);
      c.operator=p.controlledCharacterId;
      c.job = op === "craftWheel" ? "wheel" : "cart";
      c.station = craftSite(p, c.job)?.uid;
      c.remaining = c.job === "wheel" ? wheelTicks : cartTicks;
      c.manualPause = undefined;
      c.paused = "";
      break;
    case "cancelCart":
      c.manualPause = undefined;
      c.batches = undefined;
      c.operator=undefined;
      c.job = "";
      c.station = undefined;
      c.remaining = 0;
      c.paused = "";
      break;
    case "hitch":
      stop(p);
      if (!c.built) {
        p.handcart--;
        c.built = true;
        c.zone = p.zone;
      }
      Object.assign(c, { hitched: true, x: p.x, y: p.y });
      note(w, p, "Pulling handcart · Unhitch to fight");
      break;
    case "unhitch":
      parkCart(p);
      note(w, p, "Handcart parked in " + place(p.zone));
      break;
    case "loadCart": {
      const chest = detachChest(w, p, key);
      if (!chest) return true;
      c.cargo = chest;
      note(w, p, "Chest secured · Walk it home along the trails");
      break;
    }
    case "placeChest":
      if (!c.cargo || !canPlaceChest(w, p, { x, y })) {
        note(w, p, "Choose open ground near you");
        return true;
      }
      installChest(p, c.cargo, { x, y });
      delete c.cargo;
      parkCart(p);
      // Leave the parked cart and its hitch marker beside the player, clear
      // of the new chest even when unloading directly north of their feet.
      const side = x <= p.x ? 1 : -1;
      Object.assign(c, onLand(p.x + 96 * side, p.y));
      completeQuest(w, p, "haul");
      note(w, p, "Treasure chest installed · Click to open storage");
      break;
  }
  return true;
}
export function tickCart(w: World, p: Player) {
  const c = p.cart;
  if (!c.job) return;
  if(c.operator!==undefined&&c.operator!==(p.controlledCharacterId??1000000)){
    c.paused="Switch back to the original crafter";return;
  }
  const wheel = c.job === "wheel";
  c.paused = craftInterruption(p, w.t, c) || workReason(p, wheel);
  if (c.paused) return;
  working(p,w.t,"Crafting");
  const shop = outputSite(p, c.job);
  const ticks = wheel ? wheelTicks : cartTicks;
  const pace = rates(p).work;
  const effort = Math.floor(w.t * pace) - Math.floor((w.t-1) * pace);
  c.remaining = Math.max(0, c.remaining - stationStep(shop, ticks - c.remaining, effort));
  if (c.remaining > 0) return;
  // Spend at completion. Reserving nothing keeps cancellation and interruptions lossless.
  if (!spend(p, wheel ? wheelCost : cartCost)) {
    c.remaining = 1;
    return;
  }
  recordCraft(p);
  emit(w, {
    type: "craft",
    item: c.job,
    station: c.station,
    player: p.id,
    zone: p.zone,
    x: p.x,
    y: p.y,
    final: true,
  });
  finishAt(p, c.job, { id: wheel ? "wheel" : "handcart", amount: 1 });
  awardStation(shop, ticks);
  if(wheel && c.batches===2 && carriedWheels(p)+waitingWheels(p)<2) {
    c.remaining=wheelTicks;
    c.batches=1;
    return;
  }
  c.batches=undefined;
  c.station = undefined;
  c.operator=undefined;
  c.job = "";
  c.manualPause = undefined;
  if (wheel) {
    if (carriedWheels(p) + waitingWheels(p) === 2) completeQuest(w, p, "wheel");
    note(w, p, "Wheel finished · Collect it at the workshop");
  } else {
    c.wheels = 0;
    p.wheel = 0;
    completeQuest(w, p, "handcart");
    note(w, p, "Handcart ready · Collect it at the workshop");
  }
}
