import { craftFace, paintCraftRing } from "./craft-ring";
import { icon } from "./icons";
import { Pause, Play } from "lucide";
import {isTool} from "./equipment";
import { toolNames,toolHeads,isComponent } from "./axe-model";
import { activeTool } from "./armory";
import { axeCaption } from "./axe-craft-ui";
import { art } from "./icons";
import { craftSite, outputSite } from "./craft-site";
import { craftTicks, craftDuration } from "./tools";
import { stationTicks, stationRate } from "./station-xp";
import { cartTicks, wheelTicks } from "./cart";
import { rackTicks } from "./tanning";
import { generalCraft, industryRecipes, industryStatus } from "./industry";
import { workRate } from "./residents";
import { rates } from "./clock";
import { cuttingRate } from "./woodworking";
import { itemName } from "./pack-controls";
import { beep } from "./audio";
import type { Player, Site, World } from "./world";

const arrowMotion=`<svg viewBox="0 0 60 44" class="arrow-motion" aria-hidden="true">
  <g transform="rotate(-26 30 22)" stroke-linejoin="round">
    <path d="M6 22H48" stroke="#542b17" stroke-width="5"/>
    <path d="M6 21.5H48" stroke="#efb954" stroke-width="2.5"/>
    <path class="point" d="M43 22L42 16L57 22L42 28Z" fill="#988578" stroke="#482c24" stroke-width="1.6"/>
    <path class="vanes" d="M9 21L4 14H16L22 21ZM9 23L4 30H16L22 23Z" fill="#ffe9b3" stroke="#864422" stroke-width="1.4"/>
    <path class="ties" d="M39 19l1 6m1-6l1 6M20 19l1 6m1-6l1 6" stroke="#ab401f" stroke-width="1.7"/>
  </g></svg>`;
function motion(p: Player, b: Site | undefined, key: string) {
  if (key === "food" && !b) return ["fire", "campfire", "rawMeat"];
  if (key === "huntingKnife") return ["strike", "flint-knife", "pebble"];
  if (key === "plank") {
    const metal = p.wornGear.axe?.material;
    return b?.bronzeSaw
      ? ["saw", "logs", "craft-saw"]
      : [
          "strike",
          "logs",
          metal === "copper" || metal === "bronze"
            ? metal + "-axe"
            : "avatar-axe",
        ];
  }
  if (key === "sinewCord") return ["spin", "driedSinew", "craft-spindle"];
  if(key==="arrow")return ["fletch","branch","feather"];
  if(key==="arrowShaft")return ["saw","branch","flint-knife"];
  if(key==="arrowPoint")return ["strike","flake","pebble"];
  if(key==="fletching")return ["stitch","feather","flint-knife"];
  if (key === "flake") return ["strike", "flintStone", "pebble"];
  if(key==="pickHead"||key==="hammerHead")return ["strike","pebble","hammerstone"];
  if (key === "axeHead" || key==="spearPoint") return ["strike", "flake", "pebble"];
  if(isTool(key)&&p.craft?.cord)return ["spin",toolHeads[key],p.craft.cord];
  if (key === "fieldAxe" || (key === "axe" && p.craft?.cord)) return ["spin", "axeHead", p.craft?.cord ?? "plantCord"];
  if (key === "binding" || key === "basket" || key === "plantCord")
    return ["spin", key === "basket" ? "reed" : "fiber", "craft-spindle"];
  if (key === "driedSinew") return ["dry", "rack", "rawSinew"];
  if (key === "leather") return ["tan", "rack", "hide"];
  if (key.startsWith("wildwood"))
    return ["stitch", "hide", "craft-needle"];
  if (b?.kind === "furnace" || b?.kind === "kiln")
    return ["fire", "furnace-fire", "craft-bellows"];
  const hot = b?.kind === "forge" || industryRecipes[key]?.heat;
  return [
    "strike",
    hot ? "tongs" : key === "wheel" || key === "cart" ? "logs" : "pebble",
    hot && b?.kind !== "forge"
      ? key.startsWith("bronze")
        ? "bronze-hammer"
        : "copper-hammer"
      : "avatar-hammer",
  ];
}

