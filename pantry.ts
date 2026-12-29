import { recordCraft } from "./rival-activity.ts";
import {
  ate,
  feast,
  fasting,
  fullnessLimit,
  trainingPanel,
  toggleFast,
  validFoodSkills,
} from "./food-skills.ts";
import { atHome, accessible, spend } from "./inventory.ts";
import { cookingFire } from "./camp-cooking.ts";
import type { Player, World } from "./world.ts";
import type { Resident } from "./residents.ts";
import { dayTicks, hourTicks } from "./clock.ts";

// Fullness, extra time between hunger points (%) and duration in game hours.
// The existing food counters remain authoritative for quests and transfers.
const dishes = {
  ration: ["Travel ration", 100, 0, 0],
  mushroom: ["Mushrooms", 65, 5, 4],
  herb: ["Herbs", 55, 10, 6],
  grain: ["Grain", 75, 10, 6],
  peas: ["Field peas", 75, 10, 6],
  honey: ["Honey", 40, 30, 3],
  rawMeat: ["Raw meat", 35, 0, 0],
  roast: ["Roast meat", 80, 25, 8],
  dried: ["Dried food", 70, 20, 6],
  smoked: ["Smoked food", 85, 30, 8],
  stew: ["Stew", 95, 45, 12],
  flatbread: ["Flatbread", 85, 35, 10],
} as const;
export type Food = keyof typeof dishes;
export type Batch = { food: Food; count: number; born: number; cold?: number };
export type Diet = { meal?: Food; remaining: number };
type Person = Player | Resident;
type Place = "pack" | "shelf";
type Stock = Record<Place, Batch[]>;
export type Pantry = Stock & {
  rawMeat?: Stock;
  honey?: Stock;
  cellar?: boolean;
  spoiled?: number;
};
const days: Record<Food, number> = {
  mushroom: 2,
  herb: 3,
  grain: 5,
  peas: 5,
  roast: 3,
  rawMeat: 2,
  stew: 2,
  flatbread: 4,
  dried: 7,
  smoked: 7,
  ration: 14,
  honey: 28,
};
const left = (b: Batch, t: number) =>
  days[b.food] * dayTicks - (t - b.born) + (b.cold ?? 0) / 2;
const ingredients = ["rawMeat", "honey"] as const;

