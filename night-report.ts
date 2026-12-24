import { timeAt } from "./clock.ts";
import { nightBeasts } from "./field-data.ts";
import {
  dist,
  interactionReach,
  note,
  type Player,
  type Site,
  type World,
  type Mob,
} from "./world.ts";
import type { Resident } from "./residents.ts";

// A watch spans dusk through the following 06:00. Count people and structures
// once per night, even if they are treated or repaired and hit again.
export type Watch = {
  day: number;
  sightings: number;
  kills: number;
  glass: number;
  broken: number;
  wounded: number[];
  damaged: string[];
  destroyed: string[];
};
function current(w: World, p: Player) {
  const { day, night } = timeAt(w.t);
  if (!night || p.bot || p.offline) return;
  if (p.watch?.day !== day)
    p.watch = {
      day,
      sightings: 0,
      kills: 0,
      glass: 0,
      broken: 0,
      wounded: [],
      damaged: [],
      destroyed: [],
    };
  return p.watch;
}
export function recordNightArrival(w: World, p: Player) {
  const a = current(w, p);
  if (a) a.sightings++;
}
export function recordNightKill(w: World, m: Mob) {
  if (!m.species || !Object.hasOwn(nightBeasts, m.species)) return;
  const owner = w.players.find((p) => p.name === m.zone);
  if (owner) {
    const a = current(w, owner);
    if (a) a.kills++;
  }
}
export function recordNightglass(w: World, p: Player) {
  if (p.zone !== p.name) return;
  const a = current(w, p);
  if (a) a.glass++;
}
export function recordNightWound(w: World, p: Player, r: Resident) {
  const a = current(w, p);
  if (a && !a.wounded.includes(r.id)) a.wounded.push(r.id);
}
export function recordBreak(w: World, p: Player) {
  const a = current(w, p);
  if (a) a.broken++;
}
export function recordNightDamage(
  w: World,
  p: Player,
  b: Site,
  destroyed: boolean,
) {
  const a = current(w, p);
  if (!a) return;
  const id = String(b.uid ?? b.x + "," + b.y);
  if (!a.damaged.includes(id)) a.damaged.push(id);
  if (destroyed && !a.destroyed.includes(id)) a.destroyed.push(id);
}
export function finishWatch(w: World, p: Player) {
  if (!p.watch || p.offline || p.watch.day >= timeAt(w.t).day) return;
  p.lastWatch = p.watch;
  p.watch = undefined;
  p.watchNotice = w.t + 600;
}
export function validWatch(a?: Watch) {
  return (
    a === undefined ||
    (!!a &&
      [a.day, a.sightings, a.kills, a.glass, a.broken].every(
        (n) => Number.isSafeInteger(n) && n >= 0,
      ) &&
      Array.isArray(a.wounded) &&
      a.wounded.every((id) => Number.isSafeInteger(id) && id >= 0) &&
      [a.damaged, a.destroyed].every(
        (list) =>
          Array.isArray(list) &&
          list.every((s) => typeof s === "string" && s.length < 64),
      ))
  );
}
export function aidResident(w: World, p: Player, id: number) {
  const r = p.residents.find((a) => a.id === id);
  if (!r || !r.wounded || r.escort || p.dead || p.offline || p.zone !== p.name)
    return;
  if (dist(r, p) > interactionReach)
    return note(w, p, "Move closer to " + r.name);
  if (p.food < 1) return note(w, p, "Bring 1 food to help " + r.name);
  p.food--;
  r.hp = Math.max(50, r.hp);
  r.wounded = false;
  r.aidedUntil = w.t + 60;
  r.status = "Recovering";
  note(w, p, r.name + " is back on their feet · −1 food");
}
