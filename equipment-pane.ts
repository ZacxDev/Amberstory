import { activeResident } from "./character-control";
import { residentProfile } from "./resident-ui";
import { kitName,kitLife } from "./armory";
import { meleeSelector } from "./weapon-ui";
import { encodeLook } from "./appearance";
import { finishKey, renderAvatar } from "./avatar";
import { armor, catalog, clothingSlots, gearKey, type Item } from "./equipment";
import { setIcon } from "./field-data";
import { bonuses, smithArt } from "./gear";
import { gearAttributes, gearTitle } from "./gear-ui";
import { art } from "./icons";
import { playerProgress } from "./progression";
import { thumb } from "./thumbnail";
import type { Player } from "./world";
import "./equipment-pane.css";

type ClothingSlot = (typeof clothingSlots)[number];
const sockets: Record<ClothingSlot, [string, Item]> = {
  hat: ["Hat", "beanie"],
  accessory: ["Pin", "feather"],
  body: ["Outfit", "scout"],
  gloves: ["Gloves", "workGloves"],
  pants: ["Pants", "trail"],
  boots: ["Boots", "hikers"],
};

let mirrorKey = "",
  portrait = "";
function mirror(p: Player) {
  const actor=activeResident(p);
  const look=actor?residentProfile(actor.sprite).look:p.look;
  const key =
    encodeLook(look) +
    gearKey(p.equipped) +
    finishKey(p.wornGear) +
    ":" +
    p.pack +
    ":" +
    (p.quest >= 2);
  if (key !== mirrorKey) {
    portrait = renderAvatar(look, undefined, {
      pack: p.pack,
      ember: p.quest >= 2,
      equipped: actor?{...residentProfile(actor.sprite).equipped,...p.equipped}:p.equipped,
      worn: p.wornGear,
    }).toDataURL();
    mirrorKey = key;
  }
  return `<div class="mirror" aria-label="Drop equipment on your character">
 <img class="doll-avatar" draggable="false" alt="Equipped character" src="${portrait}"></div>`;
}

function socket(p: Player, slot: ClothingSlot) {
  const [label, silhouette] = sockets[slot],
    id = p.equipped[slot],
    g = p.wornGear[slot];
  const actor=activeResident(p);
  const uniform=!id&&actor?residentProfile(actor.sprite).equipped[slot]:undefined;
  if(uniform){
    const caption=catalog[uniform].name+" · Personal outfit · Equip gear here to replace its appearance";
    return `<div class="slot doll-piece" data-equip-slot="${slot}" data-uniform="true" role="img" tabindex="0" data-tip="${caption}" aria-label="${caption}">${thumb(uniform)}<small>${label}</small></div>`;
  }
  const sprite = smithArt(g) ?? setIcon(g);
  const attributes = id
    ? `data-item="${id}" data-amount="1" ${gearAttributes(g)} ${g ? "" : `aria-label="${label} · ${catalog[id].name}"`}`
    : `role="img" tabindex="0" data-tip="Empty ${label.toLowerCase()} slot" aria-label="Empty ${label.toLowerCase()} slot"`;
  const item = id ? (g ? gearTitle(g) : catalog[id].name) : "Empty";
  const wear =
    g?.maxDurability && g.durability !== undefined
      ? `<progress class="condition ${g.durability <= g.maxDurability / 5 ? "low" : ""}" value="${g.durability}" max="${g.maxDurability}" aria-label="${label} durability"></progress>`
      : "";
  return `<div class="slot doll-piece" data-equip-slot="${slot}" ${attributes}>
 ${id && sprite ? art(sprite) : thumb(id ?? silhouette)}
 <small>${label}</small><b class="doll-sr">${item}</b>${wear}</div>`;
}

// Keep the tool belt markup intact for quest cues and drag-and-drop.
export function equipmentPane(p: Player, belt: string) {
  const actor=activeResident(p);
  const issued=actor ? [actor.kit.tool,actor.priorityTool,actor.kit.backup,actor.kit.weapon]
    .map(item=>item?`<span>${"uid" in item?art("kit-"+item.id):""}${kitName(item)} <small>${kitLife(item)}</small></span>`:"").join(""):"";
  const defense = armor(p.equipped) + bonuses(p).armor;
  const { level } = playerProgress(p.xp);
  return `<div class="worn equipment-pane">
 <div class="doll-heading"><strong>Equipped</strong>
 <span class="doll-level" data-tip="Character level ${level}">Lv ${level}</span>
 <span class="doll-armor" data-tip="${defense} armor · Reduces incoming damage" tabindex="0">${art("status-guard")}${defense} armor</span></div>
 <div class="paper-doll">
 ${mirror(p)}
 ${clothingSlots.map((slot) => socket(p, slot)).join("")}
 </div>
 <div class="doll-divider"><span>Tool belt</span></div>
 ${belt}
 ${meleeSelector(p)}
 ${issued?`<div class="personal-kit"><b>${actor!.name} · Issued</b>${issued}</div>`:""}
 ${actor?.cargo?`<small>Work delivery · ${actor.cargo.amount} ${actor.cargo.kind}</small>`:""}
 </div>`;
}
