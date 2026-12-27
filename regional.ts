import { ate, fullnessLimit } from "./food-skills.ts";
import { validHunt } from "./hunting-skill.ts";
import { interceptRegional } from "./regional-defense.ts";
import { huntAnimal, tickGame, type WildState } from "./hunting.ts";
export { huntAnimal };
import {
  newColony, tickColonies, harvestComb, attackBee, validColonies,
  pollinationBonus, hive, type Colonies,
} from "./colonies.ts";
import { emit } from "./feedback.ts";
import { stationSite } from "./stations.ts";
import { awardStation } from "./station-xp.ts";
import { surveyVeins } from "./mining.ts";
import {aggression,nightTick,nightTurn,nightKill,nocturnal} from "./night.ts";
import {marketCommand} from "./market.ts";
import {dayTicks,daylightTicks} from "./clock.ts";
import {patchDays} from "./resource-calendar.ts";
import {
  animals,
  beasts,
  dens,
  goods,
  goodKeys,
  patches,
  patchKeys,
  projectKeys,
  projects,
  provinces,
  respawnSeconds,
  specialties,
  type Good,
  type Species,
  type Project,
} from "./field-data.ts";
import { region, regions, valley, type Region } from "./geography.ts";
import { rollGear, bonuses, stationReason } from "./gear.ts";
import {
  dist,
  mob,
  note,
  hurtPlayer,
  hitMob,
  interactionReach,
  type Mob,
  type Player,
  type World,
  type Point,
} from "./world.ts";
import { atHome, firstFree, space, spend } from "./inventory.ts";
import { currentContainer } from "./storage.ts";
import { playerProgress, skillProgress } from "./progression.ts";
import { toolError, wearTool } from "./tools.ts";
import { onLand } from "./terrain.ts";
import { isSettled } from "./ecology.ts";
import { direction } from "./movement.ts";
type Counts = Partial<Record<Good, number>>;
export function newField() {
  const field = {
    nightglass:0,
    pouch: {} as Counts,
    store: {} as Counts,
    seen: [] as string[],
    offered: [] as Region[],
    claimed: [] as Region[],
    crafted: {} as Partial<Record<Project, number>>,
    shelves: 0,
    slow: 0,
    poison: 0,
    delivery: -1,lastRelief:-1,
    trade: {} as Counts,
    lastMarket: -1,
  };
  return field;
}
export function newHabitats(home?:string) {
  return {
    colonies: (home ? { [home]: newColony(home) } : {}) as Colonies,
    game: {} as Record<string, WildState>,
    crossingSeeded:false,
    activity:{} as Record<string,Point & {until:number}>,
    nightDue:{} as Record<string,number>,
    due: {} as Record<string, number>,
    posts: {} as Record<string, { owner: number; stage: number }>,
  };
}
export const marketCycle = dayTicks;
export function market(w: World) {
  return w.t % marketCycle < daylightTicks;
}
export const prices = (id: Good) =>
  [4, 4, 6, 7, 7, 3, 5, 6, 6, 7, 5, 5, 10, 9, 8, 12, 10, 13, 16, 9][
    goodKeys.indexOf(id)
  ];
