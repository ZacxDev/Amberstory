import { dayTicks, seasonAt, seasonDays, yearDays } from "./clock.ts";
import { homeCapacity, structureUid, playerHome } from "./construction.ts";
import type { Player, World } from "./world.ts";
import type { Resident } from "./residents.ts";

export type Hearths = {
  day: number;
  winter: boolean;
  heated: number[];
  burnt: number;
};
export const season = (w: World) => seasonAt(w.t - w.spring);
export function restoreSeasons(w: World) {
  // Migrate at the current dawn. Absolute deadlines, encounters and work stay put.
  w.spring ??= w.t - (w.t % dayTicks);
  if (
    !Number.isSafeInteger(w.spring) ||
    w.spring < 0 ||
    w.spring > w.t ||
    w.spring % dayTicks
  )
    throw Error("Invalid calendar");
  for (const p of w.players) {
    const h = p.hearths;
    if (
      h &&
      (!Number.isSafeInteger(h.day) ||
        h.day < 0 ||
        h.day > Math.floor(w.t / dayTicks) ||
        !Number.isSafeInteger(h.burnt) ||
        h.burnt < 0 ||
        !Array.isArray(h.heated) ||
        !h.heated.every(Number.isSafeInteger) ||
        new Set(h.heated).size !== h.heated.length)
    )
      throw Error("Invalid firewood");
  }
}
export function heatHomes(w: World, p: Player) {
  if (season(w) !== "Winter") {
    if (p.hearths?.winter) {
      p.hearths.heated = [];
      p.hearths.winter = false;
    }
    return;
  }
  const day = Math.floor(w.t / dayTicks);
  if (p.hearths?.day !== day)
    p.hearths = { day, winter: true, heated: [], burnt: p.hearths?.burnt ?? 0 };
  const h = p.hearths;
  if (!p.storage.wood) return;
  for (const b of p.buildings) {
    if (!p.storage.wood) break;
    if (!homeCapacity(b)) continue;
    const id = structureUid(b);
    if (h.heated.includes(id)) continue;
    h.heated.push(id);
    h.burnt++;
    p.storage.wood--;
  }
}
export function cold(p: Player, r?: Resident) {
  const h = p.hearths;
  if (!h?.winter) return false;
  if (r)
    return (
      (r.escort?.zone ?? p.name) !== p.name ||
      !r.bed ||
      !h.heated.includes(r.home)
    );
  if (p.zone.split("/")[0] !== p.name) return true;
  const home = playerHome(p) ?? p.buildings.find((b) => homeCapacity(b) > 0);
  return !home || !h.heated.includes(structureUid(home));
}
// Seven days of dried portions, with a margin for long shifts and combat.
// This is planning advice only. Actual consumption still follows needs.ts.
export function winterPlan(w: World, p: Player) {
  const date = Math.floor((w.t - w.spring) / dayTicks) % yearDays;
  const days = Math.min(seasonDays, yearDays - date);
  const homes = p.buildings.filter((b) => homeCapacity(b) > 0).length;
  const meals = Math.ceil((p.residents.length + 1) * days * 1.5);
  return { days, meals, wood: homes * days };
}
export function seasonText(w: World, p: Player) {
  const homes = p.buildings.filter((b) => homeCapacity(b) > 0);
  const plan = winterPlan(w, p);
  const preserved = preservedMeals(p);
  const advice = `Winter target · ${preserved}/${plan.meals} stored rations or preserved meals for ${plan.days} days. Dry produce in the pantry. A cellar doubles shelf life.`;
  return season(w) === "Winter"
    ? `Winter · ${homes.filter((b) => p.hearths?.heated.includes(structureUid(b))).length}/${homes.length} homes warm · ${p.storage.wood} wood stored. ${cold(p) ? "Cold · Hunger rises 25% faster." : "Warm at home."} Each home burns one stored wood per day. Farms pause and wild food is scarce. ${advice}`
    : `Winter in ${21 - (Math.floor((w.t - w.spring) / dayTicks) % 28)} days · Store ${plan.wood} wood for heating. Farms pause in winter. ${advice}`;
}
export function preservedMeals(p: Player) {
  return p.pantry.shelf.reduce(
    (n, b) =>
      n +
      (b.food === "dried" || b.food === "smoked" || b.food === "ration"
        ? b.count
        : 0),
    0,
  );
}
