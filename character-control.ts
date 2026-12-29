import {clearTactics} from "./tactics.ts";
import { endFast } from "./food-skills.ts";
import {closePine} from "./pine-resin.ts";
import { stopProcessing } from "./carcass.ts";
import { forgetHold } from "./active-craft.ts";
import { catalog, slots, isTool, type Slot } from "./equipment.ts";
import { isMaterial, materials, wagonItem, type Stack } from "./inventory.ts";
import { skillNames } from "./progression.ts";
import { region, route, trails } from "./geography.ts";
import { newMotion } from "./movement.ts";
import { weaponState } from "./weapons.ts";
import { stopService, toolState } from "./tools.ts";
import { kitSlots, type KitSlot } from "./armory.ts";
import { founderOrders, makeFounder } from "./founder.ts";
import { reviveMember } from "./rescue-control.ts";
import { parkCart } from "./cart.ts";
import { closeChest } from "./chests.ts";
import type { Resident } from "./residents.ts";
import {
  dist,
  note,
  travel,
  type World,
  type Player,
  type Command,
} from "./world.ts";

export const founderId = 1000000;
const personalKeys = [
  "xp",
  "gold",
  "gems",
  "craft",
  "weaponMode", "readyThrow", "readyMelee", "aimSeed", "preferredDrop", "preferBow",
  "meleeSlot",
  "weaponXP",
  "pack",
  "roomId",
  "entrance",
  "motion",
  "invulnerable",
  "poisonTicks",
  "refreshed",
  "napDay",
  "recoveredTools",
  "recoveredAxe",
  "sharp",
  "loss",
  "cool",
  "activeRack",
  "activeWorkshop",
] as const;
export type Body = Pick<Player, (typeof personalKeys)[number]> & {
  hindrance: { slow: number; poison: number };
  length: number;
  reserve: (Stack | null)[];
  gear: Partial<Record<Slot, Stack>>;
};
export function chargeResident(r: Resident) {
  if (r.fallen) return;
  const carried = [...(r.personal ?? []), ...(r.body?.reserve ?? [])];
  for (const k of materials) {
    if (wagonItem(k)) continue;
    const total = carried.reduce((n, s) => (s?.id === k ? n + s.amount : n), 0);
    let due = Math.ceil(total * (k === "ore" ? 0.5 : 0.35));
    if (!due) continue;
    for (const bag of [r.body?.reserve, r.personal]) {
      if (!bag) continue;
      for (let i = bag.length - 1; i >= 0 && due; i--) {
        const item = bag[i];
        if (item?.id !== k) continue;
        const n = Math.min(due, item.amount);
        item.amount -= n;
        due -= n;
        if (!item.amount) bag[i] = null;
      }
    }
    if (r.companion?.gathered) delete r.companion.gathered[k];
  }
  if (r.body) r.body.gold = Math.floor(r.body.gold / 2);
}
function member(p: Player, id: number) {
  return id === founderId ? p.founder : p.residents.find((r) => r.id === id);
}
export function activeResident(p: Player) {
  return p.controlledCharacterId === undefined
    ? undefined
    : member(p, p.controlledCharacterId);
}
function able(r: Resident) {
  return r.leavingFor===undefined && !r.controlled && !r.fallen && !r.wounded && r.hp > 0;
}
export function closestMember(p: Player,w?:World) {
  const list =
    p.founder && p.controlledCharacterId !== undefined
      ? [p.founder, ...p.residents]
      : p.residents;
  const score = (r: Resident) => {
    const zone = r.escort?.zone ?? p.name;
    if (zone === p.zone && (r.body?.roomId ?? 0) === p.roomId)
      return dist(p, r);
    const path = route(p.zone, zone,undefined,w);
    const last = path.at(-1),
      previous = path.at(-2);
    const arrival =
      last && trails[last].find((d) => region(d.kind) === previous);
    const rooms = Number(zone.includes("/")) + Number(p.zone.includes("/"));
    return (
      ((path.length || 100) + rooms) * 10000 +
      dist(arrival ?? { x: 0, y: 60 }, r)
    );
  };
  return list
    .filter(able)
    .sort((a, b) => score(a) - score(b) || a.id - b.id)[0];
}

