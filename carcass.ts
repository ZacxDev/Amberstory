import { spendEnergy,workDone } from "./tactics.ts";
import {bindCarcass} from "./thrown.ts";
import { processingSpeedBonus, processingYieldChance } from "./progression.ts";
import { working } from "./activity.ts";
import { hasHuntingKnife, wearHuntingKnife } from "./camp-cooking.ts";
import { emit } from "./feedback.ts";
import { addStack, roomFor } from "./inventory.ts";
import { completeQuest, gatheringQuests } from "./quest-rewards.ts";
import { earn } from "./regional.ts";
import {
  dist,
  note,
  type Drop,
  type Player,
  type Point,
  type World,
} from "./world.ts";

export const speciesNames = {
  boar: "Wild boar",
  fox: "Red fox",
  muskrat: "Muskrat",
  hare: "Snowshoe hare",
  goat: "Mountain goat",
  deer: "Doe",
  buck: "Buck",
  rabbit: "Rabbit",
  squirrel: "Red squirrel",
  chipmunk: "Chipmunk",
  bluebird: "Bluebird",
  pigeon: "Pigeon",
  duck: "River duck",
  otter: "River otter",
  frog: "Marsh frog",
  heron: "Great heron",
  turtle: "Pond turtle",
  owl: "Great owl",
  marmot: "Marmot",
  eagle: "Golden eagle",
} as const;
export type Species = keyof typeof speciesNames;
const birds = new Set<Species>([
  "bluebird",
  "pigeon",
  "duck",
  "heron",
  "owl",
  "eagle",
]);
const largeGame = new Set<Species>(["boar", "goat", "deer", "buck"]);
export const sizeProfiles = {
  tiny: { meat: [1, 1], time: 0.4, wear: 0.25, xp: 2, bones: 1 },
  small: { meat: [1, 2], time: 0.65, wear: 0.5, xp: 3, bones: 1 },
  medium: { meat: [2, 3], time: 1, wear: 1, xp: 4, bones: 1 },
  large: { meat: [3, 5], time: 1.4, wear: 1.5, xp: 5, bones: 2 },
  "very large": { meat: [5, 8], time: 1.8, wear: 2, xp: 6, bones: 3 },
} as const;
// Resting widths follow the live silhouette, with legs tucked and wings folded.
// The painted bodies have different aspect ratios from their standing poses.
export const gameBodies = {
  squirrel: ["tiny", 34],
  chipmunk: ["tiny", 31],
  bluebird: ["tiny", 29],
  frog: ["tiny", 29],
  rabbit: ["small", 34],
  hare: ["small", 35],
  pigeon: ["small", 35],
  turtle: ["small", 46],
  duck: ["small", 40],
  muskrat: ["small", 47],
  marmot: ["small", 39],
  fox: ["medium", 59],
  otter: ["medium", 52],
  owl: ["medium", 45],
  heron: ["medium", 58],
  eagle: ["medium", 65],
  boar: ["large", 62],
  goat: ["large", 69],
  deer: ["very large", 68],
  buck: ["very large", 62],
} as const satisfies Record<
  Species,
  readonly [keyof typeof sizeProfiles, number]
>;
export const profileFor = (species: Species) =>
  sizeProfiles[gameBodies[species][0]];
