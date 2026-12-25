import { protectedSpace } from "./public-works.ts";
import { region } from "./geography.ts";
import { timeAt, dayTicks, daylightTicks, hourTicks } from "./clock.ts";
import {
  dist,
  note,
  type Point,
  type Player,
  type World,
  type Command,
  type Site,
} from "./world.ts";
import { coversNode } from "./footprints.ts";
import { onLand } from "./terrain.ts";
import { atHome, available, spend } from "./inventory.ts";
import {
  type Cost,
  homeCapacity,
  playerHome,
  structureUid,
} from "./construction.ts";
import { availableGood } from "./regional.ts";
import type { Resident } from "./residents.ts";

// Fuel is measured in simulation ticks, never real elapsed time. One full
// charge lasts ten minutes of actual darkness, even across a save or nap.
export const nightFuel = dayTicks - daylightTicks;
export const fuelLimit = 3 * nightFuel;
type Fuel = "wood" | "oil";
type Plan = {
  label: string;
  radius: number;
  height: number;
  cost: Cost;
  fuel?: Fuel;
  anchor?: "tower" | "wall" | "house";
};
export type LampKind =
  | "campfire"
  | "wall-torch"
  | "lamppost"
  | "beacon"
  | "moonlamp"
  | "hearth-light";
export const lampPlans: Record<LampKind, Plan> = {
  campfire: {
    label: "Campfire",
    radius: 160,
    height: 46,
    cost: { wood: 2, stone: 1 },
    fuel: "wood",
  },
  "wall-torch": {
    label: "Wall torch",
    radius: 130,
    height: 46,
    cost: { wood: 1, fiber: 1 },
    fuel: "wood",
    anchor: "wall",
  },
  lamppost: {
    label: "Standing lantern",
    radius: 200,
    height: 86,
    cost: { wood: 3, stone: 2 },
    fuel: "oil",
  },
  beacon: {
    label: "Watchtower beacon",
    radius: 280,
    height: 55,
    cost: { plank: 2, stone: 4 },
    fuel: "oil",
    anchor: "tower",
  },
  moonlamp: {
    label: "Moonstone lamp",
    radius: 320,
    height: 88,
    cost: { plank: 2, copper: 1 },
  },
  "hearth-light": {
    label: "Hearth",
    radius: 120,
    height: 32,
    cost: {},
    fuel: "wood",
    anchor: "house",
  },
};
export const lampKinds = Object.keys(lampPlans) as LampKind[];
export const lightArt = [
  ...lampKinds,
  "torch",
  "lantern",
  "oil",
  "status-lamp",
];
export const isLampKind = (key: string): key is LampKind =>
  Object.hasOwn(lampPlans, key);
// Existing fixtures belong to the owner's town. Only shared outdoor regions
// have a zone field, so legacy coordinates and fixture IDs stay untouched.
export const regionalGround = (zone: string) =>
  region(zone) !== "town" && !zone.includes("/");
export type Fixture = Point & {
  zone?: string;
  uid: number;
  kind: LampKind;
  fuel: number;
};
export type LightSource = Point & {
  kind: LampKind | "torch" | "lantern" | "house" | "forge";
  radius: number;
};

