import {toolError} from "./tools";
import {treeWork} from "./tree-work";
import { art } from "./icons";
import {
  currentPine,
  loosenTicks,
  gatherTicks,
  resinReason,
  resinDays,
} from "./pine-resin";
import { fieldSound } from "./audio";
import type { Player, World } from "./world";
import "./resin.css";

export function resinPanel(w: World, p: Player) {
  const spot = currentPine(w, p);
  if (!spot) return "";
  const loose = spot.elapsed >= loosenTicks;
  const blocked = resinReason(p, spot);
  const axeError = toolError(p, "axe");
  const index = p.activePine!;
  const tree = w.nodes[index];
  const remaining = 6 - tree.hits;
  const wear = Array.from({length:remaining},(_,i)=>treeWork(index, tree.zone,
    tree.hits+i+1,{gear:p.wornGear.axe,tool:p.toolCondition.axe}).wear).reduce((a,b)=>a+b,0);
  const stage = loose ? "collect" : "loosen";
  return `<div class="pine-card" data-stage="${stage}">
  <div class="pine-art" aria-hidden="true">
    <div class="pine-tree">${art("resin-pine")}</div>
    <div class="pine-detail">${art("resin-bark")}${art("resin-beads")}${art("avatar-axe")}</div>
    <div class="pine-leaf">${art("treeResin")}</div>
  </div>
  <p>Look for golden beads where the bark has split. Leave the pine standing and the resin will return in ${resinDays} days.</p>
  <div class="pine-steps">
    <div>${art("avatar-axe")}<span><b>Loosen the resin</b><small>${loose ? "✓ Loosened" : "Axe edge · 1 durability"}</small></span></div>
    <div>${art("treeResin")}<span><b>Gather on a leaf</b><small>1 raw tree resin</small></span></div>
  </div>
  <div class="pine-controls">
    <div><b>Step ${loose ? 2 : 1} of 2</b><output></output>
      <progress aria-label="Resin gathering progress" max="${loose ? gatherTicks : loosenTicks}"></progress>
    </div>
    <button class="primary" data-op="gatherResin:${stage}:${p.activePine}" ${blocked ? "disabled" : ""}>Hold to ${stage}</button>
  </div>
  <small class="pine-hint">${blocked || (loose ? "Gather the loosened resin before felling the pine." : "Release to pause. Return to this pine to continue.")}</small>
  <div class="pine-cut">
    <button data-op="chopPine:${index}" ${axeError?"disabled":""}>${art("avatar-axe")}Chop pine</button>
    <small>${axeError || `${remaining} swings · ${wear} axe wear. Gather resin first or lose it when the tree falls.`}</small>
  </div>
 </div>`;
}
let previous = "";
export function paintResin(root: HTMLElement, w: World, p: Player) {
  const pane = root.querySelector<HTMLElement>(".pine-card"),
    spot = currentPine(w, p);
  if (!pane || !spot) return;
  const bar = pane.querySelector("progress")!;
  const loose = spot.elapsed >= loosenTicks;
  bar.value = spot.elapsed - (loose ? loosenTicks : 0);
  const value = Math.floor(bar.position * 100) + "%";
  const output = pane.querySelector("output")!;
  if (output.value !== value) output.value = value;
  const phase = (bar.value % 20) / 20;
  const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
  pane.style.setProperty(
    "--stroke",
    String(reduced ? 0 : Math.sin(phase * Math.PI)),
  );
  pane.style.setProperty("--lift", String(reduced ? 0 : bar.position));
  pane.dataset.active = String(!!p.resinStep);
  const beat = p.activePine + "/" + Math.floor((spot.elapsed + 10) / 20);
  if (p.resinStep && spot.elapsed >= 10 && beat !== previous) {
    fieldSound(loose ? "hide" : "cord");
    previous = beat;
  }
}