export const viewZone = (p: Player) => region(p.zone);
export function remembers(p: Player, key: string) {
  return p.field.seen.includes(key);
}
function record(p: Player, key: string) {
  if (!remembers(p, key)) p.field.seen.push(key);
}
export function rememberSets(p: Player) {
  for (const g of [
    ...Object.values(p.wornGear),
    ...p.bag.map((s) => s?.gear),
    ...p.gearChest.map((s) => s.gear),
  ])
    if (g?.set) record(p, g.set + "." + g.id);
}
function offer(p: Player, z: Region) {
  if (!p.field.offered.includes(z)) p.field.offered.push(z);
}
export function earn(p: Player, key: Good, n = 1) {
  record(p, key);
  p.field.pouch[key] = (p.field.pouch[key] ?? 0) + n;
}
export function availableGood(p: Player, k: Good) {
  return (p.field.pouch[k] ?? 0) + (atHome(p) ? (p.field.store[k] ?? 0) : 0);
}
function pay(p: Player, cost: readonly Good[]) {
  if (
    cost.some((k) => availableGood(p, k) < cost.filter((g) => g === k).length)
  )
    return false;
  for (const k of cost) {
    const pool = atHome(p) && p.field.store[k] ? p.field.store : p.field.pouch;
    pool[k] = pool[k]! - 1;
  }
  return true;
}
export const shelfSize = (p: Player) => 20 + 20 * p.field.shelves;
export function makeDen(i: number) {
  const d = dens[i];
  const kind =
    (
      {
        sapling: "slime",
        bogslime: "slime",
        timberwolf: "wolf",
        leopard: "wolf",
        direcap: "cap",
        sporecap: "cap",
        bear: "wolf",
        briarback: "wolf",
        ram: "wolf",
        reedlurker: "wolf",
        tusker: "wolf",
        matriarch: "slime",
        golem: "slime",
        titan: "slime",
      } as Partial<Record<Species, string>>
    )[d.id] ?? "cap";
  const m = mob(d.zone, kind, d.x, d.y, d.level);
  if (d.guard) m.guard = d.guard;
  m.species = d.id;
  m.den = i;
  m.hp = m.full = Math.round(
    m.hp * (d.rank === "guardian" ? 3.6 : d.rank === "elite" ? 1.6 : 1),
  );
  return m;
}
// A missing colony is the original seven-day patch. Convert it only once,
// preserving inventory, milestones and every unrelated regrowth deadline.
export function restoreColonies(w: World) {
  const h = w.habitats;
  h.game ??= {};
  h.crossingSeeded ??= false;
  if (h.colonies === undefined) h.colonies = {};
  for (const p of w.players) {
    p.poisonTicks ??= 0;
    if (p.field) Reflect.deleteProperty(p.field, "bee");
    if (p.bot) continue;
    const key = "g:" + p.name + ":honey";
    if (h.colonies[p.name] === undefined)
      h.colonies[p.name] = newColony(p.name, w.t, h.due[key] > w.t);
    delete h.due[key];
  }
}

