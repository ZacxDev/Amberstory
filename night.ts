// Wild dens keep their HP, identity and timers. Nocturnal visitors occupy
// separate slots and never trigger the organized raid defeat penalties.
import { prepareFieldAid,activePost,regionalDefense,publicAttack, regionalFocus, returnStolen } from "./regional-defense.ts";
import { nightRisk, snapshotNight } from "./night-risk.ts";
import { recordNightArrival, recordNightKill, recordNightglass } from "./night-report.ts";
import { dayTicks, daylightTicks, timeAt } from "./clock.ts";
import {
  dens,
  nightBeasts,
  nightVisitors,
  type NightSpecies,
  type Good,
} from "./field-data.ts";
import { type Region, region, trails } from "./geography.ts";
import { bounds,onLand } from "./terrain.ts";
import { coversNode } from "./footprints.ts";
import { lightSources, protectedBy, townSamples, isLit, spawnPressure, surveyCoverage } from "./lighting.ts";
import {
  type Player,
  type World,
  type Mob,
  type Point,
  dist,
  mob,
  note,
  hitMob,
} from "./world.ts";
import { ensureResidents,workCrew, type Resident } from "./residents.ts";
import { attackStructure } from "./night-damage.ts";
import { recordNightWound } from "./night-report.ts";
import { deployed, engageGuard, homeDefender } from "./military.ts";
import { grantSpear, kitStats, wearKit } from "./armory.ts";
import { fight } from "./combat.ts";
import { emit } from "./feedback.ts";
import { waypoint } from "./resident-routing.ts";
import { postSite } from "./regional.ts";
import { randomLoot } from "./gear.ts";
import { syncStorage } from "./storage.ts";
import { fallResident } from "./rescue-control.ts";

export function nocturnal(m: Mob) {
  return !!m.species && Object.hasOwn(nightBeasts, m.species);
}
function danger(t: number) {
  if (t % dayTicks < daylightTicks) return 0;
  return timeAt(t).deep ? 2 : 1;
}
export function monsterLevel(
  m: { level: number; species?: string },
  t: number,
) {
  return m.level + (m.species ? danger(t) : 0);
}
export function killXP(t: number, m: Mob) {
  const bonus = m.species ? danger(t) : 0;
  // Stagger the fractional XP to keep player totals integral (5 → 6¼ / 7½).
  return 5 + bonus + Number(t % 4 < bonus);
}
export function aggression(m: Mob, t: number) {
  if (!m.species) return 1;
  const phase = danger(t);
  // Town threats stay local. Wilderness hunters can see beyond a short spell cast.
  if (region(m.zone) === "town") return 1 + 0.25 * phase;
  return phase === 2 ? 2.6 : phase === 1 ? 2.25 : 1;
}
export function nightActivity(w: World, zone: string): Point[] {
  const recent = w.habitats.activity[zone];
  const result: Point[] = w.mobs.filter((m) => m.zone === zone && m.hp > 0);
  if (recent && recent.until > w.t) result.push(recent);
  return result;
}
// The fortified gate spans the diagonal x + 2y = 774 from the northeast
// wall post to the river. Don't let a melee chase cross a closed gate.
export function acrossGate(p: Player, a: Point, b: Point) {
  if (!p.wallHP) return false;
  const sideA = a.x + 2 * a.y - 774;
  const sideB = b.x + 2 * b.y - 774;
  const outsideA = sideA > 0,
    outsideB = sideB > 0;
  if (outsideA === outsideB) return false;
  const crossingX = a.x + ((b.x - a.x) * sideA) / (sideA - sideB);
  return crossingX >= 285 && crossingX <= 622;
}
export function nightThreat(w: World, p: Player) {
  for (const m of w.mobs) {
    if (m.hp <= 0) continue;
    if (m.zone === p.zone && (m.threat?.target === p.id || dist(p, m) < 160))
      return "An enemy is nearby";
    if (!nocturnal(m)) continue;
    if (m.zone === p.name && p.zone.startsWith(p.name + "/")) {
      const bed = p.buildings.find((b) => b.uid === p.roomId);
      if (bed && dist(m, bed) < 120) return "An intruder is near your home";
    }
    for (const r of workCrew(p)) {
      if ((r.escort?.zone ?? p.name) !== m.zone || !r.hp) continue;
      if (dist(r, m) < 115 && (!deployed(p, r) || r.hp < 45))
        return r.name + " is in danger";
    }
  }
  return "";
}

