import { dayTicks, daylightTicks, hourTicks } from "./clock.ts";
import {pathId} from "./paths.ts";
import { bounds, dryRoots } from "./terrain.ts";
import { patches } from "./field-data.ts";
import type { Player, World } from "./world.ts";

type Point = { x: number; y: number };
const atPatch = (key: "flax" | "honey") => ({
  x: patches[key]![1],
  y: patches[key]![2],
});
export const hive = atPatch("honey");
const wild = ["clover", "dandelion", "daisy", "fireweed", "lavender"] as const;
const kinds = [...wild, "flax", "herb"] as const;
const stages = [
  "seed",
  "sprout",
  "growing",
  "flowering",
  "pollinated",
  "dispersing",
] as const;
type Kind = (typeof kinds)[number];
export type Flower = Point & {
  kind: Kind;
  stage: (typeof stages)[number];
  age: number;
  nectar: number;
};
const modes = ["home", "outbound", "returning", "defending"] as const;
export type Bee = Point & {
  mode: (typeof modes)[number];
  flower: number;
  cargo: number;
  target?: number;
  chase: number;
  limit?: number;
  sipping?: number;
};
export type Colony = {
  bees: Bee[];
  alarm?: {
    remaining: number;
    stings: number;
    cooldown: number;
    slots: number;
  };
  flowers: Flower[];
  ready: number;
  nectar: number;
  shortage: number;
  age: number;
};
export type Colonies = Record<string, Colony>;
const sizes = [
  { size: "Small", capacity: 4, maxPopulation: 8, reserve: 2 },
  { size: "Medium", capacity: 8, maxPopulation: 15, reserve: 3 },
  { size: "Large", capacity: 12, maxPopulation: 24, reserve: 4 },
];
const maxFlowers = 32,
  perComb = 130,
  flight = hourTicks / 2;
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const mature = (f: Flower) =>
  f.stage === "flowering" || f.stage === "pollinated";
const patch = (f: Flower) => f.kind === "flax" || f.kind === "herb";
const nearby = (b: Bee) => b.mode !== "defending" && distance(b, hive) <= 54;
const bee = (): Bee => ({
  ...hive,
  mode: "home",
  flower: -1,
  cargo: 0,
  chase: 0,
});
const bloom = (p: Point, kind: Kind, age = 0): Flower => ({
  x: p.x,
  y: p.y,
  kind,
  age,
  stage: "flowering",
  nectar: 4,
});
const sizeOf = (c: Colony) =>
  sizes.find(
    (s) =>
      c.bees.length <= s.maxPopulation &&
      c.ready + Number(c.nectar > 0) <= s.capacity,
  )!;

// Two stands per species give each bee a compatible second stop.
// The original patches stay in their own harvest systems and never spread.
export function newColony(_zone: string, t = 0, depleted = false): Colony {
  const sites = [
    [103, -276],
    [164, -243],
    [231, -210],
    [265, -266],
    [368, -244],
    [382, -185],
    [-35, -255],
    [-43, -198],
    [210, -129],
    [260, -152],
  ];
  return {
    bees: Array.from({ length: 12 }, bee),
    ready: depleted ? 0 : 5,
    nectar: 0,
    shortage: 0,
    age: 0,
    flowers: [
      ...sites.map(([x, y], i) =>
        bloom(
          { x, y },
          wild[Math.floor(i / 2)],
          (i * hourTicks + t) % (10 * hourTicks),
        ),
      ),
      bloom(atPatch("flax"), "flax"),
    ],
  };
}

// Interrupted trips can still lose their cargo.
export function incomingHoney(c: Colony) {
  const carried = c.bees.reduce((n, b) => n + b.cargo, 0);
  return Math.min(100, Math.floor((100 * (c.nectar + carried)) / perComb));
}

export function hiveInfo(c: Colony) {
  const size = sizeOf(c),
    ready = c.ready,
    filling = Number(c.nectar > 0);
  return {
    ...size,
    ready,
    filling,
    empty: size.capacity - ready - filling,
    progress: Math.floor((100 * c.nectar) / perComb),
    blooms: c.flowers.filter(mature).length,
    surplus: Math.max(0, ready - size.reserve),
    condition:
      ready === 0
        ? "Starving"
        : ready < size.reserve
          ? "Struggling"
          : c.shortage || c.bees.length < 6
            ? "Recovering"
            : ready > size.reserve
              ? "Thriving"
              : "Healthy",
    home: c.bees.filter((b) => b.mode === "home").length,
    foraging: c.bees.filter(
      (b) => b.mode === "outbound" || b.mode === "returning",
    ).length,
    guards: c.bees.filter(nearby).length,
  };
}

