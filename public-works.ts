import { agreed, recordWorks } from "./diplomacy.ts";
import { isDefendedOffline } from "./commerce.ts";
import { names, regions, region, bridgeSite, bridgeOpen } from "./geography.ts";
import { onLand, terrainAt } from "./terrain.ts";
import {
  pathId,
  pathCenter,
  pathsFor,
  defaultPaths,
  type PathMap,
} from "./paths.ts";
import { contacts } from "./rooms.ts";
import { patches, dens } from "./field-data.ts";
import { coversNode, buildingWidth } from "./footprints.ts";
import { hammerPoints, hammerTicks } from "./construction.ts";
import { wearTool, toolError } from "./tools.ts";
import { emit } from "./feedback.ts";
import { roomFor, materialName, subtract, type Material } from "./inventory.ts";
import {
  dist,
  exits,
  note,
  interactionReach,
  type World,
  type Player,
  type Point,
  type Command,
  type Kind,
} from "./world.ts";

export {
  bridgeSite,
  bridgeOpen,
  crossingBlocked,
  crossingExit,
} from "./geography.ts";
export { crossingLand } from "./movement.ts";
export const publicTitle = {
  camp: "Field camp",
  storage: "Supply shed",
  workshop: "Field workshop",
  stall: "Market stall",
  guard: "Guard post",
  lamp: "Trail lamp",
  bridge: "Timber bridge",
};
export type PublicKind = keyof typeof publicTitle;
export const publicAsset: Record<PublicKind, string> = {
  camp: "tent",
  storage: "crate",
  workshop: "bench",
  stall: "produce-stall",
  guard: "tower",
  lamp: "lamppost",
  bridge: "plank",
};
export const publicKinds = Object.keys(publicTitle) as PublicKind[];
export type PublicCost = Partial<
  Record<"wood" | "stone" | "fiber" | "plank", number>
>;
type Stage = { name: string; cost: PublicCost; ticks: number };
const stage = (name: string, cost: PublicCost, ticks: number): Stage => ({
  name,
  cost,
  ticks,
});
export const publicStages: Record<PublicKind, Stage[]> = {
  camp: [stage("Shelter", { wood: 6, fiber: 3 }, 60)],
  storage: [stage("Frame", { wood: 8, stone: 2 }, 80)],
  workshop: [stage("Bench", { wood: 10, stone: 4 }, 100)],
  stall: [stage("Counter", { wood: 8, stone: 2 }, 80)],
  guard: [
    stage("Footings", { stone: 5 }, 60),
    stage("Lookout", { wood: 10 }, 90),
  ],
  lamp: [stage("Lantern", { wood: 3, stone: 1 }, 40)],
  bridge: [
    stage("Foundations", { stone: 12 }, 100),
    stage("Timber", { wood: 18 }, 120),
    stage("Decking", { plank: 6 }, 100),
  ],
};
const hp: Record<PublicKind, number> = {
  camp: 60,
  storage: 100,
  workshop: 110,
  stall: 80,
  guard: 160,
  lamp: 40,
  bridge: 240,
};
const radius: Record<PublicKind, number> = {
  camp: 65,
  storage: 36,
  workshop: 52,
  stall: 59,
  guard: 43,
  lamp: 18,
  bridge: 55,
};
export const sharedWork = (k: PublicKind) => k === "bridge" || k === "lamp";
export const storeMaterials = [
  "wood",
  "stone",
  "plank",
  "fiber",
  "food",
  "hide",
  "leather",
  "rawMeat",
  "reed",
  "fern",
  "flintStone",
  "treeResin",
  "bone",
  "antler",
  "flightFeather",
  "branch",
  "pebble",
  "copperOre",
  "tinOre",
  "copper",
  "tin",
  "bronze",
  "charcoal",
  "ore",
  "arrow",
] as const;
export type PublicSite = Point & {
  id: number;
  kind: PublicKind;
  owner: number;
  zone: string;
  built: boolean;
  hp: number;
  maxHP: number;
  rubble: boolean;
  stage: number;
  paid: PublicCost;
  progress: number;
  contributions: Record<number, number>;
  stock: Partial<Record<Material, number>>;
  battleUntil?: number;
  worker?: number;
};
export function newPublicWorks() {
  return {
    next: 1,
    sites: [] as PublicSite[],
    roads: {} as Record<string, PathMap>,
  };
}
export function publicProgress(s: PublicSite) {
  if (s.built) return 1;
  const stages = publicStages[s.kind];
  return (s.stage + s.progress / stages[s.stage].ticks) / stages.length;
}
export function publicSupplied(s: PublicSite) {
  const st = publicStages[s.kind][s.stage];
  return (
    !!st &&
    Object.entries(st.cost).every(
      ([k, n]) => (s.paid[k as keyof PublicCost] ?? 0) >= n,
    )
  );
}
export const isRegion = (zone: string) =>
  zone !== "town" && regions.some((z) => z === zone);