function putDown(p: Player, r: Resident) {
  if(p.pantry.rawMeat){r.packedMeat=p.pantry.rawMeat.pack;p.pantry.rawMeat.pack=[];}
  r.packedMeals=p.pantry.pack; p.pantry.pack=[];
  const gear: Body["gear"] = {};
  const body = Object.fromEntries(
    personalKeys.map((key) => [key, p[key]]),
  ) as Body;
  r.body = body;
  body.gear = gear;
  body.hindrance = { slow: p.field.slow, poison: p.field.poison };
  body.length = p.bag.length;
  body.reserve = p.bag.slice(6);
  r.personal = Array.from({ length: 6 }, (_, i) => p.bag[i] ?? null);
  for (const slot of slots) {
    const id = p.equipped[slot];
    if (!id) continue;
    const item: Stack = { id, amount: 1 };
    if (p.wornGear[slot]) item.gear = p.wornGear[slot];
    if (isTool(id)) item.tool = p.toolCondition[id];
    const kit: KitSlot =
      slot === "ranged" || slot === "spear"
        ? "weapon"
        : slot === "axe" || slot === "pickaxe" || slot === "hammer"
          ? "tool"
          : slot;
    // Keep the founder's full set available for automated work. A resident
    // retains their issued items separately from extra equipped tools.
    if (p.issued?.[slot] === "priority" && !r.priorityTool && r.kit.tool) {
      r.priorityTool = {
        ...item,
        stockUid: p.issueKeys?.[slot] ?? "k-" + p.id + "-" + p.armorySerial++,
      };
    } else if (
      !r.kit[kit] &&
      (kit !== "tool" || r.id !== founderId) &&
      (r.id === founderId || p.issued?.[slot] === kit)
    ) {
      r.kit[kit] = {
        ...item,
        stockUid: p.issueKeys?.[slot] ?? "k-" + p.id + "-" + p.armorySerial++,
      };
    } else gear[slot] = item;
  }
  Object.assign(r, {
    x: p.x,
    y: p.y,
    hp: p.hp,
    rest: p.rest, stamina:p.stamina,staminaAt:p.staminaAt,
    foodSkills:p.foodSkills,diet:p.diet, hunger: p.hunger,
    hungerTicks: p.hungerTicks,
    exertion: p.exertion,
    moving: false,
  });
  Object.assign(r.skills, p.skills);
  r.controlled = false;
  r.fallen = p.dead;
  r.wounded = p.dead && p.zone === p.name && !r.companion;
  if (p.zone !== p.name || r.companion || r.assignment)
    r.escort = { zone: p.zone, protectedUntil: 0 };
  else delete r.escort;
  r.status = p.dead ? "Fallen" : "Idle";
}
function takeOver(p: Player, r: Resident) {
  clearTactics(p);
  const body = r.body;
  p.controlledCharacterId = r.id === founderId ? undefined : r.id;
  r.controlled = true;
  if(r.id===founderId)delete r.companion;
  if(r.assignment)r.assignment.arrived=false;
  p.zone = r.escort?.zone ?? p.name;
  p.bag = [...(r.personal ?? []), ...(body?.reserve ?? [])];
  while (p.bag.length > (body?.length ?? 0) && !p.bag.at(-1)) p.bag.pop();
  r.personal = Array(6).fill(null);
  if (r.companion) {
    delete r.companion.node;
    delete r.companion.drop;
    delete r.companion.gathered;
  }
  Object.assign(p, {
    x: r.x,
    y: r.y,
    hp: r.hp,
    rest: r.rest, stamina:r.stamina??100,staminaAt:r.staminaAt??-20,
    foodSkills:r.foodSkills,diet:r.diet, hunger: r.hunger,
    hungerTicks: r.hungerTicks,
    exertion: r.exertion ?? 0,
    dead: r.hp <= 0,
    action: "",
    target: null,
    harvest: -1,
    harvestPending: false,
    focus: "",
    anim: 0,
    guardingGate: false,
    interaction: "",
    openStorage: "",
    openChest: "",
    sleepUntil: 0,
    sleepStarted: 0,
    sleepVote: "",
    meleeUntil: 0,
  });
  p.skills = Object.fromEntries(
    skillNames.map((k) => [k, r.skills[k] ?? 0]),
  ) as Player["skills"];
  const defaults = {
    ...weaponState(),
    ...toolState(),
    gold: 0,
    gems: { ruby: 0, sapphire: 0, emerald: 0, amber: 0, diamond: 0 },
    xp: 0,
    roomId: 0,
    entrance: { x: 0, y: 65 },
    pack: 0,
    motion: newMotion(),
    refreshed: false,
    napDay: 0,
    poisonTicks: 0,
    sharp: 0,
    loss: "",
    invulnerable: 0,
    cool: 0,
    activeRack: 0,
    activeWorkshop: 0,
  };
  if(r.packedMeat){(p.pantry.rawMeat??={pack:[],shelf:[]}).pack=r.packedMeat;delete r.packedMeat;}
  p.pantry.pack=r.packedMeals??[];delete r.packedMeals;
  for (const k of personalKeys)
    Object.assign(p, { [k]: body ? body[k] : defaults[k] });
  p.field.slow = body?.hindrance.slow ?? 0;
  p.field.poison = body?.hindrance.poison ?? 0;
  p.motion.jumpUntil = p.motion.rollUntil = 0;
  p.invulnerable = Math.max(
    p.invulnerable,
    r.aidedUntil ?? 0,
    r.escort?.protectedUntil ?? 0,
  );
  p.equipped = {};
  p.wornGear = {};
  p.toolCondition = {};
  p.issued = {};
  p.issueKeys = {};
  function equip(item: Stack) {
    if (isMaterial(item.id)) return;
    const slot = catalog[item.id].slot;
    if (p.equipped[slot]) return;
    p.equipped[slot] = item.id;
    if (item.gear) p.wornGear[slot] = item.gear;
    if (isTool(item.id) && item.tool) p.toolCondition[item.id] = item.tool;
    return slot;
  }
  for (const item of Object.values(body?.gear ?? {})) if (item) equip(item);
  if (r.priorityTool && !("uid" in r.priorityTool)) {
    const slot = equip(r.priorityTool);
    if (slot) {
      p.issueKeys[slot] = r.priorityTool.stockUid;
      p.issued[slot] = "priority";
      delete r.priorityTool;
    }
  }
  for (const k of kitSlots) {
    const item = r.kit[k];
    if (
      !item ||
      "uid" in item ||
      k === "backup" ||
      (k === "tool" &&
        (r.priorityTool || Object.values(p.issued).includes("priority")))
    )
      continue;
    const slot = equip(item);
    if (slot) {
      p.issueKeys[slot] = item.stockUid;
      p.issued[slot] = k;
      delete r.kit[k];
    }
  }
  if (!r.companion && !r.assignment) delete r.escort;
  delete r.body;
}
function transfer(w: World, p: Player, target: Resident) {
  const current = activeResident(p) ?? (p.founder ??= makeFounder(p));
  if (current === target) return;
  endFast(p);
  stopService(p);
  forgetHold(p);
  closePine(p);
  stopProcessing(p);
  p.activeCarcass=0;
  closeChest(p);
  parkCart(p);
  // A manual station session belongs to the departing member. The order
  // remains in the station and can be resumed explicitly by a new worker.
  for (const site of p.buildings)
    if (site.industry?.manual) site.industry.manual = false;
  if (p.cart.job && p.cart.operator === undefined)
    p.cart.operator = p.controlledCharacterId ?? founderId;
  putDown(p, current);
  takeOver(p, target);
  p.handoverUntil = 0;
  note(
    w,
    p,
    (current.fallen ? current.name + " fell · " : "") +
      "Controlling " +
      target.name,
  );
}
export function succession(w: World, p: Player) {
  if (p.bot || p.offline) return;
  if (p.dead) {
    const next = closestMember(p,w);
    if (next) {
      transfer(w, p, next);
      // Only an involuntary handover earns a grace period.
      p.handoverUntil = w.t + 60;
      p.invulnerable = Math.max(p.invulnerable,p.handoverUntil);
    }
  }
  const r = activeResident(p);
  if (r) {
    if (r.escort) r.escort.zone = p.zone;
    Object.assign(r, {
      x: p.x,
      y: p.y,
      hp: p.hp,
      rest: p.rest, stamina:p.stamina,staminaAt:p.staminaAt,
      foodSkills:p.foodSkills,diet:p.diet, hunger: p.hunger,
      hungerTicks: p.hungerTicks,
      status: p.dead ? "Fallen" : "Controlled",
      fallen: p.dead,
    });
  }
}
export function characterCommand(w: World, p: Player, c: Command) {
  if (p.bot) return false;
  const { op, i = -1, key = "" } = c;
  if (op === "respawn" && p.dead) {
    succession(w, p);
    if (!p.dead) return true;
    if (p.controlledCharacterId !== undefined && p.founder)
      transfer(w, p, p.founder);
    p.dead = false;
    p.hp = 70;
    p.handoverUntil = 0;
    p.invulnerable = w.t + 120;
    if (p.founder)
      Object.assign(p.founder, { fallen: false, wounded: false, hp: 70 });
    travel(p, p.name);
    note(w, p, "Recovered at home · protected for 6s");
    return true;
  }
  if (p.dead) return false;
  if (op === "switchCharacter") {
    const target = member(p, i);
    if (target && able(target) && i !== (p.controlledCharacterId ?? founderId))
      transfer(w, p, target);
    return true;
  }
  if (op === "aidRevive") {
    reviveMember(w, p, i);
    return true;
  }
  if (op === "rescuePriority") {
    const r = i === founderId ? (p.founder ??= makeFounder(p)) : member(p, i);
    if (r && (key === "on" || key === "off")) r.rescue = key === "on";
    return true;
  }
  if (op === "founderTown" || op === "founderField") {
    founderOrders(p, op === "founderField", key);
    return true;
  }
  return false;
}
