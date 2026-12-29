import { grazing } from "./fences.ts";
import { damageGame, type Hunted } from "./hunting-skill.ts";
import { scatter } from "./hunting.ts";
import { leaveCarcass } from "./carcass.ts";
import { awardDefense } from "./companion-combat.ts";
import {equippedMelee,meleeImpact} from "./weapons.ts";
import { dayTicks } from "./clock.ts";
import { isSettled } from "./ecology.ts";
import { storageRoom } from "./storage.ts";
import { bowRange, rangedHit, improvisedMelee } from "./archery.ts";
import { trackFood } from "./needs.ts";
import { bonuses } from "./gear.ts";
import { monsterLoot } from "./treasure.ts";
import { completeQuest } from "./quest-rewards.ts";
import { enemyLevel, revealEnemy, fight, pushAway, type Threat } from "./combat.ts";
import { toolError } from "./tools.ts";
import { farmSite, forageTicks, growthTicks } from "./production.ts";
import { hasFurniture } from "./construction.ts";
import {
  type Player,
  type World,
  type Point,
  dist,
  note,
  swingWeapon,
} from "./world.ts";
import { emit } from "./feedback.ts";
import { onLand } from "./terrain.ts";
import { spend, atHome, available } from "./inventory.ts";

export const boarHealth = (zone: string) =>
  30 + 4 * (enemyLevel(zone, "boar") - 1);
const packSize = 6;
export type Boar = Point & Hunted & {
  kind: "boar";
  level: number;
  contributors?: number[];
  partyHits?: number[];
  visibleUntil?: Record<number, number>;
  threat?: Threat;
  stunnedUntil?: number;
  zone: string;
  anchor: Point;
  target: number;
  rangedAggro?: boolean;
  cd: number;
  respawn: number;
  left: boolean;
  moving: boolean;
};

export function wildlife(towns: string[]): Boar[] {
  return [...towns, "Outskirts"].flatMap((zone) =>
    [
      { x: 175, y: 85 },
      { x: -65, y: -145 },
    ].map((anchor, index): Boar => ({
      ...anchor,
      anchor,
      zone,
      kind: "boar",
      level: enemyLevel(zone, "boar"),
      hp: boarHealth(zone),
      cd: 0,
      respawn: 0,
      target: -1,
      left: !index,
      moving: false,
    })),
  );
}

export const newHerd = () => ({ adults: 0, growth: 0, forage: 0 });
export const hunting = (key: string) =>
  key.startsWith("boar-") || key.startsWith("tame-");

function nearbyBoar(w: World, p: Player, key: string) {
  const b = w.boars[Number(key.slice(5))];
  return b && b.hp > 0 && b.zone === p.zone ? b : undefined;
}

// Reacquire the moving target by index within the current zone.
export function trackBoar(w: World, p: Player) {
  const b = nearbyBoar(w, p, p.focus);
  if (!b) {
    p.focus = "";
    p.target = null;
    return;
  }
  p.target = { x: b.x, y: b.y };
  if (
    dist(p, b) <= 86 &&
    p.motion.jumpUntil <= w.t &&
    p.motion.rollUntil <= w.t
  ) {
    p.target = null;
    if (p.cool > w.t && p.focus.startsWith("boar-")) return;
    const focus = p.focus;
    p.focus = "";
    encounter(w, p, focus);
  }
}

export function encounter(w: World, p: Player, key: string) {
  const b = nearbyBoar(w, p, key);
  if (!b || dist(p, b) > 113) return;
  if (key.startsWith("tame-")) {
    if (p.name !== p.zone || !canRaise(p))
      return note(w, p, "Place Produce in your farm first");
    if (b.target >= 0) return note(w, p, "Only calm boars will take food");
    if (p.herd.adults + Number(!!p.herd.growth) >= packSize)
      return note(w, p, "Your farm is full");
    if (!spend(p, { food: 4 })) return note(w, p, "Need 4 food");
    p.herd.adults++;
    b.hp = 0;
    delete b.hunt;
    b.respawn = w.t + dayTicks;
    emit(w, { type: "wildlife", source: "boar", zone: b.zone, x: b.x, y: b.y });
    return note(w, p, "A boar joined your farm");
  }
  attack(w, p, b);
}

export function attack(w: World, p: Player, b: Boar, ranged = false) {
  if (p.cool > w.t || p.dead || b.hp <= 0 || p.zone !== b.zone) return;
  if (!ranged && !equippedMelee(p) && !improvisedMelee(p)) {
    return note(w,p,toolError(p,p.meleeSlot) || "Select a working melee weapon in Character");
  }
  const damage = Math.min(
    b.hp,
    ranged ? rangedHit(w, p, b) : swingWeapon(w, p, b),
  );
  if (p.cool > w.t) scatter(w, p, b);
  if (!damage) return;
  b.contributors ??= [];
  if (!b.contributors.includes(p.id)) b.contributors.push(p.id);
  hitBoar(w, p, b, damage, undefined, ranged);
  const projectile=w.throws.at(-1);
  if (b.hp && ranged && p.action==="throw" && projectile?.kind==="spear" &&
      projectile.owner===p.id && projectile.at===w.t)
    projectile.quarry={group:"boar",index:w.boars.indexOf(b)};
}

