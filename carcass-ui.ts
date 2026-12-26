import { materialArt } from "./inventory";
import { art } from "./icons";
import {
  nearbyCarcass,
  processingReason,
  processingRate,
  profileFor,
  gameBodies,
  portionChance,
  portionYield,
  speciesNames,
  type Species,
} from "./carcass";
import { hasHuntingKnife } from "./camp-cooking";
import { fieldSound } from "./audio";
import type { Player, World } from "./world";
import "./carcass.css";

export const carcassArt = (species: Species) =>
  species === "boar" ? "boar-carcass" : species + "-rest";
const materials = {
  hide: ["Hide", "Skin", "hide"],
  fur: ["Fur", "Skin", "hide"],
  wool: ["Wool", "Gather", "hide"],
  rawSinew: ["Raw sinew", "Gather", "cord"],
  rawMeat: ["Raw meat", "Cut", "cut"],
  bone: ["Bone", "Gather", "cut"],
  antler: ["Antler", "Remove", "cord"],
  flightFeather: ["Feathers", "Pluck", "hide"],
} as const;

export function carcassPanel(w: World, p: Player) {
  const drop = nearbyCarcass(w, p);
  if (!drop) return "";
  const arrows=w.throws.filter(d=>d.kind==="arrow"&&d.carcassId===drop.id&&d.owner===p.id&&w.t>=d.at+6).length;
  const knife = hasHuntingKnife(p);
  const rate = processingRate(p);
  const { wear, xp } = profileFor(drop.species);
  const size = gameBodies[drop.species][0];
  const rows = drop.portions
    .map((part) => {
      const [name, verb] = materials[part.key];
      const lock = processingReason(w, p, drop, part);
      const seconds =
        Math.ceil((part.ticks * 1000) / Math.round(rate * 1000)) / 20;
      const chance = portionChance(p, part);
      const amount = part.done ? portionYield(w, p, drop, part) : part.amount;
      const extra = amount > part.amount ? " · +1 bonus" : "";
      const odds = chance
        ? " · " + Number((chance * 100).toFixed(1)) + "% for +1"
        : "";
      const label = part.done
        ? "Collected"
        : lock
          ? "Pack full"
          : "Hold to " + verb.toLowerCase();
      return `<div class="harvest-part" data-portion="${part.key}" data-done="${part.done}">
      ${art(part.key === "fur" || part.key === "wool" ? part.key : materialArt[part.key])}
      <div><b>${name} ×${amount}</b>
        <small><span>${part.done ? "✓ Collected" + extra : lock || seconds + "s" + odds}</span> <output></output></small>
        <progress aria-label="${name} progress" max="${part.ticks}"></progress>
      </div>
      <button data-op="processCarcass:${part.key}:${drop.id}" aria-label="${name} · ${label}" ${lock ? 'disabled data-tip="' + lock + '"' : ""}>${part.done ? "✓ Done" : label}</button>
    </div>`;
    })
    .join("");
  return `<div class="harvest-panel" data-drop="${drop.id}">
    <div class="harvest-stage">
      <div class="harvest-name">${speciesNames[drop.species]}</div>
      <div class="harvest-count">${drop.portions.filter((s) => s.done).length} / ${drop.portions.length} collected</div>
      <div class="harvest-animal" style="--body-scale:${0.48 + gameBodies[drop.species][1] / 135}">${art(carcassArt(drop.species))}</div>
      <div class="harvest-board">${drop.portions.map((part) => `<span data-piece="${part.key}" data-done="${part.done}">${art(part.key === "fur" || part.key === "wool" ? part.key : materialArt[part.key])}</span>`).join("")}</div>
      <div class="harvest-action">${art(knife ? "flint-knife" : "flake")}<i></i></div>
    </div>
    <div class="harvest-kit">${knife ? art("flint-knife") + "<b>Hunting knife</b> · " + p.huntingKnife + "/20 · −" + wear + " per part" : "By hand"} · ${Number(rate.toFixed(3))}× speed</div>
    ${arrows?`<button data-op="recoverArrows::${drop.id}">${art("kit-arrows")} Recover ${arrows} ${arrows===1?"arrow":"arrows"}</button>`:""}
    ${rows}
    <div class="harvest-hint">${size[0].toUpperCase() + size.slice(1)} game · +${xp} Processing XP per part · Release to pause</div>
  </div>`;
}

// The clock is authoritative even after release, slow frames or a room update.
let lastStroke = "";
let stopStroke: (() => void) | undefined;
export function stopDressingSound() {
  stopStroke?.();
  stopStroke = undefined;
}
const sample = {
  hide: "pelt",
  fur: "tuft",
  wool: "tuft",
  rawSinew: "pluck",
  rawMeat: "slice",
  bone: "bone",
  antler: "antler",
  flightFeather: "feather",
} as const;
export function paintCarcass(root: HTMLElement, w: World, p: Player) {
  const drop = nearbyCarcass(w, p);
  const panel = root.querySelector<HTMLElement>(".harvest-panel");
  if (!drop?.processing || !panel) stopDressingSound();
  if (!drop || !panel) return;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  panel.dataset.active = drop.processing ?? "";
  for (const part of drop.portions) {
    const row = panel.querySelector<HTMLElement>(
      '[data-portion="' + part.key + '"]',
    )!;
    const active = drop.processing === part.key;
    row.dataset.active = String(active);
    const progress = part.elapsed / part.ticks;
    row.querySelector("progress")!.value = part.elapsed;
    const out = row.querySelector("output")!;
    const value =
      part.done || !part.elapsed
        ? ""
        : (active ? "" : "Paused · ") + Math.floor(progress * 100) + "%";
    if (out.value !== value) out.value = value;
    const piece = panel.querySelector<HTMLElement>(
      '[data-piece="' + part.key + '"]',
    )!;
    piece.dataset.active = String(active);
    if (!active) continue;
    const motion = materials[part.key][2];
    const beat = part.elapsed / 20;
    const phase = beat % 1;
    const pull = Math.sin(phase * Math.PI);
    const strike = Math.pow(pull, 4);
    panel.dataset.motion = motion;
    panel.style.setProperty("--work", String(progress));
    panel.style.setProperty("--pull", String(reduced ? 0 : pull));
    panel.style.setProperty("--contact", String(reduced ? 0 : strike));
    const stroke = drop.id + "/" + part.key + "/" + Math.floor(beat + 0.5);
    if (beat >= 0.5 && lastStroke !== stroke) {
      stopDressingSound();
      stopStroke = fieldSound(
        sample[part.key],
        hasHuntingKnife(p),
        Math.floor(beat + 0.5),
      );
      lastStroke = stroke;
    }
  }
}
