import {isFern} from "./civilian-state.ts";
import { holdComponent } from "./active-craft.ts";
import { craftSite, finishAt, outputReason } from "./craft-site.ts";
import { basketCost } from "./weaving-data.ts";
import { nearResident } from "./exchanges.ts";
import { basketReason, issueBasket } from "./armory.ts";
import { available, spend } from "./inventory.ts";
import { completeQuest } from "./quest-rewards.ts";
import { awardTown } from "./town.ts";

import {
  dist,
  interactionReach,
  note,
  type World,
  type Player,
  type Command,
} from "./world.ts";

export function nearWeaver(p: Player) {
  return (
    p.zone === p.name &&
    p.buildings.some(
      (b) => b.kind === "weaver" && dist(b, p) < interactionReach,
    )
  );
}
export function weaveReason(p: Player) {
  if (!p.workers) return "Welcome Fern first";
  if (!p.buildings.some((b) => b.kind === "weaver"))
    return "Build a weaving station";
  if (!nearWeaver(p)) return "Stand beside your weaving station";
  if (
    available(p, "reed") < basketCost.reed ||
    available(p, "fern") < basketCost.fern
  )
    return "Gather reeds and ferns";
  return outputReason(p, "basket");
}
export function finishBasket(w: World, p: Player) {
  if (!spend(p, basketCost)) return;
  finishAt(p, "basket", { id: "basket", amount: 1 });
  p.craft = null;
  completeQuest(w, p, "basketCraft");
  awardTown(p, "kit");
  note(w, p, "Basket ready · Collect it at the weaving station");
}
export function weavingCommand(w: World, p: Player, { op, i }: Command) {
  if (op === "craftBasket") {
    const reason = p.craft
      ? "Finish or cancel the current craft"
      : weaveReason(p);
    if (reason) note(w, p, reason);
    else {
      p.craft = {
        id: "basket",
        station: craftSite(p, "basket")?.uid,
        elapsed: 0,
        paused: "",
        resumeAt: w.t,
      };
      holdComponent(p,true);
    }
    return true;
  }
  if (op !== "giveBasket") return false;
  const r = p.residents.find((r) => r.id === i);
  if (!r) return true;
  if (!nearResident(p, r)) note(w, p, "Move closer to " + r.name);
  else if (!issueBasket(p, r)) note(w, p, basketReason(p, r));
  else {
    p.basket--;
    if (isFern(p,r)) completeQuest(w, p, "basketGift");
    note(w, p, r.name + " equipped the basket · +1 food per trip");
  }
  return true;
}
