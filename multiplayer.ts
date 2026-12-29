import {forgetSocialTown} from "./social.ts";
import {agreed,forgetTown,politicalEvent} from "./diplomacy.ts";
import { activePost } from "./regional-defense.ts";
import {closePine} from "./pine-resin.ts";
import { stopProcessing } from "./carcass.ts";
import { stopService } from "./tools.ts";
import { forgetHold } from "./active-craft.ts";
import { linkTerrain } from "./terrain-state.ts";
import {
  names,
  note,
  player,
  travel,
  type Player,
  type World,
  type Mob,
} from "./world.ts";
import { nocturnal } from "./night.ts";
import { dayTicks, daylightTicks } from "./clock.ts";
import { newColony } from "./colonies.ts";
import { campRoom } from "./camps.ts";
import { closeChest } from "./chests.ts";
import { wake } from "./sleep.ts";
import { hasStorage, roomFor } from "./inventory.ts";
import { storageRoom, syncStorage } from "./storage.ts";

// Hosted worlds reserve seat two for a human. Project a copy before upload,
// including transfers to servers which only understand two starting towns.
export function forHosting(source: World): World {
  const town = source.players?.[2];
  if (source.pvp !== undefined || source.players?.length !== 3 ||
      town?.id !== 2 || town.bot !== true || town.name !== names[2]) return source;
  const w = structuredClone(source);
  forgetSocialTown(w,2);
  w.players.pop();
  forgetTown(w,2);
  // The retiring AI seat cannot leave its counter or stock to a new guest.
  // Preserve shared infrastructure and road surfaces in the copied valley.
  if (w.publicWorks) {
    w.publicWorks.sites = w.publicWorks.sites.filter(s => {
      delete s.contributions[2];
      if (s.owner !== 2) return true;
      if (s.zone === town.name || (s.kind !== "bridge" && s.kind !== "lamp")) return false;
      s.owner = 0;
      return true;
    });
    const surviving = new Set(w.publicWorks.sites.map(s=>s.id));
    if(w.commerce) {
      w.commerce.stalls = w.commerce.stalls.filter(s => surviving.has(s.id));
      w.commerce.demand = w.commerce.demand.filter(d => d.zone !== town.name);
    }
    for (const p of w.players) for (const r of p.residents) {
      if (r.assignment && !surviving.has(r.assignment.site)) {
        delete r.assignment;
        delete r.escort;
        r.x = 0;
        r.y = 60;
      }
    }
  }
  for (const m of w.mobs) if (m.stolen?.owner===2) delete m.stolen;
  for (const p of w.players) {
    p.relations[2] = p.pacts[2] = p.offers[2] = 0;
    if (p.tradeWith === 2) delete p.tradeWith;
    if (p.zone.split("/")[0] === town.name) travel(p, p.name);
  }
  delete w.habitats.colonies[town.name];
  delete w.habitats.nightDue[town.name];
  w.mobs = w.mobs.filter(m => m.zone !== town.name);
  w.drops = w.drops.filter(d => d.owner !== 2);
  for (const m of [...w.mobs, ...w.boars]) {
    if (m.partyHits) m.partyHits = m.partyHits.filter(id => id !== 2);
    if (m.threat?.target === 2) delete m.threat;
    if ("sporeCloud" in m && m.sporeCloud?.target === 2) delete m.sporeCloud;
    if ("target" in m && m.target === 2) m.target = -1;
  }
  return w;
}

// Slot one is always the valley's existing AI. Seats aren't recycled.
export function joinTown(w: World, id: number): Player {
  if (
    !Number.isInteger(id) ||
    id < 0 ||
    id >= names.length ||
    id === 1 ||
    id > w.players.length
  )
    throw Error("Invalid town seat");
  w.pvp ??= false;
  if (w.players[id]) return w.players[id];
  const p = player(id, false, undefined, true);
  forgetTown(w,id);
  w.players.push(p);
  linkTerrain([p], w.terrain);
  w.habitats.colonies[p.name] = newColony(p.name, w.t);
  return p;
}

export function visiting(w: World, p: Player) {
  const town = p.zone.split("/")[0];
  return (
    (w.pvp !== undefined || w.players.length > 2) &&
    town !== p.name &&
    names.includes(town)
  );
}