const durations = {
  hide: 60,
  rawSinew: 40,
  rawMeat: 60,
  fur: 40,
  wool: 40,
  bone: 40,
  antler: 60,
  flightFeather: 40,
};
export type Portion = {
  key: keyof typeof durations;
  amount: number;
  ticks: number;
  elapsed: number;
  done: boolean;
  // Freeze bonus eligibility at the first attempt. The active worker still
  // determines speed and receives the XP when the portion is collected.
  processingXP?: number;
};
export type Carcass = Drop & {
  kind: "hide" | "rawMeat";
  carcass: true;
  species: Species;
  portions: Portion[];
  processing?: Portion["key"];
};
export function isCarcass(d: Drop): d is Carcass {
  return "carcass" in d && d.carcass === true;
}
function parts(species: Species, meat: number, hides = 2, legacy = false) {
  const size = profileFor(species);
  const part = (key: Portion["key"], amount: number): Portion => ({
    key,
    amount,
    ticks: durations[key] * (legacy ? 1 : size.time),
    elapsed: 0,
    done: false,
  });
  const portions: Portion[] = [];
  if (species === "boar" || species === "deer" || species === "buck") {
    portions.push(part("hide", hides), part("rawSinew", 1));
  } else if (birds.has(species)) {
    portions.push(part("flightFeather", 2));
  } else if (species !== "frog" && species !== "turtle") {
    portions.push(part(species === "goat" ? "wool" : "fur", 1));
  }
  portions.push(
    part("rawMeat", meat),
    part("bone", legacy ? (largeGame.has(species) ? 2 : 1) : size.bones),
  );
  if (species === "buck") portions.push(part("antler", 1));
  return portions;
}
export function leaveCarcass(w: World, p: Player, at: Point, species: Species, quarry?:import("./thrown.ts").Thrown["quarry"]) {
  const id = w.nextDrop++;
  // Roll once per animal without consuming the gear or harvesting RNG streams.
  const roll = (Math.imul(w.terrain.seed ^ id, 0x9e3779b1) >>> 0) / 4294967296;
  const [min, max] = profileFor(species).meat;
  const meat = min + Math.floor(roll * (max - min + 1));
  const kind = species === "boar" ? "hide" : "rawMeat";
  const drop: Carcass = {
    x: at.x,
    y: at.y,
    zone: p.zone,
    owner: p.id,
    id,
    kind,
    source: kind,
    amount: species === "boar" ? 2 : meat,
    carcass: true,
    fallenAt: w.t,
    species,
    portions: parts(species, meat),
  };
  w.drops.push(drop);
  if(species==="boar")quarry={group:"boar",index:w.boars.indexOf(at as World["boars"][number])};
  if(quarry)bindCarcass(w,p.zone,quarry,at,p.id,id);
}
export function restoreCarcasses(w: World) {
  for (const p of w.players) p.activeCarcass = 0;
  for (const d of w.drops) {
    if (!isCarcass(d)) continue;
    if (!w.players.some((p) => p.id === d.owner))
      throw Error("Invalid carcass owner");
    if (
      !d.species &&
      !d.portions &&
      d.kind === "hide" &&
      d.source === "hide" &&
      [1, 2].includes(d.amount)
    ) {
      d.species = "boar";
      d.portions = parts("boar", 2, d.amount, true);
    }
    delete d.processing;
    if (
      typeof d.species !== "string" ||
      !Object.hasOwn(speciesNames, d.species)
    )
      throw Error("Invalid carcass species");
    // Before size-based processing, a carcass had no timestamp. Preserve its
    // original work clocks and already-rolled rewards through every reload.
    const legacy = d.fallenAt === undefined;
    if (
      !legacy &&
      (!Number.isSafeInteger(d.fallenAt) ||
        d.fallenAt! < 0 ||
        d.fallenAt! > w.t)
    )
      throw Error("Invalid carcass age");
    const oldMin = largeGame.has(d.species) ? 2 : 1;
    const [min, max] = legacy
      ? [oldMin, oldMin + 1]
      : profileFor(d.species).meat;
    const expected = parts(
      d.species,
      min,
      d.kind === "hide" ? d.amount : 2,
      legacy,
    );
    // Original carcasses ended with meat. Append bone once without replaying
    // work or reviving an already depleted, invalid drop.
    if (
      legacy &&
      ["boar", "fox", "muskrat", "hare", "goat"].includes(d.species) &&
      Array.isArray(d.portions) &&
      d.portions.length === expected.length - 1 &&
      d.portions.some((step) => step?.done === false)
    ) {
      d.portions.push(expected.at(-1)!);
    }
    if (
      d.kind !== (d.species === "boar" ? "hide" : "rawMeat") ||
      d.source !== d.kind ||
      !Number.isInteger(d.amount) ||
      (d.kind === "hide"
        ? d.amount !== 2 && !(legacy && d.amount === 1)
        : d.amount < min || d.amount > max) ||
      !Array.isArray(d.portions) ||
      d.portions.length !== expected.length ||
      d.portions.every((part) => part.done) ||
      expected.some(({ key, ticks, amount }, i) => {
        const step = d.portions[i];
        return (
          !step ||
          step.key !== key ||
          step.ticks !== ticks ||
          (step.processingXP !== undefined &&
            (!Number.isSafeInteger(step.processingXP) ||
              step.processingXP < 0)) ||
          !Number.isFinite(step.elapsed) ||
          Math.round(step.elapsed * 1000) / 1000 !== step.elapsed ||
          step.elapsed < 0 ||
          step.elapsed > ticks ||
          step.done !== (step.elapsed === ticks) ||
          !Number.isInteger(step.amount) ||
          step.amount < amount ||
          step.amount > (key === "rawMeat" ? max : amount) ||
          (d.kind === "rawMeat" &&
            key === "rawMeat" &&
            step.amount !== d.amount)
        );
      })
    )
      throw Error("Invalid carcass progress");
  }
}
export function nearbyCarcass(w: World, p: Player) {
  if (!p.activeCarcass || p.dead || p.offline) return;
  const d = w.drops.find((d) => d.id === p.activeCarcass);
  if (
    d &&
    isCarcass(d) &&
    d.owner === p.id &&
    d.zone === p.zone &&
    (d.roomId ?? 0) === p.roomId &&
    dist(p, d) <= 130
  )
    return d;
}