export function newLighting() {
  return {
    next: 1,
    torch: 0,
    carried: "off" as "off" | "torch" | "lantern",
    oil: 0,
    fixtures: [] as Fixture[],
  };
}
export function restoreLighting(p: Player) {
  p.lighting ??= newLighting();
}
export function validLighting(p: Player) {
  const l = p.lighting;
  const nonnegative = (n: number) => Number.isSafeInteger(n) && n >= 0;
  return (
    !!l &&
    nonnegative(l.oil) &&
    nonnegative(l.torch) &&
    l.torch <= fuelLimit &&
    nonnegative(l.next) &&
    l.next >= 1 &&
    ["off", "torch", "lantern"].includes(l.carried) &&
    Array.isArray(l.fixtures) &&
    l.fixtures.length <= 80 &&
    l.fixtures.every(
      (a) =>
        !!a &&
        isLampKind(a.kind) &&
        nonnegative(a.uid) &&
        a.uid > 0 &&
        a.uid < l.next &&
        Number.isFinite(a.x) &&
        Number.isFinite(a.y) &&
        (a.zone === undefined
          ? Math.abs(a.x) <= 620 && Math.abs(a.y) <= 350
          : typeof a.zone === "string" &&
            regionalGround(a.zone) &&
            !lampPlans[a.kind].anchor &&
            onLand(a.x, a.y).x === a.x &&
            onLand(a.x, a.y).y === a.y) &&
        nonnegative(a.fuel) &&
        a.fuel <= fuelLimit,
    ) &&
    new Set(l.fixtures.map((a) => a.uid)).size === l.fixtures.length
  );
}
const wallPosts = [-2, -1, 1, 2].map((i) => ({
  x: 454 + i * 66,
  y: 160 - i * 33,
}));
const hearth = (b: Site) =>
  b.kind === "house" && (!b.placed || b.placed.some((f) => f.index === 1));
function anchors(p: Player, kind: LampKind): Point[] {
  switch (lampPlans[kind].anchor) {
    case "tower":
      return p.buildings.filter((b) => b.kind === "tower");
    case "wall":
      return p.wallHP > 0 ? wallPosts : [];
    case "house":
      return p.buildings.filter(hearth);
    default:
      return [];
  }
}
export function lampPosition(p: Player, kind: LampKind, point: Point): Point {
  const near = anchors(p, kind)
    .filter((a) => dist(a, point) <= 120)
    .sort((a, b) => dist(a, point) - dist(b, point))[0];
  return near
    ? { x: near.x, y: near.y }
    : { x: Math.round(point.x), y: Math.round(point.y) };
}
function anchored(p: Player, lamp: Fixture) {
  return (
    !lampPlans[lamp.kind].anchor ||
    anchors(p, lamp.kind).some((a) => a.x === lamp.x && a.y === lamp.y)
  );
}
export const nearFixture = (p: Player, at: Point) =>
  p.lighting.fixtures.some((f) => !f.zone && dist(f, at) < 40);
export const conflictsWithLight = (
  p: Player,
  b: Point & { kind: string; flip?: boolean },
) =>
  p.lighting.fixtures.some(
    (f) => !f.zone && !lampPlans[f.kind].anchor && coversNode(b, f),
  );
