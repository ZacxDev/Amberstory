import {
  animals,
  airborne,
  huntable,
  quarry,
  type Quarry,
} from "./field-data.ts";
import {
  canShoot,
  rangedRange,
  rangedHit,
  improvisedMelee,
} from "./archery.ts";
import { equippedMelee } from "./weapons.ts";
import { leaveCarcass } from "./carcass.ts";
import { dayTicks } from "./clock.ts";
import { emit } from "./feedback.ts";
import { onLand } from "./terrain.ts";
import { damageGame, type Hunted } from "./hunting-skill.ts";
import { detected, hitPrey, isBuck, startle } from "./prey.ts";
import { animalPoint, animalPresent, viewZone } from "./regional.ts";
import {
  dist,
  note,
  interactionReach,
  swingWeapon,
  type World,
  type Player,
  type Point,
} from "./world.ts";

export type WildState = Point &
  Hunted & {
    fleeUntil: number;
    threat: Point;
  };
const wary = (id: Quarry) =>
  airborne(id) || ["squirrel", "chipmunk", "hare", "marmot"].includes(id);
function alarm(w: World, p: Player, i: number, id: Quarry, at: Point) {
  const key = p.zone + "-" + i;
  const state = (w.habitats.game[key] ??= {
    x: at.x,
    y: at.y,
    hp: quarry[id],
    fleeUntil: 0,
    threat: { x: p.x, y: p.y },
  });
  state.fleeUntil = w.t + (wary(id) ? 16 : 12);
  state.threat = { x: p.x, y: p.y };
  return state;
}

// Undisturbed animals follow the original paths. Carry only fleeing, returning
// or wounded animals in snapshots, separately for each town.
export function tickGame(w: World, connected?: Set<number>) {
  const zones = new Set<string>();
  for (const p of w.players) {
    if (
      p.offline ||
      p.dead ||
      p.bot ||
      p.zone.includes("/") ||
      (connected && !connected.has(p.id)) ||
      zones.has(p.zone) ||
      w.players.some((owner) => owner.name === p.zone && owner.offline)
    )
      continue;
    zones.add(p.zone);
    const z = viewZone(p);
    const locals = w.players.filter(
      (q) =>
        q.zone === p.zone &&
        !q.offline &&
        !q.bot &&
        !q.dead &&
        (!connected || connected.has(q.id)),
    );
    animals.forEach((a, i) => {
      const id = a.id;
      if (a.zone !== z || !huntable(id) || !animalPresent(w, i, p.zone)) return;
      const key = p.zone + "-" + i;
      const idle = animalPoint(i, w.t, w, p.zone, true);
      let state = w.habitats.game[key];
      const at = state ?? idle;
      const radius = wary(id)
        ? 142
        : id === "turtle"
          ? 55
          : id === "goat"
            ? 88
            : 110;
      const near = detected(locals, at, w.t, radius);
      if (near) state = alarm(w, near, i, id, at);
      if (!state) return;
      const escaping = state.fleeUntil > w.t;
      const target = escaping ? state.threat : idle;
      const gap = dist(state, target);
      if (!escaping && gap <= 3) {
        if (state.hp === quarry[id] && !state.hunt) delete w.habitats.game[key];
        else Object.assign(state, idle);
        return;
      }
      const speed = !escaping
        ? 3
        : airborne(id)
          ? 19
          : wary(id)
            ? 15
            : id === "turtle"
              ? 3
              : 10;
      let angle =
        Math.atan2((target.y - state.y) * 1.45, target.x - state.x) +
        (escaping ? Math.PI : 0);
      if (escaping && (id === "otter" || id === "muskrat"))
        angle = Math.atan2(Math.sin(angle) + 0.65, Math.cos(angle));
      for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
        const x = state.x + Math.cos(angle + turn) * speed;
        const y = state.y + (Math.sin(angle + turn) * speed) / 1.45;
        const step = onLand(x, y);
        if (x !== step.x || y !== step.y) continue;
        Object.assign(state, step);
        break;
      }
    });
  }
}