export function processingRate(p: Player) {
  return (
    (hasHuntingKnife(p) ? 2 : 1) *
    (1 + processingSpeedBonus(p.skills.processing))
  );
}
export function portionChance(p: Player, part: Portion) {
  return part.key === "antler"
    ? 0
    : processingYieldChance(
        part.processingXP ?? (part.done ? 0 : p.skills.processing),
      );
}
// A separate deterministic sample per physical drop and portion. No gameplay
// RNG is advanced when checking capacity, resuming or painting the panel.
export function portionYield(w: World, p: Player, d: Carcass, part: Portion) {
  const chance = portionChance(p, part);
  if (!chance) return part.amount;
  let hash = w.terrain.seed ^ Math.imul(d.id, 0x9e3779b1);
  for (const letter of part.key)
    hash = Math.imul(hash ^ letter.charCodeAt(0), 16777619);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  const sample = ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
  return part.amount + Number(sample < chance);
}
export function processingReason(
  w: World,
  p: Player,
  d: Carcass,
  part: Portion,
) {
  if (part.done) return "Already collected";
  const k = part.key;
  return k !== "fur" &&
    k !== "wool" &&
    roomFor(p, k) < portionYield(w, p, d, part)
    ? "Make room in your pack"
    : "";
}
// Holds are input, never save state. The portion itself remembers completed work.
const holds = new WeakMap<Player, Carcass>();
export function stopProcessing(p: Player) {
  const d = holds.get(p);
  if (d) delete d.processing;
  holds.delete(p);
}
export function openCarcass(w: World, p: Player, d: Carcass) {
  if (d.owner !== p.id) return;
  stopProcessing(p);
  p.activeCarcass = d.id;
  p.interaction = "carcass";
  p.interacted++;
}
export function processCarcass(w: World, p: Player, id: number, key: string) {
  const d = nearbyCarcass(w, p);
  if (!d || d.id !== id) return;
  const part = d.portions.find((s) => s.key === key);
  if (!part) return;
  if (!part.done) part.processingXP ??= p.skills.processing;
  const error = processingReason(w, p, d, part);
  if (error) return note(w, p, error);
  stopProcessing(p);
  d.processing = part.key;
  holds.set(p, d);
}
export function tickProcessing(w: World, p: Player) {
  const d = holds.get(p);
  if (!d) return false;
  if (d !== nearbyCarcass(w, p) || p.target || p.harvest >= 0 || p.sleepUntil) {
    stopProcessing(p);
    return false;
  }
  const part = d.portions.find((s) => s.key === d.processing);
  if (!part || processingReason(w, p, d, part)) {
    stopProcessing(p);
    return false;
  }
  // All personal work clocks check the actor's cooldown. Reserve this tick
  // before cart work, manual industry and hand crafting run.
  const seconds = Math.min(part.ticks-part.elapsed,processingRate(p))/20;
  const effort = seconds / processingRate(p);
  if (p.workRest && p.stamina < 25) return false;
  if (!spendEnergy(p,w.t,20*effort/4.2,.97*effort/4.2)) {
    p.workRest=true;
    return false;
  }
  p.workRest=false;
  p.cool = Math.max(p.cool, w.t + 1);
  working(p, w.t, "Gathering");
  const knife = hasHuntingKnife(p);
  // Keep older whole-tick saves valid while avoiding accumulated drift at
  // fractional speeds, especially when a knife is added halfway through.
  part.elapsed = Math.min(
    part.ticks,
    Math.round((part.elapsed + processingRate(p)) * 1000) / 1000,
  );
  if (part.elapsed < part.ticks) return true;
  workDone(p);
  stopProcessing(p);
  part.done = true;
  if (knife) wearHuntingKnife(p, profileFor(d.species).wear);
  const { key } = part;
  const amount = portionYield(w, p, d, part);
  p.skills.processing += profileFor(d.species).xp;
  if (key === "fur" || key === "wool") earn(p, key, amount);
  else {
    addStack(p, key, amount);
    p.skills.carrying += amount;
    if (key === "hide") {
      p.xp++;
      if (p.hide + p.storage.hide >= 2) completeQuest(w, p, "hides");
      gatheringQuests(w, p);
    }
    emit(w, {
      type: "pickup",
      zone: d.zone,
      x: d.x,
      y: d.y,
      player: p.id,
      owner: p.id,
      source: key,
    });
  }
  note(
    w,
    p,
    "Collected " +
      amount +
      " " +
      (key === "rawMeat"
        ? "raw meat"
        : key === "rawSinew"
          ? "raw sinew"
          : key === "flightFeather"
            ? "feathers"
            : key) +
      (amount > part.amount ? " · +1 Processing bonus" : ""),
  );
  if (d.portions.every((s) => s.done)) {
    w.drops.splice(w.drops.indexOf(d), 1);
    p.activeCarcass = 0;
  }
  return true;
}