export function lightCostReason(p: Player, kind: LampKind) {
  const plan = lampPlans[kind];
  if (p.zone !== p.name && !regionalGround(p.zone))
    return "Stand outside at home or in a shared region";
  if (p.zone !== p.name && plan.anchor) return "Requires a home structure";
  if (p.lighting.fixtures.length >= 80) return "Lighting limit reached";
  if (plan.anchor && !anchors(p, kind).length)
    return kind === "beacon"
      ? "Build a watchtower"
      : kind === "wall-torch"
        ? "Build or mend the wall"
        : "Furnish a hearth";
  if (
    kind === "moonlamp" &&
    (!availableGood(p, "moonstone") || !availableGood(p, "resin"))
  )
    return "Requires moonstone and spirit resin";
  for (const [k, n] of Object.entries(plan.cost))
    if (available(p, k as keyof Cost) < n) return "Gather the missing supplies";
  return "";
}
export function placementReason(
  w: World,
  p: Player,
  key: string,
  point: Point,
) {
  if (
    !isLampKind(key) ||
    !Number.isFinite(point.x) ||
    !Number.isFinite(point.y)
  )
    return "Choose a light";
  const missing = lightCostReason(p, key);
  if (missing) return missing;
  const at = lampPosition(p, key, point);
  if (regionalGround(p.zone)) {
    const dry = onLand(at.x, at.y);
    if (dry.x !== at.x || dry.y !== at.y) return "Place on dry ground";
    if (protectedSpace(p.zone, at, 65))
      return "Keep trails and landmarks clear";
    if (
      w.players.some((owner) =>
        owner.lighting.fixtures.some(
          (f) => f.zone === p.zone && dist(f, at) < 40,
        ),
      )
    )
      return "Leave space between fixtures";
  } else if (nearFixture(p, at)) return "Leave space between fixtures";
  if (
    w.publicWorks.sites.some(
      (site) => site.zone === p.zone && dist(site, at) < 60,
    )
  )
    return "Leave space for the structure";
  if (lampPlans[key].anchor)
    return anchors(p, key).some((a) => a.x === at.x && a.y === at.y)
      ? ""
      : "Aim at the base of the " + lampPlans[key].anchor;
  if (
    p.zone === p.name &&
    (Math.abs(at.x) > 550 ||
      Math.abs(at.y) > 315 ||
      onLand(at.x, at.y).y !== at.y)
  )
    return "Place on dry town ground";
  if (
    p.zone === p.name &&
    (dist(at, { x: 344, y: 180 }) < 55 || dist(at, { x: 465, y: 166 }) < 56)
  )
    return "Leave the gate clear";
  if (
    (p.zone === p.name &&
      [...p.buildings, ...p.rubble, ...p.projects].some((b) =>
        coversNode(b, { ...at, kind: key }),
      )) ||
    w.nodes.some(
      (n) =>
        n.zone === p.zone &&
        !n.ready &&
        ["ore", "rock", "tree"].includes(n.kind) &&
        dist(at, n) < 42,
    )
  )
    return "Choose clear ground";
  return "";
}
export function lampOn(p: Player, lamp: Fixture) {
  return anchored(p, lamp) && (!lampPlans[lamp.kind].fuel || lamp.fuel > 0);
}
export function personalLight(p: Player) {
  const l = p.lighting;
  if (p.dead) return;
  if (l.carried === "lantern" && p.field.crafted.lantern)
    return { kind: "lantern" as const, radius: 240, x: p.x, y: p.y };
  if (l.carried === "torch" && l.torch > 0)
    return { kind: "torch" as const, radius: 100, x: p.x, y: p.y };
}
function occupied(p: Player, b: Site) {
  return (
    homeCapacity(b) > 0 &&
    (b === playerHome(p) ||
      p.residents.some((r) => !r.escort && r.bed && r.home === structureUid(b)))
  );
}
export function townLights(p: Player) {
  const out: LightSource[] = [];
  for (const lamp of p.lighting.fixtures)
    if (!lamp.zone && lampOn(p, lamp))
      out.push({
        x: lamp.x,
        y: lamp.y,
        kind: lamp.kind,
        radius: lampPlans[lamp.kind].radius,
      });
  for (const b of p.buildings) {
    if (b.kind === "house" && occupied(p, b))
      out.push({ kind: "house", x: b.x, y: b.y, radius: 90 });
    if (
      (b.industry?.heat ?? 0) > 0 ||
      (b.kind === "forge" && p.specialists.includes("forge"))
    )
      out.push({ kind: "forge", x: b.x, y: b.y, radius: 115 });
  }
  return out;
}
export function lightSources(w: World, zone: string, preview = false) {
  if (!preview && !timeAt(w.t).night) return [];
  const owner = w.players.find((p) => p.name === zone);
  const out = owner ? townLights(owner) : [];
  for (const site of w.publicWorks.sites)
    if (
      site.zone === zone &&
      site.kind === "lamp" &&
      site.built &&
      site.hp > 0 &&
      !site.rubble
    )
      out.push({
        x: site.x,
        y: site.y,
        kind: "lamppost",
        radius: lampPlans.lamppost.radius,
      });
  if (regionalGround(zone)) {
    for (const p of w.players) {
      if (p.offline) continue;
      for (const f of p.lighting.fixtures)
        if (f.zone === zone && lampOn(p, f))
          out.push({
            x: f.x,
            y: f.y,
            kind: f.kind,
            radius: lampPlans[f.kind].radius,
          });
    }
  }
  if (!preview)
    for (const p of w.players) {
      if (p.offline || p.zone !== zone) continue;
      const source = personalLight(p);
      if (source) out.push(source);
    }
  return out;
}
// A single lamp protects to its printed radius. Fade the last quarter
// beyond that line so two dim fringes can close a gap.
export function lightAt(sources: LightSource[], at: Point) {
  let light = 0;
  for (const s of sources) {
    const dx = at.x - s.x,
      dy = (at.y - s.y) * 1.45;
    const r2 = (dx * dx + dy * dy) / (s.radius * s.radius);
    if (r2 <= 1) return 1;
    if (r2 < 1.5625) light += (1.25 - Math.sqrt(r2)) * 4;
  }
  return Math.min(1, light);
}
export const protectedBy = (sources: LightSource[], at: Point) =>
  lightAt(sources, at) >= 1;