export function restoreField(w: World) {
  const legacy = !w.habitats;
  w.habitats ??= newHabitats();
  w.habitats.activity??={};
  w.habitats.nightDue??={};
  for (const p of w.players){p.field ??= newField();p.field.nightglass??=0}
  restoreColonies(w);
  if (!legacy) return;
  const used = new Set<Mob>();
  dens.forEach((d, i) => {
    const m = w.mobs.find(
      (m) =>
        !used.has(m) &&
        m.zone === d.zone &&
        (d.guard
          ? m.guard === d.guard
          : i < 8 && !m.guard && m.kind === makeDen(i).kind),
    );
    if (m) {
      m.den = i;
      m.species = d.id;
      m.full = Math.max(m.hp, makeDen(i).hp);
      used.add(m);
    } else w.habitats.due[i] = w.t + (i < 8 ? respawnSeconds[d.rank] * 20 : 1);
  });
}
export function validField(w: World) {
  const counts = (o: unknown, keys?: string[]) =>
    !!o &&
    typeof o === "object" &&
    !Array.isArray(o) &&
    Object.entries(o).every(
      ([k, n]) =>
        (!keys || keys.includes(k)) && Number.isSafeInteger(n) && n >= 0,
    );
  const h = w.habitats;
  return (
    typeof h.crossingSeeded==="boolean" &&
    h.game && typeof h.game==="object" && !Array.isArray(h.game) &&
    w.prey.every(a=>a&&validHunt(w,a)) && w.boars.every(a=>a&&validHunt(w,a)) &&
    Object.values(h.game).every(a=>a&&validHunt(w,a)&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&
      Number.isSafeInteger(a.hp)&&a.hp>0&&Number.isSafeInteger(a.fleeUntil)&&a.fleeUntil>=0&&
      Number.isFinite(a.threat?.x)&&Number.isFinite(a.threat?.y)) &&
    validColonies(h.colonies, w.t) &&
    Object.keys(h.colonies).every(zone=>w.players.some(p=>p.name===zone)) &&
    counts(h.due) && counts(h.nightDue)&& h.activity && !Array.isArray(h.activity)&&typeof h.activity==="object"&&Object.values(h.activity).every(a=>a&&Number.isFinite(a.x)&&Number.isFinite(a.y)&&Number.isSafeInteger(a.until)&&a.until>=0)&&
    h.posts &&
    Object.entries(h.posts).every(
      ([key, a]) =>
        regions.some((z) => z === key) &&
        a &&
        [1, 2, 3].includes(a.stage) &&
        Number.isInteger(a.owner) &&
        !!w.players[a.owner],
    ) &&
    w.mobs.every(
      (m) =>
        (m.roamOrigin === undefined || (m.roamOrigin && Number.isFinite(m.roamOrigin.x) && Number.isFinite(m.roamOrigin.y))) &&
        (m.species === undefined || Object.hasOwn(beasts, m.species)) &&
        (m.den === undefined ||
          (Number.isInteger(m.den) &&
            dens[m.den]?.id === m.species &&
            dens[m.den]?.zone === m.zone)),
    ) &&
    w.players.every((p) => {
      const f = p.field;
      return (
        Number.isSafeInteger(p.poisonTicks) && p.poisonTicks >= 0 && p.poisonTicks <= 200 &&
        (f.lastRelief===undefined||Number.isSafeInteger(f.lastRelief))&&        Number.isSafeInteger(f.nightglass)&&f.nightglass>=0&&counts(f.pouch, goodKeys) &&
        counts(f.store, goodKeys) &&
        counts(f.crafted, projectKeys) &&
        counts(f.trade, goodKeys) &&
        [f.seen, f.offered, f.claimed].every(
          (list) =>
            Array.isArray(list) && list.every((s) => typeof s === "string"),
        ) &&
        [f.shelves, f.slow, f.poison, f.lastMarket, f.delivery].every(
          Number.isSafeInteger,
        ) &&
        f.shelves >= 0 &&
        f.shelves <= 3
      );
    })
  );
}
export function deathInField(w: World, m: Mob) {
  nightKill(w,m);
  if (m.den === undefined) return;
  const d = dens[m.den];
  w.habitats.due[m.den] = w.t + 20 * respawnSeconds[d.rank];
  for (const p of w.players) {
    if (p.offline || p.dead || p.bot || p.zone !== m.zone || !m.contributors?.includes(p.id))
      continue;
    record(p, d.id);
    record(p, "won-" + d.id);
    const k = specialties[d.id];
    if (k) earn(p, k, d.rank === "guardian" ? 3 : 1);
    if (d.rank === "guardian") {
      offer(p, d.zone);
      note(w, p, beasts[d.id][0] + " defeated · See Regional actions → Sets");
    }
  }
  if (d.id === "bogslime") summon(w, m, "droplet");
  if (d.rank === "guardian")
    w.mobs = w.mobs.filter((child) => child.parentDen !== m.den);
}
function summon(w: World, m: Mob, id: Species) {
  for (const sign of [-1, 1]) {
    const pos = onLand(m.x + sign * 85, m.y + 26);
    const child = mob(
      m.zone,
      id === "droplet" ? "slime" : "cap",
      pos.x,
      pos.y,
      Math.max(1, m.level - 2),
    );
    child.hp = child.full = 15 + m.level;
    child.species = id;
    if (id === "sproutcap" || id === "droplet") child.expires = w.t + 900;
    child.parentDen = m.den;
    w.mobs.push(child);
  }
}
export function encounterDamage(w: World, m: Mob, p: Player, damage: number) {
  if (!m.species) return damage;
  const id = m.species;
  if ((id === "cluster" || id === "titan") && p.toolCondition.pickaxe?.hp)
    damage += 8;
  if (id === "matriarch" && m.cd <= w.t && (p.x - m.x) * (m.facing ?? -1) > 0)
    damage *= 0.25;
  if ((id === "tusker" || id === "barkbound") && m.cd <= w.t) damage *= 0.65;
  if (
    (id === "briarking" || id === "titan") &&
    w.mobs.some((a) => a.parentDen === m.den)
  )
    damage *= 0.2;
  if (
    id === "direcap" &&
    !m.summoned &&
    m.hp - damage < m.full! * 0.5 &&
    damage < m.hp
  ) {
    summon(w, m, "sproutcap");
    m.summoned = true;
  }
  if (id === "timberwolf"||id==="nightfang")
    for (const wolf of w.mobs)
      if (wolf.zone===m.zone&&(wolf.species === "timberwolf"||wolf.species==="nightfang") && dist(m, wolf) < 310) wolf.alert = w.t + 100;
  m.alert = w.t + 120;
  return Math.max(1, Math.round(damage));
}
const rooted = (m: Mob) => m.species === "thornvine" || m.species === "cluster" || m.species === "rootling";

