import { defenseStats, defenseWeapon, kitStats, wearKit } from "./armory.ts";
import { founderId } from "./character-control.ts";
import { isFern, successor, type ContactState } from "./civilian-state.ts";
import { returnLoad } from "./craft-supply.ts";
import { emit } from "./feedback.ts";
import { onLand } from "./terrain.ts";
import { gate } from "./recruitment.ts";
import { contacts } from "./rooms.ts";
import {
  loseResident,
  workCrew,
  approach,
  ensureResidents,
  type Resident,
} from "./residents.ts";
import { revive } from "./rescue-control.ts";
import {
  actorId,
  person,
  inReach,
  residentId,
  type Person,
} from "./social-identity.ts";
import { socialEvent } from "./social.ts";
import { syncStorage } from "./storage.ts";
import { mossCamp } from "./tutorial.ts";
import {
  dist,
  hurtPlayer,
  note,
  swingWeapon,
  type Command,
  type Player,
  type Point,
  type World,
} from "./world.ts";
export {
  validCivilians,
  restoreCivilians,
  civilianState,
  civilianContact,
  isFern,
} from "./civilian-state.ts";

const anchor = (key: string) =>
  contacts.find((c) => c.kind === key) ??
  (key === "moss" ? mossCamp : key === "traveler" ? { x: -145, y: 72 } : gate);
function home(w: World, target: Person) {
  return w.players[target.town < 0 ? 0 : target.town];
}
function contact(owner: Player, target: Person): ContactState {
  return (owner.civilian.contacts[target.contact!] ??= {
    x: target.x,
    y: target.y,
    name: target.name,
    id: target.id,
    hp: target.hp,
  });
}
function defending(r: Resident) {
  return !!(
    r.hp &&
    !r.controlled &&
    !r.wounded &&
    !r.fallen &&
    (r.job === "guard" ||
      r.job === "archer" ||
      r.militia ||
      r.assignment?.role === "guard")
  );
}
function protectedByGuard(w: World, t: Person) {
  return w.players.some(
    (owner) =>
      !owner.offline &&
      workCrew(owner).some(
        (r) =>
          defending(r) &&
          (r.escort?.zone ?? owner.name) === t.zone &&
          dist(r, t) < 180,
      ),
  );
}
export function civilianReason(
  w: World,
  p: Player,
  target: Person,
  op: string,
) {
  if (w.pvp !== undefined || p.id !== 0 || p.bot)
    return "Only available in a solo campaign";
  if (
    !target ||
    target.controlled ||
    actorId(p) === target.id ||
    (!target.contact && !target.resident)
  )
    return "Choose another person";
  if (!inReach(p, target) || p.zone.includes("/"))
    return "Move closer outdoors";
  if (op === "civilianRevive")
    return target.hp > 0 ? "Already standing" : !p.food ? "Bring one meal" : "";
  if (op !== "civilianAttack" && op !== "civilianFinish")
    return "Choose an action";
  if (
    p.cart.hitched ||
    p.sleepUntil ||
    p.motion.jumpUntil > w.t ||
    p.motion.rollUntil > w.t
  )
    return "Finish your current action";
  if (p.cool > w.t) return "Recovering";
  if (op === "civilianFinish") {
    if (target.resident?.id === founderId) return "The founder must survive";
    if (target.hp > 0) return "Still standing";
    return protectedByGuard(w, target) ? "A guard is protecting them" : "";
  }
  if (target.hp <= 0) return "Already fallen";
  const aid =
    target.resident?.aidedUntil ??
    (target.contact
      ? home(w, target).civilian.contacts[target.contact]?.protectedUntil
      : 0);
  if ((aid ?? 0) > w.t || (target.resident?.escort?.protectedUntil ?? 0) > w.t)
    return "Protected after rescue";
  return "";
}

