import { founderId } from "./character-control.ts";
import type { Quarry } from "./field-data.ts";
import { huntingDamageBonus } from "./progression.ts";
import type { Player, World } from "./world.ts";

type Game = Quarry | "boar" | "deer" | "rabbit";
type Hunter = { seat: number; member: number };
export type Hunted = {
  visibleUntil?:Record<number,number>;
  hp: number;
  hunt?: { minimum: number; hunters: Hunter[] };
};

export function killExperience(kind: Game) {
  switch (kind) {
    case "deer":
    case "goat":
    case "boar":
      return 15;
    case "fox":
    case "otter":
    case "marmot":
    case "muskrat":
    case "turtle":
      return 10;
    default:
      return 5;
  }
}

export function validHunt(w: World, animal: Hunted) {
  const hunt = animal.hunt;
  if (hunt === undefined) return true;
  if (
    !hunt ||
    !Number.isSafeInteger(hunt.minimum) ||
    hunt.minimum <= 0 ||
    hunt.minimum > animal.hp ||
    !Array.isArray(hunt.hunters)
  )
    return false;
  const seen = new Set<string>();
  for (const hit of hunt.hunters) {
    if (
      !hit ||
      !Number.isSafeInteger(hit.seat) ||
      !w.players[hit.seat] ||
      !Number.isSafeInteger(hit.member) ||
      hit.member < 0
    )
      return false;
    const key = hit.seat + "-" + hit.member;
    if (seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

// Credit belongs to the character who actually struck the animal, even
// when the town changed leaders before another participant finished it.
function payKill(w: World, zone: string, hit: Hunter, amount: number) {
  const p = w.players[hit.seat];
  if (!p || p.bot || p.offline) return;
  if ((p.controlledCharacterId ?? founderId) === hit.member) {
    if (!p.dead && p.zone === zone) p.skills.hunting += amount;
    return;
  }
  const r =
    hit.member === founderId
      ? p.founder
      : p.residents.find((a) => a.id === hit.member);
  if (r && r.hp > 0 && !r.fallen && (r.escort?.zone ?? p.name) === zone)
    r.skills.hunting = (r.skills.hunting ?? 0) + amount;
}

// Called after ordinary weapon resolution, exclusively for huntable animals.
// A guard may finish a fight, but its strike cannot train the player.
export function damageGame(
  w: World,
  p: Player,
  target: Hunted,
  kind: Game,
  raw: number,
  assisted = false,
) {
  if (target.hp <= 0 || !Number.isFinite(raw) || raw <= 0) return 0;
  const amount = assisted
    ? raw
    : Math.round(raw * (1 + huntingDamageBonus(p.skills.hunting)));
  const damage = Math.min(amount, target.hp);
  const hunt = (target.hunt ??= { minimum: target.hp, hunters: [] });
  target.hp -= damage;
  if(!assisted&&target.hp)(target.visibleUntil??={})[p.id]=w.t+160;
  if(!target.hp)delete target.visibleUntil;
  // Only new wounds count. Healing and hitting the same HP again cannot
  // create an unlimited source of hit XP.
  if (target.hp < hunt.minimum) {
    hunt.minimum = target.hp;
    if (!assisted && !p.bot && !p.dead && !p.offline) {
      p.skills.hunting += 2;
      const member = p.controlledCharacterId ?? founderId;
      if (!hunt.hunters.some((a) => a.seat === p.id && a.member === member))
        hunt.hunters.push({ seat: p.id, member });
    }
  }
  if (!target.hp) {
    for (const hit of hunt.hunters)
      payKill(w, p.zone, hit, killExperience(kind));
    delete target.hunt;
  }
  return damage;
}
