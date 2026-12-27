import type { Resident } from "./residents.ts";
import { contacts, hosts, hostSpot } from "./rooms.ts";
import { canMeet, visitor, gate } from "./recruitment.ts";
import { mossCamp } from "./tutorial.ts";
import { travelerAt } from "./commerce.ts";
import { civilianContact } from "./civilian-state.ts";
import { founderId } from "./character-control.ts";
import {
  dist,
  hostActive,
  interactionReach,
  type Player,
  type World,
} from "./world.ts";
export type Person = {
  id: string;
  name: string;
  town: number;
  zone: string;
  x: number;
  y: number;
  room: number;
  role: string;
  hp: number;
  resident?: Resident;
  contact?: string;
  controlled?: boolean;
};
export const founderKey = (p: Player) => "f:" + p.id;
export function residentId(p: Player, r: Resident): string {
  return r.id === founderId
    ? founderKey(p)
    : (r.immigrantId ?? r.personId ?? "r:" + p.id + ":" + r.id);
}
export function actorId(p: Player): string {
  const r =
    p.controlledCharacterId == null
      ? undefined
      : p.residents.find((r) => r.id === p.controlledCharacterId);
  return r ? residentId(p, r) : founderKey(p);
}
export function contactId(p: Player, key: string): string {
  return (
    p.civilian?.contacts[key]?.id ??
    (key === "traveler"
      ? "merchant:0"
      : "n:" +
        p.id +
        ":" +
        key +
        (key === "settler" ? ":" + p.nextResident : ""))
  );
}
export const merchantId = (w: World) => contactId(w.players[0], "traveler");
export const townOf = (id: string) =>
  id.startsWith("merchant:") ? -1 : Number(id.split(":")[1]);
export function people(w: World): Person[] {
  const result: Person[] = [];
  for (const p of w.players) {
    if (p.offline) continue;
    const add = (r?: Resident) => {
      const founder = !r || r.id === founderId;
      const controlled = founder
        ? p.controlledCharacterId == null
        : r!.id === p.controlledCharacterId;
      const body = controlled ? p : r;
      if (!body) return;
      result.push({
        id: r ? residentId(p, r) : founderKey(p),
        name: founder ? p.name + " founder" : r!.name,
        town: p.id,
        zone: controlled ? p.zone : (r?.escort?.zone ?? p.name),
        room: controlled ? p.roomId : (r?.body?.roomId ?? 0),
        x: body.x,
        y: body.y,
        hp: body.hp,
        role: founder ? "Founder" : r!.specialty || r!.job,
        resident: r,
        controlled,
      });
    };
    add(p.founder);
    for (const r of p.residents) add(r);
    // A room host is a presentation of the specialist. Account for them in
    // one room only, with the same identity and no second physical inventory.
    for (const guest of w.players) {
      if (guest.offline || !guest.zone.startsWith(p.name + "/")) continue;
      const kind = guest.zone.split("/")[1],
        host = hosts[kind];
      if (!host || !hostActive(p, kind)) continue;
      const at = { ...hostSpot, room: guest.roomId, zone: guest.zone };
      const resident = result.find(
        (n) => n.town === p.id && n.resident?.specialty === kind,
      );
      if (resident) Object.assign(resident, at);
      else if (!result.some((n) => n.id === contactId(p, kind)))
        result.push({
          ...at,
          id: contactId(p, kind),
          town: p.id,
          name: host.name,
          hp: 100,
          role: kind,
        });
    }
    if (p.bot || !p.rescue) continue;
    const contact = (
      key: string,
      base: { name: string; x: number; y: number },
      zone: string,
      role: string,
    ) => {
      const c = civilianContact(p, key, base);
      result.push({
        ...c,
        id: contactId(p, key),
        contact: key,
        town: p.id,
        zone,
        room: 0,
        role,
      });
    };
    for (const n of contacts) {
      if (
        canMeet(p, n.kind) &&
        !p.specialists.includes(n.kind) &&
        !p.recruits.includes(n.kind)
      )
        contact(n.kind, n, n.zone, n.role);
    }
    if (p.rescue.phase === "saved" && p.tutorial.mossId < 0)
      contact("moss", { ...mossCamp, name: "Moss" }, p.name, "Archer");
    const v = visitor(p, w.t);
    if (v) contact("settler", { ...gate, name: v.name }, p.name, v.role);
  }
  const at = travelerAt(w);
  if (at) {
    const c = civilianContact(w.players[0], "traveler", {
      ...at,
      name: "Traveling merchant",
    });
    result.push({
      ...c,
      id: merchantId(w),
      town: -1,
      zone: at.zone,
      room: 0,
      role: "Merchant",
      contact: "traveler",
    });
  }
  return result;
}
export function person(w: World, id: string) {
  return people(w).find((n) => n.id === id);
}
export function inReach(p: Player, target: Person) {
  return (
    !p.dead &&
    !p.offline &&
    target.zone === p.zone &&
    target.room === (p.roomId ?? 0) &&
    dist(p, target) <= interactionReach
  );
}