function touches(at: Point, kind: PublicKind, n: Point, margin = 0) {
  return (
    Math.abs(at.x - n.x) < radius[kind] + margin &&
    Math.abs(at.y - 12 - n.y) < Math.min(radius[kind], 32) + margin
  );
}
export function publicBlocked(
  w: World,
  n: Point & { zone: string; kind?: string },
) {
  return (
    !!w.publicWorks?.roads[n.zone]?.[pathId(n.x, n.y)] ||
    !!w.publicWorks?.sites.some(
      (s) => s.zone === n.zone && touches(s, s.kind, n, 12),
    )
  );
}
export function publicFootprint(w: World, zone: string, at: Point, kind: Kind) {
  return !!w.publicWorks?.sites.some(
    (s) => s.zone === zone && touches(s, s.kind, at, buildingWidth(kind) / 2),
  );
}
export function protectedSpace(zone: string, at: Point, gap: number) {
  const near = (n: Point) => dist(n, at) < gap;
  if (
    exits[region(zone)]?.some(near) ||
    contacts.some((c) => c.zone === zone && near(c))
  )
    return true;
  if (
    Object.values(patches).some(
      ([z, x, y]) => z === region(zone) && near({ x, y }),
    )
  )
    return true;
  if (dens.some((d) => d.zone === region(zone) && near(d))) return true;
  if (zone === "Crossroads" && near({ x: -145, y: 72 })) return true;
  if (zone === "Outskirts" && near({ x: -330, y: -140 })) return true;
  if (
    region(zone) === "town" &&
    [
      { x: 344, y: 180 },
      { x: 260, y: 192 },
    ].some(near)
  )
    return true;
  return (
    ["Outskirts", "Willowfen", "Ridge", "Deepwood"].includes(zone) &&
    near({ x: 55, y: -70 })
  );
}
function placement(w: World, zone: string, kind: PublicKind, at: Point) {
  if (kind === "bridge") {
    if (zone !== "Crossroads" || dist(at, bridgeSite) > 75)
      return "Use the marked bridge site at King’s Crossing";
    if (w.publicWorks.sites.some((s) => s.kind === "bridge"))
      return "Use the existing bridge site";
    return "";
  }
  const r = radius[kind];
  if (
    ![-r, 0, r].every((dx) => {
      const land = onLand(at.x + dx, at.y + 8);
      return land.x === at.x + dx && land.y === at.y + 8 && at.y >= -530;
    })
  )
    return "Choose dry ground inside this region";
  for (let i = -r; i <= r; i += 12)
    if (!terrainAt(zone, at.x + i, at.y, w.terrain).buildable)
      return "Choose firm, level ground";
  if (protectedSpace(zone, at, r + 50))
    return "Keep trails and landmarks clear";
  if (
    w.players.some((p) =>
      p.lighting.fixtures.some(
        (f) => (("zone" in f && f.zone) || p.name) === zone && dist(f, at) < 60,
      ),
    )
  )
    return "Keep lights clear";
  const town = w.players.find((a) => a.name === zone);
  if (
    town &&
    ([...town.buildings, ...town.projects, ...town.rubble].some(
      (b) =>
        coversNode(b, { ...at, kind: "tree" }) ||
        touches(
          at,
          kind,
          b,
          buildingWidth(b.kind as Kind, "level" in b ? b.level : 1) / 2,
        ),
    ) ||
      town.lighting.fixtures.some((f) => touches(at, kind, f, 14)))
  )
    return "Leave room for the settlement";
  if (
    w.publicWorks.sites.some(
      (s) => s.zone === zone && touches(at, kind, s, radius[s.kind]),
    )
  )
    return "Leave room for the other site";
  const roads = pathsFor(w, zone);
  if (Object.keys(roads).some((id) => touches(at, kind, pathCenter(+id), 14)))
    return "Keep the road clear";
  if (
    w.nodes.some(
      (n) =>
        n.zone === zone &&
        !n.ready &&
        touches(at, kind, n, n.kind === "tree" ? 27 : 14),
    )
  )
    return "Harvest the resources here first";
  if (w.chests.some((c) => c.zone === zone && touches(at, kind, c, 28)))
    return "Keep the chest clear";
  return "";
}
export function publicPlacement(
  w: World,
  p: Player,
  kind: string,
  point: Point,
) {
  if (
    !Object.hasOwn(publicTitle, kind) ||
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y)
  )
    return "Choose a plan";
  if (!isRegion(p.zone) && p.zone !== p.name)
    return "Build outdoors in your own settlement or a shared region";
  return placement(w, p.zone, kind as PublicKind, point);
}
function create(
  w: World,
  p: Player,
  zone: string,
  kind: PublicKind,
  at: Point,
) {
  const s: PublicSite = {
    id: w.publicWorks.next++,
    kind,
    zone,
    owner: p.id,
    x: at.x,
    y: at.y,
    built: false,
    rubble: false,
    hp: 0,
    maxHP: hp[kind],
    stage: 0,
    progress: 0,
    paid: {},
    stock: {},
    contributions: {},
  };
  w.publicWorks.sites.push(s);
  return s;
}
function deliver(s: PublicSite, p: Player, bot = false) {
  const cost = publicStages[s.kind][s.stage].cost;
  let n = 0;
  for (const k of Object.keys(cost) as (keyof PublicCost)[]) {
    const need = cost[k]! - (s.paid[k] ?? 0);
    const count = Math.min(
      need,
      p[k] + (bot ? p.storage[k] : 0),
      bot ? 1 : Infinity,
    );
    if (count <= 0) continue;
    const carried = Math.min(p[k], count);
    p[k] -= carried;
    if (count > carried) p.storage[k] -= count - carried;
    s.paid[k] = (s.paid[k] ?? 0) + count;
    n += count;
    if (bot) break;
  }
  return n;
}
function advance(w: World, p: Player, s: PublicSite, amount: number) {
  const step = publicStages[s.kind][s.stage];
  s.progress += amount;
  if (s.progress < step.ticks) return;
  s.stage++;
  s.progress = 0;
  s.paid = {};
  if (s.stage === publicStages[s.kind].length) {
    s.built = true;
    s.hp = s.maxHP;
    s.rubble = false;
    recordWorks(w,p,w.players[s.owner],s);
  }
}
function work(w: World, p: Player, s: PublicSite, bot = false) {
  let contribution = 0;
  if (!publicSupplied(s)) {
    contribution = deliver(s, p, bot);
    if (!bot)
      note(
        w,
        p,
        publicSupplied(s)
          ? "Stage supplied · Hold to hammer"
          : "Deliver " +
              publicStages[s.kind][s.stage].name.toLowerCase() +
              " materials from your pack",
      );
  } else {
    if (!bot) {
      if (p.cool > w.t) return;
      const reason = toolError(p, "hammer");
      if (reason) return note(w, p, reason);
      const points = hammerPoints(p);
      wearTool(w, p, "hammer");
      p.cool = w.t + hammerTicks;
      p.anim = p.cool + 1;
      p.action = "hammer";
      p.motion.dir = { x: Math.sign(s.x - p.x) || 1, y: 0 };
      advance(w, p, s, points);
      emit(w, {
        type: "build",
        uid: -s.id,
        zone: s.zone,
        x: s.x,
        y: s.y,
        final: s.built,
      });
      if (s.built) note(w, p, publicTitle[s.kind] + " complete");
    } else advance(w, p, s, 10);
    contribution = 1;
  }
  if (contribution)
    s.contributions[p.id] = (s.contributions[p.id] ?? 0) + contribution;
}
export function publicAction(w: World, p: Player, id: number) {
  const s = w.publicWorks.sites.find((s) => s.id === id);
  if (
    !s ||
    p.dead ||
    p.offline ||
    s.zone !== p.zone ||
    dist(p, s) > interactionReach
  )
    return;
  if (!s.built) {
    if (s.owner !== p.id && !sharedWork(s.kind) && !agreed(w,p.id,s.owner,"works"))
      return note(w, p, "Only the owner can build here");
    return work(w, p, s);
  }
  p.activePublic = s.id;
  p.interaction = "public";
  p.interacted = w.t;
}
export function damagePublic(w: World, s: PublicSite, amount: number) {
  if (
    !s.built ||
    !Number.isSafeInteger(amount) ||
    amount <= 0 ||
    !w.publicWorks.sites.includes(s)
  )
    return 0;
  const damage = Math.min(s.hp, amount);
  s.hp -= damage;
  if (!s.hp) {
    s.built = false;
    s.rubble = true;
    s.stage = 0;
    s.paid = {};
    s.progress = 0;
    if (s.kind === "bridge")
      for (const p of w.players) {
        if (p.zone === s.zone && p.y > onLand(p.x, p.y).y) {
          Object.assign(p, onLand(p.x, p.y));
          p.target = null;
          p.focus = "";
        }
      }
  }
  return damage;
}
export function publicTargets(w: World, zone: string, connected?: Set<number>) {
  return w.publicWorks.sites.filter(
    (s) =>
      s.zone === zone &&
      s.built &&
      s.hp > 0 &&
      ((sharedWork(s.kind) && (!connected || connected.size > 0)) ||
        w.players[s.owner].bot ||
        (!w.players[s.owner].offline &&
          (!connected || connected.has(s.owner))) ||
        isDefendedOffline(w, s.id)),
  );
}
export function tickPublicWorks(w: World, connected?: Set<number>) {
  if (
    w.t % 200 ||
    !w.publicWorks.sites.length ||
    (connected && !connected.size)
  )
    return;
  for (const s of w.publicWorks.sites) {
    if (!s.built && sharedWork(s.kind) && isRegion(s.zone)) {
      const bots = w.players.filter((b) => b.bot && !b.dead);
      if (bots.length) work(w, bots[(w.t / 200) % bots.length], s, true);
    }
  }
}
export function aiStall(w: World, p: Player, zone: string) {
  if (!p.bot || p.dead || !isRegion(zone)) return;
  let s = w.publicWorks.sites.find(
    (b) => b.owner === p.id && b.kind === "stall",
  );
  if (!s) {
    for (let row = 0; row < 10 && !s; row++)
      for (let col = 0; col < 15 && !s; col++) {
        const point = { x: (col - 7) * 95, y: (row - 5) * 70 };
        if (!placement(w, zone, "stall", point))
          s = create(w, p, zone, "stall", point);
      }
  }
  if (s && !s.built) work(w, p, s, true);
  return s;
}

