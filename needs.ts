import { recoverResident } from "./tactics.ts";
import { cold } from "./seasons.ts";
import { type FoodSkills, durationBonus, fasting, train, endFast } from "./food-skills.ts";
import { emptyPantry, type Diet, appetite, nourish, portion, type Food } from "./pantry.ts";
import { workCrew } from "./residents.ts";
import { atHome } from "./inventory.ts";
import { homeMeals, takeMeal } from "./storage.ts";
import type { Resident } from "./residents.ts";
import { dist, interactionReach, note, type Player, type World } from "./world.ts";

import {
  effortRates,
  playerActivity,
  residentActivity,
  restCost,
} from "./activity.ts";
import { dayTicks, hourTicks, hungry } from "./clock.ts";
export { dayTicks };
export { hungry, hungerRate } from "./clock.ts";
export const hungerInterval = dayTicks / (100 - hungry);
// Stagger the initial partial intervals of same-tick arrivals and old towns.
export const hungerOffset = (id: number) => (id * 37) % hungerInterval;
const damageInterval = 100;
const sampleTicks = dayTicks / 10;

export function foodState() {
  return { foodSkills:undefined as FoodSkills|undefined,pantry:emptyPantry(),diet:undefined as Diet|undefined,foodLog: { ticks: 0, bins: [] as number[], spent: [] as number[] } };
}

// Each person carries their own partial interval through job changes and saves.
// While hungry, try again as soon as food arrives, even between hunger ticks.
function advance(
  person: Player | Resident,
  town: Player,
  player: boolean,
  cost: number,
) {
  if (person.hp <= 0) return;
  // Thirty seconds of smoothing keeps forecasts stable between swings.
  cost=appetite(person,cost)/durationBonus(person)*(cold(town,player?undefined:person as Resident)?1.25:1);
  const recent = person.exertion ?? 0;
  if (recent || cost > 1) person.exertion = recent + (Math.max(0,cost - 1) - recent) / 600;
  person.hungerTicks =
    Math.round((person.hungerTicks + (person.hunger ? cost : 1)) * 1000000) /
    1000000;
  if (person.hunger > 0 && person.hungerTicks >= hungerInterval) {
    person.hunger--;
    person.hungerTicks = person.hunger
      ? person.hungerTicks - hungerInterval
      : 0;
  }
  if (person.hunger > hungry) return;
  if(!player||!fasting(person))feed(person, town, player);
}
function feed(person: Player | Resident, town: Player, player: boolean) {
  let food: Food="ration";
  const traveller = ("assignment" in person && person.assignment || "companion" in person && person.companion) && person.escort?.zone !== town.name ? person : undefined;
  const meal = traveller?.personal?.findIndex(slot=>slot?.id==="food") ?? -1;
  if (traveller && meal>=0) {
    const slots = traveller.personal!;
    const first=traveller.packedMeals?.[0];if(first){food=first.food;if(!--first.count)traveller.packedMeals!.shift();}
    if (!--slots[meal]!.amount) slots[meal]=null;
    const ledger=traveller.companion?.gathered;
    if (ledger?.food && !--ledger.food)delete ledger.food;
  }
  else if (traveller && !town.dead && traveller.escort?.zone===town.zone && dist(town,traveller)<interactionReach && town.food>0) {food=portion(town,"pack");town.food--;}
  else if (!traveller && (!player || atHome(town)) && homeMeals(town)>0 && !(player && town.food && town.pantry.pack[0]?.born < town.pantry.shelf[0]?.born)) {
    food=portion(town,"shelf");takeMeal(town);
  }
  else if (player && town.food > 0) {food=portion(town,"pack");town.food--;}
  else {
    if (person.hunger === 0 && person.hungerTicks >= damageInterval) {
      person.hp = Math.max(1, person.hp - 1);
      person.hungerTicks = 0;
    }
    return;
  }
  nourish(person,food);
}

// A newly available meal restores movement on this tick, before work is measured.
export function feedBeforeMovement(p: Player) {
  if (
    !p.dead && !fasting(p) &&
    p.hunger <= hungry &&
    (p.food > 0 || (atHome(p) && homeMeals(p) > 0))
  )
    feed(p, p, true);
}
export function tickResidentNeeds(p: Player, r: Resident, t = 0) {
  recoverResident(r,t);
  const activity = residentActivity(r, t);
  const rates = effortRates(r, activity);
  r.rest =
    activity === "Sleeping"
      ? Math.min(100, (r.rest ?? 100) + (r.bed ? 10 : 6) / hourTicks)
      : Math.max(0, (r.rest ?? 100) - restCost(t) * rates.rest);
  advance(r, p, false, rates.hunger);
}

// Count deliveries, never deposits from the pack. Keep ten calendar bins
// instead of a per-tick or per-resident history in saves and network snapshots.
function record(bins: number[], amount: number) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return;
  if (!bins.length) bins.push(0);
  bins[bins.length - 1] += amount;
}

export function trackFood(p: Player, amount: number) {
  record(p.foodLog.bins, amount);
}

// Recruitment gifts, construction, healing and other spending are a separate
// trend. They do not change the number of mouths or the daily meal forecast.
export function trackSpending(p: Player, amount: number) {
  record(p.foodLog.spent, amount);
}

export function foodForecast(p: Player) {
  const home = atHome(p);
  const mouths=workCrew(p).filter(r=>!r.fallen && !r.assignment && (!r.companion || r.escort?.zone===p.name));
  const extra = mouths.reduce(
    (total, r) => total + (r.exertion ?? 0),
    home ? (p.exertion ?? 0) : 0,
  );
  const daily = mouths.length + Number(home) + Math.round(extra * 10) / 10;
  const reserve = Math.ceil(daily * p.foodReserve);
  const { ticks, bins, spent } = p.foodLog;
  const window =
    ticks <= dayTicks
      ? ticks
      : dayTicks - sampleTicks + ((ticks - 1) % sampleTicks) + 1;
  // Don't turn one early delivery into thousands of projected meals.
  const perDay = (log: number[]) =>
    Math.round(
      (log.reduce((sum, amount) => sum + amount, 0) * dayTicks) /
        Math.max(dayTicks / 5, window),
    );
  const production = perDay(bins);
  const net = Math.round((production - daily) * 10) / 10;
  const drain = Math.max(0, -net);
  return {
    daily,
    reserve,
    low: p.storage.food < reserve,
    hungry:
      Number(home && p.hunger <= hungry) +
      mouths.filter((r) => r.hunger <= hungry).length,
    days: drain ? p.storage.food / drain : Infinity,
    production,
    net,
    drain,
    spending: perDay(spent),
  };
}
export function tickPlayerNeeds(w: World, p: Player, online = true) {
  if (!online) return;
  const log = p.foodLog;
  if (log.ticks && log.ticks % sampleTicks === 0) {
    for (const bins of [log.bins, log.spent]) {
      bins.push(0);
      if (bins.length > 10) bins.shift();
    }
  }
  log.ticks++;
  if (p.dead){endFast(p);return;}
  const before = p.hunger;
  advance(p, p, true, effortRates(p, playerActivity(p, w.t)).hunger);
  const reward=train(p,w.t);if(reward)note(w,p,reward);
  if (!fasting(p)&&p.hunger === hungry && before > hungry)
    note(
      w,
      p,
      atHome(p)
        ? "Hungry · Find food for your pack or town storage"
        : "Hungry · Carry food or return home",
    );
  if (!p.hunger && before) note(w, p, "Starving · Eat soon to stop losing HP");
}
