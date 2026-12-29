import { bindDownloads, downloadPanel } from "./offline";
import { launchStats } from "./launch";
import {
  BookOpen,
  Gamepad2,
  Shirt,
  Maximize,
  Minimize,
  Pause,
  Play,
  Save,
  ScrollText,
  Volume2,
  VolumeX,
} from "lucide";
import { keyHint, type Action } from "./controls";
import { icon } from "./icons";
import { audioLabel, setVolume, volume } from "./audio";
import { local, logging } from "./telemetry";
import { cartGuide } from "./treasure-ui";
import "./settings.css";

type Button = (
  op: string,
  label: string,
  body?: string,
  reason?: string,
) => string;

const zoomKey = "maple.zoom";
export function loadZoom() {
  const n = Number(localStorage.getItem(zoomKey));
  return n >= 0.5 && n <= 1.55 ? n : 1;
}
export function saveZoom(n: number) {
  const level = Math.min(1.55, Math.max(0.5, n));
  localStorage.setItem(zoomKey, String(level));
  return level;
}

function audioRow(channel: "music" | "effects", label: string) {
  const title = audioLabel(channel);
  const level = volume(channel);
  return `<div class="sound-row">
    <button data-op="${channel}" aria-label="${title}" title="${title}">${icon(title.startsWith("Mute") ? Volume2 : VolumeX)}</button>
    <label>${label}<input type="range" data-volume="${channel}" aria-label="${label} volume" min="0" max="100" value="${level}"></label>
    <output>${level}%</output>
  </div>`;
}

// An installed tablet game can remember fullscreen, but only request it
// during a browser-recognized user gesture. Never trap an explicit exit.
const fullscreenKey = "amberstory.standalone.fullscreen";
const installed = matchMedia("(display-mode: standalone)").matches;
let restorePending = installed && localStorage.getItem(fullscreenKey) === "on";
export function restoreFullscreen(event?: Event) {
  if (!restorePending || !document.fullscreenEnabled || document.fullscreenElement ||
      !navigator.userActivation?.isActive || document.hidden ||
      (event?.target instanceof Element && event.target.closest('[data-op="fullscreen"]'))) return;
  restorePending = false;
  void document.documentElement.requestFullscreen().catch(() => {
    // Gamepad activation can be weaker than a tap on mobile browsers.
    if (!event) restorePending = true;
  });
}
export function bindSettings(modal: HTMLDialogElement, refresh: () => void) {
  if (restorePending) {
    window.addEventListener("pointerup", restoreFullscreen, true);
    window.addEventListener("keydown", restoreFullscreen, true);
  }
  bindDownloads(modal);
  modal.addEventListener("input", (e) => {
    const slider = e.target;
    if (!(slider instanceof HTMLInputElement)) return;
    const channel = slider.dataset.volume;
    if (channel !== "music" && channel !== "effects") return;
    setVolume(channel, slider.valueAsNumber);
    slider.closest(".sound-row")!.querySelector("output")!.textContent =
      slider.value + "%";
  });
  document.addEventListener("fullscreenchange", () => {
    if (modal.dataset.panel === "settings") refresh();
  });
}
export async function fullscreen(modal: HTMLDialogElement) {
  try {
    restorePending = false;
    const enter = !document.fullscreenElement;
    if (enter) await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
    if (installed) localStorage.setItem(fullscreenKey, enter ? "on" : "off");
  } catch {
    const message = modal.querySelector("[data-settings-status]");
    if (message)
      message.textContent = "Fullscreen is unavailable in this browser.";
  }
}

// Use a separate dialog so returning to a backgrounded tab preserves the
// panel, scroll position, placement preview and unsubmitted form beneath it.
export function returnPrompt(resume: () => void) {
  const box = document.createElement("dialog");
  box.id = "return-to-game";
  box.setAttribute("aria-label", "Campaign paused");
  box.innerHTML = `<h2>${icon(Pause)} Campaign paused</h2><p>Time stopped while this tab was hidden.</p><button class="primary" autofocus>${icon(Play)} Resume</button>`;
  const close = () => {
    if (document.hidden) return;
    box.close();
    box.remove();
    resume();
  };
  box.oncancel = (e) => {
    e.preventDefault();
    close();
  };
  box.querySelector("button")!.onclick = (event) => {
    event.stopPropagation();
    close();
  };
  return {
    close,
    open() {
      if (box.open) return;
      document.body.append(box);
      box.showModal();
    },
  };
}

