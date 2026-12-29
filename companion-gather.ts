import { residentWork } from "./tactics.ts";
import { treeWork } from "./tree-work.ts";
import { working } from "./activity.ts";
import { activeTool, toolType, wearKit } from "./armory.ts";
import { transfer } from "./chests.ts";
import { personalSlots } from "./exchanges.ts";
import { emit } from "./feedback.ts";
import { region } from "./geography.ts";
import { isMaterial, maxStack, wagonItem, type Material } from "./inventory.ts";
import { trackFood } from "./needs.ts";
import { leadership, type FieldJob } from "./party.ts";
import {
  approach,
  workCrew,
  learn,
  workRate,
  type Job,
  type Resident,
} from "./residents.ts";
import {
  expeditionYield,
  maturityTicks,
  resources,
} from "./resource-calendar.ts";
import { storageRoom, syncStorage } from "./storage.ts";
import {
  covered,
  dist,
  swingTicks,
  type Player,
  type Point,
  type Resource,
  type World,
} from "./world.ts";

const jobs = {
  copperOre: ["copperOre", "pickaxe", "stone"],
  tinOre: ["tinOre", "pickaxe", "stone"],
  ore: ["ore", "pickaxe", "stone"],
  rock: ["stone", "pickaxe", "stone"],
  tree: ["wood", "axe", "wood"],
  herb: ["food", "", "food"],
  mushroom: ["food", "", "food"],
  grass: ["fiber", "", "fiber"],
  reed: ["fiber", "", "fiber"],
  fern: ["fiber", "", "fiber"],
} as const satisfies Partial<
  Record<Resource, readonly [FieldJob, string, Job]>
>;
type Node = World["nodes"][number] & { kind: keyof typeof jobs };
const material = (n: Node): Material =>
  n.kind === "reed" || n.kind === "fern" ? n.kind : jobs[n.kind][0];

function room(r: Resident, id: Material) {
  let space = 0;
  for (let i = 0; i < personalSlots; i++) {
    const stack = r.personal?.[i];
    if (!stack || stack.id === id) space += maxStack(id) - (stack?.amount ?? 0);
  }
  return space;
}
export function resourceBlocker(_p: Player, r: Resident, job: FieldJob) {
  if (job === "defend") return "";
  const tool =
    job === "wood"
      ? "axe"
      : job === "stone" ||
          job === "ore" ||
          job === "copperOre" ||
          job === "tinOre"
        ? "pickaxe"
        : "";
  if (tool && toolType(r) !== tool)
    return activeTool(r)?.id === tool ? "Repair " + tool : "Needs " + tool;
  const full =
    job === "collect"
      ? r.personal?.every(
          (s) => s && (!isMaterial(s.id) || s.amount === maxStack(s.id)),
        )
      : job === "fiber"
        ? !room(r, "fiber") && !room(r, "reed") && !room(r, "fern")
        : !room(r, job);
  return full ? "Inventory full" : "";
}

// Keep only a count of field goods, independent of slot order. Gifts, gear and
// packed provisions stay with their owner when the expedition comes home.
function pack(r: Resident, id: Material, amount: number) {
  const slots = (r.personal ??= Array(personalSlots).fill(null));
  transfer([{ id, amount }], 0, slots, personalSlots, -1, amount);
  const gathered = (r.companion!.gathered ??= {});
  gathered[id] = (gathered[id] ?? 0) + amount;
}
export function removeGathered(r: Resident, id: string, amount: number) {
  const ledger = r.companion?.gathered;
  if (!ledger || !isMaterial(id) || !ledger[id]) return;
  const left = ledger[id]! - amount;
  if (left > 0) ledger[id] = left;
  else delete ledger[id];
}
export function unloadCompanion(p: Player, r: Resident) {
  if (!r.companion?.gathered || !r.personal) return;
  for (const [i, s] of r.personal.entries()) {
    if (!s || !isMaterial(s.id)) continue;
    const available = Math.min(s.amount, r.companion.gathered[s.id] ?? 0);
    if (!available) continue;
    const count = Math.min(available, storageRoom(p, s.id));
    if (!count) continue;
    p.storage[s.id] += count;
    if (s.id === "food") trackFood(p, count);
    removeGathered(r, s.id, count);
    s.amount -= count;
    if (!s.amount) r.personal[i] = null;
    syncStorage(p);
  }
}

