import {craftFace} from "./craft-ring";
import {
  campRecipes,
  campReason,
  cookingFire,
  type CampCraft,
} from "./camp-cooking";
import { art } from "./icons";
import { available } from "./inventory";
import { requirements } from "./material-ui";
import type { Player, World } from "./world";
import "./camp-cooking.css";

export function campCookingPanel(_w: World, p: Player, browse = false) {
  const fire = p.lighting.fixtures.some((f) => (f.zone ?? p.name) === p.zone && f.kind === "campfire");
  if (
    !browse && !fire &&
    !p.crafted.spear &&
    !p.equipped.spear &&
    !("hunt" in p.questHistory) &&
    !available(p, "rawMeat") &&
    !p.huntingKnife &&
    p.craft?.id !== "huntingKnife" &&
    p.craft?.id !== "food"
  )
    return "";
  const recipe = (key: CampCraft) => {
    const { name, ticks, cost, amount } = campRecipes[key];
    const job = p.craft?.id === key ? p.craft : undefined;
    const block = campReason(p, key);
    const reason =
      !job && (p.craft || p.cart.job)
        ? "Finish or cancel the current craft"
        : block;
    const cook = key === "food";
    const label = cook ? "Hold to roast" : "Hold to craft";
    const hint = cook
      ? block || "Roast over the campfire"
      : p.huntingKnife
        ? "Durability " +
          p.huntingKnife +
          "/" +
          amount * Math.ceil(p.huntingKnife / amount) +
          " · In pack"
        : "Faster harvesting · " + amount + "/" + amount + " durability";
    return `<section class="camp-recipe" data-camp="${key}" data-working="${!!job && !job.paused}">
      <div class="camp-art">${art(cook ? "campfire" : "flint-knife")}${cook ? art("rawMeat") : ""}</div>
      <div class="camp-desc"><b>${name}</b> · ${ticks / 20}s${cook ? " · +" + amount + " food" : ""}<small>${hint}</small></div>
      <div class="camp-controls">
      ${
        job
          ? `<div class="part-progress">
      <button data-op="cancelCraft" aria-label="Cancel ${name}">Cancel</button>
      <div><output></output><progress aria-label="${name} progress" max="${ticks}"></progress></div></div>`
          : requirements(p, cost)
      }
      <button data-op="${job ? "holdComponent" : "campCraft"}:${key}" aria-label="${name} · ${job ? "Hold to continue" : label}${reason ? " · " + reason : ""}" ${reason ? 'disabled data-tip="' + reason + '"' : ""}>${craftFace(cook ? "rawMeat" : "flint-knife",job?(job.paused?"Resume":""):label,!!job)}</button>
      </div></section>`;
  };
  return `<div class="craft-family">Fieldcraft</div><div class="camp-recipes">${recipe("huntingKnife")}${recipe("food")}</div>
    ${cookingFire(p) ? "" : '<button class="camp-lighting-link" data-op="lighting">' + art("campfire") + " Campfires in Lighting</button>"}`;
}
