import { defenseAid } from "./diplomacy.ts";
export { repairBuilding } from "./night-damage.ts";
import { dayTicks } from "./clock.ts";
import { wealthRisk } from "./night-risk.ts";
import { nocturnal } from "./night.ts";
import { recoverItems } from "./storage.ts";
import { recoverIndustry } from "./industry.ts";
import { dropStationCraft } from "./craft-site.ts";
import { returnBatch } from "./tanning.ts";
import { completeQuest } from "./quest-rewards.ts";
import { cancelUpgrades, homeCapacity } from "./construction.ts";
import { materials } from "./inventory.ts";
import { workCrew, loseResident } from "./residents.ts";
import { rampart } from "./rooms.ts";
import {
  dist,
  maxHP,
  mob,
  note,
  plans,
  type Kind,
  type Mob,
  type Player,
  type Site,
  type World,
} from "./world.ts";
import { fallResident } from "./rescue-control.ts";

// Approaches and breaches correspond to the diagonal wall on the east bank.
// All are on dry ground, outside the town's construction area.
const approaches = [
  { name: "East road", x: 625, y: 115, offset: 0 },
  { name: "Northeast woods", x: 557, y: -205, offset: 2 },
  { name: "Southeast bank", x: 666, y: 360, offset: -2 },
  { name: "North trail", x: 726, y: -85, offset: 1 },
  { name: "River trail", x: 535, y: 318, offset: -1 },
  { name: "East woods", x: 784, y: 174, offset: 0 },
];
type Arrival = { at: number; wave: number; kind: string; route: number };
export const newRaid = () => ({
  wave: 0,
  waves: 0,
  incoming: [] as Arrival[],
  destroyed: [] as string[],
  report: "",
});

export function missingDefense(p: Player) {
  if (p.raided || p.defenses > 0)
    return p.buildings.some(b => !b.hauled) ? "" : "Rebuild a town structure";
  if (!p.buildings.some((b) => homeCapacity(b) > 0))
    return "Finish a tent or furnish a cottage with a bed";
  if (!p.wallHP && !p.buildings.some((b) => b.kind === "tower"))
    return p.wall
      ? "Mend the wall or finish a watchtower"
      : "Build an outer wall or a watchtower";
  return "";
}

function planAssault(p: Player) {
  const monsters = p.attacker === "Monsters";
  const waves = monsters ? 3 : 2;
  const incoming: Arrival[] = [];
  const extra = Math.min(waves, Math.floor(wealthRisk(p) / 9));
  // Later defenses and larger stocks each add up to one reinforcement per wave.
  for (let wave = 1; wave <= waves; wave++) {
    const count = 2 + Number(monsters && wave > 3 - Math.min(3, Math.floor(p.defenses / 3))) +
      Number(wave > waves - extra);
    for (let i = 0; i < count; i++) {
      const route = (incoming.length + p.defenses) % approaches.length;
      const kind = monsters
        ? wave === 3 && i === 0
          ? "wolf"
          : (wave + i) % 2
            ? "slime"
            : "cap"
        : "npc3";
      incoming.push({
        at: p.raidAt + (wave - 1) * 240 + i * 60,
        wave,
        kind,
        route,
      });
    }
  }
  p.assault = { ...newRaid(), incoming, waves };
}

export function schedule(w: World, p: Player, attacker = "Monsters") {
  if (p.offline || p.raidAt || p.underAttack || p.shield > w.t || missingDefense(p))
    return false;
  p.raidAt = w.t + 400;
  p.attacker = attacker;
  planAssault(p);
  defenseAid(w,p);
  return true;
}

export function raidTick(w: World, p: Player) {
  if (!p.underAttack && !p.raidAt) {
    if (missingDefense(p)) {
      p.nextRaid = 0;
      return;
    }
    if (!p.nextRaid) p.nextRaid = w.t + dayTicks;
    if (w.t >= p.nextRaid) schedule(w, p);
  }
  if (p.raidAt) {
    if (missingDefense(p)) {
      p.assault = newRaid();
      p.raidAt = p.nextRaid = 0;
      return;
    }
    // Older saves have the warning deadline but no per-enemy queue.
    if (!p.assault.waves) planAssault(p);
    if (w.t < p.raidAt) return;
    p.raidAt = 0;
    p.underAttack = true;
    p.raided = true;
    p.nextRaid = 0;
  }
  if (!p.underAttack) return;
  const assault = p.assault;
  const next = assault.incoming[0];
  if (next) {
    if (w.t >= next.at) {
      const entry = approaches[next.route];
      const enemy = mob(
        p.name,
        next.kind,
        entry.x,
        entry.y,
        next.wave + Math.min(5, Math.floor(p.defenses / 2)),
      );
      enemy.route = next.route;
      w.mobs.push(enemy);
      assault.wave = next.wave;
      assault.incoming.shift();
    }
    return;
  }
  if (w.mobs.some((m) => m.zone === p.name && !nocturnal(m))) return;
  p.underAttack = false;
  p.defenses++;
  p.xp += 15;
  p.gold += 20;
  if (p.quest === 2) {
    p.quest = 3;
    completeQuest(w, p, "defense");
  }
  p.shield = w.t + 1200;
  p.nextRaid = w.t + 2 * dayTicks;
  assault.report = "Raid repelled · +20 gold";
  note(w, p, assault.report);
}