// Both the player and their watch use the same damage and drop path.
// An assist never grants an extra personal roll, weapon XP or a ranged kill.
export function hitBoar(
  w: World,
  p: Player,
  b: Boar,
  amount: number,
  resident?: number,
  ranged = false,
) {
  if (b.hp <= 0 || amount <= 0) return;
  const damage = damageGame(w,p,b,"boar",amount,resident!==undefined);
  if (!damage) return;
  revealEnemy(b, p, w.t, resident);
  emit(w, {
    type: "combat",
    damage,
    player: p.id,
    zone: b.zone,
    x: b.x,
    y: b.y,
    source: "boar",
    ...(resident === undefined ? {} : { resident }),
    final: b.hp === 0,
  });
  if (b.hp > 0) {
    if (resident !== undefined) return;
    // Keep the warned lane fixed. Rapid hits cannot push a committed
    // charge out of range or prolong a collision stun.
    if (!b.threat && !(b.stunnedUntil && b.stunnedUntil > w.t))
      pushAway(p, b, (ranged ? 10 : meleeImpact(w.t,p,b)) * (1 + bonuses(p).knockback / 100));
    b.target = p.id;
    if (ranged) b.rangedAggro = true;
    return note(
      w,
      p,
      ranged
        ? "Boar charging · Click again to shoot"
        : "Sidestep the rush · Back away from sweeping tusks",
    );
  }
  delete b.visibleUntil;
  delete b.stunnedUntil;
  awardDefense(w,b);
  b.target = -1;
  delete b.rangedAggro;
  delete b.threat;
  b.respawn = w.t + dayTicks;
  for (const id of b.contributors ?? []) {
    const hero = w.players.find((a) => a.id === id);
    if (!hero || hero.offline || hero.dead || hero.zone !== b.zone || hero.bot) continue;
    if (b.zone === "Outskirts") monsterLoot(w, hero, b);
    else leaveCarcass(w,hero,b,"boar");
  }
  delete b.contributors;
  completeQuest(w, p, "hunt");
  if (resident !== undefined) return;
  if (ranged && p.action === "bow") completeQuest(w, p, "volley");
  p.xp += 3;
  if (!ranged || p.action === "bow") p.skills[ranged ? "archery" : "combat"] += 2;
  note(w, p, "Press F near the boar to collect hides, sinew and meat");
}

// Space only counters provoked animals. Passing through a herd is safe.
export function counterBoar(w: World, p: Player) {
  const b = w.boars.find(
    (a) =>
      a.hp > 0 && a.zone === p.zone && a.target === p.id && dist(a, p) <= 113,
  );
  if (!b) return false;
  attack(w, p, b);
  return true;
}

function walk(b: Boar, point: Point, speed: number) {
  const k = Math.min(1, speed / (dist(b, point) || 1));
  const dx = point.x - b.x;
  if (Math.abs(dx) > 1) b.left = dx < 0;
  const next = onLand(b.x + k * dx, b.y + k * (point.y - b.y));
  b.moving = dist(b, next) > 0.1;
  Object.assign(b, next);
}

export function tickWildlife(w: World, connected?: Set<number>) {
  w.boars.forEach((b, i) => {
    if (w.players.some(p=>p.offline && p.name===b.zone)) return;
    if (b.hp === 0) {
      if (w.t < b.respawn || isSettled(w, b.zone)) return;
      Object.assign(b, b.anchor, {
        target: -1,
        respawn: 0,
        hp: boarHealth(b.zone),
        cd: 0,
      });
    }
    b.moving = false;
    if (b.stunnedUntil !== undefined && b.stunnedUntil <= w.t) delete b.stunnedUntil;
    const enemy =
      b.target === -1 ? undefined : w.players.find((p) => p.id === b.target);
    if (
      enemy &&
      !enemy.offline && !enemy.dead &&
      enemy.zone === b.zone &&
      (!connected || connected.has(enemy.id)) &&
      dist(enemy, b.anchor) < (b.rangedAggro ? bowRange + 200 : 340) &&
      dist(enemy, b) < (b.rangedAggro ? bowRange + 110 : 250)
    ) {
      b.left = b.threat ? b.threat.x < b.threat.origin.x : enemy.x < b.x;
      const { x, y } = b;
      fight(w, b, enemy);
      b.moving = dist(b, { x, y }) > 0.1;
      if (b.moving) b.left = b.x < x;
      return;
    }
    if (b.target >= 0) {
      delete b.threat;
      delete b.rangedAggro;
      delete b.stunnedUntil;
      b.cd = 0;
      delete b.contributors;
      delete b.partyHits;
      if (b.hunt) b.hunt.hunters=[];
      // Leaving the fight clears aggression, not wounds.
      b.target = -1;
    }
    const town=w.players.find(p=>p.name===b.zone);
    if(grazing(w,town,b,i))return;
    // Idle for a while at each foraging patch before crossing to the next one.
    const phase = Math.floor((w.t + i * 49) / 120) + i;
    const spot = {
      x: b.anchor.x + Math.sin(phase * 2.4) * 39,
      y: b.anchor.y + Math.cos(phase * 2.4) * 15,
    };
    const occupied = town?.buildings.find((s) => dist(s, spot) < 89);
    if (occupied) spot.x += spot.x >= occupied.x ? 98 : -98;
    walk(b, spot, 1.1);
  });
  for (const p of w.players) {
    if (p.offline) continue;
    const h = p.herd;
    if (!h.adults && !h.growth) continue;
    if (!canRaise(p)) continue;
    if (h.growth && --h.growth === 0) {
      h.adults++;
      note(w, p, "Your piglet grew up");
    }
    if (h.adults && ++h.forage >= forageTicks) {
      if (storageRoom(p, "food") < h.adults) {
        h.forage = forageTicks;
        continue;
      }
      p.storage.food += h.adults;
      trackFood(p, h.adults);
      const farm = farmSite(p);
      if (farm) farm.output = { at: w.t, text: "Stored " + h.adults + " food" };
      h.forage = 0;
    }
  }
}

