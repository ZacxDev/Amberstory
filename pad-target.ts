import { raiderNames, type RaiderRole } from "./raider-roles.ts";
import { treeProfile } from "./tree-work.ts";
import {
  ammo,
  canShoot,
  improvisedMelee,
  rangedRange,
  rangedWeapon,
} from "./archery.ts";
import { equippedMelee } from "./weapons.ts";
import { animals, beasts, goods, huntable, patchKeys } from "./field-data.ts";
import { place } from "./geography.ts";
import { handYield, requiredTool, toolError } from "./tools.ts";
import {
  dist,
  interactionReach,
  plans,
  resources,
  type Player,
  type Point,
  type World,
  type Resource,
  type Kind,
} from "./world.ts";

export type Pickable = {
  a: Point;
  k: string;
  h?: number;
  width?: number;
  post?: Point;
  label?: string;
};

export function combatPick(key: string) {
  if (key.startsWith("wild-")) {
    const animal = animals[Number(key.slice(5))];
    return !!animal && huntable(animal.id);
  }
  return /^(?:enemy-|boar-|animal)\d+$/.test(key);
}

export function samePick(a: Pickable, b: Pickable) {
  if (a.k.startsWith("enemy-") && b.k.startsWith("enemy-")) {
    const id = (a.a as { networkId?: number }).networkId;
    return (
      a.a === b.a ||
      (id !== undefined && id === (b.a as { networkId?: number }).networkId)
    );
  }
  if (a.k !== b.k) return false;
  if ("uid" in a.a || "uid" in b.a)
    return "uid" in a.a && "uid" in b.a && a.a.uid === b.a.uid;
  return (
    a.a === b.a ||
    /^(animal\d|wild-|boar-|resident-|aid-|loot-|throw-|work-)/.test(a.k) ||
    (a.a.x === b.a.x && a.a.y === b.a.y)
  );
}

export function combatReach(p: Player) {
  return canShoot(p) ? rangedRange(p) : interactionReach;
}
// A boar can be inspected without being huntable. Mirror the simulation's
// Auto choice at close range, where a loaded bow still needs ranged mode.
function needsMelee(p: Player, gap: number, ranged: boolean) {
  return (!ranged || (gap <= interactionReach && p.weaponMode !== "ranged")) &&
    !equippedMelee(p) && !improvisedMelee(p);
}
export function boarHint(p: Player, target: Pickable) {
  if (!target.k.startsWith("boar-")) return "";
  const ranged = canShoot(p);
  if (!needsMelee(p, dist(p, target.a), ranged)) return "";
  return ranged ? "Boar · Switch to ranged" : "Boar · Equip a melee weapon";
}

// Tracking range only keeps an engaged opponent identifiable. Neither aiming
// nor pressing a button can select a new opponent outside physical reach.
export function lockRange(p: Player) {
  return Math.max(320, combatReach(p) + 120);
}
type TargetOptions = {
  dx?: number;
  dy?: number;
  cycle?: number;
  combatOnly?: boolean;
  engaged?: boolean;
  pinned?: boolean;
  used?: boolean;
};

// The cycle order and counter are independent of the automatic ranking.
// Otherwise choosing a target could move it to the front on every press.
export function padSelection(
  p: Player,
  targets: Pickable[],
  previous?: Pickable,
  {
    dx = 0,
    dy = 0,
    cycle = 0,
    combatOnly = false,
    engaged = false,
    pinned = false,
    used = false,
  }: TargetOptions = {},
) {
  const aim = Math.hypot(dx, dy);
  const ranged = canShoot(p);
  const reach = ranged ? rangedRange(p) : interactionReach;
  const choices: {
    target: Pickable;
    priority: number;
    score: number;
    current: boolean;
    bearing: number;
  }[] = [];
  for (const target of targets) {
    const { a, k } = target;
    const combat = combatPick(k);
    if (combatOnly && !combat) continue;
    const gap = dist(p, a);
    const current = !!previous && samePick(previous, target);
    let blockedBoar = false;
    if (combat) {
      const tracking = current && engaged;
      if (p.cart.hitched || gap > (tracking ? lockRange(p) : reach)) continue;
      if ("hp" in a && Number(a.hp) <= 0) continue;
      if (!tracking && !k.startsWith("enemy-") && needsMelee(p, gap, ranged)) {
        if (!k.startsWith("boar-")) continue;
        // Keep useful nearby actions first, but allow aim, lock and cycling.
        blockedBoar = true;
      }
    } else {
      if (
        k.startsWith("wild-") &&
        (animals[Number(k.slice(5))]?.rare || gap > interactionReach)
      )
        continue;
      if (Object.hasOwn(resources, k) && "ready" in a && a.ready) continue;
      // A little extra room avoids dropping an interaction at the edge of
      // the automatic radius. An approach may begin further out via aiming.
      const approaching = current && used && p.target && p.focus === k;
      const limit =
        aim || (current && pinned) || approaching
          ? 320
          : current && used
            ? 220
            : 180;
      if (dist(p, target.post ?? a) > limit) continue;
    }
    const at = target.post ?? a;
    const distance = dist(p, at);
    // A building can contribute several sprites and a separate action label.
    if (choices.some((c) => samePick(c.target, target))) continue;
    // Screen-space bearing, independent of stick deflection and world zoom.
    const x = at.x - p.x,
      y = at.y - p.y;
    const cosine = (dx * x + dy * y) / (aim * Math.hypot(x, y) || 1);
    if (aim && cosine < 0.3) continue;
    // The resin beads sit on the same point as the trunk. Prefer chopping
    // on an automatic tie, while keeping the beads in the bumper cycle.
    let score = distance + (k.startsWith("resin-") ? 0.5 : 0);
    if (aim) score += (1 - cosine) * 460;
    // Immediate threats take precedence over scenery, never over deliberate aim.
    const priority = aim
      ? 0
      : blockedBoar ? -1
      : k.startsWith("enemy-") && gap <= interactionReach
        ? 2
        : ranged && p.weaponMode === "ranged" && combat
          ? 1
          : 0;
    // Avoid flickering between equally near targets as the player breathes or turns.
    if (current && !cycle) score -= 6;
    choices.push({
      target,
      priority,
      score,
      current,
      bearing: Math.atan2(x, -y),
    });
  }
  const count = choices.length;
  if (!count) return { target: undefined, index: -1, count };
  const best = choices.reduce((a, b) =>
    b.priority > a.priority || (b.priority === a.priority && b.score < a.score)
      ? b
      : a,
  );
  choices.sort(
    (a, b) =>
      a.bearing - b.bearing ||
      a.target.a.x - b.target.a.x ||
      a.target.a.y - b.target.a.y ||
      a.target.k.localeCompare(b.target.k),
  );
  const current = choices.findIndex((c) => c.current);
  const index =
    cycle && current >= 0
      ? (current + cycle + count) % count
      : (pinned || used || engaged) && current >= 0 && !aim
        ? current
        : choices.indexOf(best);
  return { target: choices[index].target, index, count };
}

