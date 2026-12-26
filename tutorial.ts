import { civilianContact } from "./civilian-state.ts";
import { arrowCost, bowCost } from "./workshop-parts.ts";
import { startEscort } from "./escort.ts";
import {
  craftSite,
  finishAt,
  outputReason,
  awaitingPickup,
} from "./craft-site.ts";
import { awardTown } from "./town.ts";
import { housing } from "./construction.ts";
import { prioritiesOf, rescueMoss } from "./residents.ts";
import {
  available,
  atHome,
  roomFor,
  addStack,
  spend,
  recordDelivery,
} from "./inventory.ts";
import { completeQuest } from "./quest-rewards.ts";
import { knowsRecipe } from "./unlocks.ts";
import {
  dist,
  interactionReach,
  note,
  type Command,
  type Player,
  type World,
} from "./world.ts";

export const tutorialState = (legacy = false) => ({
  legacy,
  guardId: -1,
  mossId: -1,
  fletcherId: -1,
  bowPending: false,
  arrowsPending: 0,
  featherPending: false,
  delivered: 0,
});
export const mossCamp = { x: 260, y: 192 };
function claimGift(p: Player) {
  const t = p.tutorial;
  if (t.bowPending && roomFor(p, "bow")) {
    addStack(p, "bow", 1);
    t.bowPending = false;
  }
  const n = Math.min(t.arrowsPending, roomFor(p, "arrow"));
  p.arrow += n;
  t.arrowsPending -= n;
  if(t.featherPending && roomFor(p,"flightFeather")){ p.flightFeather++; t.featherPending=false; }
}
export function rescueVictory(w: World, p: Player) {
  if ("rescue" in p.questHistory) return;
  p.tutorial.bowPending = true;
  p.tutorial.arrowsPending = 20;
  p.tutorial.featherPending=true;
  claimGift(p);
  completeQuest(w, p, "rescue");
  note(w, p, "Moss shared a bow, 20 arrows, a feather and the arrow recipe · Press I");
}
export function mossReason(p: Player) {
  if (p.civilian?.contacts.moss?.hp===0)return "Bring one meal to revive";
  if (p.rescue.phase !== "saved" || p.tutorial.mossId >= 0)
    return "Rescue Moss first";
  return housing(p) <= p.residents.length ? "Provide a free bed" : "";
}
const costs = {
  arrow: arrowCost,
  bow: bowCost,
};
export function ownsBow(p: Player) {
  return !!(
    awaitingPickup(p, "bow") ||
    p.residents.some((r) => r.personal?.some((s) => s?.id === "bow")) ||
    p.tutorial.bowPending ||
    p.equipped.ranged ||
    [...p.bag, ...p.gearChest].some((s) => s?.id === "bow")
  );
}
export function arrowReason(p: Player, id: "arrow" | "bow" = "arrow") {
  if (!knowsRecipe(p, id))
    return id === "bow"
      ? "Wait for the first farm delivery"
      : "Rescue Moss first";
  if (!atHome(p) || !p.buildings.some((b) => b.kind === "bench"))
    return "Return home with a workbench";
  if (id === "bow" && ownsBow(p))
    return "You already own a bow";
  if(id==="arrow" && outputReason(p,id))return outputReason(p,id);
  const c = costs[id];
  if (
    Object.entries(c).some(([k,n])=>available(p,k as import("./inventory.ts").Material)<n)
  )
    return "Gather the missing materials";
  return outputReason(p, id);
}
export function finishArrows(w: World, p: Player, id: "arrow" | "bow") {
  if (!spend(p, costs[id])) return;
  finishAt(p, id, { id, amount: id === "arrow" ? 10 : 1 });
  if (id === "arrow") completeQuest(w, p, "arrowCraft");
  p.craft = null;
  note(
    w,
    p,
    id === "arrow"
      ? "Collect 10 arrows at the workbench"
      : "Collect your bow at the workbench",
  );
}
export function tutorialCommand(w: World, p: Player, { op }: Command) {
  switch (op) {
    case "inviteMoss": {
      const at=civilianContact(p,"moss",{...mossCamp,name:"Moss"});
      if (
        p.zone !== p.name ||
        dist(p, at) >= interactionReach ||
        p.interaction !== "moss"
      )
        return true;
      const reason = mossReason(p);
      if (reason) note(w, p, reason);
      else {
        const moss = rescueMoss(p);
        if (!moss) return true;
        startEscort(moss, p.name, at);
        awardTown(p, "recruit");
        completeQuest(w, p, "moss");
        p.arrival = w.t + 600;
        p.interaction = "";
      }
      break;
    }
    case "claimGift":
      claimGift(p);
      break;
    case "craftArrows":
    case "replaceBow": {
      const id = op === "craftArrows" ? "arrow" : "bow";
      const reason = p.craft
        ? "Finish or cancel the current craft"
        : arrowReason(p, id);
      if (reason) note(w, p, reason);
      else
        p.craft = {
          id,
          station: craftSite(p, id)?.uid,
          elapsed: 0,
          paused: "",
          resumeAt: w.t,
        };
      break;
    }
    case "deliverArrows":
      if (atHome(p) && p.arrow >= 10) {
        p.arrow -= 10;
        p.arrows += 10;
        recordDelivery(p, 10);
        tickTutorial(w, p);
      }
      break;
    case "takeArrows": {
      if (!atHome(p)) return true;
      const n = Math.min(10, p.arrows, roomFor(p, "arrow"));
      p.arrows -= n;
      p.arrow += n;
      break;
    }
    default:
      return false;
  }
  return true;
}
export function tickTutorial(w: World, p: Player) {
  if (p.tutorial.legacy) return;
  if (p.tutorial.delivered >= 10) completeQuest(w, p, "arrowDelivery");
  if (
    "arrowDelivery" in p.questHistory &&
    p.residents.some(
      (r) =>
        r.id === p.tutorial.fletcherId && prioritiesOf(r).includes("fletcher"),
    )
  )
    completeQuest(w, p, "fletcher");
}
