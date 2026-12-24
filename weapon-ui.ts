import { toolSlots, isTool } from "./equipment";
import {
  equippedMelee,
  weaponFamilies,
  weaponNames,
  proficiency,
  type WeaponFamily,
} from "./weapons";
import { art } from "./icons";
import { smithArt } from "./gear";
import type { Player } from "./world";

const picture = (p: Player, family: WeaponFamily) => {
  const slot = family === "bow" ? "ranged" : isTool(family) ? family : "spear";
  const sprite =
    p.equipped[slot] === family ? smithArt(p.wornGear[slot]) : undefined;
  return art(
    sprite ??
      (family === "bow"
        ? "kit-bow"
        : isTool(family)
          ? "avatar-" + family
          : "stone-" + family),
  );
};
export function meleeSelector(p: Player) {
  const choices = toolSlots
    .map((slot) => {
      const family = equippedMelee(p, slot);
      if (!family) return "";
      const name = weaponNames[family];
      return `<button data-op="selectMelee:${slot}" aria-pressed="${slot === p.meleeSlot}" aria-label="Fight with ${name}" data-tip="Fight with ${name} · Lv ${proficiency(p, family).level}">${picture(p, family)}</button>`;
    })
    .join("");
  const selected = equippedMelee(p);
  if (!choices) return "";
  return `<div class="melee-selector" role="group" aria-label="Melee weapon"><b>Melee · ${selected ? weaponNames[selected] : "Blade"}</b>${choices}</div>`;
}
export function weaponSummary(p: Player, id: WeaponFamily) {
  const { level, multiplier } = proficiency(p, id);
  return (
    weaponNames[id] +
    " · Lv " +
    level +
    " · " +
    Math.round(100 * multiplier) +
    "% base damage"
  );
}
export function weaponSkills(p: Player) {
  return (
    "<h3>Weapon proficiency</h3>" +
    meleeSelector(p) +
    "<p>Each landed hit trains its weapon family across all materials. Proficiency affects base damage. Combat and Archery add their bonuses separately. Clubs stagger enemies. Flails start weak and gain power quickly. Axes hit hard, hammers knock enemies back, and pickaxes deal extra damage to rock creatures.</p>" +
    weaponFamilies
      .map((id) => {
        const { current, required } = proficiency(p, id);
        return `<div class="weapon-skill" data-family="${id}">${picture(p, id)}<div><b>${weaponSummary(p, id)}</b><br><progress max="${required}" value="${current}"></progress> ${current}/${required} XP</div></div>`;
      })
      .join("")
  );
}