function disconnect(w: World, p: Player) {
  p.offline = true;
  stopService(p);
  forgetHold(p);
  closePine(p);
  stopProcessing(p);
  p.activeCarcass=0;
  closeChest(p);
  wake(p);
  delete p.tradeWith;
  for (const other of w.players)
    if (other.tradeWith === p.id) delete other.tradeWith;
  p.target = null;
  p.harvest = -1;
  p.harvestPending = false;
  p.focus = p.interaction = p.openStorage = p.action = "";
  p.motion.rollUntil = p.motion.jumpUntil = p.anim = p.meleeUntil = 0;
  p.guardingGate = false;
  if (campRoom(p.zone))
    travel(p, p.zone.split("/")[0], p.entrance.x, p.entrance.y);
  for (const enemy of [...w.mobs, ...w.boars]) {
    const target = enemy.threat?.target;
    if ("sporeCloud" in enemy && enemy.sporeCloud?.target === p.id) delete enemy.sporeCloud;
    // Escort target IDs encode both resident and town.
    if (
      target === p.id ||
      (target !== undefined &&
        target < 0 &&
        (-target - 1) % names.length === p.id)
    )
      delete enemy.threat;
    if ("target" in enemy && enemy.target === p.id) {
      enemy.target = -1;
      delete enemy.rangedAggro;
    }
  }
}

// Call before sending a snapshot, as well as on simulation ticks. Repeating
// the same roster must not reset anyone's task or refresh their protection.
export function setPresence(w: World, online: ReadonlySet<number>) {
  w.pvp ??= false;
  for (const p of w.players) {
    if (p.bot) continue;
    if (!online.has(p.id)) {
      if (!p.offline) disconnect(w, p);
    } else if (p.offline) {
      delete p.offline;
      // An offline town cannot carry an expired night attack into daytime.
      if (w.t % dayTicks < daylightTicks || (p.watch && p.watch.day < Math.floor(w.t/dayTicks)+1))
        w.mobs=w.mobs.filter(m=>m.zone!==p.name || !nocturnal(m));
      if (!p.dead) p.invulnerable = Math.max(p.invulnerable, w.t + 60);
    }
  }
}

function freezeEnemy(m: Mob, t: number) {
  if (m.cd > t) m.cd++;
  if (m.expires && m.expires > t) m.expires++;
  if (m.alert && m.alert > t) m.alert++;
  if (m.threat) m.threat.at++;
  if (m.sporeCloud) {
    m.sporeCloud.until++;
    m.sporeCloud.next++;
  }
}