export const isLit = (w: World, zone: string, at: Point) =>
  protectedBy(lightSources(w, zone), at);
export const townSamples: Point[] = [];
for (let y = -315; y <= 315; y += 18)
  for (let x = -550; x <= 550; x += 25)
    if (onLand(x, y).y === y) townSamples.push({ x, y });
const regionSamples: Point[] = [];
for (let y = -495; y <= 495; y += 18)
  for (let x = -825; x <= 825; x += 25)
    if (onLand(x, y).y === y) regionSamples.push({ x, y });
export const surveyGround = (zone: string) =>
  regionalGround(zone) ? regionSamples : townSamples;
// Pressure relative to an unlit area, in whole percentage bands.
export function spawnPressure(coverage: number) {
  return coverage >= 100
    ? 5
    : coverage >= 75
      ? 20
      : coverage >= 50
        ? 40
        : coverage >= 25
          ? 70
          : 100;
}
export function surveyCoverage(sources: LightSource[], samples: Point[]) {
  if (!sources.length) return 0;
  let n = 0;
  for (const at of samples) if (protectedBy(sources, at)) n++;
  return Math.floor((100 * n) / samples.length);
}
export function lightCoverage(w: World, p: Player) {
  return surveyCoverage(lightSources(w, p.name, true), townSamples);
}
export function safetyReport(w: World, p: Player) {
  const sources = lightSources(w, p.name, true);
  const unlitHomes = p.buildings.filter(
    (b) => occupied(p, b) && !protectedBy(sources, b),
  ).length;
  const burning = p.lighting.fixtures.filter(
    (f) => !f.zone && lampPlans[f.kind].fuel,
  );
  const fuelNights = burning.length
    ? Math.min(...burning.map((f) => f.fuel)) / nightFuel
    : 0;
  return { coverage: lightCoverage(w, p), unlitHomes, fuelNights };
}
export function tickLighting(w: World, p: Player) {
  const l = p.lighting;
  if (!l.fixtures.length && l.carried === "off") return;
  // tick() has already advanced w.t. Charge [previous tick, current tick)
  // so a lamp lit just before sleeping at 22:00 lasts exactly until dawn.
  if (w.t > 0 && (w.t - 1) % dayTicks >= daylightTicks) {
    if (l.carried === "torch" && l.torch && !p.dead && --l.torch === 0) {
      l.carried = "off";
      note(w, p, "Your torch burned out");
    }
    for (const f of l.fixtures)
      if (f.fuel && anchored(p, f)) {
        f.fuel--;
        if (!f.fuel)
          note(w, p, lampPlans[f.kind].label + " out · Open Lighting (L)");
      }
  }
  if (
    w.t % dayTicks === 12 * hourTicks &&
    l.fixtures.some((f) => lampPlans[f.kind].fuel && f.fuel < nightFuel)
  )
    note(w, p, "Low light fuel before dusk · Open Lighting (L)");
}
export function canRefill(p: Player, f: Fixture, worker = false) {
  if (worker ? !!f.zone : f.zone ? f.zone !== p.zone : !atHome(p)) return false;
  const fuel = lampPlans[f.kind].fuel;
  if (!fuel || !anchored(p, f) || f.fuel > fuelLimit - nightFuel) return false;
  return fuel === "wood"
    ? (worker ? p.storage.wood : available(p, "wood")) >= 1
    : p.lighting.oil >= 1;
}
export function refill(p: Player, f: Fixture, worker = false) {
  if (!canRefill(p, f, worker)) return false;
  if (lampPlans[f.kind].fuel === "oil") p.lighting.oil--;
  else if (worker) p.storage.wood--;
  else if (!spend(p, { wood: 1 })) return false;
  f.fuel += nightFuel;
  return true;
}
export function lampWork(p: Player, r: Resident, t: number) {
  if (!p.lighting.fixtures.length || p.underAttack) return;
  const h = timeAt(t).hour;
  const target = h >= 18 ? 2 * nightFuel : nightFuel;
  function priority(f: Fixture) {
    return (
      (f.fuel === 0 ? 0 : 10000) +
      (p.buildings.some((b) => occupied(p, b) && dist(b, f) < 180) ||
      dist({ x: 420, y: 165 }, f) < 200
        ? 0
        : 2000) +
      dist(r, f)
    );
  }
  return p.lighting.fixtures
    .filter((f) => f.fuel < target && canRefill(p, f, true))
    .sort((a, b) => priority(a) - priority(b))[0];
}
export function lampDestination(p: Player, f: Fixture) {
  return p.buildings.find((b) => b.x === f.x && b.y === f.y) ?? f;
}
export function lightingCommand(w: World, p: Player, c: Command) {
  const { op, key = "", i = -1, x = 0, y = 0 } = c;
  if (
    ![
      "placeLight",
      "carryLight",
      "makeTorch",
      "makeOil",
      "refuelLight",
      "removeLight",
    ].includes(op)
  )
    return false;
  const l = p.lighting;
  const done = (s: string) => {
    note(w, p, s);
    return true;
  };
  if (p.dead) return done("Respawn first");
  if (op === "carryLight") {
    if (key === "off") {
      l.carried = "off";
      return true;
    }
    if (key === "torch" && l.torch > 0) {
      l.carried = "torch";
      return true;
    }
    if (key === "lantern" && p.field.crafted.lantern) {
      l.carried = "lantern";
      return true;
    }
    return done("Craft a light first");
  }
  if (op === "makeTorch") {
    if (l.torch > fuelLimit - nightFuel)
      return done("Up to three torches fit in the holder");
    if (!spend(p, { wood: 1, fiber: 1 }))
      return done("Need 1 wood and 1 fiber");
    l.torch += nightFuel;
    l.carried = "torch";
    return done("Torch ready · Lights after dusk");
  }
  if (!atHome(p) && !regionalGround(p.zone))
    return done("Stand in a shared region or at home");
  if (op === "makeOil") {
    if (!spend(p, { food: 1, fiber: 1 }))
      return done("Need 1 food and 1 fiber");
    l.oil += 2;
    return done("Pressed 2 flasks of lamp oil");
  }
  if (op === "placeLight") {
    if (!isLampKind(key)) return done("Choose a fixture");
    const problem = placementReason(w, p, key, { x, y });
    if (problem) return done(problem);
    const plan = lampPlans[key];
    if (!spend(p, plan.cost)) return done("Missing materials");
    if (key === "moonlamp")
      for (const k of ["moonstone", "resin"] as const) {
        const pool =
          atHome(p) && p.field.store[k] ? p.field.store : p.field.pouch;
        pool[k] = pool[k]! - 1;
      }
    l.fixtures.push({
      ...lampPosition(p, key, { x, y }),
      ...(p.zone === p.name ? {} : { zone: p.zone }),
      kind: key,
      uid: l.next++,
      fuel: plan.fuel ? nightFuel : 0,
    });
    return done(plan.label + " placed");
  }
  const f = l.fixtures.find((a) => a.uid === i);
  if (!f || (f.zone ? f.zone !== p.zone : !atHome(p)))
    return done("Select a local fixture");
  if (op === "removeLight") {
    l.fixtures.splice(l.fixtures.indexOf(f), 1);
    return done(lampPlans[f.kind].label + " removed");
  }
  return done(
    refill(p, f)
      ? lampPlans[f.kind].label + " · Added one night"
      : "Check fuel, fixture and tank space",
  );
}
