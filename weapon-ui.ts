import { toolSlots, isTool } from "./equipment";
import {
  equippedMelee,
  weaponFamilies,
  weaponNames,
  proficiency,
  type WeaponFamily,
} from "./weapons";
import { ammo, hasBow, improvisedMelee, rangedWeapon, ranges } from "./archery";
import { chosenSpear, carriedSpears, throwProfile } from "./throw-choice";
import { nearestRecovery, recoveryLabel } from "./thrown";
import { art } from "./icons";
import { smithArt } from "./gear";
import type { Player, World } from "./world";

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
  const spear = chosenSpear(p, false);
  if (spear) options.push("spear");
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
            (id === "spear"
              ? (spear?.gear?.name ?? "Recover after throwing") +
                " · " +
                carriedSpears(p).length +
                " carried"
              : p[id] + " carried") +
            " · " +
            Math.round(
              throwProfile(p, id, id === "spear" ? spear : undefined).score,
            ) +
            " damage") +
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

export function throwStatus(w: World, p: Player) {
  const weapon = rangedWeapon(p);
  const active = p.weaponMode === "ranged" && weapon;
  const spear = active === "spear" ? chosenSpear(p) : undefined;
  const count =
    active === "spear"
      ? carriedSpears(p).length
      : active === "bow"
        ? ammo(p)
        : active
          ? p[active]
          : 0;
  const name = spear?.gear?.name ?? (active === "branch" ? "stick" : active);
  const recovery = nearestRecovery(w, p);
  const preferred = p.preferredDrop
    ? w.throws.find((d) => d.id === p.preferredDrop && d.owner === p.id)
    : undefined;
  const fallback =
    !!preferred && (preferred.kind !== active || active === "spear");
  const tip = active
    ? (fallback ? "Backup · " : "") + name + " ×" + count
    : preferred
      ? "No throwables · Melee"
      : "";
  return {
    count,
    active,
    fallback,
    tip,
    recovery: recovery ? recoveryLabel(recovery) : "",
    sprite: smithArt(spear?.gear),
  };
}