export function crossingStep(w: World, p: Player, target: Point) {
  if (p.zone !== "Crossroads" || !bridgeOpen(w)) return target;
  // A long click to the opposite bank approaches through the deck entrance.
  if (
    target.y > 350 &&
    Math.abs(target.x - bridgeSite.x) <= 44 &&
    p.y < 350 &&
    Math.abs(p.x - bridgeSite.x) > 32
  )
    return bridgeSite;
  if (p.y > 350 && target.y < 350 && Math.abs(target.x - bridgeSite.x) > 44)
    return bridgeSite;
  return target;
}
function capacityUsed(s: PublicSite) {
  return Object.values(s.stock).reduce((sum, n) => sum + n, 0);
}
export const shedCapacity = 120;
function transfer(
  w: World,
  p: Player,
  s: PublicSite,
  key: string,
  deposit: boolean,
) {
  if (!storeMaterials.some((k) => k === key)) return;
  const k = key as Material;
  const have = s.stock[k] ?? 0;
  if (deposit) {
    // Move only matching physical stacks. A pebble may pay for stone in a
    // recipe, but it must still be a pebble when taken out of the shed.
    const index = p.bag.findIndex((item) => item?.id === k);
    const n =
      index < 0
        ? 0
        : Math.min(p.bag[index]!.amount, shedCapacity - capacityUsed(s));
    if (!n) return note(w, p, "No matching stack or shed full");
    subtract(p, index, n);
    s.stock[k] = have + n;
  } else {
    const amount = Math.min(20, have, roomFor(p, k));
    if (!amount) return note(w, p, "Nothing available or pack full");
    p[k] += amount;
    if (amount === have) delete s.stock[k];
    else s.stock[k] = have - amount;
  }
}
export function publicCommand(w: World, p: Player, c: Command) {
  if (
    ![
      "publicBuild",
      "publicRepair",
      "publicWork",
      "publicUse",
      "publicStore",
      "publicTake",
      "publicCancel",
    ].includes(c.op)
  )
    return false;
  if (p.dead || p.offline || p.sleepUntil || p.cart.hitched) return true;
  if (c.op === "publicBuild") {
    const kind = c.key as PublicKind;
    const point = { x: Math.round(c.x ?? NaN), y: Math.round(c.y ?? NaN) };
    const why = publicPlacement(w, p, kind, point);
    if (why) note(w, p, why);
    else create(w, p, p.zone, kind, kind === "bridge" ? bridgeSite : point);
    return true;
  }
  const s = w.publicWorks.sites.find((s) => s.id === c.i);
  if (!s || s.zone !== p.zone || dist(s, p) > interactionReach) {
    note(w, p, "Move closer to the site");
    return true;
  }
  if (c.op === "publicWork") {
    publicAction(w, p, s.id);
    return true;
  }
  const partnerRepair = c.op==="publicRepair" && (sharedWork(s.kind) || agreed(w,p.id,s.owner,"works"));
  const guestUse = c.op==="publicUse" && (s.kind==="camp" || s.kind==="workshop") && agreed(w,p.id,s.owner,"access");
  if (s.owner !== p.id && !partnerRepair && !guestUse) {
    note(w, p, "Only the owner can do that");
    return true;
  }
  if (!s.built) {
    // An untouched private plan is the only thing an owner can remove.
    if (
      c.op === "publicCancel" &&
      !sharedWork(s.kind) &&
      !s.rubble &&
      !s.stage &&
      !Object.keys(s.paid).length
    )
      w.publicWorks.sites.splice(w.publicWorks.sites.indexOf(s), 1);
    return true;
  }
  if (c.op === "publicRepair" && s.hp < s.maxHP && w.t >= p.cool) {
    const why = toolError(p, "hammer");
    if (why || !p.wood) note(w, p, why || "Carry wood for repairs");
    else {
      const n = Math.min(p.wood, 4, Math.ceil((s.maxHP - s.hp) / 10));
      p.wood -= n;
      s.hp = Math.min(s.maxHP, s.hp + n * 10);
      wearTool(w, p, "hammer");
      p.action = "hammer";
      p.cool = w.t + hammerTicks;
      p.anim = p.cool + 1;
    }
  }
  if (s.kind === "storage" && (c.op === "publicStore" || c.op === "publicTake"))
    transfer(w, p, s, c.key ?? "", c.op === "publicStore");
  if (c.op === "publicUse" && w.t >= p.cool) {
    if (s.kind === "camp" && p.rest < 100) {
      if (!p.food) note(w, p, "Carry one meal to rest");
      else {
        p.food--;
        p.rest = Math.min(100, p.rest + 25);
        p.cool = w.t + 60;
        note(w, p, "Rested at camp");
      }
    }
    if (s.kind === "workshop") {
      if (p.wood < 4 || roomFor(p, "plank") < 2)
        note(w, p, "Carry four wood and make room for two planks");
      else {
        p.wood -= 4;
        p.plank += 2;
        p.cool = w.t + 80;
        note(w, p, "Cut two planks");
      }
    }
  }
  return true;
}
const natural = (n: number) => Number.isSafeInteger(n) && n >= 0;
function validPublicSite(w: World, s: PublicSite) {
  if (
    !s ||
    !natural(s.id) ||
    !s.id ||
    s.id >= w.publicWorks.next ||
    !natural(s.owner) ||
    !w.players[s.owner] ||
    !Object.hasOwn(publicTitle, s.kind) ||
    (!isRegion(s.zone) && w.players[s.owner].name !== s.zone) ||
    !Number.isSafeInteger(s.x) ||
    !Number.isSafeInteger(s.y) ||
    onLand(s.x, s.y).x !== s.x ||
    onLand(s.x, s.y).y !== s.y ||
    (s.kind === "bridge" &&
      (s.zone !== "Crossroads" || dist(s, bridgeSite) > 0)) ||
    s.maxHP !== hp[s.kind] ||
    !natural(s.hp) ||
    s.hp > s.maxHP ||
    s.built !== s.hp > 0 ||
    typeof s.rubble !== "boolean" ||
    (s.built && s.rubble) ||
    !natural(s.stage) ||
    (s.battleUntil !== undefined && !natural(s.battleUntil)) ||
    !Number.isFinite(s.progress) ||
    s.progress < 0 ||
    !s.stock ||
    Array.isArray(s.stock) ||
    typeof s.stock !== "object" ||
    !s.paid ||
    Array.isArray(s.paid) ||
    typeof s.paid !== "object" ||
    !s.contributions ||
    Array.isArray(s.contributions) ||
    typeof s.contributions !== "object"
  )
    return false;
  if (
    Object.entries(s.contributions).some(
      ([id, n]) => !w.players.some((p) => String(p.id) === id) || !natural(n),
    ) ||
    Object.entries(s.stock).some(
      ([k, n]) =>
        s.kind !== "storage" ||
        !storeMaterials.some((key) => key === k) ||
        !natural(n),
    ) ||
    capacityUsed(s) > shedCapacity
  )
    return false;
  const stages = publicStages[s.kind];
  if (s.built)
    return (
      s.stage === stages.length && !s.progress && !Object.keys(s.paid).length
    );
  const step = stages[s.stage];
  return (
    !!step &&
    s.progress < step.ticks &&
    (!s.progress || publicSupplied(s)) &&
    Object.entries(s.paid).every(
      ([k, n]) =>
        Object.hasOwn(step.cost, k) &&
        natural(n) &&
        n <= step.cost[k as keyof PublicCost]!,
    )
  );
}
export function restorePublicWorks(w: World) {
  w.publicWorks ??= newPublicWorks();
  const { sites, next, roads } = w.publicWorks;
  if (
    !natural(next) ||
    !next ||
    !Array.isArray(sites) ||
    !sites.every((s) => validPublicSite(w, s)) ||
    new Set(sites.map((s) => s.id)).size !== sites.length ||
    sites.filter((s) => s.kind === "bridge").length > 1 ||
    !roads ||
    typeof roads !== "object" ||
    Array.isArray(roads) ||
    !Object.entries(roads).every(
      ([zone, cells]) =>
        isRegion(zone) &&
        cells &&
        typeof cells === "object" &&
        !Array.isArray(cells) &&
        Object.entries(cells).every(([key, type]) => {
          const id = Number(key);
          const at = pathCenter(id);
          return (
            String(id) === key &&
            natural(id) &&
            id < 128 * 96 &&
            ["dirt", "cobble"].includes(type) &&
            defaultPaths(zone)[id] !== "boardwalk" &&
            onLand(at.x, at.y).x === at.x &&
            onLand(at.x, at.y).y === at.y
          );
        }),
    )
  )
    throw Error("Invalid regional construction");
  for (const p of w.players) p.activePublic ??= 0;
}
