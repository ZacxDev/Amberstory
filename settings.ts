import { bindDownloads, downloadPanel } from "./offline";

import {
  BookOpen,
  Users,
  Monitor,
  HardDrive,
  ChartLine,
  Trees,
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

import { icon } from "./icons";
import { audioLabel, setVolume, volume } from "./audio";
import { local, logging } from "./telemetry";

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
let restorePending = installed && localStorage.getItem(fullscreenKey) !== "off";
export function restoreFullscreen(event?: Event) {
  if (
    !restorePending ||
    !document.fullscreenEnabled ||
    document.fullscreenElement ||
    !navigator.userActivation?.isActive ||
    document.hidden ||
    (event?.target instanceof Element &&
      event.target.closest('[data-op="fullscreen"]'))
  )
    return;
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
  modal.addEventListener("click", (event) => {
    const button = (event.target as Element).closest<HTMLElement>(
      "[data-settings-tab]",
    );
    if (!button) return;
    event.stopPropagation();
    selectSettings(modal, button.dataset.settingsTab!);
    modal.scrollTop = 0;
  });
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

// Only change visibility. Keep sliders, theme controls and download status mounted.
export function selectSettings(modal: HTMLElement, section: string) {
  modal.querySelectorAll<HTMLElement>("[data-settings-page]").forEach((el) => {
    el.hidden = el.dataset.settingsPage !== section;
  });
  modal.querySelectorAll<HTMLElement>("[data-settings-tab]").forEach((el) => {
    el.setAttribute("aria-pressed", String(el.dataset.settingsTab === section));
  });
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
     ${mode === "campaign" ? `<button data-op="saveResume">${icon(Save)} Save and resume</button>` : ""}`
      : "Multiplayer stays live."
  }
  </div>
  <div data-settings-status role="status"></div>
  <nav class="settings-nav" role="tablist" aria-label="Settings sections">
    <button data-settings-tab="game" aria-pressed="true">${icon(Gamepad2)} Game</button>
    <button data-settings-tab="preferences" aria-pressed="false">${icon(Monitor)} Sound &amp; display</button>
    <button data-settings-tab="device" aria-pressed="false">${icon(HardDrive)} Device</button>
  </nav>
  <section data-settings-page="game">
    <div class="settings-links">
      ${btn("controls", "Controls", icon(Gamepad2) + " Controls")}
      ${btn("creator", "Customize character", icon(Shirt) + " Customize")}
    </div>
    ${mode === "playtest" ? "" : `<div class="settings-links session-link">${btn("online", "Multiplayer", icon(Users) + " Multiplayer <small>" + (solo ? "Host or join" : "Manage room") + "</small>")}</div>`}
    <h3>Field guide</h3>
    <div class="settings-links">
      <a href="/atlas" target="_blank" rel="noopener">${icon(ScrollText)} Atlas${guideKey ? " · " + guideKey : ""}</a>
      ${btn("questlog", "Quest journal", icon(BookOpen) + " Quest journal")}
      <a href="/atlas#/simulations/sim:timeline${mode === "playtest" ? "?run=local" : ""}" target="_blank" rel="noopener">${icon(ChartLine)} Simulations</a>
      <a href="/atlas#/simulations/sim:rivals${mode === "playtest" ? "?run=local" : ""}" target="_blank" rel="noopener">${icon(Trees)} Rival settlements</a>
    </div>
  </section>
  <section data-settings-page="preferences" hidden>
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
      ${document.fullscreenEnabled && (document.fullscreenElement || !matchMedia("(display-mode: fullscreen)").matches) ? btn("fullscreen", document.fullscreenElement ? "Exit fullscreen" : "Fullscreen", icon(document.fullscreenElement ? Minimize : Maximize)) : ""}
    </div>
  </div>
  </section>
  <section data-settings-page="device" hidden>
  ${downloadPanel()}
  ${
    mode !== "room" || local
      ? `<div class="settings-tools">
   ${mode !== "room" ? btn("playtest", "Playtest (F8)") : ""}
   ${local ? btn("logging", logging() ? "Pause diagnostics" : "Enable diagnostics") + (logging() ? btn("marker", "Mark issue") : "") : ""}
  </div>`
      : ""
  }
  ${local ? `<small>Local diagnostics record gameplay events and solo equipment on this computer. Mark an issue to find this moment later.</small>` : ""}
  </section>
  <small class="settings-pad">LB / RB · Sections　 A · Select　 B · Back</small>
  </div>`;
}
