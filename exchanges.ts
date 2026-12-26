import {isFern} from "./civilian-state.ts";
import { restingPlaces, hammerHandoff } from "./residents.ts";
import { transfer } from "./chests.ts";
import { atStation } from "./craft-site.ts";
import { issueBasket } from "./armory.ts";
import { removeGathered } from "./companion-gather.ts";
import { completeQuest,gatheringQuests } from "./quest-rewards.ts";
import { capacity, space, subtract, wagonItem, type Stack } from "./inventory.ts";
import {
  dist,
  interactionReach,
  note,
  type World,
  type Player,
  type Site,
  type Command,
} from "./world.ts";
import type { Resident } from "./residents.ts";

export const personalSlots = 6;
export function nearResident(p: Player, r: Resident) {
  if (p.dead || r.controlled || r.fallen) return false;
  if(r.companion) return !!r.hp && r.escort?.zone===p.zone && dist(p,r)<interactionReach;
  if (r.escort) return false;
  if (r.status !== "Resting" || !r.home)
    return p.zone === p.name && dist(p, r) < interactionReach;
  const home = p.buildings.find(b =>
    p.zone === p.name + "/" + b.kind && (!p.roomId || b.uid === p.roomId));
  const spot = home && restingPlaces(p, home).find(a => a.resident === r);
  return !!spot && dist(p, spot) < interactionReach;
}
// Legacy buildings may predate structure IDs.
export const stationAddress = (p: Player, b: Site) =>
  b.uid || -(p.buildings.indexOf(b) + 1);
export const stackKey = (s: Stack) => s.gear?.uid ?? s.id;
export function exchange(w: World, p: Player, c: Command) {
  const { op, i = -1, x = -1, y = -1, key = "" } = c;
  if (op !== "collectCraft" && op !== "givePersonal" && op !== "takePersonal")
    return false;
  if (!Number.isSafeInteger(y) || !Number.isSafeInteger(x) || x < -1 || i < 0)
    return true;
  const give = op === "givePersonal";
  const r =
    op === "collectCraft" ? undefined : p.residents.find((r) => r.id === y);
  const b =
    op === "collectCraft"
      ? p.buildings.find((b) => stationAddress(p, b) === y)
      : undefined;
  if (!(b ? atStation(p, b) : r && nearResident(p, r))) {
    note(w, p, "Move closer to transfer items");
    return true;
  }
  const other = b
    ? b.finished
    : (r!.personal ??= Array(personalSlots).fill(null));
  if (!other) return true;
  const from = give ? p.bag : other,
    to = give ? other : p.bag;
  const s = from[i],
    limit = give ? personalSlots : capacity(p);
  if (!s || stackKey(s) !== key || x >= limit) return true;
  if (give) {
    if (wagonItem(s.id) || (s.id === "bow" && !s.gear)) {
      note(w, p, "Keep this protected item in your pack");
      return true;
    }
    if (s.id === "basket" && issueBasket(p, r!)) {
      subtract(p, i, 1);
      if (isFern(p,r!)) completeQuest(w, p, "basketGift");
      note(w, p, r!.name + " equipped the basket · +1 food per trip");
      return true;
    }
  }
  const previous=s.amount;
  if (!transfer(from, i, to, limit, x, 0, give ? limit : space(p)))
    note(w, p, "Choose an empty slot or a matching stack with room");
  else if (!give && r?.companion) {removeGathered(r,s.id,previous-s.amount);gatheringQuests(w,p);}
  else if (b?.lessonGear === key) delete b.lessonGear;
  else if (give && !r?.companion && s.id === "hammer") note(w, p, hammerHandoff(w, p, r!, s));
  else if (s.id === "basket" && b)
    note(w, p, "Basket collected · Open Fern’s Inventory nearby");
  else if (s.id === "handcart")
    note(w, p, "Handcart collected · Hitch it at the workshop");
  return true;
}
