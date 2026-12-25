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
function parts(species: Species, meat: number, hides = 2) {
  const part = (key: Portion["key"], amount: number): Portion => ({
    key,
    amount,
    ticks: durations[key],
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
    part("bone", largeGame.has(species) ? 2 : 1),
  );
  if (species === "buck") portions.push(part("antler", 1));
  return portions;
}
export function leaveCarcass(w: World, p: Player, at: Point, species: Species) {
  const id = w.nextDrop++;
  // Roll once per animal without consuming the gear or harvesting RNG streams.
  const roll = (Math.imul(w.terrain.seed ^ id, 0x9e3779b1) >>> 0) / 4294967296;
  const meat = (largeGame.has(species) ? 2 : 1) + Number(roll < 0.3);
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
    species,
    portions: parts(species, meat),
  };
  w.drops.push(drop);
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
      d.portions = parts("boar", 2, d.amount);
    }
    delete d.processing;
    const large = largeGame.has(d.species);
    const expected = parts(
      d.species,
      large ? 2 : 1,
      d.kind === "hide" ? d.amount : 2,
    );
    // Original carcasses ended with meat. Append bone once without replaying
    // work or reviving an already depleted, invalid drop.
    if (
      ["boar", "fox", "muskrat", "hare", "goat"].includes(d.species) &&
      Array.isArray(d.portions) &&
      d.portions.length === expected.length - 1 &&
      d.portions.some((step) => step?.done === false)
    ) {
      d.portions.push(expected.at(-1)!);
    }
    if (
      typeof d.species !== "string" ||
      !Object.hasOwn(speciesNames, d.species) ||
      d.kind !== (d.species === "boar" ? "hide" : "rawMeat") ||
      d.source !== d.kind ||
      !Number.isInteger(d.amount) ||
      d.amount < 1 ||
      d.amount > 2 + Number(large && d.kind === "rawMeat") ||
      !Array.isArray(d.portions) ||
      d.portions.length !== expected.length ||
      d.portions.every((part) => part.done) ||
      expected.some(({ key, ticks, amount }, i) => {
        const step = d.portions[i];
        return (
          !step ||
          step.key !== key ||
          step.ticks !== ticks ||
          !Number.isInteger(step.elapsed) ||
          step.elapsed < 0 ||
          step.elapsed > ticks ||
          step.done !== (step.elapsed === ticks) ||
          !Number.isInteger(step.amount) ||
          step.amount < amount ||
          step.amount > amount + Number(key === "rawMeat") ||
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
export function processingReason(p: Player, part: Portion) {
  if (part.done) return "Already collected";
  const k = part.key;
  return k !== "fur" && k !== "wool" && roomFor(p, k) < part.amount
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
  const error = processingReason(p, part);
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
  if (!part || processingReason(p, part)) {
    stopProcessing(p);
    return false;
  }
  // All personal work clocks check the actor's cooldown. Reserve this tick
  // before cart work, manual industry and hand crafting run.
  p.cool = Math.max(p.cool, w.t + 1);
  working(p, w.t, "Gathering");
  const knife = hasHuntingKnife(p);
  part.elapsed = Math.min(part.ticks, part.elapsed + (knife ? 2 : 1));
  if (part.elapsed < part.ticks) return true;
  stopProcessing(p);
  part.done = true;
  if (knife) wearHuntingKnife(p);
  const { key, amount } = part;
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
            : key),
  );
  if (d.portions.every((s) => s.done)) {
    w.drops.splice(w.drops.indexOf(d), 1);
    p.activeCarcass = 0;
  }
  return true;
}
