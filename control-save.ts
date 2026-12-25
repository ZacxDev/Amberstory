import type { Player } from "./world.ts";
import { founderId } from "./character-control.ts";
import { workerJobs } from "./residents.ts";
import { fieldLabels } from "./party.ts";
import { slots, catalog, type Condition } from "./equipment.ts";
import { validSlots, isSpecial } from "./chests.ts";
import { validCraft } from "./tools.ts";
import { restoreWeapons, validWeapons } from "./weapons.ts";
import { validEscort } from "./escort.ts";
import { packs, isMaterial, type Stack } from "./inventory.ts";
import { kitSlots } from "./armory.ts";

// Check the inactive bodies too. Gear uses the same uniqueness set as the
// active bag, chests and station outputs in a checkpoint or hosted copy.
export function validControl(
  p: Player,
  t: number,
  instance: (id: string, g: unknown, tool?: Condition) => boolean,
) {
  const integer = (n: number) => Number.isSafeInteger(n) && n >= 0;
  const stacks = (list: (Stack | null)[]) =>
    Array.isArray(list) &&
    list.length <= 10000 &&
    validSlots(list, instance) &&
    list.every((s) => !s || !isSpecial(s));
  const founder = p.founder,
    active = p.controlledCharacterId;
  if (
    active !== undefined &&
    (!integer(active) ||
      !founder?.body ||
      p.bot ||
      !p.residents.some((r) => r.id === active))
  )
    return false;
  if (
    p.issued &&
    Object.entries(p.issued).some(
      ([slot, key]) =>
        !slots.some((s) => s === slot) ||
        (key !== "priority" && !kitSlots.includes(key)),
    )
  )
    return false;
  if (founder) {
    if (
      p.bot ||
      founder.id !== founderId ||
      founder.name !== "Founder" ||
      !founder.kit ||
      !founder.skills ||
      !Number.isFinite(founder.x) ||
      !Number.isFinite(founder.y) ||
      !integer(founder.hp) ||
      !Array.isArray(founder.priorities) ||
      !founder.priorities.every((k) => Object.hasOwn(workerJobs, k)) ||
      !Array.isArray(founder.fieldJobs) ||
      !founder.fieldJobs.every((k) => Object.hasOwn(fieldLabels, k)) ||
      !Object.hasOwn(workerJobs, founder.job) ||
      !validEscort(p, founder, t) ||
      (founder.personal &&
        (!stacks(founder.personal) || founder.personal.length !== 6))
    )
      return false;
    for (const [key, item] of Object.entries(founder.kit)) {
      if (
        !kitSlots.some((k) => key === k) ||
        !item ||
        "uid" in item ||
        isMaterial(item.id) ||
        !stacks([item])
      )
        return false;
    }
  }
  const ids = new Set<number>();
  for (const r of founder ? [founder, ...p.residents] : p.residents) {
    if (
      !integer(r.id) ||
      ids.has(r.id) ||
      (r !== founder && r.id === founderId)
    )
      return false;
    ids.add(r.id);
    if (
      [r.controlled, r.fallen, r.rescue, r.rescueBusy].some(
        (value) => value !== undefined && typeof value !== "boolean",
      )
    )
      return false;
    if (r !== founder && !!r.controlled !== (r.id === active)) return false;
    if (r.fallen && r.hp !== 0) return false;
    const body = r.body;
    if (!body) continue;
    restoreWeapons(body);
    if (
      r.controlled ||
      p.bot ||
      !body.gems ||
      !Object.values(body.gems).every(integer) ||
      !body.gear ||
      !body.motion ||
      !body.entrance ||
      !body.hindrance ||
      !integer(body.length) ||
      body.length > 10000 ||
      !integer(body.gold) ||
      !integer(body.pack) ||
      !packs[body.pack] ||
      !integer(body.xp) ||
      !integer(body.roomId) ||
      !validCraft(body.craft, t) ||
      !validWeapons(body) ||
      !stacks(body.reserve)
    )
      return false;
    for (const [slot, item] of Object.entries(body.gear)) {
      if (
        !item ||
        isMaterial(item.id) ||
        !stacks([item]) ||
        catalog[item.id].slot !== slot
      )
        return false;
    }
  }
  return true;
}