export function homeRange(m: Mob, t = 0) {
  const d = m.den === undefined ? undefined : dens[m.den];
  const base = m.zone==="Crossroads" && !nocturnal(m) ? 145 : !d ? 240 : d.rank === "guardian" ? 192 : d.rank === "trail" ? 155 : 195;
  const night = t % dayTicks >= daylightTicks;
  const range = rooted(m) ? Math.min(260, base * aggression(m,t))
    : d?.rank === "guardian" ? base * (night ? 1.5 : 1)
    : base * aggression(m,t);
  return (m.alert ?? 0) > t ? Math.max(340, range + (night ? 100 : 0)) : range;
}

// Follow a time-based route about a fixed den or spawn point. Calling this
// only after combat and escort targeting keeps patrols out of attack wind-ups.
export function roamWilds(m: Mob, t: number) {
  if (rooted(m) || m.threat || m.returning) return;
  const den = m.den === undefined ? undefined : dens[m.den];
  if (!den && !nocturnal(m) && !m.roamOrigin) return;
  const center = den ?? (m.roamOrigin ??= {x:m.x, y:m.y});
  const night = t % dayTicks >= daylightTicks;
  const guard = den?.rank === "guardian";
  const radius = guard ? (night ? 65 : 0) : !den && !nocturnal(m) ? 45 : night ? (den ? 210 : 270) : den?.rank === "trail" ? 66 : 35;
  if (!radius) return;
  const phase = center.x * .013 + center.y * .021;
  const angle = t / (night ? 87 : 130) + phase;
  const goal = onLand(center.x + radius * Math.sin(angle),
    center.y + radius * .62 * Math.sin(1.5 * angle + phase));
  const step = Math.min(1, (night ? 3.3 : 1.25) / Math.max(1, dist(m,goal)));
  Object.assign(m, onLand(m.x + step*(goal.x-m.x),m.y + step*(goal.y-m.y)));
}

export function fieldAI(w: World, m: Mob,connected?:Set<number>) {
  if (m.expires && m.expires <= w.t) {
    w.mobs.splice(w.mobs.indexOf(m), 1);
    return true;
  }
  if(nocturnal(m))return nightTurn(w,m,connected);
  if (m.den === undefined) {
    if(m.zone==="Crossroads" && m.roamOrigin && !m.threat){
      const gap=dist(m,m.roamOrigin);
      if(gap>265)m.returning=true;
      if(m.returning&&gap<=18)delete m.returning;
      if(m.returning){
        const f=Math.min(1,4/gap);
        Object.assign(m,onLand(m.x+(m.roamOrigin.x-m.x)*f,m.y+(m.roamOrigin.y-m.y)*f));
        return true;
      }
      if(interceptRegional(w,m,connected))return true;
    }
    return false;
  }
  const d = dens[m.den];
  if (
    !m.summoned &&
    (d.id === "briarking" || d.id === "titan") &&
    w.players.some((p) => !p.offline && !p.dead && p.zone === m.zone && dist(p, m) < 340)
  ) {
    summon(w, m, d.id === "titan" ? "cluster" : "rootling");
    m.summoned = true;
  }
  if (m.threat || m.species === "thornvine") return false;
  const travel = dist(m, d);
  const leash = d.rank === "guardian" || w.t % dayTicks < daylightTicks ? 350 : 730;
  if (travel > leash) m.returning = true;
  if (m.returning && travel < 15) delete m.returning;
  if (m.returning) {
    const f = Math.min(1, 5 / travel);
    m.x += (d.x - m.x) * f;
    m.y += (d.y - m.y) * f;
    return true;
  }
  const post = w.habitats.posts[m.zone];
  if (
    post?.stage >= 2 && !w.players[post.owner].offline &&
    w.t % 60 === 0 &&
    dist(m, postSite) < 320 &&
    d.rank !== "guardian"
  ) {
    hitMob(w, m, 12, w.players[post.owner], true);
    if (m.hp <= 0) return true;
  }
  return false;
}
export const postSite = { x: 55, y: -70 };
function sting(w: World, p: Player) {
  if (p.dead || p.offline || p.invulnerable > w.t || p.motion.rollUntil > w.t) return false;
  const damage = hurtPlayer(p, 3);
  if (!p.dead) p.poisonTicks = 200;
  emit(w, {type:"hurt", zone:p.zone, x:p.x, y:p.y, player:p.id, damage});
  note(w, p, "Bee sting · −" + damage + " HP");
  return true;
}