// Test the whole path in the same aspect-corrected plane as dist(). A close
// target across a hostile patrol is still an unsafe detour.
function safe(w: World, r: Resident, goal: Point) {
  const dx = goal.x - r.x,
    dy = (goal.y - r.y) * 1.45;
  const length = dx * dx + dy * dy || 1;
  const near = (a: Point) => {
    const t = Math.max(
      0,
      Math.min(1, ((a.x - r.x) * dx + (a.y - r.y) * 1.45 * dy) / length),
    );
    return dist(a, { x: r.x + t * dx, y: r.y + t * (goal.y - r.y) }) < 135;
  };
  const zone = r.escort!.zone;
  return (
    !w.mobs.some((m) => m.zone === zone && m.hp > 0 && near(m)) &&
    !w.boars.some(
      (b) => b.zone === zone && b.hp > 0 && b.target >= 0 && near(b),
    )
  );
}
function claimed(w: World, r: Resident, index: number, drop = false) {
  return w.players.some(
    (p) =>
      !p.offline &&
      ((!drop && p.harvest === index) ||
        workCrew(p).some(
          (a) =>
            a !== r &&
            a.hp > 0 &&
            a.companion?.mode === "follow" &&
            a.escort?.zone === r.escort!.zone &&
            (drop ? a.companion.drop : a.companion.node) === index,
        )),
  );
}

function collect(w: World, p: Player, r: Resident) {
  const c = r.companion!;
  let best = Infinity,
    selected;
  for (const d of w.drops) {
    if (
      d.zone !== p.zone ||
      d.roomId ||
      !isMaterial(d.kind) ||
      wagonItem(d.kind) ||
      ("carcass" in d && d.carcass) ||
      ("returned" in d && d.returned) ||
      (d.owner !== undefined && d.owner !== p.id) ||
      dist(p, d) > 300 ||
      !room(r, d.kind)
    )
      continue;
    const gap = dist(r, d);
    if (gap >= best || claimed(w, r, d.id, true) || !safe(w, r, d)) continue;
    selected = d;
    best = gap;
  }
  if (!selected || !isMaterial(selected.kind)) return false;
  delete c.node;
  c.drop = selected.id;
  r.status = "Collecting";
  if (!approach(p, r, selected, 52)) return true;
  const amount = Math.min(selected.amount, room(r, selected.kind));
  pack(r, selected.kind, amount);
  selected.amount -= amount;
  if (!selected.amount) w.drops.splice(w.drops.indexOf(selected), 1);
  delete c.drop;
  emit(w, {
    type: "pickup",
    zone: p.zone,
    x: selected.x,
    y: selected.y,
    source: selected.source,
    owner: p.id,
    player: p.id,
  });
  return true;
}

