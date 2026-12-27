import { dayTicks, hourTicks, hungry } from "./clock.ts";
import type { Player } from "./world.ts";

// Each award closes two independent gates. Only the controlled member
// advances a fast or records the required change of appetite.
export type FoodSkills = {
  gluttony: number;
  fasting: number;
  feastAt?: number;
  fastAt?: number;
  emptied?: boolean;
  refed?: boolean;
  consecutive?: number;
};
type Eater = { hunger: number; foodSkills?: FoodSkills };
export const fullnessLimit = (p: Eater) =>
  100 + 10 * (p.foodSkills?.gluttony ?? 0);
export const durationBonus = (p: Eater) =>
  1 + (p.foodSkills?.fasting ?? 0) / 20;
export const fasting = (p: Eater) => p.foodSkills?.consecutive !== undefined;
function skills(p: Player) {
  return (p.foodSkills ??= { gluttony: 0, fasting: 0 });
}
export function validFoodSkills(p: Eater, t: number) {
  const s = p.foodSkills;
  if (!s) return s === undefined && p.hunger <= 100;
  const bounded = (n: number, max: number) =>
    Number.isSafeInteger(n) && n >= 0 && n <= max;
  return (
    bounded(s.gluttony, 5) &&
    bounded(s.fasting, 5) &&
    [s.emptied, s.refed].every(
      (x) => x === undefined || typeof x === "boolean",
    ) &&
    (s.consecutive === undefined ||
      bounded(s.consecutive, 6 * hourTicks - 1)) &&
    (s.gluttony ? bounded(s.feastAt!, t) : s.feastAt === undefined) &&
    (s.fasting ? bounded(s.fastAt!, t) : s.fastAt === undefined) &&
    p.hunger <= fullnessLimit(p)
  );
}
export function endFast(p: Eater) {
  if (p.foodSkills) delete p.foodSkills.consecutive;
}
export function ate(p: Eater) {
  endFast(p);
  if (p.foodSkills?.fasting && p.hunger > 75) p.foodSkills.refed = true;
}
function feastReady(p: Eater, t: number) {
  const s = p.foodSkills;
  return (
    p.hunger >= fullnessLimit(p) &&
    (!s ||
      !s.gluttony ||
      (s.gluttony < 5 && s.emptied && t - s.feastAt! >= dayTicks))
  );
}
function fastReady(p: Eater, t: number) {
  const s = p.foodSkills;
  return (
    !s ||
    !s.fasting ||
    (s.fasting < 5 && s.refed && t - s.fastAt! >= 2 * dayTicks)
  );
}
export function feast(p: Player, t: number, pay: () => boolean) {
  if (p.bot || !feastReady(p, t))
    return "Fill up first and check the Gluttony requirements";
  if (!pay()) return "Need an extra portion";
  const s = skills(p);
  s.gluttony++;
  s.feastAt = t;
  s.emptied = false;
  p.hunger = fullnessLimit(p);
  p.hungerTicks = 0;
  ate(p);
  return "Gluttony · Capacity " + p.hunger + " · Slower above 100";
}
export function toggleFast(p: Player, t: number) {
  if (fasting(p)) {
    endFast(p);
    return "Fast ended · Automatic meals on";
  }
  if (p.bot || !p.hunger || !fastReady(p, t))
    return "Check the Fasting requirements";
  skills(p).consecutive = 0;
  return "Fasting · Automatic meals off";
}
export function train(p: Player, t: number) {
  const s = p.foodSkills;
  if (!s || p.bot) return;
  if (s.gluttony && p.hunger < 50) s.emptied = true;
  if (s.consecutive === undefined) return;
  if (!p.hunger || p.dead) {
    endFast(p);
    return "Fast ended without a reward";
  }
  if (p.hunger > hungry) {
    s.consecutive = 0;
    return;
  }
  if (++s.consecutive < 6 * hourTicks) return;
  endFast(p);
  if (!fastReady(p, t)) return;
  s.fasting++;
  s.fastAt = t;
  s.refed = false;
  return "Fasting · Meals last " + 5 * s.fasting + "% longer";
}
export function trainingPanel(p: Player, t: number) {
  const s = p.foodSkills;
  const wait = (at: number | undefined, days: number) =>
    at === undefined
      ? ""
      : Math.ceil((at + days * dayTicks - t) / hourTicks) > 0
        ? " · Wait " + Math.ceil((at + days * dayTicks - t) / hourTicks) + "h"
        : "";
  return `<p><b>Gluttony · ${s?.gluttony ?? 0}/5</b> · Capacity ${fullnessLimit(p)}. Eat one extra portion at full hunger for +10 capacity. Movement slows above 100.${s?.gluttony && s.gluttony < 5 ? (s.emptied ? "" : " Drop below 50 before training again.") + wait(s.feastAt, 1) : ""}</p>
 <button data-op="feast" ${feastReady(p, t) ? "" : "disabled"}>Eat an extra portion</button>
 <p><b>Fasting · ${s?.fasting ?? 0}/5</b> · Meals last ${(s?.fasting ?? 0) * 5}% longer. Stay at 1–25 hunger for six continuous hours. Hunger weakens you. Eating, switching characters or reaching zero ends the fast.${s?.fasting && s.fasting < 5 ? (s.refed ? "" : " Eat above 75 before training again.") + wait(s.fastAt, 2) : ""}</p>
 <button data-op="fast" ${fasting(p) || (p.hunger && fastReady(p, t)) ? "" : "disabled"}>${fasting(p) ? "End fast · " + Math.floor((s!.consecutive! * 60) / hourTicks) + " / 360 min" : "Begin fast"}</button>`;
}