const nocturnalRewards: Record<NightSpecies, Good> = {
  shadowslime: "jelly",
  duskrat: "fur",
  nightcrawler: "bark",
  gloomwisp: "lily",
  duskmoth: "sap",
  hollowhound: "fur",
  drownedlantern: "lily",
  mooncap: "glowcap",
  nightfang: "resin",
  phantom: "moonstone",
};
export function nightKill(w: World, m: Mob) {
  if(m.stolen) returnStolen(w,m);
  recordNightKill(w, m);
  if (!m.species || !danger(w.t)) return;
  const visitor = nocturnal(m);
  if (visitor) {
    w.habitats.activity[m.zone] = { x: m.x, y: m.y, until: w.t + 1800 };
    w.habitats.nightDue[m.zone] = w.t + 2400;
  }
  for (const p of w.players) {
    if (p.offline || p.bot || p.dead || p.zone !== m.zone || !m.contributors?.includes(p.id))
      continue;
    if (visitor) {
      if (!p.field.seen.includes(m.species)) p.field.seen.push(m.species);
      p.field.nightglass++;
      if (p.name === m.zone) recordNightglass(w, p);
      note(w, p, "Nightglass +1 · Exchange in the wildlife guide");
    }
    // Personal seeded draws keep repeat visits, saves and multiplayer consistent.
    if (randomLoot(p) < (danger(w.t) === 2 ? 0.45 : 0.25)) {
      const id = visitor
        ? nocturnalRewards[m.species as NightSpecies]
        : m.zone === "Ridge"
          ? "moonstone"
          : m.zone === "Deepwood"
            ? "resin"
            : m.zone === "Willowfen"
              ? "lily"
              : "sap";
      p.field.pouch[id] = (p.field.pouch[id] ?? 0) + 1;
      if (!p.field.seen.includes(id)) p.field.seen.push(id);
    }
  }
}

const baseLevel: Record<Region, number> = {
  town: 1,
  Outskirts: 2,
  Willowfen: 4,
  Deepwood: 7,
  Ridge: 9,
  Crossroads: 1,
};
const kind: Record<NightSpecies, string> = {
  shadowslime: "slime",
  duskrat: "slime",
  nightcrawler: "wolf",
  gloomwisp: "cap",
  duskmoth: "cap",
  hollowhound: "wolf",
  drownedlantern: "cap",
  mooncap: "cap",
  nightfang: "wolf",
  phantom: "cap",
};
export function nightCapacity(w: World, zone: string) {
  const z = region(zone);
  const { day, deep, night } = timeAt(w.t);
  if (!night || zone.includes("/")) return 0;
  if (z === "Crossroads") return day===1?1:deep?3:2;
  const stage = w.habitats.posts[z]?.stage;
  if (z === "town") {
    const p = w.players.find(a => a.name === zone);
    if (!p || p.offline) return 0;
    const risk = nightRisk(w, p);
    return deep ? risk.deep : risk.normal;
  }
  const extra = Math.ceil(
    dens.filter((d) => d.zone === z).length * (deep ? 0.75 : 0.4),
  );
  return Math.max(
    1,
    Math.round(
      extra *
        (day === 1 ? 0.5 : 1) *
        (stage === 3 ? 0.3 : stage === 2 ? 0.2 : stage === 1 ? 0.6 : 1),
    ),
  );
}
function safeSpawn(w: World, zone: string, at: Point, town?: Player) {
  if (
    w.players.some(
      (p) =>
        !p.offline && ((p.zone === zone && dist(p, at) < 195) ||
        workCrew(p).some(
          (r) => (r.escort?.zone ?? p.name) === zone && dist(r, at) < 165,
        )),
    )
  )
    return false;
  if (w.mobs.some((m) => m.zone === zone && dist(m, at) < 95)) return false;
  if (trails[region(zone)].some((exit) => dist(exit, at) < 145)) return false;
  if (w.publicWorks.sites.some(s=>s.zone===zone && dist(s,at)<95))return false;
  if (town) {
    if (town.wallHP && at.x > 285 && at.x + 2 * at.y > 738) return false;
    const point = { ...at, kind: "rock" };
    if ([...town.buildings, ...town.projects].some((b) => coversNode(b, point)))
      return false;
  }
  return true;
}
// Survey the immediate surroundings of an occupied road, campsite or stall.
// The home watch still measures the whole settlement.
export function localSamples(at:Point) {
  const samples:Point[]=[];
  for(let x=-125;x<=125;x+=25)
    for(let y=-90;y<=90;y+=18)
      if(x*x+(1.45*y)**2<=130**2)samples.push(onLand(at.x+x,at.y+y));
  return samples;
}

