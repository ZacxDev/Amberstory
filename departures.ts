import { endJourney } from "./civilian.ts";
import { hourTicks } from "./clock.ts";
import { startEscort } from "./escort.ts";
import { settlementTrails, trails } from "./geography.ts";
import { nourish, portion } from "./pantry.ts";
import {
  approach,
  createResident,
  ensureResidents,
  type Resident,
} from "./residents.ts";
import { residentId } from "./social-identity.ts";
import {
  dist,
  interactionReach,
  note,
  type World,
  type Player,
} from "./world.ts";

export function offerMeal(w: World, p: Player, id: number) {
  const r = p.residents.find((r) => r.id === id);
  if (!r || r.leavingFor === undefined || !r.hp || !r.escort || p.dead) return;
  if (r.escort.zone !== p.zone || dist(p, r) > interactionReach)
    return note(w, p, "Catch up first");
  if (!p.food) return note(w, p, "Carry one meal in your pack");
  const food = portion(p, "pack");
  p.food--;
  nourish(r, food);
  delete r.leavingFor;
  r.status = "Walking home";
  note(w, p, r.name + " accepted a meal and is returning home");
}
function travel(w: World, p: Player, r: Resident, to: Player) {
  const trip = r.escort!;
  const leaveValley=p.bot && !to.bot;
  r.status = leaveValley?"Leaving the valley":"Leaving for " + to.name;
  if (!r.hp) {
    endJourney(w, p, r, false);
    p.departure = r.name + " died on the trail to " + to.name;
    note(w, p, p.departure);
    return;
  }
  if (trip.zone === p.name || trip.zone === "Outskirts") {
    const fromHome = trip.zone === p.name;
    const road = fromHome ? trails.town : trails.Outskirts;
    const next = fromHome ? "Outskirts" : "Crossroads";
    const gate = road.find((d) => d.kind === next)!;
    const target = !fromHome && r.x < -5 ? { x: 0, y: 0 } : gate;
    if (!approach(p, r, target, 3) || target !== gate) return;
    const arrival = trails[next].find(
      (d) => d.kind === (fromHome ? "Home" : "Outskirts"),
    )!;
    trip.zone = next;
    r.x = arrival.x;
    r.y = arrival.y;
    return;
  }
  // A starving rival cannot unilaterally add mouths to a human settlement.
  // Where no other AI can receive them, they leave at the Crossroads.
  if(leaveValley){
    endJourney(w,p,r,true);
    p.departure=r.name+" left the valley";
    return;
  }
  const gate = settlementTrails.find((d) => d.kind === to.name)!;
  if (!approach(p, r, gate, 4)) return;
  // Resolve the old job and its equipment once, only at the town sign.
  // Local roster numbers belong to each town. Social identity follows the person.
  const identity = residentId(p, r);
  endJourney(w, p, r, true);
  const joined = createResident(to);
  Object.assign(joined, {
    immigrantId: identity,
    name: r.name,
    sprite: r.sprite,
    trait: r.trait,
    preferred: r.preferred,
    skills: r.skills,
    hp: Math.min(100, r.hp),
    hunger: r.hunger,
    hungerTicks: r.hungerTicks,
    rest: r.rest,
    foodSkills:r.foodSkills,
    diet: r.diet,
  });
  to.workers++;
  ensureResidents(to);
  p.departure = r.name + " joined " + to.name;
  note(w, p, p.departure);
  note(w, to, r.name + " arrived from " + p.name);
}

export function validateJourneys(w: World) {
  const seen = new Set<string>();
  for (const p of w.players)
    for (const r of p.residents) {
      const id = residentId(p, r);
      if (seen.has(id)) throw Error("Duplicate resident identity");
      seen.add(id);
      if (r.leavingFor === undefined) continue;
      if (
        !w.players[r.leavingFor] ||
        !r.escort ||
        ![p.name, "Outskirts", "Crossroads"].includes(r.escort.zone) ||
        r.assignment ||
        r.companion ||
        r.controlled ||
        r.fallen
      )
        throw Error("Invalid resident journey");
    }
}

export function tickDepartures(w: World) {
  for (const p of w.players) {
    if (p.offline) continue;
    for (let i = p.residents.length - 1; i >= 0; i--) {
      const r = p.residents[i];
      if (r.leavingFor !== undefined) {
        const to = w.players[r.leavingFor];
        if (!to || to === p || !r.escort)
          throw Error("Invalid resident journey");
        travel(w, p, r, to);
        continue;
      }
      if (
        r.hunger ||
        !r.hp ||
        r.controlled ||
        r.id === p.controlledCharacterId ||
        r.fallen ||
        r.escort ||
        r.wounded ||
        r.rescue
      ) {
        if (r.starvingTicks) delete r.starvingTicks;
        continue;
      }
      r.starvingTicks = (r.starvingTicks ?? 0) + 1;
      if (r.starvingTicks === 1 || r.starvingTicks === 2 * hourTicks)
        note(
          w,
          p,
          r.name +
            " is starving · Stock food within " +
            (r.starvingTicks === 1 ? 3 : 1) +
            "h or they will leave",
        );
      if (r.starvingTicks < 3 * hourTicks) continue;
      const to =
        w.players.find((a) => a !== p && !a.offline && a.storage.food > 0 && (!p.bot||a.bot)) ??
        w.players.find((a) => a !== p && !a.offline);
      if (!to) continue;
      delete r.starvingTicks;
      r.leavingFor = to.id;
      startEscort(r, p.name, r);
      r.status = p.bot&&!to.bot?"Leaving the valley":"Leaving for " + to.name;
      note(
        w,
        p,
        r.name + (p.bot && !to.bot ? " is leaving the valley" : " is leaving for " + to.name) +
          " · Catch up with food or escort them",
      );
    }
  }
}