export function harvestComb(w: World, p: Player, count: number, level = 1) {
  const c = w.habitats.colonies[p.zone];
  const none = { taken: 0, sustainable: false, guards: 0 };
  if (!c || (count !== 0 && count !== 1)) return none;
  const { surplus, ready } = hiveInfo(c);
  const taken = count === 0 ? surplus : Math.min(ready, count);
  if (!taken) return none;
  c.ready -= taken;
  // Only the owner can harvest. Repeated takes share one pursuit budget.
  c.alarm ??= {
    remaining: 400 - 10 * Math.min(10, level - 1),
    stings: 5,
    cooldown: 0,
    slots: 3 - Number(level >= 2) - Number(level >= 8),
  };
  const guards = recruitGuards(c, p);
  return { taken, sustainable: taken <= surplus, guards };
}

function recruitGuards(c: Colony, p: Player) {
  const alarm = c.alarm!;
  const active = c.bees.filter((b) => b.mode === "defending").length;
  const limit = Math.min(alarm.slots, alarm.stings, c.bees.length - 2) - active;
  let guards = 0;
  for (const b of c.bees) {
    if (guards >= limit) break;
    if (!nearby(b)) continue;
    b.mode = "defending";
    b.target = p.id;
    delete b.sipping;
    b.chase = -20;
    delete b.limit;
    b.cargo = 0;
    guards++;
  }
  return guards;
}

export function attackBee(w: World, p: Player, index: number) {
  const c = w.habitats.colonies[p.zone],
    b = c?.bees[index];
  if (
    !b ||
    b.mode !== "defending" ||
    b.target !== p.id ||
    distance(p, b) > 65 ||
    c.bees.length <= 2
  )
    return false;
  c.bees.splice(index, 1);
  return true;
}

export function pollinationBonus(
  w: World,
  zone: string,
  kind: string,
  point: Point,
) {
  const f = w.habitats.colonies[zone]?.flowers.find(
    (f) => f.kind === kind && patch(f) && !distance(f, point),
  );
  if (!f) return 0;
  const bonus = Number(f.stage === "pollinated");
  f.stage = "seed";
  f.nectar = 0;
  return bonus;
}

function disperse(w: World, p: Player, c: Colony, f: Flower) {
  if (c.flowers.length >= maxFlowers) return;
  for (let i = 0; i < 8; i++) {
    const angle = i * 2.4 + c.flowers.length;
    const x = f.x + Math.round(Math.cos(angle) * (48 + i * 6)),
      y = f.y + Math.round(Math.sin(angle) * (48 + i * 6));
    const pos = { x, y };
    if (
      x < bounds.west ||
      x > bounds.east ||
      y < bounds.north ||
      !dryRoots(x, y, 28) ||
      p.paths[pathId(x,y)] ||
      distance(pos, hive) < 60 ||
      c.flowers.some((other) => distance(pos, other) < 37) ||
      p.buildings.some((site) => distance(pos, site) < 85) ||
      w.nodes.some((n) => n.zone === p.name && distance(n, pos) < 32)
    )
      continue;
    c.flowers.push({ ...bloom(pos, f.kind), stage: "seed", nectar: 0 });
    return;
  }
}