export function settingsPanel(
  btn: Button,
  mode: "campaign" | "room" | "playtest",
  zoom: number,
  guideKey: string,
) {
  const solo = mode !== "room";
  const percentage = Math.round(zoom * 100);
  return `<div class="game-settings">
  <div class="settings-state">${
    solo
      ? `<strong>${icon(Pause)} Paused</strong>
     <button class="primary" data-op="closeSettings">${icon(Play)} Resume</button>
     ${mode==="campaign"?`<button data-op="saveResume">${icon(Save)} Save and resume</button>`:""}`
      : "Multiplayer stays live."
  }
  </div>
  <div data-settings-status role="status"></div>
  <div class="settings-links">
    ${btn("controls", "Controls", icon(Gamepad2) + " Controls")}
    ${btn("creator", "Customize character", icon(Shirt) + " Customize")}
    ${btn("questlog", "Quest journal", icon(BookOpen) + " Quest journal")}
    <a href="/atlas" target="_blank" rel="noopener">${icon(ScrollText)} Atlas${guideKey?" · "+guideKey:""}</a>
    <a href="/atlas#/simulations/sim:timeline${mode==="playtest"?"?run=local":""}" target="_blank" rel="noopener">Simulations</a>
    <a href="/atlas#/simulations/sim:rivals${mode==="playtest"?"?run=local":""}" target="_blank" rel="noopener">Rival settlements</a>
  </div>
  <div class="settings-box">
    <h3>Sound</h3>
    ${audioRow("music", "Music")}
    ${audioRow("effects", "Effects")}
  </div>
  <div class="settings-box">
    <h3>Display</h3>
    <div class="theme-controls">
      <label>Theme
        <select id="theme">
          <option value="auto">Automatic</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
          <option value="system">System</option>
        </select>
      </label>
      <div id="theme-schedule">
        <label>Light starts<input id="theme-light" type="time" required></label>
        <label>Dark starts<input id="theme-dark" type="time" required></label>
        <small>Uses this device’s local time.</small>
      </div>
      <small id="theme-error" role="alert"></small>
      <small id="theme-save" hidden>Storage unavailable. Applies to this tab only.</small>
      <div class="theme-summary"><span aria-live="polite">Now · <strong id="theme-mode"></strong></span>
        <label><input type="checkbox" id="theme-motion">Smooth transitions</label>
      </div>
    </div>
    <div class="camera-row">Zoom
      ${btn("adjustZoom:out", "Zoom out", "−", percentage <= 50 ? "Minimum zoom" : "")}
      ${btn("adjustZoom:reset", "Reset zoom", percentage + "%")}
      ${btn("adjustZoom:in", "Zoom in", "+", percentage >= 155 ? "Maximum zoom" : "")}
      ${document.fullscreenEnabled ? btn("fullscreen", document.fullscreenElement ? "Exit fullscreen" : "Fullscreen", icon(document.fullscreenElement ? Minimize : Maximize)) : ""}
    </div>
  </div>
  ${downloadPanel()}
  <div class="settings-help">${launchStats()}</div>
  <details class="settings-help"><summary>How to play</summary>${topics(btn)}</details>
  ${
    mode !== "room" || local
      ? `<div class="settings-tools">
   ${mode !== "room" ? btn("playtest", "Playtest (F8)") : ""}
   ${local ? btn("logging", logging() ? "Pause diagnostics" : "Enable diagnostics") + (logging() ? btn("marker", "Mark issue") : "") : ""}
  </div>`
      : ""
  }
  ${local ? `<small>Local diagnostics record gameplay events and solo equipment on this computer. Mark an issue to find this moment later.</small>` : ""}
  </div>`;
}
function topics(btn: Button) {
  const key = (action: Action, fallback: string) =>
    keyHint(action, "keyboard") || fallback;
  return (
    '<div class="guide-topics">' +
    "<details><summary>From stone to bronze</summary><p>Gather a flint nodule, a branch and two handfuls of fiber. In Character → Craft, open Flint axe. Select the head to knap a flake and shape an axe head. Use the arrow beside Binding to compare materials. Select Plant cord and hold to twist. Assemble them with the branch. Make a separate head and cord for every tool. Inspect the amber beads on a standing pine, then hold to loosen the resin and gather it on a leaf. Each spear needs one resin as glue in addition to its binding. Shape stone for a pickaxe or hammer and a flint flake for a spear. Each part wears separately. Inspect the axe to replace worn parts or take it apart. Disassembly consumes the cord.</p><p>Harvest a hunted boar and dry its raw sinew on the rack to make stronger cord.</p><p>After Reed’s patrol, use the Trestle Bench to twist bindings and split 4 wood into 2 planks with an equipped axe. Collect them from the tray. Metal axes halve the time. After your first bronze pour, install a bronze saw with a hammer, 2 bronze and 1 wood to double yield at that bench. Build a Hafting Bench or Leatherworker’s Frame and make your first piece. Pick a working tool or weapon under Melee in Character. Harvesting still uses its usual tool. Take a pickaxe to Willowfen. Look for copper in the west and tin farther east.</p><p>Queue ore with + at the Smelting Furnace. Choose wood or charcoal, then Light or Auto. Cold work keeps its progress. Upgrade a workshop with copper and fuel its hearth to shape metal equipment. Upgrade the furnace to cast ten bronze ingots from nine copper and one tin. Three bronze raise it again to a Bloomery, which smelts ironstone and charcoal into iron blooms. Hammer blooms into bars at Ember’s forge.</p><p>Flint can tend several stations. Invite him with a spare bed and six food, then assign him in Town. Select Flint in the order controls to use town materials and deliver to storage. The operator beside each queued batch can be changed. Hold wood in reserve to protect building supplies.</p>" +
    "</details><details><summary>Exploration & equipment</summary><p>Once Fern has a job, head to the Maplewilds (Lv 2–3), then Whisperwood (Lv 7–9). Monster drops belong to each explorer. Major chests are shared and keep what you leave inside. Tap or drag to move items. Break supply caches to scatter your personal loot. Click a drop or press " +
    key("pickup", "Pick up") +
    " nearby to collect it. Gold goes to your purse, gems to your collection and patterns to your recipe book. Supply caches refill after one day.</p><p>Abandoned tents may contain supplies or a monster, or be empty. Use the flap to retreat. From outside, use the axe button three times or hold it to recover wood and leather. This permanently destroys the tent, spilling anything left inside and releasing any surviving monster. You keep your equipment on death.</p><p>Press " +
    key("inventory", "Character") +
    " and select gear to compare stats, check requirements and equip it. Visit a workbench to make parts, repair gear and salvage unwanted items. Learn new ways to replace a modifier by salvaging gear and completing Ember’s blade. At Ember’s forge, craft rare equipment from patterns and upgrade its main stat. Bring socketed gear to a jeweler to insert gems. Wear matching pieces to discover permanent entries for their bonuses in Skills.</p>" +
    "</details><details><summary>Hauling treasure</summary><p>After the storehouse, build a wagon workshop and make two wheels. " +
    cartGuide +
    " If you fall, check the map for your parked cart.</p>" +
    btn("map", "Open map") +
    "</details><details><summary>Hunting and ranged combat</summary><p>In Character, select a stick, pebble or spear under Ranged. Switch modes with the weapon button, " +
    key("toggleWeapon", "Switch weapon") +
    ", or " +
    keyHint("toggleWeapon", "gamepad") +
    ". Click wildlife to hunt. Get close before it flees. Collect thrown items with Pick up. Successful throws train Throwing. Hold each portion to harvest it. Bucks have antlers and birds yield feathers.</p><p>Rescue Moss in the Maplewilds to learn archery. Equip the bow in Ranged and carry arrows. Click a distant monster for one shot or hold to keep firing. In automatic mode, close attacks use melee. At the Trestle Bench, make and collect shafts, flint points and fletching. Assemble them with fiber and pine resin. Moss gives one feather. Pluck more from hunted birds. Transfer them between Pack and town storage to supply archers.</p>" +
    "</details><details><summary>Companions</summary><p>Open a resident’s Companion tab outdoors in your town. Add tasks in order, then join up. Carry food and issue tools or weapons before leaving. Regroup keeps everyone close until Resume. Hold keeps companions where they are. Return home sends them back to unload and resume work. Leadership earns another slot at levels 3 and 8.</p></details><details><summary>Escort and defense</summary><p>New neighbors walk home even when you leave. Use their health card to follow them. Bring 1 food to revive a fallen recruit. Nearby spearmen and archers help you fight in town unless a raid needs them. Once beds and residents are in place, wild animals stop returning. Hunt in the Maplewilds if you need hides.</p></details><details><summary>Town supplies</summary><p>Open Town to assign jobs, review suggestions, order equipment and rally defenders. Residents eat from storage. Carry food when leaving town. At 25 hunger you eat automatically. Empty stomachs slow work and cost health.</p>" +
    btn("town", "Open Town") +
    '</details><details class="pad-help"><summary>Controller basics</summary><p>Move with the left stick. Aim with the right stick or cycle nearby targets with LB and RB. Press A or X on the outline to interact. Hold to keep working. LT locks a combat target and RT attacks. Hold LT and tap Y to change weapon mode.</p><p>Use the D-pad or stick to move between actions. A or X selects, B goes back, and LB or RB switches tabs. Use left and right to adjust quantities or sliders. Start opens Settings.</p></details>' +
    '<details class="pointer-help"><summary>Basic controls</summary>' +
    "<p>Click Make to queue one batch or open its arrow for a quantity. Hold to weave a basket. Release to pause. Residents assigned Crafting gather nearby supplies and take over unattended orders. The pause icon stops the entire queue. Hover or tap an equipment recipe picture to compare it. Collect finished items at their workstation. Visit a resident’s Inventory to trade nearby. Drag between the two inventories, or Shift-click to move a stack.</p><p>Click a target to approach and interact once. Hold to keep working or attacking that target. Release to stop. Hold and drag on empty ground to steer. " +
    key("roll", "Roll") +
    " rolls in your movement direction and " +
    key("jump", "Jump") +
    " jumps. Move with WASD or arrows. Click a plan to deliver supplies, then hold the site or hammer icon to build. Pick up fallen branches, pebbles and grass by hand. Press " +
    key("inventory", "Character") +
    " and open Craft. Hold to make each tool component and assemble the finished tool. Keep holding through a batch or release to save progress. Other recipes continue while idle. Select Pause to stop until you choose Resume. Drag each crafted tool into its own slot. Open worn items in Character to inspect and replace damaged parts. Reinforce them at the Trestle Bench. Drag or Shift-click gear into the matching work slot. Take it back when finished. Open a station and select its tier icon to see costs, deliver and build. Hold a resource or its marker to gather it, or hold " +
    key("use", "Interact") +
    " nearby. Move or press Esc to stop. Click a drop or press " +
    key("pickup", "Pick up") +
    " nearby to collect it. Press " +
    key("inventory", "Character") +
    " for Character, or " +
    key("skills", "Skills") +
    " for Skills. Visit a tent pouch, crate, cottage chest or shelf to move supplies. Town lists every location. Hover over the level bar for XP details. Herbs take 1 hit, mushrooms 2, trees 6, stone 10 and ironstone 12. Harvests recover on the calendar, even while you are nearby. Click a boar for one attack or hold it to fight. Hold " +
    key("use", "Interact") +
    " nearby to counter its charge. Boars ignore you until hit. Open the carcass with " +
    key("pickup", "Pick up") +
    " and hold to collect hides. After furnishing a farm, use Town to tame and breed boars. Hover over a signpost or walk near it to see the destination. Click or tap the sign to travel. Esc cancels building or closes a menu.</p><p>Solo saves automatically on this device. Click a signpost or use " +
    key("use", "Interact") +
    " at an exit to travel. Only Settings and its submenus pause a solo campaign. In multiplayer the world stays live.</p>" +
    "</details></div>"
  );
}