function nightWatch(p:Player,day:number) {
  if (p.bot && !p.nightRisk) {
    ensureResidents(p);
    // Equip a permanent founding watch once. These are ordinary spears,
    // subject to wear and lost when the resident leaves.
    for(const r of workCrew(p).filter(r=>!r.escort && r.hp && !r.assignment).slice(0,2)){
      r.militia=true;
      if(!r.kit.weapon)grantSpear(p,r);
    }
  }
  snapshotNight(p,day);
}

// New arrivals use stable slots in simulation time rather than combat's
// personal RNG. Loading the same world cannot reroll a spawn.
export function nightTick(w: World, force = false) {
  if (w.t % dayTicks < daylightTicks) {
    if (w.t % 400 === 0) prepareFieldAid(w);
    if (w.t % dayTicks === 0 || force)
      w.mobs = w.mobs.filter((m) => !nocturnal(m) || w.players.some(p=>p.name===m.zone && p.offline));
    return;
  }
  if(w.pvp!==undefined && w.publicWorks.sites.length)
    for(const p of w.players)if(p.offline)for(const r of workCrew(p)){
      if(activePost(w,p,r)){
        r.moving=false;
        regionalDefense(w,p,r);
      }
    }
  if (!force && w.t % 400 !== 0) return;
  const phase = timeAt(w.t);
  for (const zone of [
    ...w.players.map((p) => p.name),
    "Outskirts",
    "Willowfen",
    "Deepwood",
    "Ridge",
    "Crossroads",
  ]) {
    const z = region(zone),
      owner = w.players.find((p) => p.name === zone);
    // Also handles older saves loaded after dusk and a player coming online.
    if (owner && !owner.offline) nightWatch(owner, phase.day);
    const target = nightCapacity(w, zone);
    if (
      !target ||
      owner?.offline ||
      owner?.underAttack ||
      owner?.raidAt ||
      (w.habitats.nightDue[zone] ?? 0) > w.t
    )
      continue;
    const active = w.mobs.filter((m) => m.zone === zone && nocturnal(m)).length;
    if (active >= target) continue;
    const risk = owner && nightRisk(w, owner);
    const visitors = risk?.species ?? nightVisitors[z];
    // Keep the first sweep deterministic at dusk. During the night, fewer
    // wilderness reinforcements reach patrols, established outposts and towns.
    const stage = w.habitats.posts[z]?.stage;
    const sources = lightSources(w, zone);
    const chance = phase.sinceDawn === daylightTicks ? 100 :
      owner || stage === 3 ? 30 : stage === 2 ? 20 : stage === 1 ? 60 : 100;
    const seed=phase.day*11+Math.floor(phase.sinceDawn/400)*7+active*5;
    const focus=owner?undefined:regionalFocus(w,zone,seed);
    if(!owner && !focus)continue;
    const coverage=sources.length ? surveyCoverage(sources,focus?localSamples(focus):townSamples) : 0;
    const pressure=spawnPressure(coverage);
    const roll=(phase.day*11+Math.floor(phase.sinceDawn/400)*37)%100;
    // At full coverage one roll at dusk gives exactly five nights per
    // hundred. Fully lit ground is never a spawn candidate.
    if(coverage===100){
      if(phase.sinceDawn!==daylightTicks || roll>=pressure || active)continue;
    }else if(!force && roll>=chance*pressure/100)continue;
    let slot:Point|undefined;
    if(coverage<100){
      for(let i=0;i<(owner?townSamples.length:32);i++){
        let at:Point;
        if(focus){
          const angle=(seed*13+i)*2.4, distance=395+(i%6)*32;
          at=onLand(focus.x+Math.cos(angle)*distance,focus.y+Math.sin(angle)*distance/1.45);
          if(dist(at,focus)<370)continue;
        } else at=townSamples[(seed*13+i)%townSamples.length];
        if(!protectedBy(sources,at)&&safeSpawn(w,zone,at,owner)){slot=at;break;}
      }
    }
    if(!slot){
      for(let i=0;i<60;i++){
        const edge=(seed+i)%60;
        const at=edge<20?onLand(bounds.west,-520+edge*36):edge<40?onLand(bounds.east,-520+(edge-20)*46):onLand(-890+(edge-40)*90,bounds.north);
        if(!protectedBy(sources,at)&&safeSpawn(w,zone,at,owner)){slot=at;break;}
      }
    }
    if (!slot) continue;
    // The legacy step of 7 would repeat the same species in a pool of 7.
    const choice = owner
      ? phase.day * 11 + Math.floor(phase.sinceDawn / 400) + active * 3
      : seed + active;
    const id = visitors[choice % visitors.length];
    const m = mob(zone, kind[id], slot.x, slot.y, baseLevel[z]);
    m.species = id;
    if (focus) m.roamOrigin = {x:focus.x,y:focus.y};
    m.expires = w.t + dayTicks - phase.sinceDawn;
    if (owner && risk) {
      m.full = m.hp = risk.minHP + (seed % (risk.maxHP - risk.minHP + 1));
      note(w, owner, nightBeasts[id][0] + " sighted in darkness");
    }
    w.mobs.push(m);
    if (owner) recordNightArrival(w, owner);
  }
}