export function choosePadTarget(
  p: Player,
  targets: Pickable[],
  previous?: Pickable,
  dx = 0,
  dy = 0,
  cycle = 0,
  combatOnly = false,
  pinned = false,
) {
  return padSelection(p, targets, previous, {
    dx,
    dy,
    cycle,
    combatOnly,
    pinned,
  }).target;
}

export function padPrompt(w: World, p: Player, target: Pickable) {
  const { k, a, label } = target;
  if (target.post)
    return "Travel · " + (k === "Outside" ? "Outside" : place(k));
  if (combatPick(k)) {
    const hint = boarHint(p,target);
    if (hint) return hint;
    const gap = dist(p, a);
    const ranged =
      canShoot(p) && (p.weaponMode === "ranged" || gap > interactionReach);
    const weapon = rangedWeapon(p);
    const mob = a as Point & { kind?: string; role?: RaiderRole; species?: keyof typeof beasts };
    const name = k.startsWith("boar-")
      ? "Boar"
      : k.startsWith("wild-")
        ? animals[Number(k.slice(5))].name
        : mob.species
          ? beasts[mob.species][0]
          : mob.role
            ? raiderNames[mob.role]
          : mob.kind === "npc3"
            ? "Guard"
            : title(mob.kind || "Enemy");
    const verb = ranged
      ? weapon === "bow"
        ? "Shoot"
        : "Throw " + weapon
      : k.startsWith("enemy-")
        ? "Attack"
        : "Hunt";
    return (
      verb +
      " · " +
      name +
      (ranged
        ? " · " + Math.ceil(gap) + "/" + rangedRange(p)
        : weapon === "bow" && !ammo(p)
          ? " · No arrows"
          : "")
    );
  }
  if (k.startsWith("wild-"))
    return "Observe · " + animals[Number(k.slice(5))].name;
  if (Object.hasOwn(resources, k)) {
    const id = k as Resource,
      tool = requiredTool(id);
    const verb = handYield(id)
      ? "Gather"
      : id === "tree"
        ? "Chop"
        : tool === "pickaxe"
          ? "Mine"
          : "Harvest";
    return (
      verb +
      " · " +
      (id==="tree" ? treeProfile(w.nodes.indexOf(a as World["nodes"][number]),p.zone).name : resources[id].label) +
      (tool && toolError(p, tool) ? " · Needs " + tool : "")
    );
  }
  if (Object.hasOwn(plans, k)) return "Use · " + plans[k as Kind][0];
  if (k.startsWith("loot-")) {
    const drop = w.drops.find((d) => d.id === Number(k.slice(5)));
    return drop && "species" in drop && drop.species
      ? "Harvest · " + title(drop.species)
      : "Pick up · " +
          (drop?.kind === "gear"
            ? drop.gear?.name || "Gear"
            : title(drop?.kind || "Loot"));
  }
  if (k.startsWith("throw-"))
    return (
      "Recover · " +
      title(w.throws.find((d) => d.id === Number(k.slice(6)))?.kind || "Weapon")
    );
  if (k.startsWith("patch-"))
    return "Gather · " + goods[patchKeys[Number(k.slice(6))]];
  if (k.startsWith("resident-"))
    return (
      "Inspect · " +
      (p.residents.find((r) => r.id === Number(k.slice(9)))?.name || "Resident")
    );
  if (k.startsWith("resin-")) return "Collect resin";
  if (k.startsWith("work-"))
    return (
      "Build · " +
      (p.projects.find((j) => j.uid === Number(k.slice(5)))?.kind || "Worksite")
    );
  if (k.startsWith("cache-"))
    return "Open · " + ((a as Point & { label?: string }).label || "Cache");
  if (k.startsWith("flower-")) return "Inspect flower";
  if (k.startsWith("fixture-")) return "Lighting";
  if (k.startsWith("damage-") || k.startsWith("ruin-")) return "Inspect damage";
  if (k.startsWith("aid-") || k.startsWith("revive-")) return "Revive";
  if (k.startsWith("social:") || k === "traveler") return "Talk";
  return (
    label ||
    (a as Point & { label?: string }).label ||
    title(k.replace(/[-:]\d+$/, ""))
  );
}

function title(s: string) {
  return (
    s.charAt(0).toUpperCase() +
    s.slice(1).replace(/[A-Z]/g, (c) => " " + c.toLowerCase())
  );
}
