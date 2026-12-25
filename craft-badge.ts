import { toolNames,toolHeads } from "./axe-model";
import { axeIcon } from "./axe-art";
import { isComponent } from "./axe-model";
import { axeCaption } from "./axe-craft-ui";
import { Hammer, Hourglass, Pause, Check } from "lucide";
import { craftSite, type CraftItem } from "./craft-site";
import { craftDuration } from "./tools";
import { wheelTicks, cartTicks } from "./cart";
import { isTool } from "./equipment";
import { isMaterial } from "./inventory";
import { materialSprite } from "./material-ui";
import { itemName } from "./pack-controls";
import { thumb } from "./thumbnail";
import { art, icon } from "./icons";
import type { Player } from "./world";

export type CraftBadge = {
  id: CraftItem;
  station?: number;
  state: "working" | "paused" | "done";
  progress: number;
};
export function activeBadges(p: Player) {
  const badges: CraftBadge[] = [];
  const { craft, cart } = p;
  if (craft)
    badges.push({
      id: craft.id,
      station: craft.station,
      state: craft.paused ? "paused" : "working",
      progress: craft.elapsed / craftDuration(craft),
    });
  if (cart.job)
    badges.push({
      id: cart.job,
      station: cart.station,
      state: cart.paused ? "paused" : "working",
      progress:
        1 - cart.remaining / (cart.job === "wheel" ? wheelTicks : cartTicks),
    });
  return badges;
}
const states = {
  working: ["In progress", Hourglass],
  paused: ["Paused", Pause],
  done: ["Done", Check],
} as const;

export function craftBadge(p: Player, job: CraftBadge) {
  const { id, state } = job;
  const site = craftSite(p, id, job.station);
  const name = isTool(id) && p.craft?.cord ? toolNames[id] :
    id === "cart"
      ? "Handcart"
      : id === "wheel"
        ? "Wheel"
        : id === "arrow"
          ? "Arrows"
          : itemName(id);
  const image = id === "food" ? art("campfire") : isTool(id) && p.craft?.cord ? axeIcon(p.craft.cord,toolHeads[id]) :
    id === "cart"
      ? art("handcart")
      : id === "wheel"
        ? art("wheel")
        : isMaterial(id)
          ? art(materialSprite[id])
          : thumb(id);
  const stage = id === "axe" && state !== "done" && p.craft?.id === "axe" && !p.craft.cord
    ? axeCaption(p.craft.elapsed)
    : "";
  const [label, glyph] = states[state];
  return {
    site,
    handheld: isTool(id) || isComponent(id) || id === "food" || id === "huntingKnife",
    key: id === "wheel" || id === "cart" ? "cart-craft" : "craft",
    label: name + " · Crafting · " + label + (stage ? " · " + stage : ""),
    kind: "craft-status " + state,
    html:
      image +
      icon(Hammer) +
      icon(glyph) +
      (stage ? `<strong class="axe-stage">${stage}</strong>` : "") +
      '<progress aria-label="Crafting progress" max="1"></progress>',
    progress: job.progress,
  };
}
