import { decodeLook, type Look } from "./appearance.ts";
import type { AvatarGear } from "./worn-detail.ts";
import type { Player } from "./world.ts";
import type { Resident } from "./residents.ts";
import { equippedMelee, issuedWeapon } from "./weapons.ts";
import { activeTool, kitRecipes, kitSlots } from "./armory.ts";
import {
  catalog,
  isTool,
  toolSlots,
  slots,
  starter,
  type Equipped,
} from "./equipment.ts";
import { maxUses } from "./tools.ts";
import { isMaterial } from "./inventory.ts";
import { quiverCount, wearStage } from "./wear-state.ts";

// Use the same layered figures for the roster, walking and work poses.
const profiles: Record<string, { look: Look; equipped: Equipped }> = {};
for (const [i, code] of [
  "0000032", // Pip, straw hat
  "0101034", // Ember
  "3021221", // Saffron
  "1112133", // Rowan
  "3400034", // steward
  "2010214", // Fern, flower pin
  "1211130",
  "3321001",
  "2510134",
  "0002232",
].entries()) {
  const look = decodeLook(code)!;
  const equipped = starter(look);
  if (i === 1) equipped.body = "mail";
  if (i === 3) equipped.gloves = "gauntlets";
  profiles["npc" + i] = { look, equipped };
}
export const residentProfile = (sprite: string) =>
  profiles[sprite] ?? profiles.npc5;

export function playerAppearance(p: Player) {
  const actor =
    p.controlledCharacterId == null
      ? undefined
      : p.residents.find((r) => r.id === p.controlledCharacterId);
  const profile = actor && residentProfile(actor.sprite);
  const bow = issuedWeapon(p, "bow");
  const spear = issuedWeapon(p, "spear");
  const gear: AvatarGear = {
    pack: p.pack,
    ember: p.quest >= 2,
    equipped: profile ? { ...profile.equipped, ...p.equipped } : p.equipped,
    worn: p.wornGear,
    cords: {},
    wear: {},
    melee: (p.meleeSlot === "spear" && spear?.id) || equippedMelee(p),
    bow: bow?.id ?? p.equipped.ranged,
    arrows: p.arrow + (actor?.quiver ?? 0),
  };
  for (const key of toolSlots) {
    const tool = p.toolCondition[key];
    if (!tool) continue;
    if (tool.parts) gear.cords![key] = tool.parts.cord.id;
    gear.wear![key] = tool.hp / maxUses(key, tool);
  }
  if (spear) gear.wear!.spear = spear.hp / kitRecipes[spear.id].hp;
  if (bow) gear.wear!.ranged = bow.hp / kitRecipes[bow.id].hp;
  return { look: profile?.look ?? p.look, gear, actor };
}

// Stored personal equipment wins over issued copies, as it does during takeover.
// A resident's uniform fills empty slots. The founder has no uniform fallback.
export function residentAppearance(
  sprite: string,
  owner?: Player,
  r?: Resident & { visualGear?: AvatarGear },
  cargo = 0,
) {
  if (owner && (r?.controlled || (!r && sprite === "hero0")))
    return playerAppearance(owner);
  const profile = residentProfile(sprite);
  const founder = !!owner && !!r && owner.founder === r;
  const look = founder ? owner.look : profile.look;
  if (r?.visualGear)
    return {
      look,
      gear: { ...r.visualGear, pack: r.visualGear.pack || cargo },
    };
  const equipped: Equipped = {};
  const gear: AvatarGear = {
    pack: r?.body?.pack || cargo,
    ember: founder && owner.quest >= 2,
    equipped,
    worn: {},
    wear: {},
    cords: {},
    arrows: r?.quiver ?? 0,
  };
  if (!r) return { look, gear: { ...gear, equipped: profile.equipped } };
  for (const list of [r.personal, r.body?.reserve])
    for (const stack of list ?? [])
      if (stack?.id === "arrow") gear.arrows! += stack.amount;
  for (const item of [
    ...Object.values(r.body?.gear ?? {}),
    ...kitSlots.map((k) => (k === "tool" ? activeTool(r) : r.kit[k])),
  ]) {
    if (!item) continue;
    if ("uid" in item) {
      if (item.id === "bow" || item.id === "reinforcedBow") {
        if (!equipped.ranged && !gear.bow) {
          gear.bow = item.id;
          gear.wear!.ranged = item.hp / kitRecipes[item.id].hp;
        }
      } else if (item.id === "woodenSpear" || item.id === "ironSpear") {
        if (!equipped.spear && !gear.melee) {
          gear.melee = item.id;
          gear.wear!.spear = item.hp / kitRecipes[item.id].hp;
        }
      }
      continue;
    }
    const id = item.id;
    if (isMaterial(id)) continue;
    const slot = catalog[id].slot;
    if (equipped[slot]) continue;
    equipped[slot] = id;
    if (item.gear) gear.worn![slot] = item.gear;
    if (isTool(id) && item.tool) {
      gear.wear![id] = item.tool.hp / maxUses(id, item.tool);
      if (item.tool.parts) gear.cords![id] = item.tool.parts.cord.id;
    }
  }
  gear.bow = equipped.ranged ?? gear.bow;
  gear.melee =
    equipped[r.body?.meleeSlot ?? "spear"] ?? equipped.spear ?? gear.melee;
  if (!founder) gear.equipped = { ...profile.equipped, ...equipped };
  return { look, gear };
}

// No personal inventory, item identifiers, exact health or stats cross this boundary.
export function publicAppearance(owner: Player, r: Resident) {
  if (r.controlled || (!r.body && !r.personal?.some((s) => s?.id === "arrow")))
    return;
  const { gear } = residentAppearance(r.sprite, owner, r);
  gear.arrows = quiverCount(gear.arrows ?? 0);
  for (const slot of slots) {
    const piece = gear.worn![slot];
    if (piece) {
      gear.worn![slot] = {
        material: piece.material,
        set: piece.set,
        sockets: piece.sockets,
      };
      if (piece.maxDurability && piece.durability !== undefined)
        gear.wear![slot] ??= piece.durability / piece.maxDurability;
    }
    const hp = gear.wear![slot];
    if (hp !== undefined) gear.wear![slot] = [1, 0.5, 0.2][wearStage(hp)];
  }
  return gear;
}
