// Counts every physical item a town owns, wherever it currently is. Test support
// for sequences.test.ts, never imported by the game.
import { isSpecial } from "./chests.ts";
import { catalog } from "./equipment.ts";
import { isMaterial, validAmount, materials, type Stack } from "./inventory.ts";
import { kitRecipes, type KitItem } from "./armory.ts";
import type { Resident } from "./residents.ts";
import type { Player, Site, World } from "./world.ts";

export type Totals = Record<string, number>;
export const plus = (into: Totals, more: Totals, by = 1) => {
  for (const [k, n] of Object.entries(more)) {
    into[k] = (into[k] ?? 0) + n * by;
    if (!into[k]) delete into[k];
  }
  return into;
};
export const minus = (a: Totals, b: Totals) => plus({ ...a }, b, -1);
export const show = (t: Totals) =>
  Object.entries(t)
    .map(([k, n]) => (n > 0 ? "+" : "") + n + " " + k)
    .join(", ") || "nothing";

// A branch pays for wood and a pebble for stone, so they share a line.
export const line = (id: string) =>
  id === "branch" ? "wood" : id === "pebble" ? "stone" : id;

// Literal costs of everything that can sit half-made. A loaded batch is still
// its ingredients until it completes, because cancelling hands them back.
export const loaded: Record<string, Totals> = {
  copper: { copperOre: 2 },
  tin: { tinOre: 2 },
  bronze: { copper: 9, tin: 1 },
  ironBloom: { ore: 2, charcoal: 1 },
  charcoal: { wood: 4 },
};
export const kitCosts: Record<string, Totals> = {
  woodenSpear: { spearShaft: 1, plantCord: 1 },
  basket: { reed: 3, fern: 2 },
  hoe: { wood: 2, flake: 1, plantCord: 1 },
  sickle: { wood: 1, flake: 1, plantCord: 1 },
  fletcherKnife: { wood: 1, flake: 1, plantCord: 1 },
};

type Special = { id: string; amount: number; gem?: string };
class Tally {
  totals: Totals = {};
  seen = new Set<string>();
  add(id: string, n = 1) {
    if (!validAmount(id,n) || n < 0)
      throw Error(`Census: ${n} of ${id} is not a countable amount`);
    if (n) plus(this.totals, { [line(id)]: n });
  }
  // One physical piece has one identity. Two copies are a duplicate even if
  // something else vanished to keep the totals level.
  unique(key: string) {
    if (this.seen.has(key)) throw Error("Census: two copies of " + key);
    this.seen.add(key);
  }
  special(s: Special) {
    this.add(s.id === "gem" ? "gem:" + s.gem : s.id === "recipe" ? "pattern" : s.id, s.amount);
  }
  stack(s: Stack | Special | null | undefined) {
    if (!s) return;
    if (isSpecial(s as never)) return this.special(s as Special);
    const item = s as Stack & { stockUid?: string };
    if (isMaterial(item.id)) return this.add(item.id, item.amount);
    if (!Object.hasOwn(catalog, item.id)) throw Error("Census: unknown item " + item.id);
    if (item.gear) this.unique(item.gear.uid);
    if (item.stockUid) this.unique(item.stockUid);
    this.add((item.gear ? "gear:" : "item:") + item.id, item.amount);
  }
  kit(item: KitItem | undefined) {
    if (!item) return;
    if (!("uid" in item)) return this.stack(item);
    this.unique(item.uid);
    this.add("kit:" + item.id);
  }
  map(values: Partial<Record<string, number>> | undefined, prefix = "") {
    for (const [k, n] of Object.entries(values ?? {})) this.add(prefix + k, n);
  }
}