// Town movement is constrained to the settlement side of an intact eastern
// wall. Use the same paths as workers and only steal from physical storage.
function stalk(p: Player, m: Mob, target: Point, speed: number) {
  let toward = waypoint(p, m, target);
  // A sleeper may be inside the home's avoidance ring. Route to striking
  // distance on its perimeter when the resident's own position is blocked.
  if (!toward) {
    const bearing = Math.atan2((m.y - target.y) * 1.45, m.x - target.x);
    for (let i = 0; i < 8 && !toward; i++) {
      const angle = bearing + i * Math.PI / 4;
      const edge = onLand(target.x + 54 * Math.cos(angle), target.y + 54 * Math.sin(angle) / 1.45);
      if (dist(edge, target) <= 56 && !acrossGate(p, m, edge))
        toward = waypoint(p, m, edge);
    }
  }
  if (!toward) return;
  const f = Math.min(1, speed / Math.max(1, dist(m, toward)));
  Object.assign(
    m,
    onLand(m.x + (toward.x - m.x) * f, m.y + (toward.y - m.y) * f),
  );
}
function attackWorker(w: World, p: Player, m: Mob, r: Resident) {
  if (dist(r,m)<220 && r.status==="Resting")
    r.status=homeDefender(p,r) ? "Intercepting" : "Sheltering";
  if (dist(r, m) > 56) {
    stalk(p, m, r, 2.3);
    return;
  }
  if (w.t < m.cd) return;
  m.cd = w.t + 45;
  const damage = Math.min(
    r.hp,
    Math.max(1, 3 + monsterLevel(m, w.t) - kitStats(r).armor),
  );
  r.hp -= damage;
  wearKit(r, "armor");
  emit(w, {
    type: "hurt",
    zone: p.name,
    x: r.x,
    y: r.y,
    damage,
    resident: r.id,
  });
  if (!r.hp) {
    recordNightWound(w,p,r);
    fallResident(w,p,r);
  }
}
export function nightTurn(w: World, m: Mob, connected?: Set<number>) {
  const before = { x: m.x, y: m.y };
  const result = takeTurn(w, m, connected);
  const p = w.players.find((a) => a.name === m.zone);
  if (p && acrossGate(p, before, m)) Object.assign(m, before);
  return result;
}
function takeTurn(w: World, m: Mob, connected?: Set<number>) {
  const p = w.players.find((a) => a.name === m.zone);
  if (!p) {
    if (publicAttack(w,m,connected))return true;
    if (m.species === "duskmoth" && !m.threat) {
      const light = lightSources(w, m.zone)
        .filter((s) => dist(s, m) < 520)
        .sort((a, b) => dist(a, m) - dist(b, m))[0];
      if (light && dist(light, m) > 260) {
        const scale = 2 / dist(light, m);
        Object.assign(
          m,
          onLand(m.x + (light.x - m.x) * scale, m.y + (light.y - m.y) * scale),
        );
      }
    }
    const post = w.habitats.posts[m.zone];
    if (post?.stage >= 2 && !w.players[post.owner].offline && w.t % 60 === 0 && dist(m, postSite) < 320)
      hitMob(w, m, 12, w.players[post.owner], true);
    return m.hp <= 0;
  }

  if (p.offline || (!p.bot && connected && !connected.has(p.id))) return true;
  if(m.stolen)return publicAttack(w,m,connected);
  if (engageGuard(w, p, m)) return true;
  const present = w.players
    .filter(a => !a.offline && !a.dead && a.zone === p.name &&
      (a.bot || !connected || connected.has(a.id)) && !acrossGate(p,m,a))
    .sort((a,b) => dist(a,m) - dist(b,m));
  // A controller handover shields the new leader from damage, not detection.
  // Diverting an already engaged visitor would expose the surrounding workers.
  const visible = (a: Player) => a.invulnerable <= w.t || a.handoverUntil > w.t;
  const hero = present.find(a => visible(a) &&
    (m.threat ? m.threat.target === a.id : dist(a,m) < 220 * aggression(m,w.t)));
  if (hero) {
    fight(w, m, hero);
    if (hero.dead && hero.controlledCharacterId !== undefined) {
      const victim = hero.residents.find(r => r.id === hero.controlledCharacterId);
      if (victim) recordNightWound(w, hero, victim);
    }
    return true;
  }
  delete m.threat;
  // After losing a hero target, pursue the watch across the settlement.
  // A bed, indoor owner or civilian's shelter order is not immunity.
  let defender: Resident | undefined, civilian: Resident | undefined;
  let protectedResident = false;
  for (const r of workCrew(p)) {
    if (r.wounded || !r.hp || (r.escort?.zone ?? p.name) !== p.name || acrossGate(p,m,r)) continue;
    if ((r.escort?.protectedUntil ?? 0) > w.t || (r.aidedUntil ?? 0) > w.t) {
      protectedResident = true;
      continue;
    }
    if (homeDefender(p,r)) {
      if (!defender || dist(m,r) < dist(m,defender)) defender = r;
    } else if (!civilian || dist(m,r) < dist(m,civilian)) civilian = r;
  }
  const worker = defender ?? civilian;
  if (worker) {
    attackWorker(w,p,m,worker);
    return true;
  }
  // Never damage a structure instead of pursuing an exposed player.
  // Brief protection from revival is not the same as abandoning the town.
  const distant = present.find(visible);
  if (distant) stalk(p, m, distant, 2.9);
  if (present.length || protectedResident) return true;
  if (m.species === "duskrat" && p.storage.food) {
    const food = p.buildings.find(
      (b) =>
        b.uid &&
        Object.entries(p.bins).some(
          ([key, slots]) =>
            key.startsWith(b.uid + "-") && slots.some((s) => s?.id === "food"),
        ) &&
        !isLit(w, p.name, b) &&
        !acrossGate(p, m, b),
    );
    if (food) {
      if (dist(food, m) > 66) stalk(p, m, food, 2.9);
      else {
        p.storage.food--;
        syncStorage(p);
        note(w, p, "A duskrat stole one meal");
        m.expires = w.t + 1;
        w.habitats.nightDue[p.name] = w.t + 2400;
      }
      return true;
    }
  }
  if(!publicAttack(w,m,connected))attackStructure(w,p,m);
  return true;
}
