// Resolve against the active character's real slots every time. An automatic
// selection never moves inventory or displaces a melee weapon.
import type { Player } from "./world.ts";
import { rates } from "./clock.ts";
import { bonuses, equipReason, type Gear } from "./gear.ts";
import { skillStep } from "./progression.ts";
import type { Condition } from "./equipment.ts";
import type { ArmoryItem } from "./armory.ts";
import { weapons } from "./kit-weapons.ts";
import type { Throwable } from "./weapons.ts";
type Spear = {
  source: "equipped" | "pack" | "weapon" | "backup";
  index?: number;
  tool?: Condition;
  gear?: Gear;
  issued?: ArmoryItem;
  stockUid?: string;
};
export function usableSpear(p: Player, tool?: Condition, gear?: Gear) {
  return (
    !!tool?.hp &&
    !tool.service &&
    (!gear ||
      (gear.id === "spear" &&
        !gear.locked &&
        gear.durability !== 0 &&
        !equipReason(p, gear)))
  );
}
export function carriedSpears(p: Player) {
  const list: Spear[] = [];
  if (
    p.equipped.spear === "spear" &&
    usableSpear(p, p.toolCondition.spear, p.wornGear.spear)
  )
    list.push({
      source: "equipped",
      tool: p.toolCondition.spear,
      gear: p.wornGear.spear,
    });
  const resident = p.residents.find((r) => r.id === p.controlledCharacterId);
  if (resident)
    for (const slot of ["weapon", "backup"] as const) {
      const item = resident.kit[slot];
      if (!item) continue;
      if ("uid" in item) {
        if (
          (item.id === "woodenSpear" || item.id === "ironSpear") &&
          item.hp > 0 &&
          !item.locked
        )
          list.push({ source: slot, issued: item });
      } else if (
        item.id === "spear" &&
        !item.stockLocked &&
        usableSpear(p, item.tool, item.gear)
      ) {
        list.push({
          source: slot,
          tool: item.tool,
          gear: item.gear,
          stockUid: item.stockUid,
        });
      }
    }
  p.bag.forEach((stack, index) => {
    if (stack?.id === "spear" && usableSpear(p, stack.tool, stack.gear))
      list.push({ source: "pack", index, tool: stack.tool, gear: stack.gear });
  });
  return list;
}
export function throwingLevel(p: Player) {
  return Math.min(20, Math.floor(p.skills.throwing / skillStep));
}
export function throwProfile(p: Player, id: Throwable, spear?: Spear) {
  // Project only the weapon actually thrown, retaining all other gear.
  const stats = bonuses({
    equipped: { ...p.equipped, spear: spear?.gear?.id },
    wornGear: { ...p.wornGear, spear: spear?.gear },
    toolCondition: { ...p.toolCondition, spear: spear?.tool },
    meleeSlot: "spear",
  });
  const issued = spear?.issued?.id;
  const base =
    id === "branch"
      ? 2
      : id === "pebble"
        ? 5
        : (issued === "woodenSpear" || issued === "ironSpear"
            ? weapons[issued].damage
            : 12) +
          3 +
          stats.damage;
  const damage = base * (1 + throwingLevel(p) * 0.05);
  const score = damage * (1 + stats.rangedDamage / 100) * rates(p).damage;
  return { id, stats, damage, score, spear };
}
export function chosenSpear(p: Player, automatic = p.preferredDrop !== 0) {
  const options = carriedSpears(p);
  // Manual selection prefers the visibly equipped weapon. The spare slot
  // order only breaks ties in actual pre-critical damage.
  if (!automatic && options[0] && options[0].source !== "pack")
    return options[0];
  return options
    .map((s) => throwProfile(p, "spear", s))
    .sort((a, b) => b.score - a.score)[0]?.spear;
}
export function strongest(p: Player) {
  const spear = chosenSpear(p, true);
  const options = [];
  if (spear) options.push(throwProfile(p, "spear", spear));
  if (p.pebble) options.push(throwProfile(p, "pebble"));
  if (p.branch) options.push(throwProfile(p, "branch"));
  return options.sort((a, b) => b.score - a.score)[0]?.id;
}
