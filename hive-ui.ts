import { hive, hiveInfo, incomingHoney, type Flower } from "./colonies";
import { art } from "./icons";
import { skillProgress } from "./progression";
import { dist, interactionReach, type Player, type World } from "./world";
import "./hive-ui.css";

export const flowerNames = {
  clover: "White clover",
  dandelion: "Dandelion",
  daisy: "Wild daisy",
  fireweed: "Fireweed",
  lavender: "Wild lavender",
  herb: "Herb",
  flax: "Flax",
};
export function flowerInfo(f: Flower) {
  return flowerNames[f.kind] + " · " + f.stage;
}

export function flowerPanel(f: Flower) {
  const young = ["seed", "sprout", "growing"].includes(f.stage);
  const detail = young
    ? "Watch for blooms. Bees can gather nectar when the flowers open."
    : f.stage === "flowering"
      ? "Bees collect nectar here and carry pollen to flowers of the same kind."
      : f.stage === "pollinated"
        ? "A visiting bee brought pollen. This plant can now set seed."
        : "Seeds can take root in nearby open ground.";
  return `<section>${art(young ? "flower-sprout" : f.kind)}<div><b>${f.stage}</b><br>${detail}</div></section>`;
}

export function atHive(w: World, p: Player) {
  return w.habitats.colonies[p.zone] && dist(p, hive) <= interactionReach;
}

export function hivePanel(w: World, p: Player) {
  const c = w.habitats.colonies[p.zone];
  if (!c) return "";
  const h = hiveInfo(c),
    level = skillProgress(p.skills.beekeeping).level;
  const attackers = c.bees.filter(
    (b) => b.mode === "defending" && b.target === p.id,
  );
  const swat = c.bees.findIndex(
    (b) => b.mode === "defending" && b.target === p.id && dist(p, b) <= 65,
  );
  const slots = Array.from({ length: h.capacity }, (_, i) => {
    if (i < h.ready)
      return `<button data-op="comb:1" aria-label="Harvest one capped honeycomb" data-tip="Harvest one capped honeycomb">${art("honeycomb")}Capped</button>`;
    if (i < h.ready + h.filling)
      return `<span data-tip="Bees turn nectar into honey before sealing the comb.">${art("comb-nectar")}Nectar · ${h.progress}%</span>`;
    return `<span>${art("comb-empty")}Empty</span>`;
  }).join("");
  const danger = attackers.length > 0;
  return `<div class="hive-view">
 <div class="hive-vitals">${art("beehive")}
 <div><strong>${h.size} · ${h.condition}</strong><br>${c.bees.length} / ${h.maxPopulation} bees · <span data-hive="foraging"></span> foraging<br><span data-hive="home"></span> home · ${h.blooms} blooms</div>
 <small>Beekeeping<br>Lv ${level}</small></div>
 <div class="hive-safety${danger || h.guards ? " guarded" : ""}">
 ${art("bee")}<div>${danger ? `<b>${attackers.length} attacking!</b> Run away! Stings poison you for 10s.` : h.guards ? `<b><span data-hive="guards"></span> nearby.</b> Taking honey risks a sting.` : "Returning foragers can chase you for up to 20s."}</div></div>
 ${danger ? `<div class="hive-flight"><button data-op="hiveRetreat">Run away</button><button data-op="swat:${swat}" ${swat < 0 || c.bees.length <= 2 ? "disabled" : ""} data-tip="${c.bees.length <= 2 ? "Last breeding pair protected." : "Kills one attacking bee within reach."}">Swat bee · lethal</button></div>` : ""}
 <div class="hive-stores"><b>${h.ready} / ${h.capacity} capped</b><span>Keep ${h.reserve} for food</span></div>
 <div class="hive-slots">${slots}</div>
 ${level >= 3 && h.ready < h.capacity ? '<div class="hive-advice">Next comb with nectar in flight · <span data-hive="forecast"></span>%</div>' : ""}
 <div class="hive-advice">${!h.ready ? "Wait for the bees to cap honey." : h.surplus ? "Tap a capped comb to take one." : "Taking more can starve the colony."}</div>
 <button class="hive-take" data-op="comb:0" ${!h.surplus ? "disabled" : ""}>${art("honeycomb")}Harvest surplus · ${h.surplus}</button>
 </div>`;
}

// Trips start and end more often than the inventory changes. Updating counts
// in place keeps a pointer press or keyboard focus on the same comb.
export function paintHive(modal: HTMLElement, w: World, p: Player) {
  const c = w.habitats.colonies[p.zone];
  if (!c) return;
  const h = hiveInfo(c);
  const forecast = modal.querySelector('[data-hive="forecast"]');
  if (forecast && forecast.textContent !== String(incomingHoney(c)))
    forecast.textContent = String(incomingHoney(c));
  for (const key of ["foraging", "home", "guards"] as const) {
    const span = modal.querySelector('[data-hive="' + key + '"]');
    if (span && span.textContent !== String(h[key]))
      span.textContent = String(h[key]);
  }
}
