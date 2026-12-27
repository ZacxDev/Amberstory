import type { Player, Point } from "./world.ts";
import type { Resident } from "./residents.ts";

export type ContactState = Point & {
  hp: number;
  id?: string;
  name?: string;
  protectedUntil?: number;
  fleeUntil?: number;
};
export type CivilianState = {
  contacts: Record<string, ContactState>;
  lost: { id: string; name: string }[];
  fern?: number;
  emigrated?:number;
  diedTravelling?:number;
  alarm?: Point & {
    zone: string;
    actor: string;
    victim: string;
    until: number;
  };
};
export function civilianState(): CivilianState {
  return { contacts: {}, lost: [] };
}

export function civilianContact(
  p: Player,
  key: string,
  base: Point & { name: string },
): Point & { name: string; hp: number; id?: string } {
  const data = p.civilian?.contacts?.[key];
  return {
    x: data?.x ?? base.x,
    y: data?.y ?? base.y,
    name: data?.name ?? base.name,
    hp: data?.hp ?? 100,
    ...(data?.id ? { id: data.id } : {}),
  };
}

export function isFern(p: Player, r?: Resident) {
  return (
    !!r &&
    (p.civilian?.fern !== undefined
      ? r.id === p.civilian.fern
      : r.name === "Fern")
  );
}

const allowedRole =
  /^(settler|reed|farm|forge|market|tower|flint|moss|traveler)$/;
const safeName = /^[\p{L} ]+[0-9]*$/u;
const safeId = /^(?:merchant:\d+|f:\d+|r:\d+:\d+|n:\d+:[a-z]+(?::s?\d+)?)$/;
function named(name: unknown): name is string {
  return (
    typeof name === "string" &&
    name.length > 0 &&
    name.length <= 96 &&
    safeName.test(name)
  );
}
const tick = (n: number | undefined) =>
  n === undefined || (Number.isSafeInteger(n) && n >= 0);
export function validCivilians(p: Player) {
  const state = p.civilian;
  if (
    !state ||
    !Array.isArray(state.lost) ||
    !state.contacts ||
    typeof state.contacts !== "object" ||
    Array.isArray(state.contacts) ||
    !tick(state.fern)||!tick(state.emigrated)||!tick(state.diedTravelling)
  )
    return false;
  const claimed = new Set<string>();
  function claim(id: string) {
    if (typeof id !== "string" || !safeId.test(id) || claimed.has(id))
      return false;
    claimed.add(id);
    return true;
  }
  for (const entry of state.lost)
    if (!entry || !claim(entry.id) || !named(entry.name)) return false;
  for (const [key, c] of Object.entries(state.contacts)) {
    if (
      !allowedRole.test(key) ||
      !c ||
      !Number.isSafeInteger(c.hp) ||
      c.hp < 0 ||
      c.hp > 100 ||
      !Number.isFinite(c.x) ||
      !Number.isFinite(c.y) ||
      Math.abs(c.x) > 925 ||
      Math.abs(c.y) > 565 ||
      !tick(c.protectedUntil) ||
      !tick(c.fleeUntil) ||
      (c.name !== undefined && !named(c.name)) ||
      (c.id !== undefined &&
        (!claim(c.id) ||
          !(key === "traveler"
            ? c.id.startsWith("merchant:")
            : c.id.startsWith("n:" + p.id + ":" + key))))
    )
      return false;
  }
  for (const r of p.residents) {
    if(r.immigrantId!==undefined&&(!claim(r.immigrantId)||r.personId!==undefined))return false;
    if(!tick(r.starvingTicks)||!tick(r.leavingFor)||(r.leavingFor!==undefined&&(!r.escort||r.controlled||r.leavingFor===p.id||r.leavingFor>3)))return false;
    if (
      r.personId !== undefined &&
      (typeof r.personId !== "string" ||
        !r.personId.startsWith("n:" + p.id + ":") ||
        !claim(r.personId))
    )
      return false;
  }
  const a = state.alarm;
  return (
    !a ||
    !!(
      typeof a.zone === "string" &&
      typeof a.actor === "string" &&
      safeId.test(a.actor) &&
      typeof a.victim === "string" &&
      safeId.test(a.victim) &&
      Number.isSafeInteger(a.until) &&
      a.until >= 0 &&
      Number.isFinite(a.x) &&
      Number.isFinite(a.y)
    )
  );
}
export function restoreCivilians(p: Player) {
  p.civilian ??= civilianState();
  if (!validCivilians(p)) throw Error("Invalid civilian state");
}

export function successor(p: Player, key: string, anchor: Point) {
  const index = p.civilian.lost.length+(p.civilian.emigrated??0);
  const alternatives = [
    "Sorrel",
    "Aspen",
    "Laurel",
    "Linden",
    "Dawn",
    "Marigold",
    "Tansy",
    "Robin",
    "Brook",
    "Cedar",
    "Lark",
    "Holly",
  ];
  const used = new Set(
    [
      ...p.civilian.lost,
      ...p.residents,
      ...Object.values(p.civilian.contacts),
    ].map((r) => r.name),
  );
  let n = index - 1;
  let name: string;
  do {
    const cycle = Math.floor(n / alternatives.length);
    name =
      alternatives[n % alternatives.length] + (cycle ? " " + (cycle + 1) : "");
    n++;
  } while (used.has(name));
  const id =
    key === "traveler"
      ? "merchant:" + index
      : "n:" + p.id + ":" + key + ":s" + index;
  p.civilian.contacts[key] = { name, id, hp: 100, x: anchor.x, y: anchor.y };
  return name;
}

// A surviving recruit may return after leaving town. Only a death retires
// their identity. A permanent successor never inherits the old memories.
export function returningContact(
  p: Player,
  r: Resident,
  key: string,
  at: Point,
) {
  if (!r.personId || p.civilian.lost.some((a) => a.id === r.personId)) return;
  p.civilian.contacts[key] = {
    id: r.personId,
    name: r.name,
    hp: 100,
    x: at.x,
    y: at.y,
  };
}