function retire(w: World, target: Person,moving=false) {
  const owner = home(w, target);
  const r = target.resident;
  const wasFern = isFern(owner, r);
  let role = target.contact;
  if(moving)owner.civilian.emigrated=(owner.civilian.emigrated??0)+1;
  else owner.civilian.lost.push({ id: target.id, name: target.name });
  // A replacement does not inherit the former holder's obligations.
  if(!moving)w.social.promises = w.social.promises.filter(
    (task) => task.actor !== target.id && task.target !== target.id,
  );
  if (r) {
    if (r.specialty) role = r.specialty;
    else if (r.id === owner.tutorial.guardId) role = "reed";
    else if (r.id === owner.tutorial.mossId) {
      role = "moss";
      owner.tutorial.mossId = -1;
    } else if (r.id === owner.tutorial.fletcherId)
      owner.tutorial.fletcherId = -1;
    // Preserve carried items and in-flight equipment. Issued spears return
    // to the armory. The founder can collect personal throws at the landing site.
    if (r.cargo) owner.storage[r.cargo.kind] += r.cargo.amount;
    for (const b of owner.buildings)
      for (const o of b.industry?.queue ?? [])
        if (o.load?.worker === r.id) returnLoad(owner, o);
    if (owner.cart.operator === r.id) {
      owner.cart.operator = undefined;
      owner.cart.job = "";
      owner.cart.remaining = 0;
      delete owner.cart.station;
      delete owner.cart.batches;
    }
    w.throws = w.throws.filter((drop) => {
      if (drop.owner !== owner.id || drop.resident !== r.id) return true;
      if (drop.issued) {
        owner.armory.push(drop.issued);
        return false;
      }
      delete drop.resident;
      return true;
    });
    loseResident(owner, r, w.t);
    if (wasFern) {
      const other = owner.residents.find((other) => !other.specialty);
      if (other) owner.civilian.fern = other.id;
      else role = "settler";
    }
    ensureResidents(owner);
    syncStorage(owner);
  }
  // Keep discovery and completed quests. An open role is filled through
  // its ordinary recruitment checks, with a fresh social identity.
  if (role && !owner.bot) successor(owner, role, anchor(role));
  owner.interaction = "";
}

export function endJourney(w:World,p:Player,r:Resident,moving:boolean){
 const target=person(w,residentId(p,r));
 if(!target||target.resident!==r)throw Error("Missing departing resident");
 retire(w,target,moving);
 if(!moving)p.civilian.diedTravelling=(p.civilian.diedTravelling??0)+1;
}

// Separate operations and an explicit confirmation prevent repeated target
// input, stale UI selections or a normal combat swing from finishing a casualty.
export function civilianCommand(w: World, p: Player, c: Command): boolean {
  if (!["civilianAttack", "civilianRevive", "civilianFinish"].includes(c.op))
    return false;
  if (w.pvp !== undefined || p.bot || p.id !== 0) return true;
  const target = person(w, c.key ?? "");
  if (!target) return true;
  const why = civilianReason(w, p, target, c.op);
  if (why) {
    note(w, p, why);
    return true;
  }
  const owner = home(w, target),
    r = target.resident;
  const actor = actorId(p);
  if (c.op === "civilianRevive") {
    p.food--;
    if (r) revive(w, owner, r, actor);
    else {
      const state = contact(owner, target);
      state.hp = 50;
      state.protectedUntil = w.t + 60;
      socialEvent(w, "rescue", actor, target.id, target);
    }
    if (p.civilian.alarm?.victim === target.id) delete p.civilian.alarm;
    note(w, p, target.name + " revived · −1 food");
    return true;
  }
  if (c.op === "civilianFinish" && c.i !== 1) return true;
  p.target = null;
  p.focus = "";
  p.harvest = -1;
  p.harvestPending = false;
  const at = { x: target.x, y: target.y, zone: target.zone };
  p.civilian.alarm = { ...at, actor, victim: target.id, until: w.t + 240 };
  if (c.op === "civilianFinish") {
    socialEvent(w, "kill", actor, target.id, target);
    retire(w, target);
    p.cool = w.t + 15;
    note(w, p, target.name + " died");
    return true;
  }
  // Share the real weapon swing and wear, but civilian attacks grant no XP.
  const xp = p.xp,
    combat = p.skills.combat,
    proficiency = { ...p.weaponXP };
  const raw = swingWeapon(w, p, { ...at, kind: "civilian" });
  p.xp = xp;
  p.skills.combat = combat;
  Object.assign(p.weaponXP, proficiency);
  const damage = Math.min(
    target.hp,
    Math.max(1, raw - (r ? kitStats(r).armor : 0)),
  );
  socialEvent(w, "harm", actor, target.id, target);
  if (r) {
    wearKit(r, "armor");
    r.hp -= damage;
    if (!r.hp) {
      r.fallen = true;
      r.wounded = !r.escort;
      r.moving = false;
      r.status = "Needs revival";
    }
  } else {
    const state = contact(owner, target);
    state.hp -= damage;
    state.fleeUntil = w.t + 80;
  }
  emit(w, { type: "hurt", ...at, damage, resident: r?.id });
  note(
    w,
    p,
    target.name +
      (damage === target.hp ? " fell · Bring one meal to revive" : " was hurt"),
  );
  return true;
}

