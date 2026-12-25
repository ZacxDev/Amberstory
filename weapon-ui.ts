import { toolSlots, isTool } from "./equipment";
import {
  equippedMelee,
  weaponFamilies,
  weaponNames,
  proficiency,
  type WeaponFamily,
} from "./weapons";
import { ammo, hasBow, improvisedMelee, rangedWeapon, ranges } from "./archery";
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
  const loose = improvisedMelee(p);
  const available = (["branch", "pebble"] as const).filter((id) => p[id] > 0);
  const labels = {
    branch: "Stick",
    pebble: "Pebble",
    spear: "Spear",
    bow: "Bow",
  };
  const choices = toolSlots
    .map((slot) => {
      const family = equippedMelee(p, slot);
      if (!family) return "";
      const name = weaponNames[family];
      return `<button data-op="selectMelee:${slot}" aria-pressed="${!loose && slot === p.meleeSlot}" aria-label="Fight with ${name}" data-tip="Fight with ${name} · Lv ${proficiency(p, family).level}">${picture(p, family)}</button>`;
    })
    .join("");
  const improvised = available
    .map((id) => {
      const tip =
        "Fight with " +
        labels[id] +
        " · " +
        (id === "branch" ? 3 : 4) +
        " base damage";
      return `<button data-op="readyWeapon:${id}Melee" aria-pressed="${loose === id}" aria-label="${tip}" data-tip="${tip}">${art(id)}</button>`;
    })
    .join("");
  const selected = equippedMelee(p);
  const meleeName = loose
    ? labels[loose]
    : selected
      ? weaponNames[selected]
      : "Blade";
  const melee =
    choices || improvised
      ? `<div class="melee-selector" role="group" aria-label="Melee weapon"><b>Melee · ${meleeName}</b>${choices}${improvised}</div>`
      : "";
  const ranged = rangedWeapon(p);
  const options: (keyof typeof labels)[] = [];
  if (hasBow(p)) options.push("bow");
  if (equippedMelee(p, "spear") === "spear") options.push("spear");
  options.push(...available);
  if (!options.length) return melee;
  const buttons = options
    .map((id) => {
      const tip =
        (id === "bow"
          ? "Bow · " + ammo(p) + " arrows"
          : "Throw " +
            labels[id] +
            " · " +
            (id === "spear" ? "Recover after throwing" : p[id] + " carried")) +
        " · Range " +
        ranges[id];
      return `<button data-op="readyWeapon:${id}" aria-pressed="${ranged === id}" aria-label="${tip}" data-tip="${tip}">${id === "bow" || id === "spear" ? picture(p, id) : art(id)}</button>`;
    })
    .join("");
  return (
    melee +
    `<div class="ranged-selector" role="group" aria-label="Ranged weapon"><b>Ranged · ${ranged ? labels[ranged] : "Choose"}</b>${buttons}</div>`
  );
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
    "<p>Thrown hits train Throwing. Melee weapon and bow hits train their weapon family across all materials. Proficiency affects base damage. Combat and Archery add their bonuses separately. Clubs stagger enemies. Flails start weak and gain power quickly. Axes hit hard, hammers knock enemies back, and pickaxes deal extra damage to rock creatures.</p>" +
    weaponFamilies
      .map((id) => {
        const { current, required } = proficiency(p, id);
        return `<div class="weapon-skill" data-family="${id}">${picture(p, id)}<div><b>${weaponSummary(p, id)}</b><br><progress max="${required}" value="${current}"></progress> ${current}/${required} XP</div></div>`;
      })
      .join("")
  );
}
