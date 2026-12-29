import type { Player, World, Point } from "./world.ts";
import type { Resident } from "./residents.ts";
import { fitnessSaving, playerActivity } from "./activity.ts";
import { direction } from "./movement.ts";
import { emit } from "./feedback.ts";

export function tacticalState() {
  return {
    stamina: 100,
    staminaAt: -20,
    staminaTick: 0,
    workRest:false,
    guardSince: undefined as number | undefined,
    guardFacing: undefined as Point | undefined,
    guardReady: 0,
    counterUntil: 0,
    meleeReady: 0,
    meleeStart: 0,
    lastRoll: undefined as (Point & { at: number }) | undefined,
    lastCost: undefined as { amount: number; at: number } | undefined,
  };
}
const totals = () => ({
  spent: 0,
  denied: 0,
  exhausted: 0,
  counters: 0,
  blocked: 0,
  dodged: 0,
  taken: 0,
  work: 0,
});
type Totals = ReturnType<typeof totals>;
const sessions = new WeakMap<Player, Totals>();
function ledger(p: Player) {
  let a = sessions.get(p);
  if (!a) sessions.set(p, (a = totals()));
  return a;
}
export const effortReport = (p: Player) => ({
  ...ledger(p),
  spent: Math.round(ledger(p).spent),
});
export function recordLoss(p: Player, n: number) {
  ledger(p).taken += n;
}
export function workDone(p: Player) {
  ledger(p).work++;
}
const openings = new WeakMap<Player, object>();
const pressed = new WeakMap<Player, number>();
export function clearGuard(p: Player) {
  delete p.guardSince;
  delete p.guardFacing;
}
export function clearTactics(p: Player) {
  clearGuard(p);
  delete p.lastRoll;
  p.lastCost=undefined;
  p.counterUntil = 0;
  pressed.delete(p);
  openings.delete(p);
}
export function restoreTactics(w: World) {
  for (const p of w.players) {
    const cost=p.lastCost;
    clearTactics(p);
    if(cost && Number.isSafeInteger(cost.at)&&cost.at<=w.t&&Number.isFinite(cost.amount)&&cost.amount>=0&&cost.amount<=100)p.lastCost=cost;
    p.workRest = p.workRest === true;
    p.staminaTick??=w.t;
    if(!Number.isSafeInteger(p.staminaTick)||p.staminaTick>w.t)throw Error("Invalid stamina timing");
    for (const a of [p, ...(p.residents ?? []), p.founder]) {
      if (!a || (a!==p && a.stamina===undefined && a.staminaAt===undefined)) continue;
      a.stamina ??= 100;
      a.staminaAt ??= -20;
      if (
        !Number.isFinite(a.stamina) ||
        a.stamina < 0 ||
        a.stamina > 100 ||
        !Number.isSafeInteger(a.staminaAt) ||
        a.staminaAt > w.t
      )
        throw Error("Invalid stamina");
    }
    for (const k of ["guardReady", "meleeReady", "meleeStart"] as const) {
      p[k] ??= 0;
      if (!Number.isSafeInteger(p[k]) || p[k] < 0 || p[k] > w.t + 200)
        throw Error("Invalid combat timing");
    }
  }
}
// Refusing an action spends nothing and never postpones recovery.
export function spendEnergy(p: Player, t: number, cost: number, rest = 0) {
  // A few simulation drivers advance the clock by several ticks between
  // commands. Account for that gap without crediting a live frame twice.
  if (p.staminaTick < t - 1 && p.stamina < 100) {
    const elapsed = Math.max(0,t-1-Math.max(p.staminaTick,p.staminaAt+19));
    p.stamina=Math.min(100,p.stamina+elapsed*.8);
  }
  p.staminaTick=t;
  const factor = 1 - fitnessSaving(p);
  const amount = cost * factor;
  if (p.stamina + 1e-7 < amount) {
    ledger(p).denied++;
    return false;
  }
  p.stamina = Math.max(0, p.stamina - amount);
  p.staminaAt = t;
  p.rest = Math.max(0, p.rest - rest * factor);
  if (amount >= 1) p.lastCost = { at: t, amount: Math.round(amount) };
  ledger(p).spent += amount;
  return true;
}
export function workEnergy(p: Player, t: number, cost: number, rest: number) {
  if (p.workRest && p.stamina<25 && t-p.staminaTick<=1) return false;
  if (!spendEnergy(p,t,cost,rest)) {
    p.workRest=true;
    return false;
  }
  p.workRest=false;
  workDone(p);
  return true;
}
export function residentWork(
  r: Resident,
  t: number,
  cost: number,
  rest: number,
) {
  if ((r.stamina ?? 100) < cost) return false;
  r.stamina = (r.stamina ?? 100) - cost;
  r.staminaAt = t;
  r.rest = Math.max(0, r.rest - rest);
  return true;
}
export function recoverResident(r: Resident, t: number) {
  if ((r.stamina ?? 100) < 100 && t - (r.staminaAt ?? -20) >= 20)
    r.stamina = Math.min(100, r.stamina! + (r.moving ? 0.4 : 0.8));
}
export function tickTactics(w: World, p: Player) {
  p.staminaTick=w.t;
  if (p.dead || p.sleepUntil) {
    clearTactics(p);
    if (p.sleepUntil) p.stamina = 100;
    return;
  }
  if (p.stamina < 10) ledger(p).exhausted++;
  if (p.guardSince !== undefined) {
    if (!spendEnergy(p, w.t, 0.2)) {
      clearGuard(p);
      p.guardReady = w.t + 20;
    }
  } else if (p.stamina < 100 && w.t - p.staminaAt >= 20) {
    const walking = playerActivity(p, w.t) === "Walking";
    p.stamina = Math.min(100, p.stamina + (walking ? 0.4 : 0.8));
  }
  if (p.counterUntil && p.counterUntil < w.t) {
    p.counterUntil = 0;
    openings.delete(p);
    pressed.delete(p);
  }
}
export function guard(w: World, p: Player, on: boolean, x: number, y: number) {
  if (!on) {
    clearGuard(p);
    return;
  }
  if (
    p.dead ||
    p.sleepUntil ||
    p.cart.hitched ||
    p.stamina < 1 ||
    p.motion.rollUntil > w.t ||
    p.weaponMode === "ranged"
  )
    return;
  if (p.guardSince === undefined) {
    if (p.guardReady > w.t || p.meleeUntil > w.t) return;
    p.guardSince = w.t;
    p.guardReady = w.t + 13;
  }
  p.guardFacing =
    x || y ? direction(x, y) : (p.guardFacing ?? { ...p.motion.dir });
}
function opening(w: World, p: Player, enemy: object) {
  openings.set(p, enemy);
  pressed.delete(p);
  p.counterUntil = w.t + 12;
}
export function dodge(w: World, p: Player, enemy: object) {
  if (p.dead) return;
  ledger(p).dodged++;
  opening(w, p, enemy);
}
export function defend(
  w: World,
  p: Player,
  enemy: object,
  source: Point,
  heavy: boolean,
) {
  if (p.dead) return false;
  if (p.lastRoll && w.t - p.lastRoll.at < 7 && p.invulnerable > w.t) {
    dodge(w, p, enemy);
    return true;
  }
  if (p.guardSince === undefined || !p.guardFacing || p.invulnerable > w.t)
    return false;
  const dx = source.x - p.x,
    dy = (source.y - p.y) * 1.45;
  if (
    dx * p.guardFacing.x + dy * p.guardFacing.y * 1.45 <
    Math.hypot(dx, dy) * 0.5
  )
    return false;
  const timed = w.t - p.guardSince <= 6;
  if ((heavy && !timed) || !spendEnergy(p, w.t, timed ? 5 : 18)) {
    clearGuard(p);
    p.guardReady = w.t + 20;
    return false;
  }
  ledger(p).blocked++;
  if (timed) opening(w, p, enemy);
  emit(w, { type: "parry", zone: p.zone, x: p.x, y: p.y, player: p.id });
  return true;
}
export function counterPress(w: World, p: Player) {
  if (openings.has(p) && p.counterUntil >= w.t) pressed.set(p, w.t);
}
export function meleeCost(w: World, p: Player, enemy: object, cost: number) {
  const counter =
    openings.get(p) === enemy &&
    p.counterUntil >= w.t &&
    w.t - (pressed.get(p) ?? -100) <= 4;
  if (!spendEnergy(p, w.t, counter ? 5 : cost, 0.05)) return 0;
  clearGuard(p);
  pressed.delete(p);
  if (!counter) return 1;
  p.counterUntil = 0;
  openings.delete(p);
  ledger(p).counters++;
  if ("cd" in enemy && typeof enemy.cd === "number") {
    enemy.cd = Math.max(enemy.cd, w.t + 16);
    if ("threat" in enemy) delete enemy.threat;
  }
  return 1.75;
}

export function startEffort(p:Player, prior?:Totals){
 const next=totals();
 for(const k of Object.keys(next) as (keyof Totals)[]){
   const value=prior?.[k];
   if(typeof value==="number"&&Number.isFinite(value)&&value>=0)next[k]=value;
 }
 sessions.set(p,next);
}