export const emptyPantry = (): Pantry => ({ pack: [], shelf: [] });
function validFood(key: string): key is Food {
  return Object.hasOwn(dishes, key);
}
const total = (list: Batch[]) => list.reduce((n, b) => n + b.count, 0);
function put(
  list: Batch[],
  food: Food,
  count: number,
  born: number,
  cold?: number,
) {
  if (count <= 0) return;
  const b = list.find(
    (b) => b.food === food && b.born === born && b.cold === cold,
  );
  if (b) b.count += count;
  else list.push({ food, count, born, ...(cold ? { cold } : {}) });
  list.sort((a, b) => a.born - b.born);
}
function take(list: Batch[], n: number, to?: Batch[]) {
  while (n > 0 && list.length) {
    const first = list[0],
      amount = Math.min(n, first.count);
    if (to) put(to, first.food, amount, first.born, first.cold);
    first.count -= amount;
    n -= amount;
    if (!first.count) list.shift();
  }
}
function reconcile(
  { pack, shelf }: Stock,
  bag: number,
  stored: number,
  food: Food,
  t: number,
) {
  let a = bag - total(pack),
    b = stored - total(shelf);
  if (!a && !b) return;
  if (a > 0 && b < 0) {
    const n = Math.min(a, -b);
    take(shelf, n, pack);
    a -= n;
    b += n;
  }
  if (b > 0 && a < 0) {
    const n = Math.min(b, -a);
    take(pack, n, shelf);
    a += n;
    b -= n;
  }
  if (a < 0) take(pack, -a);
  else if (a) put(pack, food, a, t);
  if (b < 0) take(shelf, -b);
  else if (b) put(shelf, food, b, t);
}
export function syncPantry(p: Player, t = 0) {
  const a = p.pantry;
  reconcile(a, p.food, p.storage.food + (p.pending?.food ?? 0), "ration", t);
  if (a.rawMeat || p.rawMeat || p.storage.rawMeat || p.pending?.rawMeat)
    reconcile(
      (a.rawMeat ??= emptyPantry()),
      p.rawMeat,
      p.storage.rawMeat + (p.pending?.rawMeat ?? 0),
      "rawMeat",
      t,
    );
  if (p.field && (a.honey || p.field.pouch.honey || p.field.store.honey))
    reconcile(
      (a.honey ??= emptyPantry()),
      p.field.pouch.honey ?? 0,
      p.field.store.honey ?? 0,
      "honey",
      t,
    );
}
export function dropMeals(p: Player, id: "food" | "rawMeat", n: number) {
  const out: Batch[] = [];
  take((id === "food" ? p.pantry : p.pantry.rawMeat!).pack, n, out);
  return out;
}
export function recoverMeals(
  p: Player,
  id: "food" | "rawMeat",
  from: Batch[],
  n: number,
) {
  take(
    from,
    n,
    (id === "food" ? p.pantry : (p.pantry.rawMeat ??= emptyPantry())).pack,
  );
}
function expire(list: Batch[], t: number, cold = false) {
  let lost = 0;
  for (let i = list.length - 1; i >= 0; i--) {
    const b = list[i];
    if (cold) b.cold = (b.cold ?? 0) + 1;
    if (left(b, t) <= 0) {
      lost += b.count;
      list.splice(i, 1);
    }
  }
  return lost;
}
export function spoilDrops(w: World) {
  for (let i = w.drops.length - 1; i >= 0; i--) {
    const d = w.drops[i];
    if (!d.meals) continue;
    d.amount -= expire(d.meals, w.t);
    if (!d.amount) w.drops.splice(i, 1);
  }
}
export function freezePantry(p: Player) {
  const a = p.pantry;
  for (const stock of [a, a.rawMeat, a.honey])
    if (stock)
      for (const list of [stock.pack, stock.shelf])
        for (const b of list) b.born++;
  for (const r of [...p.residents, ...(p.founder ? [p.founder] : [])])
    for (const list of [r.packedMeals, r.packedMeat])
      if (list) for (const b of list) b.born++;
}
export function spoil(p: Player, t: number) {
  syncPantry(p, t);
  const a = p.pantry;
  let lost = 0;
  for (const k of ["food", ...ingredients] as const) {
    const stock = k === "food" ? a : a[k];
    if (!stock) continue;
    const bag = expire(stock.pack, t),
      stored = expire(stock.shelf, t, a.cellar);
    if (!bag && !stored) continue;
    lost += bag + stored;
    if (k === "honey") {
      if (bag) p.field.pouch.honey! -= bag;
      if (stored) p.field.store.honey! -= stored;
    } else {
      if (bag) p[k] -= bag;
      const n = Math.min(p.storage[k], stored);
      p.storage[k] -= n;
      p.pending[k] -= stored - n;
    }
  }
  function packed(r: Resident) {
    for (const k of ["food", "rawMeat"] as const) {
      const list = k === "food" ? r.packedMeals : r.packedMeat;
      if (!list?.length) continue;
      let n = expire(list, t);
      if (!n) continue;
      for (const slots of [r.personal, r.body?.reserve]) {
        if (!slots) continue;
        for (let i = 0; i < slots.length && n; i++) {
          const slot = slots[i];
          if (slot?.id !== k) continue;
          const count = Math.min(n, slot.amount);
          n -= count;
          slot.amount -= count;
          lost += count;
          if (!slot.amount) slots[i] = null;
        }
      }
    }
  }
  for (const r of p.residents) packed(r);
  if (p.founder) packed(p.founder);
  if (lost) a.spoiled = (a.spoiled ?? 0) + lost;
  return lost;
}
export function restorePantry(p: Player, t: number) {
  p.pantry ??= emptyPantry();
  const a = p.pantry;
  if (
    (a.cellar !== undefined && typeof a.cellar !== "boolean") ||
    !Number.isSafeInteger(a.spoiled ?? 0) ||
    (a.spoiled ?? 0) < 0
  )
    throw Error("Invalid cellar");
  for (const list of [
    a.pack,
    a.shelf,
    ...ingredients.flatMap((k) => (a[k] ? [a[k].pack, a[k].shelf] : [])),
    ...[...p.residents, ...(p.founder ? [p.founder] : [])].flatMap((r) => [
      r.packedMeals ?? [],
      r.packedMeat ?? [],
    ]),
  ]) {
    if (
      !Array.isArray(list) ||
      !list.every(
        (b) =>
          b &&
          validFood(b.food) &&
          Number.isSafeInteger(b.count) &&
          b.count > 0 &&
          Number.isSafeInteger(b.born) &&
          b.born >= 0 &&
          b.born <= t &&
          Number.isSafeInteger(b.cold ?? 0) &&
          (b.cold ?? 0) >= 0 &&
          (b.cold ?? 0) <= t - b.born,
      )
    )
      throw Error("Invalid food batch");
  }
  for (const person of [p, ...p.residents, ...(p.founder ? [p.founder] : [])]) {
    if (!validFoodSkills(person, t)) throw Error("Invalid food skills");
    const d = person.diet;
    if (
      d &&
      (!d.meal ||
        !validFood(d.meal) ||
        !Number.isSafeInteger(d.remaining) ||
        d.remaining < 0 ||
        d.remaining > 24 * hourTicks)
    )
      throw Error("Invalid satiation");
  }
  syncPantry(p, t);
}
// Call before incrementing the physical count. Never award food here.
export function labelFood(
  p: Player,
  t: number,
  place: Place,
  food: Food,
  count: number,
) {
  syncPantry(p, t);
  put(p.pantry[place], food, count, t);
}
export function portion(p: Player, place: Place) {
  syncPantry(p);
  const food = p.pantry[place][0]?.food ?? "ration";
  take(p.pantry[place], 1);
  return food;
}
export function nourish(person: Person, food: Food) {
  const [, full, , hours] = dishes[food];
  person.hunger = Math.min(fullnessLimit(person), person.hunger + full);
  ate(person);
  person.hungerTicks = 0;
  person.diet = { meal: food, remaining: hours * hourTicks };
}
export function appetite(person: Person, cost: number) {
  const d = person.diet;
  if (d?.meal && d.remaining > 0) {
    d.remaining--;
    return cost / (1 + dishes[d.meal][2] / 100);
  }
  return cost;
}
function oldest(p: Player, choices: Food[]) {
  let result: { place: Place; b: Batch } | undefined;
  for (const place of ["shelf", "pack"] as const) {
    if (place === "shelf" && !atHome(p)) continue;
    const b = p.pantry[place].find((b) => choices.includes(b.food));
    if (b && (!result || result.b.born > b.born)) result = { place, b };
  }
  return result;
}
function consume(p: Player, food: Food) {
  if (food === "rawMeat") return spend(p, { rawMeat: 1 });
  if (food === "honey") {
    const source = p.field.pouch.honey
      ? p.field.pouch
      : atHome(p)
        ? p.field.store
        : undefined;
    if (!source?.honey) return false;
    source.honey--;
    return true;
  }
  const selected = oldest(p, [food]);
  if (!selected) return false;
  const { place, b } = selected;
  if (place === "pack") p.food--;
  else if (p.storage.food) p.storage.food--;
  else p.pending.food--;
  if (!--b.count) p.pantry[place].splice(p.pantry[place].indexOf(b), 1);
  return true;
}
export function foodCommand(w: World, p: Player, op: string, key: string) {
  syncPantry(p, w.t);
  if (op === "fast") return toggleFast(p, w.t);
  if (op === "feast")
    return feast(p, w.t, () => {
      const selected = oldest(p, Object.keys(dishes) as Food[]);
      return !!selected && consume(p, selected.b.food);
    });
  if (op === "meal") {
    if (!validFood(key) || p.hunger >= fullnessLimit(p) || !consume(p, key))
      return "Choose available food while hungry";
    nourish(p, key);
    return dishes[key][0] + " · " + p.hunger + " fullness";
  }
  if (key === "cellar") {
    if (p.pantry.cellar) return "Cellar already built";
    if (!accessible(p)) return "Build a cellar at town storage";
    if (!spend(p, { wood: 10, stone: 15 })) return "Need 10 wood and 15 stone";
    p.pantry.cellar = true;
    return "Cellar built · town food ages half as quickly";
  }
  if (
    key !== "stew" &&
    key !== "flatbread" &&
    key !== "dried" &&
    key !== "smoked"
  )
    return "Unknown dish";
  if (key !== "dried" && !cookingFire(p))
    return "Stand beside a fueled campfire";
  const sources: Food[] =
    key === "stew"
      ? ["mushroom"]
      : key === "flatbread"
        ? ["grain"]
        : key === "smoked"
          ? ["roast"]
          : ["mushroom", "herb", "grain", "peas"];
  const selected = oldest(p, sources);
  if (!selected) return "Need " + sources.map((k) => dishes[k][0]).join(" or ");
  // Convert in place. No free slot needed and the physical count never changes.
  const { place, b } = selected,
    list = p.pantry[place];
  if (!--b.count) list.splice(list.indexOf(b), 1);
  recordCraft(p, true);
  put(list, key, 1, w.t);
  return "Made " + dishes[key][0];
}
function mealIcon(food: Food) {
  if(food==="peas")return '<svg class="meal-art" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 23Q7 8 30 5Q23 29 3 23Z" fill="#568342" stroke="#314328" stroke-width="2"/><g fill="#bddc65" stroke="#385a27"><circle cx="10" cy="19" r="4"/><circle cx="16" cy="15" r="4"/><circle cx="23" cy="11" r="4"/></g></svg>';
  const asset =
    food === "grain"
      ? "straw-sheaves"
      : food === "mushroom" ||
          food === "honey" ||
          food === "rawMeat" ||
          food === "herb"
        ? food
        : null;
  if (asset) return `<img class="meal-art" alt="" src="/art/${asset}.webp">`;
  const bread =
    '<path d="M3 18Q1 10 14 7T29 17Q27 27 11 25Q4 24 3 18Z" fill="#cf833a"/><path d="M4 15Q9 5 24 10M10 15l4-5m3 6 5-6" stroke="#ffe6a0"/>';
  const meat =
    '<path d="m20 12 7-8q5 0 3 5l-7 7" fill="#f7e4bc"/><path fill="#a94e2c" d="M5 14Q14 4 22 12Q29 22 15 27Q1 30 5 14Z"/><path d="m9 14 7 6m-2-9 7 6" stroke="#f79d54"/>';
  const bowl =
    '<path fill="#a45d39" d="M2 14Q5 33 23 26L30 14Z"/><ellipse cx="16" cy="14" rx="14" ry="6" fill="#ffcc68"/><path d="M8 13h4m7 2h4m-9-4h3" stroke="#78832a"/>';
  const dried =
    '<path fill="#be6b37" d="M4 13 19 6l4 5-14 9Zm4 9 17-10 3 5-15 10Z"/><path d="m10 13 3 3m5 1 3 4" stroke="#ffda88"/>';
  const steam =
    '<path stroke="#fdf2cb" fill="none" d="M10 9Q6 5 10 2m6 6q-3-4 0-6"/>';
  const shape =
    food === "stew"
      ? bowl + steam
      : food === "dried"
        ? dried
        : food === "smoked"
          ? meat + steam
          : food === "roast"
            ? meat
            : food === "ration"
              ? bread + '<path d="M16 7v18" stroke="#9e502a" stroke-width="4"/>'
              : bread;
  return `<svg class="meal-art" viewBox="0 0 32 32" stroke="#532d1d" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${shape}</svg>`;
}
export function pantryPanel(w: World, p: Player) {
  const list = [...p.pantry.pack, ...(atHome(p) ? p.pantry.shelf : [])];
  const cards = (Object.keys(dishes) as Food[])
    .map((k) => {
      const count =
        k === "honey"
          ? (p.field.pouch.honey ?? 0) +
            (atHome(p) ? (p.field.store.honey ?? 0) : 0)
          : k === "rawMeat"
            ? p.rawMeat + (atHome(p) ? p.storage.rawMeat : 0)
            : total(list.filter((b) => b.food === k));
      const [name, full, power, hours] = dishes[k];
      const stock = k === "rawMeat" || k === "honey" ? p.pantry[k] : p.pantry;
      const remaining = stock
        ? Math.min(
            ...stock.pack.filter((b) => b.food === k).map((b) => left(b, w.t)),
            ...(atHome(p)
              ? stock.shelf
                  .filter((b) => b.food === k)
                  .map((b) => left(b, w.t) * (p.pantry.cellar ? 2 : 1))
              : []),
          )
        : Infinity;
      const life = Number.isFinite(remaining)
        ? remaining <= 0
          ? "<br>Spoils on the next tick"
          : "<br>First spoils in " + Math.ceil(remaining / hourTicks) + "h"
        : "";
      return count
        ? `<section><div>${mealIcon(k)}<strong>${name} ×${count}</strong><br>+${full} fullness${power ? " · +" + power + "% lasting power for " + hours + "h" : ""}${life}</div><button data-op="meal:${k}" ${p.hunger >= fullnessLimit(p) ? "disabled" : ""}>Eat</button></section>`
        : "";
    })
    .join("");
  const d = p.diet;
  return `<details class="pantry" data-scroll="pantry"><summary>Meals · ${p.hunger}/${fullnessLimit(p)}${d?.meal && d.remaining ? " · " + dishes[d.meal][0] + " · " + Math.ceil(d.remaining / hourTicks) + "h left" : ""}</summary>
 <p>${fasting(p) ? "Fasting · Automatic meals paused." : "At 25 hunger, a meal is taken automatically."} Home supplies are available in town. Eating for fullness does not heal injuries.</p>
 ${cards || "<p>No meals here.</p>"}<p>Dry produce anywhere. Dried and smoked food keep for 7 days.</p><button data-op="cookMeal:dried">Dry mushrooms, herbs, grain or peas</button><p>At a fueled campfire</p><button data-op="cookMeal:smoked">Smoke roast meat</button>
 <button data-op="cookMeal:stew">Mushrooms → stew</button> <button data-op="cookMeal:flatbread">Grain → flatbread</button><p>${p.pantry.cellar ? "Cellar · stored food ages at half speed" : '<button data-op="cookMeal:cellar">Build cellar · 10 wood + 15 stone</button>'} · ${p.pantry.spoiled ?? 0} spoiled</p>${trainingPanel(p, w.t)}</details>`;
}
