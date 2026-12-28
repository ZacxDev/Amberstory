import {
  ChevronUp,
  ChevronDown,
  X,
  Footprints,
  Hand,
  Play,
  House,
  Users,
  Minus,
  TriangleAlert,
} from "lucide";
import { brokenKitIcon } from "./broken-kit-ui";
import { brokenEquipment, kitName } from "./armory";
import { art, icon } from "./icons";
import {
  fieldBlocker,
  fieldJobs,
  fieldLabels,
  party,
  companionSlots,
  joinReason,
  type FieldJob,
} from "./party";
import { skillProgress } from "./progression";
import type { Player } from "./world";
import type { Resident } from "./residents";
import { personalSlots } from "./exchanges";
import { statusArt } from "./daylight-view";
import "./party.css";

const pictures: Record<FieldJob, string> = {
  defend: "kit-woodenSpear",
  copperOre: "copperOre",
  tinOre: "tinOre",
  ore: "ore",
  stone: "rock",
  wood: "logs",
  food: "mushroom",
  fiber: "fiber",
  collect: "trail-open",
};
const orders = [
  ["regroup", "Regroup", Footprints],
  ["hold", "Hold position", Hand],
  ["resume", "Resume", Play],
  ["home", "Return home", House],
] as const;
function commands(id: number, mode?: string) {
  return (
    '<div class="party-orders">' +
    orders
      .map(
        ([order, label, image]) =>
          `<button data-op="partyOrder:${order}:${id}" aria-label="${label}${id < 0 ? " · Entire party" : ""}" ${mode === order || (mode === "follow" && order === "resume") ? 'aria-pressed="true"' : ""}>${icon(image)}${id < 0 ? "" : "<span>" + label + "</span>"}</button>`,
      )
      .join("") +
    "</div>"
  );
}
function slots(r: Resident) {
  return (r.personal?.filter(Boolean).length ?? 0) + "/" + personalSlots;
}
type Button = (
  op: string,
  title: string,
  body?: string,
  reason?: string,
) => string;
export function companionPanel(p: Player, r: Resident, btn: Button) {
  const leader = skillProgress(p.skills.leadership),
    capacity = companionSlots(p),
    n = party(p).length;
  const mode = r.companion?.mode;
  const jobs = r.fieldJobs ?? [];
  const issue = !mode ? joinReason(p, r) : "";
  const next = capacity === 1 ? 3 : 8;
  const rows = jobs
    .map((job, i) => {
      const why = fieldBlocker(p, r, job);
      const move = (direction: number) => {
        const to = i + direction,
          order = [...jobs];
        if (!order[to])
          return btn(
            "",
            direction < 0 ? "Already first" : "Already last",
            icon(direction < 0 ? ChevronUp : ChevronDown),
            "Unavailable",
          );
        [order[i], order[to]] = [order[to], order[i]];
        return btn(
          "partyJobs:" + order.join() + ":" + r.id,
          "Move " + fieldLabels[job] + (direction < 0 ? " up" : " down"),
          icon(direction < 0 ? ChevronUp : ChevronDown),
        );
      };
      return `<li data-priority="${job}" class="${why ? "is-blocked" : ""}">
  <span class="priority-rank">${i + 1}</span>${art(pictures[job])}
  <b>${fieldLabels[job]}</b><span class="priority-state">${why || "Ready"}</span>
  <div class="priority-controls">${jobs.length > 1 ? move(-1) + move(1) : ""}${btn("partyJobs:" + jobs.filter((k) => k !== job).join() + ":" + r.id, "Remove " + fieldLabels[job], icon(X))}</div>
  </li>`;
    })
    .join("");
  const palette = fieldJobs
    .map((job) => {
      const on = jobs.includes(job);
      return `<button data-op="partyTask:${job}:${r.id}" aria-pressed="${on}" aria-label="${on ? "Remove" : "Add"} ${fieldLabels[job]}">${art(pictures[job])}<span>${fieldLabels[job]}</span></button>`;
    })
    .join("");
  return `<div class="party-section">
 <div class="party-head"><div><b>Party · ${n}/${capacity}</b><small>Leadership Lv ${leader.level} · ${leader.current}/${leader.required} XP</small>
 <small>${capacity < 3 ? "Next slot at Lv " + next : "All slots unlocked"}</small></div>
 ${!mode ? btn("partyJoin::" + r.id, "Join party", icon(Users) + " Join party", issue) : btn("residentTab:inventory", "Open companion inventory", art("trail-open") + " " + slots(r))}
 </div>
 ${mode && mode !== "return" && r.hp ? commands(r.id, mode) : ""}
 <small class="party-info">${issue || (mode === "return" ? "Heading home to resume town duties." : mode ? "Gather outside town. Pack food in their inventory or share yours nearby. Return home to unload." : "Town duties pause. Auto issue can supply gear from storage when joining.")}</small>
 <div class="activity-priorities" data-worker="${r.id}" data-rank-command="partyJobs">
 <div class="priority-heading"><strong>Companion priorities</strong>${jobs.length ? btn("partyJobs::" + r.id, "Clear companion priorities", "Clear") : ""}</div>
 <small class="pointer-help">Tap to toggle · Drag to rank · Follow when idle</small><small class="pad-help">Select a job to toggle it. Use the arrows to reorder.</small>
 <ol class="priority-list" aria-label="Companion priorities">${rows}</ol>
 </div>
 <div class="duty-grid"><div class="duty-group"><div>${palette}</div></div></div>
 <small>Defend interrupts gathering. Without it, companions retreat toward you when threatened.</small>
 </div>`;
}

