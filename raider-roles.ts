// Later raids bring raiders with a job. Towers and a massed watch stop anything
// that walks up to the wall, so these three each ask for a different answer:
// meet the shield bearer hand to hand, reach the archer, or catch the pillager.
import { raidCrops } from "./fences.ts";
import { emit } from "./feedback.ts";
import { isMaterial, materials } from "./inventory.ts";
import { deployed, hurtDefender } from "./military.ts";
import { fight, startShot } from "./combat.ts";
import { workCrew, type Resident } from "./residents.ts";
import { recoverItems, syncStorage } from "./storage.ts";
import { dist, note, type Mob, type Player, type Point, type Site, type World } from "./world.ts";

export const raiderRoles = ["shield", "archer", "pillager"] as const;
export type RaiderRole = (typeof raiderRoles)[number];
export const raiderNames: Record<RaiderRole, string> = {
  shield: "Shield bearer",
  archer: "Raider archer",
  pillager: "Pillager",
};
// The shared raider art already carries a shield. Uniform colors set the others apart.
export const roleTint: Record<RaiderRole, number> = { shield: 0xffffff, archer: 0xa6f08c, pillager: 0xffa564 };
// The fifth raid is the first with roles.
export const rolesFrom = 4;

// Roles replace ordinary attackers. They never add to the size of a wave.
export function waveRoles(defenses: number, wave: number, waves: number, count: number) {
  const roles: (RaiderRole | undefined)[] = Array(count).fill(undefined);
  if (defenses < rolesFrom || wave <= waves - 2) return roles;
  const last = wave === waves;
  const band: RaiderRole[] = last
    ? ["pillager", "shield", "archer", "archer"]
    : ["shield", "archer", "archer"];
  return roles.map((_, i) => band[i] ?? "archer");
}

export function rolesSummary(incoming: { role?: RaiderRole }[]) {
  return raiderRoles
    .map((role) => {
      const n = incoming.filter((a) => a.role === role).length;
      const name = raiderNames[role].toLowerCase();
      return n ? (n > 1 ? n + " " + name + "s" : name) : "";
    })
    .filter(Boolean)
    .join(", ");
}

// A raised shield also covers whoever walks beside it.
export const coverRange = 130;
export const shieldHealth = 1.6;
export function towerDamage(w: World, m: Mob, damage: number) {
  const covered = !m.species && w.mobs.some(
    (a) => a.role === "shield" && a.hp > 0 && a.zone === m.zone && dist(a, m) <= coverRange,
  );
  return covered ? Math.max(1, Math.round(damage * 0.25)) : damage;
}

function move(m: Mob, to: Point, speed: number) {
  const k = Math.min(1, speed / (dist(m, to) || 1));
  m.x += (to.x - m.x) * k;
  m.y += (to.y - m.y) * k;
}

export const shotRange = 270;
type Mark = { at: Player } | { at: Resident; resident: true };
function mark(w: World, p: Player, m: Mob, connected?: Set<number>): Mark | undefined {
  let best: Mark | undefined;
  for (const a of w.players)
    if (!a.offline && !a.dead && a.zone === m.zone && a.invulnerable <= w.t &&
        (a.bot || !connected || connected.has(a.id)) && (!best || dist(a, m) < dist(best.at, m)))
      best = { at: a };
  for (const r of workCrew(p))
    if (r.hp && deployed(p, r) && (r.aidedUntil ?? 0) <= w.t && (!best || dist(r, m) < dist(best.at, m)))
      best = { at: r, resident: true };
  return best;
}
function shoot(w: World, p: Player, m: Mob, connected?: Set<number>) {
  // A shot at a player is aimed at the ground, so stepping aside avoids it.
  if (m.threat) {
    const hero = w.players.find((a) => a.id === m.threat!.target);
    if (!hero || hero.dead || hero.zone !== m.zone) {
      delete m.threat;
      return true;
    }
    if (m.threat.at <= w.t)
      emit(w, { type: "arrow", zone: m.zone, x: m.x, y: m.y, to: { x: m.threat.x, y: m.threat.y } });
    fight(w, m, hero);
    return true;
  }
  const target = mark(w, p, m, connected);
  // Anyone who gets close turns the archer into an ordinary fighter.
  if (!target || dist(target.at, m) < 80) return false;
  if (dist(target.at, m) > shotRange) {
    move(m, target.at, 2.6);
    return true;
  }
  if (w.t < m.cd) return true;
  if ("resident" in target) {
    m.cd = w.t + 44;
    emit(w, { type: "arrow", zone: m.zone, x: m.x, y: m.y, to: { x: target.at.x, y: target.at.y } });
    hurtDefender(w, p, m, target.at, 4);
  } else startShot(w, m, target.at);
  return true;
}

