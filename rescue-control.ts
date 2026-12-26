import { socialEvent } from "./social.ts";
import { actorId,residentId } from "./social-identity.ts";
// A rescue is a detour, not a new assignment. Leave priorities and cargo intact.
import { dayTicks,daylightTicks } from "./clock.ts";
import { chargeResident } from "./character-control.ts";
import { removeGathered } from "./companion-gather.ts";
import { personalSlots } from "./exchanges.ts";
import { region, regions, route, trails } from "./geography.ts";
import { trackSpending } from "./needs.ts";
import { acrossGate } from "./night.ts";
import { approach, workCrew, type Resident } from "./residents.ts";
import { containers, homeMeals, syncStorage, takeMeal } from "./storage.ts";
import {
  dist,
  interactionReach,
  note,
  type Player,
  type World,
} from "./world.ts";

export function fallResident(w: World, p: Player, r: Resident) {
  if (r.controlled || r.fallen) return;
  r.hp = 0;
  r.wounded = !r.escort;
  r.moving = false;
  r.status = r.escort ? "Needs revival" : "Wounded";
  if (!p.bot) {
    chargeResident(r);
    r.fallen = true;
    note(w, p, r.name + " fell · Bring 1 food to revive");
  }
}
export function revive(w: World, p: Player, r: Resident, actor=actorId(p)) {
  socialEvent(w,"rescue",actor,residentId(p,r),{x:r.x,y:r.y,zone:r.escort?.zone??p.name,room:r.body?.roomId??0});
  r.hp = 50;
  r.wounded = false;
  delete r.fallen;
  r.aidedUntil = w.t + 60;
  if (r.escort) r.escort.protectedUntil = r.aidedUntil;
  r.status =
    r.companion?.mode === "follow"
      ? "Following"
      : r.escort
        ? "Walking home"
        : "Recovering";
  note(w, p, r.name + " is back on their feet · −1 food");
}
const zoneOf = (p: Player, r: Resident) => r.escort?.zone ?? p.name;
export function reviveMember(w: World, p: Player, id: number) {
  if (p.dead || p.offline || p.bot || !p.hp) return;
  const r = workCrew(p).find((a) => a.id === id);
  if (!r || r.controlled || (r.hp > 0 && !r.wounded) || zoneOf(p, r) !== p.zone)
    return;
  if (p.zone.includes("/") && (r.body?.roomId ?? 0) !== (p.roomId ?? 0)) return;
  if (dist(p, r) >= interactionReach)
    return note(w, p, "Move closer to " + r.name);
  if (p.food < 1)
    return note(w, p, "Bring 1 food in your pack to revive " + r.name);
  p.food--;
  revive(w, p, r);
}

export function cross(w: World,p: Player, r: Resident, to: string) {
  const from = region(zoneOf(p, r));
  const next = route(from, to,undefined,w)[1];
  if (!next) return false;
  const door = trails[from].find((d) => region(d.kind) === next);
  const arrival = trails[next].find((d) => region(d.kind) === from);
  if (!door || !arrival) return false;
  if (approach(p, r, door, 8)) {
    r.escort = { zone: next === "town" ? p.name : next, protectedUntil: 0 };
    r.x = arrival.x;
    r.y = arrival.y;
  }
  return true;
}

// No rescue starts or continues this close to an enemy.
const rescueDanger = 180;
function outdoors(p: Player, z: string) {
  return z === p.name || regions.some((k) => k !== "town" && k === z);
}
export function rescueDuty(w: World, p: Player, r: Resident): boolean {
  if (p.bot && (w.t%dayTicks>=daylightTicks || p.underAttack)) return false;
  if (!r.rescue || r.controlled || r.wounded || !r.hp || p.offline)
    return false;
  const from = zoneOf(p, r);
  if (!outdoors(p, from)) return false;
  // An enemy close by comes first. Defenders fight it and others shelter,
  // then the rescue goes on.
  if (
    from === p.name &&
    w.mobs.some(
      (m) =>
        m.hp > 0 &&
        m.zone === from &&
        dist(m, r) < rescueDanger &&
        !acrossGate(p, m, r),
    )
  )
    return false;
  const crew = workCrew(p);
  let target: Resident | undefined,
    best = Infinity;
  for (const other of crew) {
    if (other.hp || other.controlled || other === r || (p.bot && !other.assignment)) continue;
    const zone = zoneOf(p, other);
    if (!outdoors(p, zone)) continue;
    // Do not send an unescorted medic into a fight at the casualty.
    if (w.mobs.some((m) => m.hp > 0 && m.zone === zone && dist(m, other) < rescueDanger))
      continue;
    const path = route(from, zone,undefined,w);
    if (!path.length) continue;
    const cost = from === zone ? dist(r, other) : path.length * 10000;
    if (cost < best || (cost === best && target && other.id < target.id)) {
      target = other;
      best = cost;
    }
  }
  if (!target) return false;
  const slots = [r.personal, r.body?.reserve].find((bag) =>
    bag?.some((s) => s?.id === "food" && s.amount > 0),
  );
  if (!slots) {
    if (!homeMeals(p)) return false;
    const bag = (r.personal ??= Array(personalSlots).fill(null));
    const free = bag.findIndex((s) => !s);
    if (free < 0) return false;
    r.status = "Fetching rescue food";
    if (from !== p.name) return cross(w,p, r, p.name);
    syncStorage(p);
    const store = containers(p).find(
      (c) => c.uid && c.slots.some((s) => s?.id === "food"),
    );
    const site =
      p.buildings.find((b) => b.uid === store?.uid) ??
      (!p.campaign ? p.buildings[0] : undefined) ??
      // Nothing holds food any more. Take a meal from the ruins it was in.
      p.rubble.find((b) => b.kind === "storehouse") ??
      p.rubble[0] ??
      p.buildings[0];
    if (!site || !homeMeals(p)) return false;
    if (approach(p, r, site, interactionReach - 1)) {
      takeMeal(p);
      trackSpending(p, 1);
      syncStorage(p);
      bag[free] = { id: "food", amount: 1 };
    }
    return true;
  }
  r.status = "Rescuing " + target.name;
  const to = zoneOf(p, target);
  if (from !== to) return cross(w,p, r, to);
  if (approach(p, r, target, interactionReach - 1)) {
    const i = slots.findIndex((s) => s?.id === "food" && s.amount > 0);
    if (!--slots[i]!.amount) slots[i] = null;
    removeGathered(r, "food", 1);
    revive(w, p, target, residentId(p,r));
  }
  return true;
}
