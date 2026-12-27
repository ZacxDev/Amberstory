import { atHome, roomFor, addStack, spend } from "./inventory.ts";
import { cookingFire } from "./camp-cooking.ts";
import type { Player, World } from "./world.ts";
import type { Resident } from "./residents.ts";
import { hourTicks } from "./clock.ts";

// Fullness, extra time between hunger points (%) and duration in game hours.
// The existing food counters remain authoritative for quests and transfers.
const dishes = {
  ration: ["Travel ration", 100, 0, 0],
  mushroom: ["Mushrooms", 65, 5, 4],
  herb: ["Herbs", 55, 10, 6],
  grain: ["Grain", 75, 10, 6],
  honey: ["Honey", 40, 30, 3],
  rawMeat: ["Raw meat", 35, 0, 0],
  roast: ["Roast meat", 80, 25, 8],
  dried: ["Dried food", 70, 20, 6],
  smoked: ["Smoked food", 85, 30, 8],
  stew: ["Stew", 95, 45, 12],
  flatbread: ["Flatbread", 85, 35, 10],
} as const;
export type Food = keyof typeof dishes;
export type Batch = { food: Food; count: number; born: number };
export type Diet = { meal?: Food; remaining: number };
type Person = Player | Resident;
export type Pantry = { pack: Batch[]; shelf: Batch[] };
export const emptyPantry = (): Pantry => ({ pack: [], shelf: [] });
function validFood(key: string): key is Food {
  return Object.hasOwn(dishes, key);
}
const total = (list: Batch[]) => list.reduce((n, b) => n + b.count, 0);
function put(list: Batch[], food: Food, count: number, born: number) {
  if (count <= 0) return;
  const b = list.find((b) => b.food === food && b.born === born);
  if (b) b.count += count;
  else list.push({ food, count, born });
  list.sort((a, b) => a.born - b.born);
}
function take(list: Batch[], n: number, to?: Batch[]) {
  while (n > 0 && list.length) {
    const first = list[0],
      amount = Math.min(n, first.count);
    if (to) put(to, first.food, amount, first.born);
    first.count -= amount;
    n -= amount;
    if (!first.count) list.shift();
  }
}
export function syncPantry(p: Player) {
  const { pack, shelf } = p.pantry;
  const bag = p.food,
    stored = p.storage.food + (p.pending?.food ?? 0);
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
  else if (a) put(pack, "ration", a, 0);
  if (b < 0) take(shelf, -b);
  else if (b) put(shelf, "ration", b, 0);
}
export function restorePantry(p: Player, t: number) {
  p.pantry ??= emptyPantry();
  for (const list of [p.pantry.pack, p.pantry.shelf]) {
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
          b.born <= t,
      )
    )
      throw Error("Invalid food batch");
  }
  for (const person of [p, ...p.residents, ...(p.founder ? [p.founder] : [])]) {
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
  syncPantry(p);
}
// Call before incrementing the physical count. Never award food here.
export function labelFood(
  p: Player,
  t: number,
  place: keyof Pantry,
  food: Food,
  count: number,
) {
  syncPantry(p);
  put(p.pantry[place], food, count, Math.floor(t / hourTicks) * hourTicks);
}
export function portion(p: Player, place: keyof Pantry) {
  syncPantry(p);
  const food = p.pantry[place][0]?.food ?? "ration";
  take(p.pantry[place], 1);
  return food;
}
export function nourish(person: Person, food: Food) {
  const [, full, , hours] = dishes[food];
  person.hunger = Math.min(100, person.hunger + full);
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
  for (const place of (atHome(p)
    ? ["pack", "shelf"]
    : ["pack"]) as (keyof Pantry)[]) {
    const list = p.pantry[place],
      i = list.findIndex((b) => b.food === food);
    if (i < 0) continue;
    if (place === "pack") p.food--;
    else if (p.storage.food) p.storage.food--;
    else p.pending.food--;
    if (!--list[i].count) list.splice(i, 1);
    return true;
  }
  return false;
}
export function foodCommand(w: World, p: Player, op: string, key: string) {
  syncPantry(p);
  if (op === "meal") {
    if (!validFood(key) || p.hunger >= 100 || !consume(p, key))
      return "Choose available food while hungry";
    nourish(p, key);
    return dishes[key][0] + " · " + p.hunger + " fullness";
  }
  if (key !== "stew" && key !== "flatbread") return "Unknown dish";
  if (!cookingFire(p)) return "Stand beside a fueled campfire";
  const source = key === "stew" ? "mushroom" : "grain";
  if (!roomFor(p, "food") && !p.pantry.pack.some((b) => b.food === source))
    return "Make room in your pack";
  if (!consume(p, source)) return "Need " + dishes[source][0];
  labelFood(p, w.t, "pack", key, 1);
  addStack(p, "food", 1);
  return "Made " + dishes[key][0];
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
      return count
        ? `<section><div><strong>${name} ×${count}</strong><br>+${full} fullness${power ? " · +" + power + "% lasting power for " + hours + "h" : ""}</div><button data-op="meal:${k}" ${p.hunger >= 100 ? "disabled" : ""}>Eat</button></section>`
        : "";
    })
    .join("");
  const d = p.diet;
  return `<details class="pantry" data-scroll="pantry"><summary>Meals · ${p.hunger}/100${d?.meal && d.remaining ? " · " + dishes[d.meal][0] + " · " + Math.ceil(d.remaining / hourTicks) + "h left" : ""}</summary>
 <p>At 25 hunger, a meal is taken automatically. Home supplies are available in town. Eating for fullness does not heal injuries.</p>
 ${cards || "<p>No meals here.</p>"}<p>At a fueled campfire, cook one portion into a longer-lasting meal.</p>
 <button data-op="cookMeal:stew">Mushrooms → stew</button> <button data-op="cookMeal:flatbread">Grain → flatbread</button></details>`;
}
