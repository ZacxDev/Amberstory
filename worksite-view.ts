import "./worksite.css";
import { art } from "./icons";
import { symbolFor } from "./material-ui";
import { toolError } from "./tools";
import type { Project } from "./construction";
import {
  box,
  placeDetails,
  placeSite,
  siteStatus,
  type Rect,
} from "./worksite";
import type { Player, Point } from "./world";

export type SiteMarker = {
  project: Project;
  at: Point;
  height: number;
  tracked: boolean;
};

const obstacles = [
  "header .profile",
  "header .stock",
  "header button",
  "#experience",
  "aside",
  "#toast:not(:empty)",
  "#playtest-bar",
  "#escort-hud",
  "#world-clock",
  "#tools",
  "#moves",
  "footer",
  "#places .building-marker:not([hidden])",
  "#places .quest-target:not([hidden])",
].join(",");

const center = (el: HTMLElement, at: Point) => {
  el.style.transform = `translate(${Math.round(at.x)}px, ${Math.round(at.y)}px) translate(-50%, -50%)`;
};

export function worksiteView(
  labels: HTMLElement,
  press: (e: PointerEvent, at: Point, key: string) => void,
  activate: (at: Point, key: string) => void,
) {
  const buttons = new Map<number, HTMLButtonElement>();
  const tip = document.createElement("div");
  tip.id = "worksite-tip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  document.body.append(tip);
  let pinned = "",
    until = 0;
  let focused = "";
  let tipWidth = 0,
    tipHeight = 0;
  window.addEventListener("resize", () => {
    nextBounds = tipWidth = 0;
  });
  let over = "";
  let cursor: Point | undefined;
  let dismissed = "";
  let nextBounds = 0;
  let hud: Rect[] = [];
  const touch = matchMedia("(any-pointer: coarse)");

  function hover(key = "", e?: PointerEvent) {
    if (key !== over) dismissed = "";
    over = key;
    cursor = e ? { x: e.clientX, y: e.clientY } : undefined;
  }
  function pin(key: string) {
    pinned = key;
    until = performance.now() + 2300;
    dismissed = "";
  }
  document.addEventListener(
    "pointerdown",
    () => {
      focused = pinned = "";
      hover();
    },
    true,
  );
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      pinned = "";
      dismissed = tip.dataset.site || "";
      tip.hidden = true;
    }
  });

  function render(sites: SiteMarker[], p: Player, hero: Rect) {
    if (!sites.length && !buttons.size) return;
    const live = new Set(sites.map((site) => site.project.uid));
    for (const [uid, button] of buttons) {
      if (!live.has(uid)) {
        if (button.dataset.site === focused) focused = "";
        if (button.dataset.site === over) hover();
        if (button.dataset.site === pinned) pinned = "";
        button.remove();
        buttons.delete(uid);
      }
    }
    if (!sites.length) {
      tip.hidden = true;
      focused = pinned = "";
      hover();
      return;
    }
    const view = { x: innerWidth, y: innerHeight };
    const size = touch.matches || innerWidth <= 740 ? 44 : 34;
    // Sampling the HUD every frame would flush layout after drawing every
    // other label. World positions still follow the camera every frame.
    const now = performance.now();
    if (now >= nextBounds) {
      hud = Array.from(document.querySelectorAll(obstacles), (e) =>
        e.getBoundingClientRect(),
      ).filter((r) => r.width && r.height);
      nextBounds = now + 120;
    }
    const blocked = [...hud];
    let details:
      | { at: Point; site: ReturnType<typeof siteStatus>; key: string }
      | undefined;
    const inspecting =
      over || (performance.now() < until ? pinned : "") || focused;
    // Tracked site has first choice of location in a cluster.
    for (const { project: j, at, height, tracked } of sites.sort(
      (a, b) => Number(b.tracked) - Number(a.tracked),
    )) {
      const key = "work-" + j.uid;
      const pos = placeSite(at, height, size, blocked, view);
      let button = buttons.get(j.uid);
      if (!pos) {
        if (button && !button.hidden) button.hidden = true;
        continue;
      }
      blocked.push(box(pos, size));
      const status = siteStatus(j);
      if (!button) {
        button = document.createElement("button");
        button.dataset.site = key;
        button.innerHTML = "<i></i>";
        button.onpointerenter = button.onpointermove = (e) => {
          if (e.pointerType !== "touch" && !e.buttons) hover(key, e);
        };
        button.onpointerleave = () => hover();
        button.onfocus = () => {
          dismissed = "";
          if (button?.matches(":focus-visible")) focused = key;
        };
        button.onblur = () => {
          focused = "";
        };
        // A site's coordinates never change. Input resolves the live project
        // by UID even when a multiplayer snapshot replaces its object.
        const target = { x: j.x, y: j.y };
        button.onpointerdown = (e) => press(e, target, key);
        button.onclick = (e) => {
          if (!e.detail) {
            pin(key);
            activate(target, key);
          }
        };
        labels.append(button);
        buttons.set(j.uid, button);
      }
      if (button.hidden) button.hidden = false;
      if (button.getAttribute("aria-label") !== status.label)
        button.setAttribute("aria-label", status.label);
      const action = status.ready ? "hammer" : "deliver";
      if (!button.classList.contains(action)) {
        button.className = "worksite " + action;
        button.firstElementChild!.innerHTML = art(
          status.ready ? "avatar-hammer" : "status-haul",
        );
      }
      const building =
        status.ready &&
        j.progress > 0 &&
        p.residents.some(
          (r) =>
            r.status === "Building" && Math.hypot(r.x - j.x, r.y - j.y) < 85,
        );
      button.classList.toggle("building", building);
      button.classList.toggle("tracked", tracked);
      button.classList.toggle(
        "behind-hero",
        pos.x > hero.left - 12 &&
          pos.x < hero.right + 12 &&
          pos.y > hero.top - 12 &&
          pos.y < hero.bottom + 12,
      );
      button.style.setProperty("--complete", status.ring + "%");
      center(button, pos);
      if (inspecting === key && dismissed !== key)
        details = { at: pos, site: status, key };
    }
    if (!details) {
      if (!tip.hidden) tip.hidden = true;
      return;
    }
    if (tip.hidden) tip.hidden = false;
    const { site, at, key } = details;
    const action = site.ready
      ? toolError(p, "hammer") ||
        (touch.matches
          ? "Hold the hammer or site to build"
          : "Hold to hammer · Space nearby")
      : "Deliver carried materials";
    const content = site.label + action;
    if (tip.dataset.site !== key) tip.dataset.site = key;
    if (tip.dataset.content !== content) {
      tip.dataset.content = content;
      tipWidth = 0;
      tip.innerHTML = `<strong>${site.title}</strong>
        <div>${site.stageName} <b>Built ${site.percent}%</b></div>
        <div class="site-items">${site.items.map((i) => `<span>${symbolFor(i.key)}<b>${i.have}/${i.total}</b></span>`).join("")}</div>
        <small>${action}</small>`;
    }
    if (!tipWidth) {
      tipWidth = tip.offsetWidth;
      tipHeight = tip.offsetHeight;
    }
    blocked.push(hero, box(at, 56));
    if (cursor) blocked.push(box(cursor, 46));
    center(tip, placeDetails(at, tipWidth, tipHeight, blocked, view));
  }
  return { hover, pin, render };
}