export function wallTarget(m: Mob) {
  if (m.route === undefined) return rampart;
  const { offset } = approaches[m.route];
  return { x: 454 + offset * 66, y: 160 - offset * 33 };
}

export function nearestBuilding(owner: Player, m: Mob) {
  // Once through the wall, loot an actual stocked building before attacking
  // a closer empty shed. The encounter still prioritizes defenders.
  let loot: Site | undefined;
  let nearest: Site | undefined;
  for (const b of owner.buildings) {
    if (b.hauled) continue;
    if (!nearest || dist(b, m) < dist(nearest, m)) nearest = b;
    if (b.uid && (!loot || dist(b, m) < dist(loot, m)) &&
        Object.entries(owner.bins).some(([key, slots]) =>
          key.startsWith(b.uid + "-") && slots.some(item => item?.amount)))
      loot = b;
  }
  return loot ?? nearest;
}

export function buildingMaxHP(b: Site) {
  const base =
    (
      {
        tent: 40,
        rack: 35,
        bench: 45,
        crate: 35,
        tower: 80,
        hall: 100,
      } as Record<string, number>
    )[b.kind] ?? 70;
  return base + (b.level - 1) * 25;
}

function overrun(w: World, p: Player, b: Site) {
  const report = ["Town overrun"];
  p.underAttack = false;
  p.assault.incoming = [];
  p.raidAt = p.nextRaid = 0;
  w.mobs = w.mobs.filter((m) => m.zone !== p.name || nocturnal(m));
  // An overrun leaves one casualty for rescue. Never charge an already fallen member twice.
  const victim = workCrew(p)
    .filter((r) => !r.escort)
    .sort(
      (a, c) =>
        Number(c.wounded) - Number(a.wounded) || dist(b, a) - dist(b, c),
    )[0];
  if (victim) {
    const name = victim.name;
    if (p.bot) loseResident(p, victim, w.t);
    else if (victim.hp) fallResident(w,p,victim);
    report.push(name + " fell");
  }
  const gold = p.bot ? Math.ceil(p.gold * 0.35) : 0;
  p.gold -= gold;
  let stolen = 0;
  for (const k of materials) {
    const n = Math.min(p.storage[k], Math.ceil(p.storage[k] * 0.35));
    stolen += n;
    p.storage[k] -= n;
  }
  if (gold || stolen)
    report.push("Lost " + gold + " gold and " + stolen + " stored units");
  p.health = Math.ceil(maxHP(p) / 2);
  p.shield = w.t + 2400;
  p.assault.report = report.join(" · ");
  note(w, p, p.assault.report);
}

export function raidHit(w: World, p: Player, b: Site) {
  if (b.hauled) return;
  b.raidDamage = (b.raidDamage ?? 0) + 5;
  p.health -= 5;
  if (b.raidDamage >= buildingMaxHP(b)) {
    const name = plans[b.kind as Kind][0];
    p.assault.destroyed.push(name);
    if (b.workItem) recoverItems(p, [b.workItem]);
    recoverItems(p, b.finished);
    recoverIndustry(p, b);
    returnBatch(p, b, w.t);
    if (b.uid) cancelUpgrades(p, b.uid);
    dropStationCraft(p, b.uid);
    p.buildings.splice(p.buildings.indexOf(b), 1);
    p.health = Math.min(maxHP(p), p.health);
    note(w, p, name + " destroyed");
  }
  if (!p.buildings.some((site) => !site.hauled) || p.health <= 0)
    overrun(w, p, b);
}

export function raidStatus(w: World, p: Player) {
  const { incoming, wave, waves } = p.assault;
  const next = incoming[0];
  const route = next ? approaches[next.route].name : "";
  const seconds = (t: number) => Math.max(0, Math.ceil((t - w.t) / 20)) + "s";
  if (p.raidAt)
    return (
      p.attacker +
      " approaching · " +
      seconds(p.raidAt) +
      (route ? " · " + route : "")
    );
  if (!p.underAttack) return "";
  const left =
    incoming.length +
    w.mobs.filter((m) => m.zone === p.name && !nocturnal(m)).length;
  const line = waves ? "Wave " + wave + "/" + waves : p.attacker;
  const health = p.wallHP ? p.wallHP + " wall HP" : p.health + " town HP";
  return (
    line +
    " · " +
    left +
    " left · " +
    health +
    (next ? " · " + route + " in " + seconds(next.at) : "")
  );
}