// Half of the largest stack in the nearest stocked building, up to ten.
const armful = 10;
function stocked(p: Player, m: Mob) {
  let best: { b: Site; k: string; n: number } | undefined;
  // Neighbors keep totals instead of shelves. Any standing building will do.
  if (!p.campaign) {
    const k = materials.reduce((a, c) => (p.storage[c] > p.storage[a] ? c : a));
    const b = p.buildings.filter((b) => !b.hauled).sort((a, c) => dist(a, m) - dist(c, m))[0];
    return b && p.storage[k] > 0 ? { b, k, n: p.storage[k] } : undefined;
  }
  for (const b of p.buildings) {
    if (b.hauled || !b.uid || (best && dist(b, m) >= dist(best.b, m))) continue;
    let k = "", n = 0;
    for (const [key, slots] of Object.entries(p.bins))
      if (key.startsWith(b.uid + "-"))
        for (const s of slots)
          if (s && !s.stockKey && !s.special && isMaterial(s.id) && s.amount > n) {
            k = s.id;
            n = s.amount;
          }
    if (n) best = { b, k, n };
  }
  return best;
}
function pillage(w: World, p: Player, m: Mob) {
  if (m.stolen || m.pillaged) {
    const out = m.entered ?? { x: 40, y: -430 };
    if (dist(m, out) > 14) {
      move(m, out, 3);
      return true;
    }
    if (m.stolen)
      note(w, p, "A pillager got away with " + m.stolen.stack.amount + " " + m.stolen.stack.id);
    w.mobs.splice(w.mobs.indexOf(m), 1);
    return true;
  }
  if (raidCrops(w, p, m)) return true;
  const goal = stocked(p, m);
  if (!goal) return false;
  if (dist(m, goal.b) > 62) {
    move(m, goal.b, 3.2);
    return true;
  }
  if (w.t < m.cd || !isMaterial(goal.k)) return true;
  const amount = Math.min(armful, Math.ceil(goal.n / 2), p.storage[goal.k]);
  if (amount <= 0) return false;
  p.storage[goal.k] -= amount;
  m.stolen = { owner: p.id, stack: { id: goal.k, amount } };
  syncStorage(p);
  note(w, p, "A pillager took " + amount + " " + goal.k + " · Stop them before they escape");
  return true;
}
// Goods taken from a home go straight back to its stores.
export function recoverPillage(w: World, m: Mob) {
  const loot = m.stolen;
  const p = m.role && loot && w.players.find((a) => a.id === loot.owner);
  if (!p || !loot) return false;
  delete m.stolen;
  recoverItems(p, [loot.stack]);
  syncStorage(p);
  note(w, p, "Recovered " + loot.stack.amount + " " + loot.stack.id);
  return true;
}

export function raiderTurn(w: World, p: Player, m: Mob, connected?: Set<number>) {
  if (!m.role || !p.underAttack || p.offline || m.hp <= 0) return false;
  if (m.role === "archer") return shoot(w, p, m, connected);
  if (m.role === "pillager") return pillage(w, p, m);
  return false;
}

export function restoreRaiders(w: World) {
  const known = (r: unknown) => r === undefined || raiderRoles.includes(r as RaiderRole);
  for (const m of w.mobs) {
    if (!known(m.role)) throw Error("Invalid raider role");
    if (m.entered && ![m.entered.x, m.entered.y].every(Number.isFinite)) throw Error("Invalid raider entrance");
  }
  for (const p of w.players)
    for (const a of p.assault?.incoming ?? []) if (!known(a.role)) throw Error("Invalid raider role");
}