// Keep moving values out of the menu HTML cache. Only job changes rebuild controls.
export function workMeter(
  p: Player,
  b: Site | undefined,
  key: string,
  mode: "craft" | "industry" | "cart" | "tan",
  label: string,
) {
  const [action, base, tool] = motion(p, b, key);
  return `<div class="work-meter" data-clock="${mode}" data-motion="${action}">
    <span class="work-mini" aria-hidden="true">${action==="fletch"?arrowMotion:art(base)+art(tool)+"<i></i>"}</span>
    <div><div class="work-readout"><strong>${label}</strong><span></span></div>
    <progress aria-label="${label} progress" max="100" value="0"></progress>
    <small></small>${mode === "craft" && (key === "basket" || isComponent(key) || key === "food" || key === "huntingKnife" || p.craft?.cord)
      ? `<button data-op="holdComponent:${key}" aria-label="Hold to continue · ${label}">${craftFace(base,p.craft?.paused?"Resume":"",true)}</button>`
      : mode === "craft" || mode === "cart"
      ? `<button data-op="pauseCraft" aria-label="${(mode === "cart" ? p.cart : p.craft)?.manualPause ? "Resume" : "Pause"}">${icon((mode === "cart" ? p.cart : p.craft)?.manualPause ? Play : Pause)}</button>`
      : ""}</div></div>`;
}
export function craftMeter(p: Player) {
  const job = p.craft;
  if (!job) return "";
  const b = craftSite(p, job.id, job.station);
  return workMeter(
    p,
    b,
    job.id,
    "craft",
    (job.cord && isTool(job.id) ? toolNames[job.id] : job.id === "arrow" ? "Arrows" : itemName(job.id)) +
      ((job.batches ?? 1) > 1 ? " ×" + job.batches : ""),
  );
}

export function orderPace(p: Player, key: string, delegate: boolean, site?: Site) {
  if (industryRecipes[key].passive) return 1;
  const worker =
    delegate &&
    p.residents.find((r) =>
      generalCraft(industryRecipes[key])
        ? r.job === "craft"
        : r.specialty === "flint",
    );
  if (key === "plank" && !site?.bronzeSaw) {
    if (!worker) return rates(p).work * plankPace(p, site);
    const splitter = { ...worker, job: "plank" as const };
    const axe = activeTool(splitter);
    return workRate(splitter) * (axe && "amount" in axe ? cuttingRate(axe.gear?.material, axe.tool) : 1);
  }
  return worker ? workRate(worker) : rates(p).work;
}
export const seconds = (ticks: number) => Math.ceil(ticks / 2) / 10 + "s";
export const plankPace = (p: Player, b?: Site) =>
  b?.bronzeSaw ? 1 : cuttingRate(p.wornGear.axe?.material, p.toolCondition.axe);
function updateMeter(
  el: HTMLElement,
  w: World,
  p: Player,
  b: Site | undefined,
  paused: boolean,
) {
  let total = craftTicks,
    elapsed = 0,
    pace = 1,
    reason = "",
    status = "Crafting";
  const mode = el.dataset.clock;
  if (mode === "industry") {
    if (!b && el.closest(".basket-recipe")) b = craftSite(p,"basket");
    const order = b?.industry?.queue[0];
    if (!order || !b) return;
    total = industryRecipes[order.key].ticks;
    elapsed = order.elapsed;
    status = industryStatus(p, b);
    if (
      ![
        "Working",
        "Making charcoal",
        "Smelting",
        "Assigned to Flint",
        "Assigned to crafting",
      ].includes(status)
    )
      reason = status;
    if (order.key === "fieldAxe" && !reason && !order.delegate) status = "Assembling";
    if (order.load && status.endsWith(" · Crafting")) reason="";
    pace = orderPace(p, order.key, order.delegate || !!order.load,b);
  } else if (mode === "cart") {
    total = p.cart.job === "wheel" ? wheelTicks : cartTicks;
    elapsed = total - p.cart.remaining;
    pace = rates(p).work;
    reason = p.cart.paused;
  } else if (mode === "tan") {
    const batch=el.closest<HTMLElement>("[data-curing]")?.dataset.curing==="1"?b?.secondBatch:b?.batch;
    if (!b || !batch) return;
    total = stationTicks(b, rackTicks(batch));
    elapsed = total - Math.max(0, batch.ready - w.t);
    status = batch.sinew ? "Drying" : "Tanning";
  } else {
    const job = p.craft;
    if (!job) return;
    b = outputSite(p, job.id);
    elapsed = job.elapsed;
    pace = rates(p).work * (job.id === "plank" ? plankPace(p, b) : 1);
    total = craftDuration(job);
    if (job.id === "axe") status = job.cord ? "Assembling" : axeCaption(elapsed);
    reason = job.paused;
  }
  const speed = mode === "tan" ? 1 : stationRate(b);
  const fraction = Math.max(0, Math.min(1, elapsed / total));
  if(el.dataset.motion==="fletch"){
    const phase=Math.min(2,Math.floor(fraction*3));
    status=["Fitting points","Adding feathers","Binding the batch"][phase];
    el.dataset.stage=String(phase);
    el.style.setProperty("--approach",String(Math.max(0,1-3*fraction)));
    el.style.setProperty("--plume",String(Math.min(1,Math.max(0,2-3*fraction))));
  }
  if (mode === "tan") el.style.setProperty("--cured", String(fraction));
  const stop = paused || !!reason;
  el.classList.toggle("halted", stop);
  const text = (selector: string, value: string) => {
    const node = el.querySelector(selector)!;
    if (node.textContent !== value) node.textContent = value;
  };
  const gauge = el.querySelector("progress")!;
  paintCraftRing(el,fraction);
  if (mode === "industry" && b?.industry?.queue[0]?.key === "basket") {
    for (const button of el.closest("dialog")?.querySelectorAll('[data-op="craftBasket"]') ?? [])
      paintCraftRing(button, fraction);
  }
  if (gauge.value !== fraction * 100) gauge.value = fraction * 100;
  text(
    ".work-readout span",
    Math.floor(fraction * 100) +
      "% · " +
      seconds(Math.max(0, total - elapsed) / (pace * speed)),
  );
  text("small", paused ? "Playtest paused" : reason || status);
  const details = [
    ...(speed > 1
      ? ["Station +" + Number(((speed - 1) * 100).toFixed(2)) + "%"]
      : []),
    ...(pace !== 1 ? ["Operator and tools ×" + Number(pace.toFixed(2))] : []),
  ].join(" · ");
  if (details) el.dataset.tip = details;
  else delete el.dataset.tip;
}