function hiveAction(w: World, p: Player, key: string) {
  if (p.dead || p.offline || p.zone !== p.name || !w.habitats.colonies[p.zone]) return;
  if (/^swat-\d+$/.test(key)) {
    if (attackBee(w, p, Number(key.slice(5)))) {
      p.cool = p.anim = w.t + 8;
      p.action = "attack";
      note(w, p, "Bee swatted · Colony lost a worker");
    }
    return;
  }
  if (dist(p,hive) > interactionReach) return;
  if (key === "patch-" + patchKeys.indexOf("honey")) {
    p.interaction = "hive";
    p.interacted++;
    record(p, "bee");
    record(p, "honey");
    return;
  }
  if (key !== "comb-1" && key !== "comb-0") return;
  const level = skillProgress(p.skills.beekeeping).level;
  const {taken, sustainable, guards} = harvestComb(w, p, Number(key.slice(5)), level);
  if (!taken) return note(w, p, key==="comb-0" ? "No surplus to harvest" : "No capped honeycomb");
  earn(p, "honey", taken);
  record(p,"gather-honey");
  p.skills.beekeeping += taken * (sustainable ? 10 : 5);
  p.xp += taken;
  p.motion.dir = direction(hive.x-p.x, hive.y-p.y);
  p.action = "gather";
  p.cool = p.anim = w.t + 6;
  emit(w, {type:"pickup",source:"honeycomb",...hive,zone:p.zone,player:p.id,owner:p.id});
  note(w, p, "Honeycomb +" + taken + " · Field satchel" +
    (guards ? " · Run from the bees!" : sustainable ? "" : " · Low hive stores"));
}