function tendFlowers(w: World, p: Player, c: Colony) {
  for (const f of c.flowers.slice()) {
    if (p.paths[pathId(f.x,f.y)]) { f.stage="seed";f.nectar=0;f.age=0;continue; }
    if (patch(f)) {
      const dormant =
        f.kind === "flax"
          ? w.habitats.due["g:" + p.name + ":flax"]
          : w.nodes.find(
              (n) => n.zone === p.name && n.kind === "herb" && !distance(n, f),
            )?.ready;
      if (dormant) {
        f.stage = "seed";
        f.nectar = 0;
        continue;
      }
      if (!mature(f)) f.stage = "flowering";
    } else {
      f.age += hourTicks;
      if (mature(f) && f.age >= 12 * hourTicks) {
        const seeded = f.stage === "pollinated";
        if (seeded) disperse(w, p, c, f);
        f.stage = seeded ? "dispersing" : "seed";
        f.age = 0;
      } else if (!mature(f) && f.age >= hourTicks * 2) {
        f.stage =
          f.stage === "dispersing"
            ? "seed"
            : stages[stages.indexOf(f.stage) + 1];
        f.age = 0;
      }
    }
    f.nectar = mature(f) ? 4 : 0;
  }
}

function move(b: Bee, to: Point, speed: number) {
  const gap = distance(b, to);
  if (gap <= speed) {
    b.x = to.x;
    b.y = to.y;
    return true;
  }
  b.x += ((to.x - b.x) * speed) / gap;
  b.y += ((to.y - b.y) * speed) / gap;
  return false;
}

function dispatch(c: Colony, b: Bee, i: number) {
  const start = (Math.floor(c.age / flight) * 7 + i) % c.flowers.length;
  for (let j = 0; j < c.flowers.length; j++) {
    const index = (start + j) % c.flowers.length,
      f = c.flowers[index];
    if (!f.nectar || !mature(f)) continue;
    b.flower = index;
    b.mode = "outbound";
    return;
  }
}

function visit(c: Colony, b: Bee) {
  const f = c.flowers[b.flower];
  if (!move(b, f, 2)) return;
  // A real pause on the bloom gives observers time to inspect the hive
  // while the colony is away, even when the nearest flowers are close.
  if (mature(f) && f.nectar && (b.sipping ?? 0) < 80) {
    b.sipping = (b.sipping ?? 0) + 1;
    return;
  }
  delete b.sipping;
  b.mode = "returning";
  if (!mature(f) || !f.nectar) return;
  f.nectar--;
  if (b.cargo || patch(f)) f.stage = "pollinated";
  if (!b.cargo) {
    // Flax and herb nodes represent entire patches, with multiple blossoms.
    b.cargo = ["clover", "fireweed", "lavender"].includes(f.kind) ? 2 : 1;
    const next = c.flowers.findIndex(
      (g) =>
        g !== f &&
        g.kind === f.kind &&
        g.nectar &&
        mature(g) &&
        distance(f, g) < 260,
    );
    if (next >= 0) {
      b.flower = next;
      b.mode = "outbound";
    }
  }
}

// The day ends with one meal. Count time below reserve so harvesting
// just before dawn never wipes out a healthy colony in a single tick.
function feed(c: Colony) {
  const size = sizeOf(c);
  if (c.shortage >= dayTicks / 2) {
    c.bees.length = Math.max(2, c.bees.length - (c.ready ? 1 : 2));
  } else if (c.ready > size.reserve && c.bees.length < 24) c.bees.push(bee());
  if (c.ready > 0 && c.bees.length >= 5) c.ready--;
  c.shortage = 0;
}

type Sting = (victim: Player) => boolean | void;

function defend(c: Colony, p: Player, sting: Sting) {
  const alarm = c.alarm;
  if (
    !alarm ||
    alarm.remaining <= 0 ||
    !alarm.stings ||
    p.dead ||
    p.zone !== p.name ||
    distance(p, hive) > 190 ||
    c.bees.length <= 2
  ) {
    delete c.alarm;
    for (const b of c.bees) {
      if (b.mode !== "defending") continue;
      b.mode = "returning";
      b.chase = 0;
      delete b.target;
      delete b.limit;
    }
    return;
  }
  alarm.remaining--;
  if (alarm.cooldown) alarm.cooldown--;
  recruitGuards(c, p);
  for (const b of c.bees) {
    if (b.mode !== "defending" || (b.chase < 0 && ++b.chase < 0)) continue;
    if (!move(b, p, 10) || alarm.cooldown || sting(p) === false) continue;
    c.bees.splice(c.bees.indexOf(b), 1);
    alarm.cooldown = 40;
    alarm.stings--;
    break;
  }
}