function retreat(at: Point, from: Point, step: number) {
  const gap = dist(at, from);
  if (gap < 1) return onLand(at.x + step, at.y);
  return onLand(
    at.x + ((at.x - from.x) * step) / gap,
    at.y + ((at.y - from.y) * step) / gap,
  );
}
export function civilianDuty(w: World, owner: Player, r: Resident) {
  const player = w.players[0],
    alarm = player?.civilian?.alarm;
  if (
    !alarm ||
    w.pvp !== undefined ||
    alarm.until <= w.t ||
    player.dead ||
    r.controlled ||
    !r.hp ||
    player.zone !== alarm.zone ||
    (r.escort?.zone ?? owner.name) !== alarm.zone ||
    actorId(player) !== alarm.actor ||
    dist(r, alarm) > 315 ||
    owner.underAttack
  )
    return false;
  const gap = dist(r, player);
  if (defending(r)) {
    if (gap > 420) return false;
    const weapon = defenseWeapon(r),
      stats = defenseStats(r, weapon);
    if (gap > stats.range) {
      r.status = "Intercepting";
      approach(owner, r, player, stats.range - 8);
    } else {
      r.status = "Defending";
      if (w.t >= r.militaryCooldown) {
        r.militaryCooldown = w.t + (weapon.ranged ? 25 : 18);
        r.lastStrike = w.t;
        r.dx = player.x - r.x;
        r.dy = player.y - r.y;
        if (weapon.ranged) {
          r.quiver--;
          emit(w, {
            type: "arrow",
            zone: alarm.zone,
            x: r.x,
            y: r.y,
            to: { x: player.x, y: player.y },
          });
        }
        if (!weapon.unarmed) wearKit(r, weapon.backup ? "backup" : "weapon");
        if (w.t >= player.invulnerable) {
          const damage = hurtPlayer(
            player,
            Math.max(1, Math.round(stats.damage * (weapon.unarmed ? 0.2 : 1))),
          );
          emit(w, {
            type: "hurt",
            x: player.x,
            y: player.y,
            zone: alarm.zone,
            player: player.id,
            damage,
          });
        }
        socialEvent(w, "defend", residentId(owner, r), alarm.victim, alarm);
      }
    }
    return true;
  }
  if (gap > 190) return false;
  r.status = "Fleeing";
  approach(owner, r, retreat(r, player, 90), 5);
  return true;
}

export function tickCivilians(w: World) {
  if (w.pvp !== undefined) return;
  const p = w.players[0],
    state = p?.civilian;
  if (!state) return;
  const a = state.alarm;
  if (
    a &&
    (a.until <= w.t || p.dead || actorId(p) !== a.actor || a.zone !== p.zone)
  )
    delete state.alarm;
  for (const [key, c] of Object.entries(state.contacts)) {
    if (!c.hp || !c.fleeUntil) continue;
    const alarm = state.alarm;
    if (alarm && c.fleeUntil > w.t && alarm.victim === c.id) {
      if (dist(c, p) < 185) Object.assign(c, retreat(c, p, 2));
    } else {
      const home = anchor(key),
        gap = dist(home, c);
      if (gap < 2) {
        c.x = home.x;
        c.y = home.y;
        delete c.fleeUntil;
      } else {
        c.x += (home.x - c.x) / gap;
        c.y += (home.y - c.y) / gap;
      }
    }
  }
}