let folded = false;
export function toggleParty() {
  folded = !folded;
}
export function partyHud(p: Player, portrait: (sprite: string, owner:Player, resident:Resident) => string) {
  const crew = party(p);
  if (!crew.length || p.dead) return "";
  const cap = companionSlots(p);
  const title = `<button class="party-count" aria-expanded="${!folded}" aria-label="${folded ? "Expand" : "Collapse"} party" data-op="toggleParty">${icon(Users)} ${crew.length}/${cap}${folded ? "" : icon(Minus)}</button>`;
  if (folded) return title;
  return `<div class="party-strip">${title}${crew
    .map((r) => {
      const broken = brokenEquipment(r);
      const problem = broken
        ? "Broken " + kitName(broken)
        : (r.fieldJobs ?? [])
            .map((job) => fieldBlocker(p, r, job))
            .find(Boolean);
      const warning = !r.hp
        ? "Needs revival"
        : r.hp <= 35
          ? "Injured"
          : r.hunger <= 25
            ? "Hungry"
            : r.rest < 30
              ? "Tired"
              : r.personal?.filter(Boolean).length === personalSlots
                ? "Inventory full"
                : problem;
      const hint =
        r.name +
        " · " +
        r.status +
        " · " +
        r.hp +
        " HP · Hunger " +
        r.hunger +
        " · Rest " +
        Math.ceil(r.rest) +
        " · Pack " +
        slots(r) +
        (warning ? " · " + warning : "");
      return `<button class="party-member${!r.hp ? " downed" : ""}" data-op="partyInspect:${r.id}" aria-label="${hint.replaceAll('"', "&quot;")}">
    ${portrait(r.sprite,p,r)}<span><b>${r.name}</b><progress value="${r.hp}" max="100"></progress></span>
    ${broken && r.hp && warning === problem ? `<i class="party-damage">${brokenKitIcon(broken)}</i>` : warning ? icon(TriangleAlert) : statusArt(r.status, r.job)}
   </button>`;
    })
    .join(
      "",
    )}${crew.some((r) => r.hp && r.companion?.mode !== "return") ? commands(-1, crew.every((r) => r.companion?.mode === crew[0].companion?.mode) ? crew[0].companion?.mode : undefined) : ""}</div>`;
}
