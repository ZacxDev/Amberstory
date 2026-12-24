import {
  toolHeads,isHead,recovered,
  assemblyTicks,
  axeTemplate,
  componentRecipes,
  isComponent,
  type Cord,
} from "./axe-model";
import { art } from "./icons";
import { available } from "./inventory";
import type { Player } from "./world";
import "./axe-motion.css";

const parts = axeTemplate.parts;
const piece = (key: string, sprite: string, ready: boolean) =>
  `<span class="axe-layer" data-piece="${key}" data-ready="${ready}">${art(sprite)}</span>`;

// Keep elapsed work out of the menu HTML. Only a new job, choice or supply
// change should replace these elements and the controls beside them.
export function axeMotion(p: Player, cord: Cord,tool:import("./equipment").Tool="axe") {
  const job = p.craft;
  const key = job && isComponent(job.id) ? job.id : undefined;
  const binding = job?.cord ?? cord;
  let work = "";
  if (key === "flake" || (key && isHead(key))) {
    work = `<span class="knapping">
      <span class="rough">${art(key === "flake" ? "flintStone" : key==="pickHead"||key==="hammerHead"?"pebble":"flake")}</span>
      <span class="hammerstone">${art("pebble")}</span>
      <span class="chip">${art("flake")}</span>
      <span class="result">${art(key)}</span></span>`;
  } else if (key) {
    const strand = art(key === "plantCord" ? "fiber" : "driedSinew");
    work = `<span class="twisting"><span class="strand">${strand}</span>
      <span class="strand">${strand}</span><span class="result">${art(key)}</span></span>`;
  }
  return `<span class="axe-motion" aria-hidden="true" data-process="${key ?? (job?.cord ? "assemble" : "preview")}">
    ${piece("handle", parts.wood.layer, !!(recovered(p,tool)?.handle || available(p, "wood")))}
    ${piece("head", parts[toolHeads[tool]].layer, !!(recovered(p,tool)?.head || available(p,toolHeads[tool])))}
    ${piece("cord", parts[binding].layer, !!available(p, binding))}
    ${work}</span>`;
}

const ease = (x: number) => {
  const t = Math.max(0, Math.min(1, x));
  return t * t * (3 - 2 * t);
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let introduced = false;
let intro = 0;
let finishing = 0;
let assembling: { cord: Cord; count: number } | undefined;
const axeCount = (p: Player, cord: Cord) =>
  p.bag.filter((item) => item?.tool?.parts?.cord.id === cord).length;
let prior: HTMLElement | undefined;
let phase = -1;
let frameRequest = 0;

// Follow the actual work clock. No independent timer can finish a craft
// during movement, an explicit pause or a paused playtest.
export function updateAxeMotion(modal: HTMLDialogElement, p: Player) {
  const stage = modal.open
    ? modal.querySelector<HTMLElement>(".axe-motion")
    : null;
  if (!stage) {
    prior = undefined;
    assembling = undefined;
    intro = finishing = 0;
    return;
  }
  const now = performance.now();
  const job = p.craft;
  if (!introduced && !p.crafted.axe) {
    introduced = true;
    if (!job && !reduced.matches) intro = now;
  }
  if (job) intro = finishing = 0;
  const wrap = stage.querySelector<HTMLImageElement>(
    '[data-piece="cord"] img',
  )!;
  if (stage !== prior) finishing = 0;
  if (assembling && !job && axeCount(p, assembling.cord) > assembling.count) {
    finishing = now;
    // The supply picker may have defaulted to another cord after spending.
    wrap.dataset.preview = wrap.src;
    wrap.src = "/art/" + parts[assembling.cord].layer + ".webp";
  }
  if (!job?.cord) assembling = undefined;
  else if (assembling?.cord !== job.cord)
    assembling = { cord: job.cord, count: axeCount(p, job.cord) };
  if (now - finishing > 1300) finishing = 0;
  if (!finishing && wrap.dataset.preview) {
    wrap.src = wrap.dataset.preview;
    delete wrap.dataset.preview;
  }
  const progress =
    job && isComponent(job.id)
      ? job.elapsed / componentRecipes[job.id].ticks
      : job?.cord
        ? job.elapsed / assemblyTicks
        : 0;
  const pose = finishing
    ? 1 - ease((now - finishing - 840) / 460)
    : intro
      ? 1 - ease((now - intro - 260) / 690)
      : 0;
  // Intro and completion are cosmetic transitions even if the playtest
  // clock is stopped. Real work always uses job.elapsed above.
  if (pose && !frameRequest) {
    frameRequest = requestAnimationFrame(() => {
      frameRequest = 0;
      if (stage === prior && stage.isConnected) updateAxeMotion(modal, p);
    });
  }
  const frame = reduced.matches ? -2 : pose || progress;
  if (
    stage === prior &&
    phase === frame &&
    stage.classList.contains("assembled") === pose > 0
  )
    return;
  prior = stage;
  phase = frame;
  stage.classList.toggle("assembled", pose > 0);
  if (reduced.matches) return;
  const set = (name: string, value: number) =>
    stage.style.setProperty("--axe-" + name, String(value));
  if (job && isComponent(job.id)) {
    set("work", progress);
    set("reveal", ease((progress - 0.68) / 0.22));
    if (job.id === "flake" || isHead(job.id)) {
      const strike =
        Math.min(1, progress / 0.75) * (job.id === "flake" ? 2 : 3);
      const beat = strike % 1;
      set("strike", ease(beat / 0.42) - ease((beat - 0.42) / 0.58));
      set("chip", Math.max(0, (beat - 0.42) / 0.58));
    } else {
      set(
        "twist",
        Math.cos(progress * Math.PI * 5) * (1 - ease(progress / 0.85)),
      );
      set("front", Math.sin(progress * Math.PI * 5) > 0 ? 1 : 0);
    }
  } else {
    set("join", job?.cord ? ease(progress / 0.46) : pose);
    set("lash", job?.cord ? ease((progress - 0.36) / 0.41) : pose);
    set(
      "wrap",
      job?.cord ? Math.sin(Math.PI * ease((progress - 0.42) / 0.43)) : 0,
    );
  }
}