function bundle(r: Resident, n: Node) {
  const [kind, required] = jobs[n.kind];
  if (kind === "fiber") return 1 + Number(toolType(r) === "sickle");
  if (kind === "food")
    return (n.kind === "herb" ? 3 : 6) + Number(toolType(r) === "basket");
  const tool = activeTool(r);
  const base =
    n.kind === "ore"
      ? 1
      : n.kind === "tinOre" || n.kind === "copperOre"
        ? 3
        : 6;
  // Use the actual issued tool's quality, never the leader's loadout.
  const bonus = expeditionYield(n, {
    wornGear: tool && "gear" in tool ? { [required]: tool.gear } : {},
    toolCondition: tool && "tool" in tool ? { [required]: tool.tool } : {},
  });
  return base + bonus - (n.loose?.amount ?? 0);
}
function harvest(w: World, p: Player, r: Resident, n: Node, i: number) {
  const c = r.companion!;
  const [kind, required, skill] = jobs[n.kind];
  delete c.drop;
  c.node = i;
  const mining = skill === "stone";
  if (!approach(p, r, n, 52)) {
    r.status = mining
      ? "Finding stone"
      : skill === "wood"
        ? "Finding timber"
        : skill === "food"
          ? "Finding food"
          : "Finding grass";
    return;
  }
  r.status = mining
    ? "Mining"
    : skill === "wood"
      ? "Chopping"
      : skill === "food"
        ? "Foraging"
        : "Cutting fiber";
  working(
    r,
    w.t,
    mining ? "Mining" : skill === "wood" ? "Chopping" : "Gathering",
  );
  learn(r, skill);
  if (w.t < r.cool) return;
  const axe = n.kind === "tree" ? activeTool(r) : undefined;
  const effort = n.kind === "tree" ? treeWork(i,n.zone,n.hits+1,axe && "amount" in axe ? axe : undefined) : undefined;
  if(required && !residentWork(r,w.t,(mining?6:5)*(effort?.time??1),.1*(effort?.time??1))) {r.status="Catching breath";return;}
  r.cool = w.t + Math.round(swingTicks * (effort?.time ?? 1) / workRate(r, skill));
  const final = ++n.hits === resources[n.kind].hits;
  const amount = final ? bundle(r, n) : 0;
  if (required || toolType(r) === (kind === "food" ? "basket" : "sickle"))
    wearKit(r, "tool");
  if (effort?.wear === 2 && activeTool(r) === axe) wearKit(r, "tool");
  emit(w, {
    type: "harvest",
    node: w.nodes.indexOf(n),
    zone: n.zone,
    x: n.x,
    y: n.y,
    source: n.kind,
    final,
  });
  if (!final) return;
  pack(r, material(n), amount);
  n.ready = w.t + maturityTicks(n);
  delete c.node;
  leadership(p, 2);
  emit(w, {
    type: "pickup",
    zone: n.zone,
    x: n.x,
    y: n.y,
    source: n.kind,
    player: p.id,
    owner: p.id,
  });
}
export function gatherWithCompanion(w: World, p: Player, r: Resident): boolean {
  const c = r.companion;
  if (!c) return false;
  if (
    c.mode === "follow" &&
    r.hp > 0 &&
    !p.dead &&
    !p.offline &&
    r.escort?.zone === p.zone &&
    region(p.zone) !== "town" &&
    !p.zone.includes("/") &&
    dist(p, r) <= 400
  ) {
    for (const job of r.fieldJobs ?? []) {
      if (job === "defend" || resourceBlocker(p, r, job)) continue;
      if (job === "collect") {
        if (collect(w, p, r)) return true;
        continue;
      }
      let best = Infinity,
        index = -1;
      for (let i = 0; i < w.nodes.length; i++) {
        const n = w.nodes[i];
        if (n.zone !== p.zone || n.ready || !Object.hasOwn(jobs, n.kind))
          continue;
        const candidate = n as Node;
        if (jobs[candidate.kind][0] !== job) continue;
        const ongoing = c.node === i;
        const finishing = ongoing && n.hits + 1 >= resources[n.kind].hits;
        if (dist(n, p) > (finishing ? 375 : 300)) continue;
        const gap = ongoing ? 0 : dist(n, r);
        if (gap >= best || claimed(w, r, i) || covered(w, n) || !safe(w, r, n))
          continue;
        if (room(r, material(candidate)) < bundle(r, candidate)) continue;
        index = i;
        best = gap;
      }
      if (index >= 0) {
        harvest(w, p, r, w.nodes[index] as Node, index);
        return true;
      }
    }
  }
  delete c.node;
  delete c.drop;
  return false;
}
