import { fenceBlocked } from "./fence-grid.ts";
import { grazing, fieldVisitor } from "./fences.ts";
import { damageGame, type Hunted } from "./hunting-skill.ts";
import { huntingStealth } from "./progression.ts";
import { dayTicks } from "./clock.ts";
import { isSettled } from "./ecology.ts";
import { emit } from "./feedback.ts";
import { onLand } from "./terrain.ts";
import { names, dist, type Player, type Point, type World } from "./world.ts";

type Species = "rabbit" | "deer";
const health = { rabbit: 12, deer: 24 };
export const preyHealth=(kind:Species)=>health[kind];
export type Prey = Point & Hunted & {
  zone: string;
  kind: Species;
  buck?: boolean;
  left: boolean;
  stride: number;
  until: number;
  goal: Point | null;
  waryOf: number;
  fleeUntil: number;
};

// Keep the same animals in each zone across visits and multiplayer snapshots.
export function spawnPrey(towns: string[]): Prey[] {
  const patches = [
    [-154, 38],
    [212, 90],
    [-289, 86],
    [140, -141],
    [-49, -160],
    [330, -65],
  ];
  return [...towns, "Outskirts", "Deepwood", "Crossroads"].flatMap((zone) =>
    patches.slice(0, towns.includes(zone) ? 2 : 6).map(([x, y], i): Prey => {
      const kind = i % 3 === 2 ? "deer" : "rabbit";
      return {
        zone,
        kind,
        ...(kind === "deer" ? { buck: i === 2 } : {}),
        x,
        y,
        hp: health[kind],
        left: x > 0,
        stride: 0,
        until: i * 11,
        goal: null,
        waryOf: -1,
        fleeUntil: 0,
      };
    }),
  );
}

export function startle(w: World, p: Player, a?: Prey, audible = true) {
  if (!a?.hp || a.zone !== p.zone || a.fleeUntil > w.t) return;
  a.fleeUntil = w.t + 13;
  a.goal = null;
  if (audible) emit(w, { type: "wildlife", source: a.kind, zone: a.zone, x: a.x, y: a.y });
}

// Old worlds did not store sex. The two deer in each region have stable
// opposite index parity, so visiting, saving and switching never reroll it.
export const isBuck = (a: Prey, i: number) =>
  a.kind === "deer" && (a.buck ?? i % 2 === 0);

export function awareness(p: Player, t: number, base: number) {
  if (p.motion.rollUntil > t || p.motion.jumpUntil > t || p.anim > t)
    return base + 55;
  return (base + (p.target ? 28 : 0)) * (1-huntingStealth(p.skills.hunting));
}

// The nearest hunter may be much quieter than a second player.
export function detected(players:Player[],at:Point,t:number,radius:number) {
  let seen:Player|undefined;
  let nearest=Infinity;
  for(const p of players){
    const gap=dist(p,at);
    if(gap<nearest && gap<awareness(p,t,radius)){
      nearest=gap;
      seen=p;
    }
  }
  return seen;
}

export function hitPrey(w: World, p: Player, a: Prey, damage: number) {
  if (
    !a.hp ||
    p.dead ||
    a.zone !== p.zone ||
    !Number.isFinite(damage) ||
    damage <= 0
  )
    return;
  damageGame(w,p,a,a.kind,damage);
  if (!a.hp) {
    a.until = w.t + dayTicks / 2;
    return;
  }
  startle(w, p, a);
  a.waryOf = p.id;
}

// Rotate a blocked step along the bank or building. Allow an animal caught
// under a newly placed foundation to walk out of its footprint.
function step(a: Prey, angle: number, speed: number, obstacles: Point[], owner?:Player) {
  for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.65, -1.65]) {
    const x = a.x + speed * Math.cos(angle + turn);
    const y = a.y + (speed * Math.sin(angle + turn)) / 1.45;
    const pt = onLand(x, y);
    if (
      pt.x !== x ||
      pt.y !== y ||
      (owner&&fenceBlocked(owner,a,pt))||
      obstacles.some((b) => dist(pt, b) < 78 && dist(pt, b) <= dist(a, b))
    )
      continue;
    if (Math.abs(x - a.x) > 0.01) a.left = x < a.x;
    a.x = x;
    a.y = y;
    a.stride++;
    return true;
  }
  return false;
}

export function tickPrey(w: World, connected?: Set<number>) {
  const players = w.players.filter(
    (p) => !p.offline && !p.dead && !p.bot && (!connected || connected.has(p.id)),
  );
  w.prey.forEach((a, i) => {
    if (w.players.some(p=>p.name===a.zone && p.offline)) return;
    const local = players.filter((p) => p.zone === a.zone);
    const owner = w.players.find((p) => p.name === a.zone);
    if (!a.hp) {
      if (w.t < a.until) return;
      if (isSettled(w, a.zone)) {
        // One new visitor at the outskirts, at most once a season. Retain
        // the existing actor index so quests and hunting targets stay valid.
        const edge=fieldVisitor(w,owner,a);
        if (!edge) return;
        delete a.hunt;
        Object.assign(a,spawnPrey(names)[i],edge);
      } else if (local.length) Object.assign(a, spawnPrey(names)[i]);
      else return;
    }
    if (!local.length) {
      grazing(w,owner,a,i);
      return;
    }
    const obstacles = owner ? [...owner.buildings, ...owner.projects] : [];
    const hunter = local.find((p) => p.id === a.waryOf);
    const closest = local.reduce((near, p) =>
      dist(p, a) < dist(near, a) ? p : near,
    );
    const noticed=detected(local,a,w.t,a.kind === "rabbit" ? 116 : 135);
    if (noticed) startle(w, noticed, a, false);
    const pursued = hunter && dist(hunter, a) < 310;
    const threat = pursued ? hunter : (noticed ?? closest);
    if (!pursued && grazing(w,owner,a,i)) return;
    if (w.t < a.fleeUntil || pursued) {
      const angle = Math.atan2((a.y - threat.y) * 1.45, a.x - threat.x);
      if (!step(a, angle, a.kind === "rabbit" ? 14 : 16, obstacles, owner))
        a.stride = 0;
      a.goal = null;
      a.until = w.t + 34;
      return;
    }
    if (!a.goal && w.t >= a.until) {
      const angle = i * 2.4 + w.t * 0.17;
      // Wander near the clearing and return after a sprint.
      a.goal = {
        x: a.x * 0.72 + Math.cos(angle) * 120,
        y: a.y * 0.72 + Math.sin(angle) * 74,
      };
      if (hunter && dist(hunter, a.goal) < 315) a.goal = null;
      a.until = w.t + 46;
    }
    if (a.goal && w.t < a.until && dist(a, a.goal) > 3) {
      const angle = Math.atan2((a.goal.y - a.y) * 1.45, a.goal.x - a.x);
      if (step(a, angle, a.kind === "rabbit" ? 3 : 2.5, obstacles, owner)) return;
    }
    if (a.goal) {
      a.goal = null;
      a.until = w.t + 24 + ((i * 7 + w.t) % 36);
    }
    a.stride = 0;
  });
}