function countSite(c: Tally, b: Site) {
  c.stack(b.workItem);
  b.finished?.forEach((s) => c.stack(s));
  // Hide becomes leather when it leaves the frame, not while it hangs there.
  if (b.batch) c.add(b.batch.sinew ? "rawSinew" : "hide");
  if (b.secondBatch)c.add(b.secondBatch.sinew?"rawSinew":"hide");
  if (b.crossbar)c.add("rackCrossbar");
  for (const o of b.industry?.queue ?? []) {
    c.map(o.load?.items);
    if (o.elapsed && loaded[o.key]) c.map(loaded[o.key]);
  }
}
function countPerson(c: Tally, r: Resident) {
  r.personal?.forEach((s) => c.stack(s));
  Object.values(r.kit).forEach((item) => c.kit(item));
  c.kit(r.priorityTool);
  c.add("arrow", r.quiver);
  if (r.cargo) c.add(r.cargo.kind, r.cargo.amount);
  const body = r.body;
  if (!body) return;
  body.reserve.forEach((s) => c.stack(s));
  Object.values(body.gear).forEach((s) => c.stack(s));
  c.add("gold", body.gold);
  c.map(body.gems, "gem:");
}
function countTown(c: Tally, p: Player) {
  p.bag.forEach((s) => c.stack(s));
  c.add("gold", p.gold + p.savings);
  c.map(p.gems, "gem:");
  for (const [slot, id] of Object.entries(p.equipped)) {
    if (!id) continue;
    const gear = p.wornGear[slot as keyof typeof p.wornGear];
    if (gear) c.unique(gear.uid);
    c.add((gear ? "gear:" : "item:") + id);
  }
  for (const slot of Object.keys(p.wornGear))
    if (!p.equipped[slot as keyof typeof p.equipped]) throw Error("Census: worn gear without its item");
  for (const k of materials) c.add(k, p.storage[k] + p.pending[k]);
  p.gearChest.forEach((s) => c.stack(s));
  p.armory.forEach((s) => c.kit(s));
  // Bins repeat the town totals. Only valuables live there alone.
  for (const slots of Object.values(p.bins))
    for (const s of slots) if (s?.special) c.special(s.special);
  for (const job of p.orders) {
    if (!kitCosts[job.id]) throw Error("Census: no pinned cost for kit order " + job.id);
    c.map(kitCosts[job.id]);
  }
  c.add("wheel", p.cart.wheels);
  c.add("handcart", Number(p.cart.built));
  c.map(p.cart.freight);
  p.cart.cargo?.slots.forEach((s) => c.stack(s));
  c.map(p.field.pouch, "good:");
  c.map(p.field.store, "good:");
  if (p.storedPin) c.add("item:wardenPin");
  if (p.tutorial.bowPending) c.add("item:bow");
  c.add("arrow", p.tutorial.arrowsPending);
  if(p.tutorial.featherPending)c.add("flightFeather");
  for (const parts of [p.recoveredAxe, ...Object.values(p.recoveredTools ?? {})])
    for (const piece of Object.values(parts ?? {})) if (piece) c.add("piece:" + piece.id);
  [...p.buildings, ...p.rubble].forEach((b) => countSite(c, b));
  p.projects.forEach((j) => c.map(j.paid));
  [...p.residents, ...(p.founder ? [p.founder] : [])].forEach((r) => countPerson(c, r));
}

const here = (p: Player, zone: string) => zone.split("/")[0] === p.name;
// AI towns run their own economy and are left out, along with whatever lies
// in them and in the forest their leader harvests.
export function census(w: World): Totals {
  const c = new Tally();
  const towns = w.players.filter((p) => !p.bot);
  const wild = new Set(["Deepwood", ...w.players.filter((p) => p.bot).map((p) => p.name)]);
  for (const p of towns) countTown(c, p);
  for(const site of w.publicWorks.sites){
    if(!towns.some(p=>p.id===site.owner)) continue;
    c.map(site.stock);
    c.map(site.paid);
    const store=w.commerce.stalls.find(s=>s.id===site.id);
    if(store){
      c.add("gold",store.gold);
      for(const lot of store.listings)c.stack(lot.stack);
    }
  }
  for(const m of w.mobs)
    if(m.stolen && towns.some(p=>p.id===m.stolen!.owner))c.stack(m.stolen.stack);
  for (const d of w.drops) {
    if (wild.has(d.zone.split("/")[0]) && !towns.some((p) => here(p, d.zone))) continue;
    if ("carcass" in d && d.carcass)
      for (const part of d.portions ?? []) c.add(part.key, part.done ? 0 : part.amount);
    else if (d.kind === "gear")
      c.stack({ id: d.source, amount: d.amount, gear: d.gear, tool: d.tool });
    else if (d.kind === "gem") c.add("gem:" + d.gem, d.amount);
    else c.add(d.kind === "recipe" ? "pattern" : d.kind, d.amount);
  }
  for (const d of w.throws) {
    if (!towns.some((p) => p.id === d.owner)) continue;
    if (d.issued) c.kit(d.issued);
    else c.stack({ id: d.kind, amount: 1, gear: d.gear, tool: d.tool } as Stack);
  }
  for (const chest of w.chests) chest.slots.forEach((s) => c.stack(s));
  return c.totals;
}