// Losing the Produce station pauses the herd until it can be housed again.
export function canRaise(p: Player) {
  return hasFurniture(p, "farm", 2);
}
export function manageHerd(w: World, p: Player, key: string) {
  if (!canRaise(p) || !atHome(p)) return note(w, p, "Visit your farm");
  const h = p.herd;
  if (key === "breed") {
    if (h.adults < 2) return note(w, p, "Tame two adult boars first");
    if (h.growth || h.adults >= packSize)
      return note(w, p, "No room for a piglet");
    if (!spend(p, { food: 6 })) return note(w, p, "Need 6 food");
    h.growth = growthTicks;
    return note(w, p, "A new piglet will mature in one minute");
  }
  if (key === "harvest" && h.adults > 0) {
    if (storageRoom(p, "hide") < 2 || storageRoom(p, "food") < 3)
      return note(w, p, "Make room in storage");
    h.adults--;
    p.storage.hide += 2;
    p.storage.food += 3;
    return note(w, p, "2 hides and 3 food sent to storage");
  }
}

export function livestockPanel(
  w: World,
  p: Player,
  btn: (op: string, title: string, body?: string, reason?: string) => string,
) {
  if (
    !p.buildings.some((s) => s.kind === "farm") &&
    !p.herd.adults &&
    !p.herd.growth
  )
    return "";
  const h = p.herd;
  if (!canRaise(p))
    return "<h3>Livestock</h3><p>Place Produce in your farm to care for boars.</p>";
  const nearest = w.boars
    .filter((b) => b.zone === p.name && b.hp > 0 && b.target < 0)
    .sort((a, b) => dist(a, p) - dist(b, p))[0];
  return (
    "<h3>Livestock · " +
    (h.adults + Number(!!h.growth)) +
    " / " +
    packSize +
    '</h3><section><img alt="" src="/art/boar.webp"><div><b>' +
    h.adults +
    " adult" +
    (h.adults === 1 ? "" : "s") +
    "</b> · 1 food each every 45s" +
    (h.growth
      ? "<br>Piglet grows up in " + Math.ceil(h.growth / 20) + "s"
      : "") +
    "</div></section>" +
    (!atHome(p)
      ? "<p>Return home to manage livestock.</p>"
      : "<p>Offer food to a wild boar in your clearing. Two adults can raise a piglet.</p>" +
        (h.adults + Number(!!h.growth) < packSize
          ? p.zone !== p.name
            ? "Step outside in your town to tame a boar. "
            : nearest
              ? btn(
                  "tame::" + w.boars.indexOf(nearest),
                  "Tame nearest · 4 food",
                  undefined,
                  available(p, "food") < 4 ? "Need 4 food" : "",
                ) + " "
              : isSettled(w, p.name) &&
                  !w.boars.some((b) => b.zone === p.name && b.hp > 0)
                ? "No wild boars remain in town. Hunt in the Maplewilds for hides. "
                : "Waiting for a calm boar. "
          : "") +
        btn(
          "herd:breed",
          "Breed · 6 food",
          undefined,
          h.adults < 2
            ? "Tame two adults first"
            : h.growth
              ? "Wait for the piglet to grow"
              : h.adults >= packSize
                ? "Farm full"
                : available(p, "food") < 6
                  ? "Need 6 food"
                  : "",
        ) +
        " " +
        (h.adults
          ? '<button data-op="herd:harvest">Harvest 1 adult · +2 hide, +3 food</button>'
          : ""))
  );
}