export function scatter(w: World, p: Player, at: Point) {
  for (const a of w.prey)
    if (a.zone === p.zone && dist(a, at) < 165) startle(w, p, a);
  animals.forEach((a, i) => {
    if (
      a.zone !== viewZone(p) ||
      !huntable(a.id) ||
      !animalPresent(w, i, p.zone)
    )
      return;
    const pt = animalPoint(i, w.t, w, p.zone);
    if (dist(pt, at) < 165) alarm(w, p, i, a.id, pt);
  });
}

// Only explicit clicks enter here. Never acquire game through automatic combat.
export function huntAnimal(w: World, p: Player, key: string) {
  if (
    p.dead ||
    p.offline ||
    p.cart.hitched ||
    p.cool > w.t ||
    p.zone.includes("/") ||
    p.motion.rollUntil > w.t ||
    p.motion.jumpUntil > w.t
  )
    return;
  const match = /^(animal|wild-)(\d+)$/.exec(key);
  if (!match) return;
  const i = Number(match[2]);
  const prey = match[1] === "animal" ? w.prey[i] : undefined;
  const animal = match[1] === "wild-" ? animals[i] : undefined;
  if (
    prey
      ? !prey.hp || prey.zone !== p.zone
      : !animal || animal.zone !== viewZone(p) || !animalPresent(w, i, p.zone)
  )
    return;
  const at = prey ?? animalPoint(i, w.t, w, p.zone);
  const gap = dist(p, at);
  const id = prey?.kind ?? animal!.id;
  if (animal && !huntable(id)) {
    if (gap <= interactionReach && !animal.rare) {
      if (!p.field.seen.includes(id)) p.field.seen.push(id);
      note(w, p, animal.name + " · Recorded in your field guide");
    }
    return;
  }
  const ranged =
    canShoot(p) && (gap > interactionReach || p.weaponMode === "ranged");
  if (
    gap > (ranged ? rangedRange(p) : interactionReach) ||
    (!ranged && !equippedMelee(p) && !improvisedMelee(p))
  ) {
    if (prey && gap < 210) startle(w, p, prey);
    return note(
      w,
      p,
      gap > interactionReach
        ? "Out of reach · Ready a ranged weapon"
        : "Equip a weapon to hunt",
    );
  }
  p.target = null;
  p.focus = "";
  const state = w.habitats.game[p.zone + "-" + i];
  const target = {
    x: at.x,
    y: at.y,
    kind: id,
    moving: prey
      ? prey.stride > 0 || prey.fleeUntil > w.t
      : (state?.fleeUntil ?? 0) > w.t,
  };
  const damage = ranged ? rangedHit(w, p, target) : swingWeapon(w, p, target);
  if (!damage && p.cool <= w.t) return;
  scatter(w, p, at);
  if (!damage) return;
  if (!p.field.seen.includes(id)) p.field.seen.push(id);
  const shot=w.throws.at(-1);
  if(ranged&&p.action==="bow"&&shot?.kind==="arrow"&&shot.at===w.t&&shot.owner===p.id)
    shot.quarry={group:prey?"prey":"wild",index:i};
  const prior = prey?.hp ?? w.habitats.game[p.zone + "-" + i].hp;
  let remaining = 0;
  if (prey) {
    hitPrey(w, p, prey, damage);
    remaining = prey.hp;
    if (!remaining)
      leaveCarcass(w, p, at, isBuck(prey, i) ? "buck" : prey.kind,{group:"prey",index:i});
  } else if (huntable(id)) {
    const mark = p.zone + "-" + i;
    const wild = w.habitats.game[mark];
    damageGame(w, p, wild, id, damage);
    remaining = wild.hp;
    if (!remaining) {
      delete w.habitats.game[mark];
      w.habitats.due[mark] = w.t + dayTicks;
      leaveCarcass(w, p, at, id,{group:"wild",index:i});
    }
  }
  const projectile = w.throws.at(-1);
  if (
    remaining &&
    ranged &&
    p.action === "throw" &&
    projectile?.kind === "spear" &&
    projectile.owner === p.id &&
    projectile.at === w.t
  )
    projectile.quarry = { group: prey ? "prey" : "wild", index: i };
  emit(w, {
    type: "combat",
    player: p.id,
    source: id,
    x: at.x,
    y: at.y,
    zone: p.zone,
    final: !remaining,
    damage: prior - remaining,
  });
  if (!remaining) note(w, p, "Press F nearby to process");
}