export function tickColonies(w: World, sting: Sting) {
  for (const p of w.players) {
    if (p.bot || p.offline) continue;
    const c = (w.habitats.colonies[p.name] ??= newColony(p.name, w.t));
    if (!c.age) {
      for (const n of w.nodes)
        if (
          n.zone === p.name &&
          n.kind === "herb" &&
          c.flowers.length < maxFlowers &&
          !c.flowers.some((f) => !distance(f, n))
        ) {
          const f = bloom(n, "herb");
          if (n.ready) {
            f.stage = "seed";
            f.nectar = 0;
          }
          c.flowers.push(f);
        }
      const flax = c.flowers.find((f) => f.kind === "flax");
      if (flax && w.habitats.due["g:" + p.name + ":flax"]) {
        flax.stage = "seed";
        flax.nectar = 0;
      }
    }
    c.age++;
    if (c.ready < sizeOf(c).reserve) c.shortage++;
    if (c.age % hourTicks === 0) tendFlowers(w, p, c);
    if (c.age % dayTicks === 0) feed(c);
    if (c.alarm || c.bees.some((b) => b.mode === "defending"))
      defend(c, p, sting);
    const daylight = w.t % dayTicks < daylightTicks;
    for (let i = 0; i < c.bees.length; i++) {
      const b = c.bees[i];
      if (b.mode === "defending") continue;
      if (b.mode === "home") {
        if (!c.alarm && daylight && c.age % flight === i + 1) dispatch(c, b, i);
        else if (daylight && i < 4) {
          const a = i * 1.57 + c.age / 28;
          b.x = hive.x + Math.round(36 * Math.cos(a));
          b.y = hive.y + Math.round(20 * Math.sin(a));
        } else {
          b.x = hive.x;
          b.y = hive.y;
        }
      } else if (b.mode === "outbound" && daylight) visit(c, b);
      else {
        delete b.sipping;
        b.mode = "returning";
        if (move(b, hive, 2)) {
          if (c.ready < sizeOf(c).capacity) {
            c.nectar += b.cargo;
            if (c.nectar >= perComb) {
              c.ready++;
              c.nectar = 0;
            }
          }
          Object.assign(b, bee());
        }
      }
    }
  }
}
const integer = (n: number, min: number, max: number) =>
  Number.isSafeInteger(n) && n >= min && n <= max;
const positioned = (p: Point) =>
  p &&
  Number.isFinite(p.x) &&
  Number.isFinite(p.y) &&
  Math.abs(p.x) <= 1000 &&
  Math.abs(p.y) <= 600;
export function validColonies(data: Colonies, t: number) {
  return (
    !!data &&
    typeof data === "object" &&
    !Array.isArray(data) &&
    Object.values(data).every(
      (c) =>
        c &&
        integer(c.age, 0, t) &&
        (c.alarm === undefined ||
          (!!c.alarm &&
            integer(c.alarm.remaining, 0, 400) &&
            integer(c.alarm.stings, 0, 5) &&
            integer(c.alarm.cooldown, 0, 40) &&
            integer(c.alarm.slots, 1, 3))) &&
        integer(c.shortage, 0, dayTicks) &&
        integer(c.ready, 0, 12) &&
        integer(c.nectar, 0, c.ready === 12 ? 0 : perComb - 1) &&
        Array.isArray(c.flowers) &&
        integer(c.flowers.length, 1, maxFlowers) &&
        c.flowers.every(
          (f) =>
            positioned(f) &&
            kinds.includes(f.kind) &&
            stages.includes(f.stage) &&
            integer(f.age, 0, 12 * hourTicks) &&
            integer(f.nectar, 0, 4),
        ) &&
        Array.isArray(c.bees) &&
        integer(c.bees.length, 2, 24) &&
        c.bees.every(
          (b) =>
            positioned(b) &&
            modes.includes(b.mode) &&
            integer(
              b.flower,
              b.mode === "outbound" ? 0 : -1,
              c.flowers.length - 1,
            ) &&
            integer(b.chase, -20, 400) &&
            integer(b.cargo, 0, 2) &&
            (b.sipping === undefined || integer(b.sipping, 1, 80)) &&
            (b.mode !== "defending" ||
              (integer(b.target!, 0, 3) &&
                (b.limit === undefined || integer(b.limit, 20, 40)))),
        ),
    )
  );
}