// The calendar is shared. Shift each absolute deadline by exactly one tick,
// before the shared clock advances. Relative counters pause by skipping work.
import { freezePantry } from "./pantry.ts";
export function freezeTowns(w: World) {
  const frozen = new Set<string>();
  const t = w.t;
  for (const p of w.players) {
    if (!p.offline || p.bot) continue;
    frozen.add(p.name);
    freezePantry(p);
    for(const t of Object.values(p.fields.tiles))if(t.crop){if(t.lastSeason===t.sown)t.lastSeason!++;t.sown!++;t.ripe!++;}
    for (const k of [
      "raid",
      "raidAt",
      "nextRaid",
      "shield",
      "sharp",
      "cool",
      "invulnerable",
      "handoverUntil",
      "nextMeal",
      "until",
    ] as const)
      if (p[k] > t) p[k]++;
    if (p.arrival) p.arrival++; // Preserve the remaining stay of an active visitor.
    if (p.craft && p.craft.resumeAt > t) p.craft.resumeAt++;
    if (p.motion.rollReady > t) p.motion.rollReady++;
    if (p.motion.jumpReady > t) p.motion.jumpReady++;
    if (p.field.slow > t) p.field.slow++;
    if (p.field.poison > t) p.field.poison++;
    for (const k in p.restock) if (p.restock[k] > t) p.restock[k]++;
    for (const k in p.opened) if (p.opened[k] > t) p.opened[k]++;
    for (const a of p.assault.incoming) a.at++;
    for (const b of p.buildings) {
      if (b.batch && b.batch.ready > t) b.batch.ready++;
      if (b.secondBatch && b.secondBatch.ready > t) b.secondBatch.ready++;
      if (b.output && b.output.at + 32 > t) b.output.at++;
    }
    for (const r of p.founder?[p.founder,...p.residents]:p.residents) {
      const b = r.body;
      if(b) {
        if(b.invulnerable>t)b.invulnerable++;
        if(b.cool>t)b.cool++;
        if(b.craft && b.craft.resumeAt>t)b.craft.resumeAt++;
        if(b.hindrance.poison>t)b.hindrance.poison++;
        if(b.hindrance.slow>t)b.hindrance.slow++;
      }
      if (r.assignment && activePost(w,p,r)) continue;
      if ((r.aidedUntil??0)>t)r.aidedUntil!++;
      if (r.cool > t) r.cool++;
      if (r.militaryCooldown > t) r.militaryCooldown++;
      if (r.escort && r.escort.protectedUntil > t) r.escort.protectedUntil++;
    }
    for (const m of p.rescue.enemies) freezeEnemy(m, t);
    if (p.rescue.nextAt >= 0) p.rescue.nextAt++;
    if (p.rescue.shotAt >= 0) p.rescue.shotAt++;
    if (w.habitats.nightDue[p.name] > t) w.habitats.nightDue[p.name]++;
  }
  if (!frozen.size) return;
  for (const m of w.mobs) if (frozen.has(m.zone)) freezeEnemy(m, t);
  for (const b of w.boars)
    if (frozen.has(b.zone)) {
      if (b.respawn > t) b.respawn++;
      if (b.threat) b.threat.at++;
      if (b.stunnedUntil && b.stunnedUntil > t) b.stunnedUntil++;
      if (b.cd > t) b.cd++;
    }
  for (const a of w.prey)
    if (frozen.has(a.zone)) {
      if (a.until > t) a.until++;
      if (a.fleeUntil > t) a.fleeUntil++;
    }
  for (const key in w.habitats.game) {
    const a = w.habitats.game[key];
    if (frozen.has(key.split("-")[0]) && a.fleeUntil > t) a.fleeUntil++;
  }
  for (const k in w.habitats.due) {
    const zone = k.startsWith("g:") ? k.split(":")[1] : k.split("-")[0];
    if (frozen.has(zone) && w.habitats.due[k] > t) w.habitats.due[k]++;
  }
  for (const offer of w.diplomacy.treaties) {
    if (!offer.active && offer.expires > t &&
        (w.players[offer.from].offline || w.players[offer.to].offline)) offer.expires++;
  }
  for (const a of w.players)
    for (const b of w.players) {
      if (!a.offline && !b.offline) continue;
      if (a.pacts[b.id] > t) a.pacts[b.id]++;
      if (a.offers[b.id] > t) a.offers[b.id]++;
    }
  return frozen;
}

// Human trades reserve nothing. Recheck both parties at acceptance; the
// seller's explicit approval is required before any stored wood can move.
export function tradeCommand(w: World, p: Player, other: Player, op: string) {
  if (op === "declineTrade") {
    if (other.tradeWith === p.id) {
      delete other.tradeWith;
      note(w, other, p.name + " declined your offer");
    }
    return;
  }
  const accepting = op === "acceptTrade";
  if (accepting && (p.bot || other.tradeWith !== p.id)) return;
  const buyer = accepting ? other : p,
    seller = accepting ? p : other;
  if (buyer.gold < 10 || buyer.dead)
    return note(w, p, "The buyer needs 10 gold");
  if (op !== "gift") {
    const amount=agreed(w,buyer.id,seller.id,"trade")?11:10;
    if (
      (hasStorage(buyer)
        ? storageRoom(buyer, "wood")
        : roomFor(buyer, "wood")) < amount
    )
      return note(w, p, "The buyer needs room for "+amount+" wood");
    if (!accepting && !seller.bot) {
      buyer.tradeWith = seller.id;
      note(w, buyer, "Offer sent to " + seller.name);
      note(w, seller, buyer.name + " offers 10 gold for "+amount+" wood");
      return;
    }
    if (seller.storage.wood < amount)
      return note(w, p, "The seller needs "+amount+" stored wood");
    seller.storage.wood -= amount;
    if (hasStorage(buyer)) buyer.storage.wood += amount;
    else buyer.wood += amount;
    syncStorage(buyer);
    syncStorage(seller);
    delete buyer.tradeWith;
    note(w, buyer, "Received "+amount+" wood for 10 gold");
    note(w, seller, "Received 10 gold for "+amount+" wood");
  }
  buyer.gold -= 10;
  seller.gold += 10;
  buyer.relations[seller.id] += op === "gift" ? 20 : 5;
  seller.relations[buyer.id] = buyer.relations[seller.id];
  buyer.xp += 2;
  politicalEvent(w,buyer,seller,op==="gift"?"gift":"trade");
}