// Every place that may hold something item-shaped. "+" is counted above, "="
// repeats a count kept elsewhere, "-" uses item names for something else.
// The visiting supplier is an external trading partner, like the AI towns.
const places = `
- world.commerce.supplier world.commerce.supplier.lots
+ world.publicWorks.sites[].paid world.publicWorks.sites[].stock
+ world.commerce.stalls[] world.commerce.stalls[].listings[].stack world.mobs[].stolen.stack
+ world.drops[] world.throws[] world.throws[].issued world.chests[].slots[]
+ player player.savings player.storage player.pending player.bag[] player.gearChest[] player.armory[] player.orders[]
= player.bins.*[] player.wornGear.* player.toolCondition.*.parts.*
+ player.cart.freight player.cart.cargo.slots[] player.recoveredAxe.* player.recoveredTools.*.*
+ player.site.workItem player.site.finished[] player.site.industry.queue[].load.items player.projects[].paid
+ player.person.personal[] player.person.kit.* player.person.priorityTool player.person.cargo
+ player.person.body player.person.body.reserve[] player.person.body.gear.*
+ player.person.body.recoveredAxe.* player.person.body.recoveredTools.*.*
= player.person.companion.gathered
- player.questHistory player.production player.skills player.person.skills player.person.body.skills
- player.cleared player.crafted player.jobTargets player.restock player.field.trade`;
const known = new Set(places.split(/\s+/).filter((s) => s.length > 1));
const generic = /^player\.(buildings|rubble)\[\]/;
const person = /^player\.(residents\[\]|founder)/;
const dictionaries = /\.(bins|kit|wornGear|toolCondition|parts|gear|recoveredAxe|recoveredTools)$/;
const isItem = (id: unknown) =>
  typeof id === "string" &&
  (isMaterial(id) || Object.hasOwn(catalog, id) || Object.hasOwn(kitRecipes, id) || ["gold", "gem", "recipe"].includes(id));

function inspect(value: unknown, path: string) {
  if (!value || typeof value !== "object") return;
  if (Array.isArray(value)) {
    for (const v of value) inspect(v, path + "[]");
    return;
  }
  const v = value as Record<string, unknown>;
  const holds =
    (isItem(v.id) && ["amount", "hp", "tool", "gear", "uid", "remaining"].some((k) => k in v)) ||
    ((isItem(v.kind) || v.kind === "gear") && "amount" in v);
  let stock = false;
  const children: [string, unknown][] = [];
  for (const [k, d] of Object.entries(Object.getOwnPropertyDescriptors(v))) {
    // Pack totals are accessors over the bag.
    if (d.get) continue;
    if (typeof d.value === "number" && d.value && (k === "gold" || isMaterial(k))) stock = true;
    if (d.value && typeof d.value === "object") children.push([k, d.value]);
  }
  const name = path.replace(generic, "player.site").replace(person, "player.person");
  if ((holds || stock) && !known.has(name))
    throw Error("Census: unclassified item container at " + name);
  if (holds && name !== "player") return;
  for (const [k, child] of children)
    inspect(child, path + "." + (dictionaries.test(path) ? "*" : k));
}

// Fails on any container the census has not been taught about, then checks
// that the visible shelves agree with the totals the simulation spends from.
export function audit(w: World) {
  for (const [k, v] of Object.entries(w))
    if (k !== "players" && k !== "terrain" && k !== "nodes") inspect(v, "world." + k);
  for (const p of w.players) {
    if (p.bot) continue;
    inspect(p, "player");
    // A delivery belongs to the first order of a standing, running station. The
    // totals still add up when it is left anywhere else, so look for it here.
    const carriers = new Set<number>();
    for (const b of [...p.buildings, ...p.rubble])
      b.industry?.queue.forEach((o, i) => {
        if (!o.load) return;
        if (i || b.industry!.paused || !p.buildings.includes(b))
          throw Error(`Census: ${o.key} at ${b.kind} ${b.uid} kept its delivery at place ${i}${b.industry!.paused ? ", paused" : ""}`);
        if (carriers.has(o.load.worker)) throw Error("Census: member " + o.load.worker + " carries two deliveries");
        carriers.add(o.load.worker);
      });
    if (!p.campaign) continue;
    const shelves: Totals = {};
    const labels = new Map<string, number>();
    for (const [id, slots] of Object.entries(p.bins))
      for (const s of slots) {
        if (!s || s.special) continue;
        if (s.stockKey) labels.set(s.stockKey, (labels.get(s.stockKey) ?? 0) + 1);
        else if (id !== "overflow") plus(shelves, { [s.id]: s.amount });
      }
    for (const k of materials)
      if ((shelves[k] ?? 0) !== p.storage[k])
        throw Error(`Census: shelves show ${shelves[k] ?? 0} ${k}, the town has ${p.storage[k]}`);
    const stock = [...p.gearChest.map((s) => s.gear?.uid ?? (s as { stockUid?: string }).stockUid ?? ""), ...p.armory.map((s) => s.uid)];
    for (const key of new Set([...stock, ...labels.keys()]))
      if (labels.get(key) !== 1 || stock.filter((k) => k === key).length !== 1)
        throw Error("Census: shelf label does not match one stored item: " + key);
  }
}
