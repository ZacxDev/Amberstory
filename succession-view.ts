import { activeId, founderId, members, canLead } from "./roster-ui";
import { residentProfile } from "./resident-ui";
import { portrait } from "./creator";
import { starter } from "./equipment";
import { place, region } from "./geography";
import { fieldSound } from "./audio";
import { icon } from "./icons";
import { ArrowRight } from "lucide";
import { dist, interactionReach, type Player } from "./world";
import type { Resident } from "./residents";
import "./succession.css";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const founder = portrait();
const companion = portrait();
const face = (p: Player, r?: Resident) =>
  !r || r.id === founderId
    ? founder(p.look, starter(p.look))
    : companion(
        residentProfile(r.sprite).look,
        residentProfile(r.sprite).equipped,
      );
const where = (zone: string) =>
  place(region(zone)) +
  (zone.includes("/") ? " · Inside " + zone.split("/")[1] : "");
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const spot = (p: Player, r: Resident) => r.escort?.zone ?? p.name;
let started = -Infinity,
  automatic = false,
  departed = -1;
let tracking: number | undefined;
export function rescueRoute(p: Player) {
  const r =
    tracking !== undefined &&
    members(p).find((m) => m.id === tracking && m.fallen);
  return r ? region(spot(p, r)) : undefined;
}
export function trackRescue(id: number | undefined) {
  tracking = id;
}
export const transferBlocked = () =>
  automatic && performance.now() - started < 1100;
export const slowTransfer = () =>
  automatic && performance.now() - started < 1700;
export function collapsePose(id: number) {
  return reduced.matches || !automatic || departed !== id
    ? 1
    : Math.min(1, (performance.now() - started) / 480);
}
export function cameraStep(normal: number) {
  const elapsed = performance.now() - started;
  if (reduced.matches || elapsed > (automatic ? 2100 : 520)) return normal;
  if (automatic && elapsed < 490) return 0;
  return 1 - Math.pow(1 - normal, automatic ? 0.22 : 0.45);
}

export function successionView() {
  const panel = document.createElement("div");
  panel.id = "handover";
  panel.hidden = true;
  panel.setAttribute("role", "status");
  panel.setAttribute("aria-live", "assertive");
  document.body.append(panel);
  const rescue = document.createElement("div");
  rescue.id = "fallen-party";
  document.querySelector("aside")!.prepend(rescue);
  let timer = 0,
    previous = new Set<number>(),
    returned: number | undefined,
    last = "",
    focused: number | undefined,
    defeated = false;
  function watch(p: Player, from: number | undefined, initial: boolean) {
    const active = activeId(p);
    const roster = members(p);
    const leaving = roster.find((r) => r.id === from);
    const incoming = p.residents.find((r) => r.id === active);
    const transfer = from !== undefined && active !== from && !initial;
    const recovered = defeated && !p.dead && active === founderId && !initial;
    if (initial) {
      previous.clear();
      focused = returned = tracking = undefined;
    }
    if (transfer || recovered) {
      started = performance.now();
      automatic = !!leaving?.fallen && !recovered;
      departed = from ?? -1;
      returned = undefined;
      if (automatic) {
        focused = from;
        fieldSound("fall");
      }
      const lost = leaving?.body?.loss;
      const casualty =
        automatic && leaving
          ? `<div class="fallen-face">${face(p, leaving)}</div>${icon(ArrowRight)}`
          : "";
      const title =
        automatic && leaving
          ? escape(leaving.name) + " has fallen"
          : recovered
            ? "Recovered at home"
            : "Control switched";
      const location = automatic && leaving ? where(spot(p, leaving)) : "";
      const loss =
        automatic && lost && lost !== "No supplies remained"
          ? "Lost · " + escape(lost)
          : "";
      panel.innerHTML = `<div class="handover-card">
        <div class="handover-faces">${casualty}${face(p, incoming)}</div>
        <strong>${title}</strong>
        ${automatic ? `<small>${escape(location)} · Rescue with 1 food</small>` : ""}
        ${loss ? `<small class="loss">${loss}</small>` : ""}
        <b>Now controlling ${escape(incoming?.name ?? "Founder")} · ${escape(where(p.zone))}</b>
      </div>`;
      panel.hidden = false;
      panel.dataset.kind = automatic
        ? "fall"
        : recovered
          ? "recovery"
          : "manual";
      panel.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      const duration = automatic ? 2600 : recovered ? 1900 : 980;
      panel.animate(
        [
          { opacity: 0 },
          { opacity: 1, offset: 0.09 },
          { opacity: 1, offset: 0.8 },
          { opacity: 0 },
        ],
        { duration },
      );
      if (automatic && !reduced.matches) {
        panel.querySelector("b")!.animate(
          [
            { opacity: 0, transform: "translateY(5px)" },
            { opacity: 1, transform: "none" },
          ],
          { delay: 740, duration: 260, fill: "backwards" },
        );
      }
      clearTimeout(timer);
      timer = window.setTimeout(() => {
        panel.hidden = true;
      }, duration);
    }
    if (p.dead && !defeated && !initial) {
      fieldSound("fall");
      panel.hidden = true;
    }
    defeated = p.dead;
    if (!initial)
      for (const id of previous) {
        const r = roster.find((r) => r.id === id);
        if (r && canLead(r)) returned = id;
      }
    const down = roster.filter((r) => r.fallen && !r.controlled);
    previous = new Set(down.map((r) => r.id));
    if (tracking !== undefined && !previous.has(tracking)) tracking = undefined;
    const r = down.find((r) => r.id === (tracking ?? focused)) ?? down[0];
    const saved = roster.find((r) => r.id === returned && canLead(r));
    let html = "";
    if (!p.dead && saved)
      html = `<div class="rescued">${face(p, saved)}<span>${escape(saved.name)} revived</span>
       <button data-op="lead:${saved.id}">Return</button><button data-op="stayHere" aria-label="Stay with rescuer">×</button></div>`;
    if (!p.dead && r) {
      const zone = spot(p, r),
        trackingThis = tracking === r.id;
      const here = zone === p.zone && (r.body?.roomId ?? 0) === p.roomId;
      const action = here
        ? dist(p, r) < interactionReach
          ? "Revive"
          : "Approach"
        : "Map";
      const food = p.food ? "1 food" : "Bring 1 food";
      html += `<div class="rescue-card">${face(p, r)}
        <b>${escape(r.name)} has fallen</b><small>${escape(where(zone))} · ${food}</small>
        <button data-op="trackRescue:${r.id}" aria-pressed="${trackingThis}">${trackingThis ? "Stop tracking" : "Track rescue"}</button>
        <button data-op="helpMember:${r.id}">${action}</button>
        ${down.length > 1 ? `<button data-op="roster">${down.length} fallen</button>` : ""}
      </div>`;
    }
    if (html !== last) {
      last = html;
      rescue.innerHTML = html;
    }
  }
  return {
    watch,
    dismiss: () => {
      returned = undefined;
    },
    toggle: (id: number) => {
      tracking = tracking === id ? undefined : id;
    },
  };
}