export function animalPoint(index: number, t: number, w?: World, zone?:string, idle=false) {
  const active = w && zone && !idle && w.habitats.game[zone+"-"+index];
  if(active)return {x:active.x, y:active.y};
  if (animals[index].id==="bee" && w && zone)
    return w.habitats.colonies[zone]?.bees[0] ?? hive;
  const a = animals[index],
    f = t * 0.018 + index * 5;
  const fly = ["bee", "dragonfly", "bluebird", "eagle", "butterfly"].includes(
    a.id,
  );
  const radius = fly ? 66 : a.id === "turtle" || a.id === "cat" ? 12 : 32;
  const pt = onLand(
    a.x + Math.sin(f) * radius,
    a.y + Math.sin(f * 1.6) * radius * 0.4,
  );
  if (a.id === "fox" && w) {
    const rabbit = w.prey.find(
      (r) =>
        r.zone === a.zone && r.kind === "rabbit" && r.hp && dist(r, a) < 190,
    );
    if (rabbit) {
      const stalk = (1 + Math.sin(t * 0.01)) * 0.38;
      pt.x += (rabbit.x - pt.x) * stalk;
      pt.y += (rabbit.y - pt.y) * stalk;
    }
  }
  return pt;
}
export function animalPresent(w: World, i: number, z: string) {
  return (
    !w.habitats.due[z + "-" + i] &&
    (!animals[i].rare || (w.t + 137 * i) % 7200 < 1450)
  );
}
// A single, finite group east of the trading road. This isn't a den,
// so clearing it leaves the road open and never schedules replacements.
export function ensureCrossing(w:World) {
  if(w.habitats.crossingSeeded || w.t%dayTicks>=daylightTicks)return;
  if(!w.players.some(p=>!p.offline && (p.zone==="Crossroads" || p.residents.some(r=>r.escort?.zone==="Crossroads"))))return;
  w.habitats.crossingSeeded=true;
  for(const [id,x,y] of [
    ["sapling",295,-118], ["timberwolf",454,-240], ["hollow",432,80],
    ["sapling",307,232], ["timberwolf",544,192],
  ] as const){
    const at=onLand(x,y);
    const m=mob("Crossroads",id==="timberwolf"?"wolf":id==="hollow"?"cap":"slime",at.x,at.y,2);
    m.species=id;
    m.roamOrigin=at;
    w.mobs.push(m);
  }
}
export function fieldTick(w: World, connected?: Set<number>) {
 ensureCrossing(w);
 nightTick(w);
  for (const p of w.players) {
    if (p.offline || p.dead || !p.poisonTicks) continue;
    if (--p.poisonTicks % 40 === 0) {
      const damage = hurtPlayer(p, 1, "poison");
      emit(w, {type:"hurt", zone:p.zone, x:p.x, y:p.y, player:p.id, damage});
    }
  }
  tickColonies(w, p => sting(w,p));
  tickGame(w, connected);
  const h = w.habitats;
  for (const p of w.players) {

    if (p.offline) continue;
    if (!p.bot && w.t % 20 === 0) rememberSets(p);
    if (p.bot || p.dead || (connected && !connected.has(p.id))) continue;
    if (p.field.poison > w.t && w.t % 20 === 0) p.hp = Math.max(1, p.hp - 2);
    if (w.t % 10 || p.zone.includes("/")) continue;
    const z = viewZone(p),
      range = p.field.crafted.lantern ? 380 : 190;
    surveyVeins(p,w.nodes,range);
    for (const a of [...w.boars, ...w.prey])
      if (a.hp && a.zone === p.zone && dist(a, p) < range) record(p, a.kind);

    for (const m of w.mobs)
      if (m.species && m.zone === p.zone && dist(m, p) < range)
        record(p, m.species);
    for (const key of patchKeys) {
      const [zone, x, y] = patches[key]!;
      if (zone === z && dist(p, { x, y }) < range) record(p, key);
    }
    animals.forEach((a, i) => {
      if (
        a.zone === z &&
        animalPresent(w, i, p.zone) &&
        dist(p, animalPoint(i, w.t, w, p.zone)) < range
      ) {
        if (a.rare && !remembers(p, a.id)) {
          p.xp += 10;
          if (a.id === "stag") earn(p, "resin");
          note(w, p, a.name + " observed · +10 XP");
        }
        record(p, a.id);
      }
    });
    if (z === "Crossroads")
      for (const k of provinces.Crossroads.goods) record(p, k);
    if (
      p.residents.some((r) => !r.escort) &&
      remembers(p, "gather-honey") &&
      remembers(p, "gather-flax")
    )
      offer(p, "town");
  }
  if (w.t % 20) return;
  for (const [key, time] of Object.entries(h.due)) {
    if (time > w.t) continue;
    if (key.startsWith("g:")) {
      delete h.due[key];
      continue;
    }
    const i = Number(key);
    if (!Number.isInteger(i)) {
      const z = key.split("-")[0];
      const animal = animals[Number(key.split("-")[1])];
      if (
        animal &&
        !isSettled(w, z) &&
        !w.players.some((p) => !p.offline && p.zone === z && dist(p, animal) < 205)
      )
        delete h.due[key];
      continue;
    }
    const d = dens[i];
    if (!d) continue;
    const post = h.posts[d.zone];
    if (
      post &&
      d.rank !== "guardian" &&
      (post.stage === 3 || dist(d, postSite) < 230 * post.stage)
    )
      continue;
    if (w.players.some((p) => !p.offline && p.zone === d.zone && !p.dead && dist(p, d) < 420))
      continue;
    if (
      w.players.some((owner) =>
        !owner.offline && owner.residents.some(
          (r) => r.escort?.zone === d.zone && dist(r, d) < 320,
        ),
      )
    )
      continue;
    if (!w.mobs.some((m) => m.den === i)) {
      const m = makeDen(i);
      if (m.guard && w.chests.some((c) => c.key === m.guard && c.open))
        delete m.guard;
      w.mobs.push(m);
    }
    delete h.due[key];
  }
}
export function fieldAction(w: World, p: Player, key: string) {
  if (p.cart.hitched || p.cool > w.t || p.zone.includes("/")) return;
  const z = viewZone(p);
  if (/^(comb|swat)-/.test(key)) return hiveAction(w,p,key);
  const i = Number(key.split("-")[1]);
  if (!Number.isInteger(i)) return;
  if (key.startsWith("wild-")) return huntAnimal(w,p,key);
  const good = patchKeys[i],
    patch = patches[good];
  if (
    !patch ||
    patch[0] !== z ||
    dist(p, { x: patch[1], y: patch[2] }) > interactionReach
  )
    return;
  if (good === "honey") return hiveAction(w,p,key);
  const mark = "g:" + p.zone + ":" + good;
  if (w.habitats.due[mark]) return;
  const tool = ["iron", "silver", "moonstone", "bogiron"].includes(good)
    ? "pickaxe"
    : ["elderwood", "heartwood", "bark"].includes(good)
      ? "axe"
      : undefined;
  if (tool) {
    const why = toolError(p, tool);
    if (why) return note(w, p, why);
    wearTool(w, p, tool);
  }
  p.action = tool ?? "gather";
  p.cool = p.anim = w.t + 10;
  p.motion.dir = direction(patch[1] - p.x, patch[2] - p.y);
  w.habitats.due[mark] = w.t + (patchDays[good]??7)*dayTicks;
  const amount = 2 + (good === "flax" ? pollinationBonus(w,p.zone,good,{x:patch[1],y:patch[2]}) : 0);
  earn(p, good, amount);
  record(p, "gather-" + good);
  p.xp += 2;
  p.skills[tool === "axe" ? "logging" : tool ? "mining" : "foraging"] += 2;
  note(w,p,goods[good]+" +"+amount+" · Field satchel"+(amount>2?" · Pollinated":""));
}
export const postCosts = [
  { wood: 8, stone: 4 },
  { food: 6 },
  { wood: 10, food: 10 },
];
export const postLabels = ["Wild", "Outpost", "Patrolled", "Settled"];
export function patternCost(z: Region, i: number) {
  const list = provinces[z].goods;
  return [
    list[i % list.length],
    list[(i + 1) % list.length],
    list[(i + 1) % list.length],
  ];
}
export function fieldCommand(
  w: World,
  p: Player,
  op: string,
  key: string,
  i: number,
) {
  const f = p.field,
    here = viewZone(p),
    home = atHome(p);
  const fail = (msg: string) => note(w, p, msg);
  if(["fieldRelief","fieldSell","fieldLoad","fieldUnload","fieldImport","fieldImportCart"].includes(op))return marketCommand(w,p,op,key);
  if(op==="fieldNightglass"){
    if(!home)return fail("Exchange nightglass at home");
    if(key==="oil"&&f.nightglass>=1){f.nightglass--;p.lighting.oil+=2;return fail("Nightglass traded for 2 oil")}
    if(key==="moonstone"&&f.nightglass>=3){f.nightglass-=3;earn(p,"moonstone");return fail("Nightglass traded for 1 moonstone")}
    return fail("Gather more nightglass after sunset")
  }
  if (op === "fieldStore") {
    if (!currentContainer(p))
      return fail("Open a nearby storage container first");
    let n = 0;
    for (const k of goodKeys) {
      const amount = Math.min(
        f.pouch[k] ?? 0,
        shelfSize(p) - (f.store[k] ?? 0),
      );
      if (amount <= 0) continue;
      f.store[k] = (f.store[k] ?? 0) + amount;
      f.pouch[k]! -= amount;
      n += amount;
    }
    return fail(
      n
        ? "Stored " + n + " regional materials"
        : "Nothing to deposit or shelves full",
    );
  }
  if (op === "fieldShelf") {
    if (
      !currentContainer(p) ||
      f.shelves >= 3 ||
      !spend(p, { wood: 8, plank: 2 })
    )
      return fail("Open storage with 8 wood and 2 planks");
    f.shelves++;
    return fail("Regional shelf expanded");
  }
  if (op === "fieldBuy" || op === "fieldContract") {
    if (p.zone !== "Crossroads") return fail("Visit King’s Crossing");
    const day = Math.floor(w.t / marketCycle);
    if (day !== f.lastMarket) {
      f.trade = {};
      f.lastMarket = day;
    }
    if (op === "fieldContract") {
      if (!market(w) || f.delivery === day)
        return fail("Return on the next Market Day");
      if (!spend(p, { food: 3, wood: 3 }))
        return fail("Bring 3 food and 3 wood");
      for (const k of provinces.Crossroads.goods) earn(p, k, 2);
      f.delivery = day;
      offer(p, "Crossroads");
      p.gold += 8;
      return fail("Delivery complete · +8 gold and market supplies");
    }
    const k = key as Good;
    if (!Object.hasOwn(goods, k) || !remembers(p, k))
      return fail("Discover this material first");
    if ((f.trade[k] ?? 0) >= 4) return fail("Sold out until the next market");
    const price = buyPrice(p, k);
    if (p.gold < price) return fail("Not enough gold");
    p.gold -= price;
    f.trade[k] = (f.trade[k] ?? 0) + 1;
    earn(p, k);
    return fail(goods[k] + " +1");
  }
  if (op === "fieldMake" || op === "fieldUse") {
    if (!Object.hasOwn(projects, key)) return;
    const k = key as Project,
      consumable = k === "tonic" || k === "provision";
    if (op === "fieldUse") {
      if (!consumable || !f.crafted[k]) return;
      if (k === "tonic") {
        if (p.hp >= 100 && f.poison <= w.t) return fail("Already healthy");
        p.hp = Math.min(100, p.hp + 40);
        f.poison = 0;
      } else {
        if (p.hunger >= fullnessLimit(p)) return fail("Already full");
        p.hunger = Math.min(fullnessLimit(p), p.hunger + 50);ate(p);
      }
      f.crafted[k]!--;
      return fail("Used " + projects[k][0]);
    }
    if (!home || (!consumable && f.crafted[k]))
      return fail("Craft at home · one permanent improvement per explorer");
    if (!pay(p, projects[k][2])) return fail("Missing ingredients");
    f.crafted[k] = (f.crafted[k] ?? 0) + 1;
    return fail("Made " + projects[k][0]);
  }
  if (op === "fieldReforge") {
    const g = p.bag[i]?.gear;
    if (
      !home ||
      !p.buildings.some((b) => b.kind === "forge") ||
      !g?.set
    )
      return fail("Bring a set piece to your home forge");
    const reason = stationReason(p, "forge", g.level + 1);
    if (reason) return fail(reason);
    if (g.level >= playerProgress(p.xp).level || g.level >= 14)
      return fail("Reach the next player level first");
    if (!pay(p, ["iron", "silver", "resin"]))
      return fail("Need iron, silver and resin");
    g.requiredLevel = ++g.level;
    if (g.level % 2 === 0) g.base.value++;
    if (g.maxDurability !== undefined && g.durability !== undefined) {
      g.maxDurability += 8;
      g.durability += 8;
    }
    awardStation(stationSite(p));
    return fail("Reforged · Lv " + g.level);
  }
  if (op === "fieldCraft" || op === "fieldClaim") {
    const z = regions.find((a) => a === key);
    if (!z || i < 0 || i >= 4) return;
    const def = provinces[z],
      claim = op === "fieldClaim";
    if (!space(p)) return fail("Make room in your pack");
    if (claim) {
      if (!f.offered.includes(z) || f.claimed.includes(z))
        return fail("No reward available");
      f.claimed.push(z);
    } else {
      if (!home) return fail("Craft regional gear at home");
      if (!pay(p, patternCost(z, i)))
        return fail("Gather the listed materials");
    }
    const gear = rollGear(
      p,
      def.level,
      claim ? "rare" : "uncommon",
      valley[z].name + (claim ? " · Recognition" : " · Tailoring"),
      { id: def.pieces[i], set: def.set },
    );
    p.bag[firstFree(p)] = { id: gear.id, gear, amount: 1 };
    return fail(gear.name + " · In your pack");
  }
  if (op === "fieldPost" || op === "fieldAbandon") {
    if (
      !dens.some((d) => d.zone === p.zone) ||
      dist(p, postSite) > interactionReach
    )
      return fail("Stand by the waystation marker");
    const post = w.habitats.posts[p.zone];
    if (post && post.owner !== p.id)
      return fail("Another town manages this post");
    if (op === "fieldAbandon") {
      if (!post) return;
      delete w.habitats.posts[p.zone];
      for (const [index, d] of dens.entries())
        if (d.zone === p.zone && w.habitats.due[index])
          w.habitats.due[index] = Math.max(
            w.habitats.due[index],
            w.t + 1200 + index * 90,
          );
      return fail("Post abandoned · Wildlife will return");
    }
    const stage = post?.stage ?? 0;
    if (stage !== i || stage >= 3 || !p.residents.some((r) => !r.escort))
      return fail("Welcome a resident at home before expanding");
    if (stage === 2 && !f.offered.includes(here))
      return fail("Defeat this region’s guardian before settling");
    if (p.gold < stage * 10 || !spend(p, postCosts[stage]))
      return fail("Bring the building supplies and gold");
    p.gold -= stage * 10;
    w.habitats.posts[p.zone] = { stage: stage + 1, owner: p.id };
    return fail(valley[here].name + " · " + postLabels[stage + 1]);
  }
}
export function buyPrice(p: Player, k: Good) {
  return Math.max(1, Math.round(prices(k) * (1 - bonuses(p).trade / 100)));
}
export function fieldPace(w: World, p: Player) {
  const mud = p.zone === "Willowfen" && p.y > 100 && !p.field.crafted.rainboots;
  const stats = bonuses(p);
  return (
    (mud ? 0.8 * (1 + stats.marsh / 100) : 1) * (p.field.slow > w.t ? 0.55 : 1)
  );
}