let lastSite = "",
  lastXP = 0,
  lastLevel = 0;
export function paintWork(
  modal: HTMLElement,
  w: World,
  p: Player,
  b: Site | undefined,
  paused: boolean,
) {
  for (const el of modal.querySelectorAll<HTMLElement>(".work-meter"))
    updateMeter(el, w, p, b, paused);
  const part = modal.querySelector<HTMLElement>(".part-progress");
  if (part && p.craft) {
    const gauge = part.querySelector("progress")!;
    gauge.value = p.craft.elapsed;
    paintCraftRing(part.parentElement!,gauge.position);
    const label = paused ? "Paused" : Math.floor(gauge.position * 100) + "%";
    const output = part.querySelector("output")!;
    if (output.value !== label) output.value = label;
    part.title = p.craft.paused;
  }
  const heat = modal.querySelector<HTMLElement>(".heat-box");
  if (heat && b?.industry) {
    const left = Math.ceil(b.industry.heat / 20);
    const label = left ? left + "s" : "Cold";
    const value = heat.querySelector("strong")!;
    if (value.textContent !== label) value.textContent = label;
    heat.querySelector("progress")!.value = left;
  }
  const head = modal.querySelector<HTMLElement>(".bench-head");
  if (!head || !b) {
    lastSite = "";
    return;
  }
  const id = p.id + ":" + b.kind + ":" + b.uid + ":" + b.x + ":" + b.y;
  const xp = b.workXP ?? 0,
    level = Number(head.dataset.workLevel);
  if (lastSite === id && xp > lastXP) {
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (level > lastLevel) beep(880);
    if (!reduced) {
      const fill = head.querySelector<HTMLElement>(".station-xp i")!;
      const from = Number(head.dataset.required);
      const start =
        level === lastLevel
          ? Math.max(
              0,
              parseFloat(fill.style.width) - (100 * (xp - lastXP)) / from,
            )
          : 0;
      fill.animate([{ width: start + "%" }, { width: fill.style.width }], {
        duration: 350,
        easing: "ease-out",
      });
      if (level > lastLevel)
        head.animate(
          [{ boxShadow: "inset 0 0 20px #ffdf5e" }, { boxShadow: "none" }],
          { duration: 1100 },
        );
      modal
        .querySelector(
          ".station-output [data-side=other][data-item],.rack-slot.finished",
        )
        ?.animate([{ filter: "brightness(1.6)" }, { filter: "none" }], {
          duration: 800,
        });
    }
    if (level > lastLevel) {
      const gain = document.createElement("span");
      gain.className = "station-gain";
      gain.textContent = "Level " + level;
      head.append(gain);
      setTimeout(() => gain.remove(), 1500);
    }
  }
  lastSite = id;
  lastXP = xp;
  lastLevel = level;
}
