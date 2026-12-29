import {isFern} from "./civilian-state.ts";
import { companionPanel } from "./party-ui";
import { settlementArt } from "./settlement";
import { flintWorkplace } from "./mining";
import { priorityBlocker, visibleStatus } from "./resident-help";
import { place } from "./geography";
import { entry } from "./journal-entry";
import { residentInventory } from "./exchange-ui";
import { questCue } from "./quest-cues";
import { icon, art, residentStatus } from "./icons";
import {
  Users,
  House,
  ChevronUp,
  ChevronDown,
  X,
  ArrowRightLeft,
  ChevronLeft,
  ChevronRight,
  Shield,
  ListChecks,
  Backpack,
  ChartNoAxesColumn,
} from "lucide";
import "./resident-ui.css";
import type { QuestHint } from "./journal";
import { jobUnlocked } from "./unlocks";
import { quiverSize } from "./military";
import { mossReason } from "./tutorial";
import { levels, plans, type Kind, type Point, type Player } from "./world";
import {
  residentKit,
  kitButtons,
  residentVitals,
  jobReason,
  workNotes,
} from "./civic-ui";
import type { Item } from "./equipment";
import { accessible, isMaterial, materialName } from "./inventory";
import { symbolFor } from "./material-ui";
import { storageOverview } from "./storage-ui";
import { dayTicks, foodForecast } from "./needs";
import { townProgress, nextTownReward } from "./town";
import {
  playerHome,
  homeCapacity,
  structureUid,
  hammerPhase,
} from "./construction";
import { specialists } from "./rooms";
import {
  gateOpen,
  visitor,
  invitation,
  pendingInvitations,
  bedIcon,
  mossCheck,
  type InvitationCheck,
} from "./recruitment";
import {
  availableWorker,
  prioritiesOf,
  workerJobs,
  type Job,
  type Resident,
  homeOptions,
  supportsHome,
  canMoveHome,
  exchange,
  skillLevel,
  shift,
} from "./residents";
import { renderAvatar, type Frame, appearanceKey } from "./avatar";
import { residentProfile, residentAppearance } from "./player-appearance";
export { residentProfile };
const portraits = new Map<string, string>();
export function residentPortrait(sprite: string, owner?: Player, r?: Resident) {
  const { look, gear } = residentAppearance(sprite, owner, r);
  const key = appearanceKey(look, gear);
  let url = portraits.get(key);
  if (!url) {
    url = renderAvatar(look, undefined, gear).toDataURL();
    if (portraits.size >= 96) portraits.delete(portraits.keys().next().value!);
    portraits.set(key, url);
  }
  return '<img alt="" class="resident-portrait" src="' + url + '">';
}
type Button = (
  op: string,
  title: string,
  body?: string,
  reason?: string,
) => string;
export const workersPerPage = 6;
export function assignmentGuide(
  p: Player,
  hint?: QuestHint,
):
  | {
      id: number | undefined;
      job: "basket" | "food" | "guard" | "fletcher";
      tip: string;
    }
  | undefined {
  switch (hint) {
    case "assign-job":
      return {
        id:
          p.residents.find((r) => !r.specialty && isFern(p,r))?.id ??
          p.residents.find((r) => !r.specialty)?.id,
        job: "food",
        tip: "Gather food for town storage.",
      };
    case "assign-basket": {
      const fern = p.residents.find((r) => !r.specialty && isFern(p,r));
      if (!fern) return;
      if (fern.job !== "food")
        return {
          id: fern.id,
          job: "food",
          tip: "Choose Forager so "+fern.name+" can use the basket.",
        };
      return {
        id: fern.id,
        job: "basket",
        tip: p.basket ? "Open Inventory" : "Craft basket",
      };
    }
    case "assign-guard":
      return {
        id: p.tutorial.guardId,
        job: "guard",
        tip: "Start the first patrol.",
      };
    case "assign-fletcher":
      return {
        id: p.tutorial.fletcherId,
        job: "fletcher",
        tip: "Stock arrow parts, fiber and resin for the fletcher.",
      };
  }
}

function requirementIcon(check: InvitationCheck) {
  const { label, picture, current, needed, detail, met } = check;
  const accessible =
    label +
    " · " +
    current +
    " / " +
    needed +
    (met ? " · Ready" : " · Missing");
  const image = picture === "npc0" ? residentPortrait(picture) : art(picture);
  return `<span class="invite-cost" role="img" aria-label="${accessible}" data-tip="${label}"><span class="invite-art">${image}${detail ? art(detail) : ""}</span><span>${current}/${needed}</span></span>`;
}
function invitationChecks(checks: InvitationCheck[]) {
  return `<ul class="invitation-checks">${checks.map((check) => `<li class="${check.met ? "met" : "missing"}" tabindex="0" data-tip="${check.label}">${requirementIcon(check)}</li>`).join("")}</ul>`;
}
function inviteAction(button: string, checks: InvitationCheck[]) {
  const missing = checks.filter((c) => !c.met);
  if (!missing.length) return button;
  const description = missing
    .map((c) => c.label + " " + c.current + "/" + c.needed)
    .join(", ");
  // The native disabled button stays inert. Its wrapper can receive Tab focus.
  return `<div class="invite-blocked" role="group" tabindex="0" data-tip="Missing" aria-label="Missing · ${description}">${button}</div>`;
}

export function recruitmentTracker(p: Player, t: number) {
  return pendingInvitations(p, t)
    .map((person) => {
      const ready = person.checks.filter((c) => c.met).length;
      const checks = person.checks
        .map(
          (check) =>
            `<span class="${check.met ? "done" : "missing"}">${requirementIcon(check)}</span>`,
        )
        .join("");
      return entry(
        "invite-" + person.kind,
        `<span class="tracker-person${ready === person.checks.length ? " ready" : ""}">${residentPortrait(person.sprite)}<strong>${person.name}</strong><b>${ready}/${person.checks.length}</b></span>`,
        `<button data-op="questlog:${person.kind}" aria-label="View ${person.name} in Quest journal"><span class="checklist recruit-costs">${checks}</span></button>`,
      );
    })
    .join("");
}

export function recruitmentJournal(
  p: Player,
  t: number,
  tools: (key: string) => string,
) {
  const people = pendingInvitations(p, t);
  if (!people.length) return "";
  const cards = people.map((person) => {
    const ready = person.checks.filter((c) => c.met).length;
    return `<article data-contact="${person.kind}">${entry(
      "invite-" + person.kind,
      `<span class="contact-heading">${residentPortrait(person.sprite)}
       <span><strong>${person.name}</strong><small>${person.role} · ${place(person.zone)}</small></span>
       <b class="${ready === person.checks.length ? "ready" : ""}">${ready} / ${person.checks.length}</b></span>`,
      invitationChecks(person.checks) +
        (ready === person.checks.length
          ? `<small>Ready to invite · Meet ${person.name} in ${place(person.zone)}.</small>`
          : "") +
        tools("invite-" + person.kind),
    )}</article>`;
  });
  return `<div class="recruitment-journal"><h3>Recruitment</h3>${cards.join("")}</div>`;
}

export function invitationPanel(p: Player, t: number, btn: Button) {
  if (p.interaction === "moss") {
    const reason = mossReason(p);
    const name = p.civilian?.contacts.moss?.name ?? "Moss";
    const checks = [mossCheck(p)];
    return `<div class="invitation">
      <div class="visitor-intro">${residentPortrait("npc8")}
      <div><small>Rescued traveler</small><strong>${name}</strong>
      <p>“I thought we were safe after the first pair. You held the trail through both waves. Is there room for an archer here?”</p></div></div>
      <h3>To move in</h3>
      ${invitationChecks(checks)}
      <p>No welcome gift needed. Equip the bow in Ranged and carry arrows to shoot a monster from a distance.</p>
      ${inviteAction(btn("inviteMoss", "Invite "+name+" to settle", undefined, reason), checks)}${btn("viewRecruitment:moss", "View in Quest Journal")}</div>`;
  }
  const gate = p.interaction === "settler";
  if (gate && !visitor(p, t))
    return "<p>Your visitor has left the gate. Another settler will visit later.</p>";
  const kind = gate ? "settler" : p.interaction.slice(4);
  const offer = invitation(p, t, kind);
  const ready = offer.checks.filter((check) => check.met).length;
  const intro =
    offer.name === "Fern"
      ? "“After that long walk, a meal and a place to sleep would be wonderful. I can help gather supplies.”"
      : offer.bonus;
  const timing = offer.until
    ? `Leaving in ${Math.max(0, Math.ceil((offer.until - t) / 20))}s`
    : gate
      ? "I can wait here."
      : "Meet me here when you’re ready.";
  return `<div class="invitation">
    <div class="visitor-intro">
      ${residentPortrait(offer.sprite)}
      <div><small>${offer.role}</small><strong>${offer.name}</strong>
      <p>${intro}</p>
      ${"trait" in offer ? `<small>${offer.trait} · Prefers ${workerJobs[offer.preferred]}</small>` : ""}</div>
    </div>
    <h3>To move in <small>${ready} / ${offer.checks.length}</small></h3>
    ${invitationChecks(offer.checks)}

    ${inviteAction(btn(gate ? "welcome" : "recruit:" + kind, "Invite " + offer.name + " to settle", undefined, offer.reason), offer.checks)}
    <small>${timing}</small>
    ${btn("viewRecruitment:" + (gate ? "visitor-" + encodeURIComponent(offer.name) : kind), "View in Quest Journal")}
  </div>`;
}

const traitTip: Record<string, string> = {
  "Quick learner": "Earns double skill XP.",
  "Fleet-footed": "Walks 10% faster.",
  Diligent: "Works 10% faster.",
};

const jobSprites: Record<Exclude<Job, "idle">, string> = {
  food: "mushroom",
  farm: "farm",
  wood: "logs",
  stone: "rock",
  fiber: "fiber",
  lamp:"status-lamp",
  build: "avatar-hammer",
  repair: "status-build",
  craft: "bench",
  leather: "leather",
  plank: "plank",
  fletcher: "kit-arrows",
  guard: "kit-woodenSpear",
  archer: "kit-bow",
};
export function assignmentArt(
  job: NonNullable<ReturnType<typeof assignmentGuide>>["job"],
) {
  return job === "basket" ? "basket" : jobSprites[job];
}
const groups: [string, Exclude<Job, "idle">[]][] = [
  ["Food", ["food"]],
  ["Materials", ["wood", "stone", "fiber"]],
  ["Seasonal", ["farm"]],
  ["Production", ["build","repair","lamp"]],
  ["Crafting", ["craft", "plank", "leather", "fletcher"]],
  ["Defense", ["guard", "archer"]],
];
const detailTabs = {
  activities: ["Activities", ListChecks],
  equipment: ["Equipment", Shield],
  inventory: ["Inventory", Backpack],
  skills: ["Skills", ChartNoAxesColumn],
  companion: ["Companion", Users],
} as const;
export type ResidentTab = keyof typeof detailTabs;
type Home = ReturnType<typeof homeOptions>[number];
const jobIcon = (job: Job) =>
  job === "idle" ? art("tent") : art(jobSprites[job]);
function homeIcon(home: Home) {
  return (
    art(home.cottage ? "house" : "tent") +
    '<b class="home-level">' +
    home.level +
    "</b>"
  );
}
function locate(p: Player, home: Home | undefined, btn: Button) {
  return home
    ? btn(
        "locateHome:" + home.uid,
        "Show " + home.label + " · Level " + home.level,
        homeIcon(home),
        p.zone === p.name ? "" : "Visible in your town only",
      )
    : '<span class="no-home" title="No home">' + icon(House) + "</span>";
}
// Every edit submits a fresh ordering, leaving the simulation in control of
// which job can actually run. An idle worker may still have a full list.
function priorityCommand(r: Resident, jobs: Job[]) {
  return "priorities:" + jobs.join(",") + ":" + r.id;
}
function priorityPanel(p: Player, r: Resident, jobs: Job[], btn: Button) {
  const activeIndex = jobs.indexOf(r.job);
  const rows = jobs
    .map((job, i) => {
      const active = i === activeIndex;
      const label = workerJobs[job];
      const blocked = priorityBlocker(p, r, job);
      const state =
        blocked ||
        (active
          ? jobs.length === 1
            ? "Assigned"
            : "Active"
          : i < activeIndex || activeIndex === -1
            ? "Waiting"
            : "Fallback");
      function move(delta: number) {
        const to = i + delta;
        const direction = delta < 0 ? "up" : "down";
        const blocked = to < 0 || to >= jobs.length;
        const next = [...jobs];
        if (!blocked) [next[i], next[to]] = [next[to], next[i]];
        return btn(
          blocked ? "" : priorityCommand(r, next),
          "Move " + label + " " + direction,
          icon(delta < 0 ? ChevronUp : ChevronDown),
          blocked ? (to < 0 ? "Already first" : "Already last") : "",
        );
      }
      const remove = btn(
        priorityCommand(
          r,
          jobs.filter((k) => k !== job),
        ),
        "Remove " + label,
        icon(X),
      );
      return `<li data-priority="${job}" class="${blocked ? "is-blocked" : active ? "is-active" : ""}">
      <span class="priority-rank">${i + 1}</span>${jobIcon(job)}
      <b>${label}</b><span class="priority-state">${residentStatus(state)}</span>
      <div class="priority-controls">${jobs.length > 1 ? move(-1) + move(1) : ""}${remove}</div>
    </li>`;
    })
    .join("");
  return `<div class="activity-priorities" data-worker="${r.id}">
    <div class="priority-heading" title="Drag to rank or use Shift + Enter to append a focused job"><strong>Priorities</strong>${jobs.length > 1 ? btn(priorityCommand(r, []), "Clear priorities for " + r.name, "Clear priorities") : '<small class="pointer-help">Drag to rank · Add or replace</small><small class="pad-help">Select a job to add or replace.</small>' }</div>
    <ol class="priority-list" aria-label="Job priorities">${rows}</ol>
    ${jobs.includes("farm")?`<small>Seasonal · Farm work runs only when due. Place another job below it for the rest of the season.</small>`:""}
  </div>`;
}

function activityPanel(
  p: Player,
  r: Resident,
  btn: Button,
  guide: ReturnType<typeof assignmentGuide>,
) {
  if (r.companion) {
    const home = r.specialty ? specialists.find(s => s.kind === r.specialty)?.role : prioritiesOf(r).map(job => workerJobs[job]).join(" → ");
    return `<p class="learning-tip">Town duties paused · ${home || "Idle"}</p>${btn("residentTab:companion","Manage companion")}`;
  }
  if (r.specialty === "flint") {
    const workplace = flintWorkplace(p);
    const assigned = p.specialists.includes("flint");
    const detail = r.escort
      ? "Walking home"
      : assigned
        ? "Choose Flint when queuing a batch. He uses town supplies and delivers finished work to storage."
        : workplace
          ? "Flint can tend the kiln and furnace, shape tools or stitch armor."
          : "Build a kiln, furnace, Hafting Bench or Leatherworker’s Frame first.";
    const action = !accessible(p)
      ? btn("guideHome","Show walking route")
      : assigned
        ? btn("unassign:flint","Unassign")
        : btn("assign:flint","Assign to metalworks",undefined, workplace && !r.escort ? "" : detail);
    return '<div class="specialist-action">'+art("copper")+"<b>"+detail+"</b>"+action+"</div>";
  }
  if (r.specialty) {
    const kind = r.specialty as Kind,
      place = plans[kind][0];
    const assigned = p.specialists.includes(kind);
    if(kind==="farm"){
      const choices=["idle","food","wood","stone","fiber"] as const;
      const links=choices.map(job=>{
        const title=job==="idle"?"Rest":workerJobs[job];
        return btn("pipFallback:"+job,title,undefined,job==="idle"||jobUnlocked(p,job)?"":"Unlock this job first")
          .replace("<button ", '<button aria-pressed="'+(p.fields.fallback===job)+'" ');
      }).join("");
      return `<div class="specialist-action">${art("kit-hoe")}<b>Seasonal · ${assigned?"Fields first":"Available"}</b>${
        !accessible(p)?btn("guideHome","Show walking route"):
        assigned?btn("unassign:farm","Unassign"):
        btn("assign:farm","Assign to fields",undefined,p.fields.established?"":"Plant four tiles first")
      }</div><div class="field-duty"><b>When fieldwork is finished</b>
       <small>Return to the fields when planting, clearing, weeding or harvesting is due. Otherwise do the selected job.</small>
       <div>${links}</div>${btn("fields","Inspect fields")}</div>`;
    }
    const detail = assigned
          ? "Working at " + place
          : !levels(p, kind)
            ? "Build the " + place
            : "Available";
    return (
      '<div class="specialist-action">' +
      art(kind) +
      "<b>" +
      detail +
      "</b>" +
      (!accessible(p)
        ? btn("guideHome", "Show walking route")
        : assigned
          ? btn("unassign:" + kind, "Unassign")
          : btn(
              "assign:" + kind,
              "Assign to " + place,
              undefined,
              levels(p, kind) ? "" : detail,
            )) +
      "</div>"
    );
  }
  const suffix = r === p.residents.find((a) => !a.specialty) ? "" : ":" + r.id;
  const jobs = prioritiesOf(r);
  const choices = groups.flatMap(([, keys]) =>
    keys.filter((k) => jobUnlocked(p, k)),
  );
  const guided = guide?.id === r.id ? guide : undefined;

  function task(job: Exclude<Job, "idle">) {
    const text = workerJobs[job],
      chosen = r.job === job;
    const op = "job:" + job + suffix,
      reason = jobReason(p, job, r);
    if (guided?.job === job) {
      const label = "Assign " + text;
      return (
        '<span class="job-next">' +
        btn(
          op,
          label + " · " + r.name,
          questCue(jobSprites[job]) + "<b>" + label + "</b>",
          reason,
        ).replace("<button ", '<button data-duty="' + text + '" ') +
        "</span>"
      );
    }
    return btn(
      op,
      jobs.length && !jobs.includes(job)
        ? "Add or replace · " + text
        : r.name + " · " + text + " · " + workNotes[job],
      jobIcon(job) + "<span>" + (chosen ? "✓ " : "") + text + "</span>",
      reason,
    ).replace("<button ", '<button data-duty="' + text + '" aria-pressed="' + chosen + '" ');
  }
  const militia = kitButtons(p, r, btn);
  return (
    (jobs.length || choices.length > 1 ? priorityPanel(p, r, jobs, btn) : "") +
    '<div class="duty-grid">' +
    groups
      .map(([name, jobs]) => {
        const active = jobs.filter((k) => jobUnlocked(p, k));
        if (!active.length) return "";
        const focus = guided && active.find((job) => job === guided.job);
        const options = active
          .filter((job) => job !== focus)
          .map(task)
          .join("");
        return `<div class="duty-group${focus ? " guided-duty" : ""}"><b>${name}</b>
          ${focus ? `<div class="job-tip">${task(focus)}<small>${guided.tip}</small></div>` : ""}
          ${options ? "<div>" + options + "</div>" : ""}</div>`;
      })
      .join("") +
    "</div>" +
    (militia ? `<div class="duty-foot kit-actions">${militia}</div>` : "")
  );
}
function carried(p:Player, r: Resident) {
  const load=p.buildings.map(b=>b.industry?.queue[0]?.load).find(load=>load?.worker===r.id);
  const supplies=Object.entries(load?.items??{}).map(([id,n])=>isMaterial(id)?
    `<div>${symbolFor(id)}<b>${n}</b><span>${materialName(id)} · Crafting</span></div>`:"").join("");
  const cargo = r.cargo
    ? `<div>${symbolFor(r.cargo.kind)}<b>${r.cargo.amount}</b><span>${r.cargo.kind} · ${r.deliveryBlocked ? "Delivery paused" : "Hauling"}</span></div>`
    : "";
  const arrows =
    r.job === "archer" || r.quiver > 0
      ? `<div>${symbolFor("arrow")}<b>${r.quiver} / ${quiverSize}</b><span>Quiver</span></div>`
      : "";
  return cargo || arrows || supplies
    ? `<div class="personal-bag">${cargo + supplies + arrows}</div>`
    : "";
}
function skills(p: Player, r: Resident) {
  const keys = new Set<string>(
    r.specialty
      ? [r.specialty]
      : groups.flatMap(([, jobs]) => jobs.filter((k) => jobUnlocked(p, k))),
  );
  for (const k of Object.keys(r.skills)) if (k !== "idle") keys.add(k);
  return (
    '<div class="resident-skills">' +
    [...keys]
      .sort((a, b) => (r.skills[b] ?? 0) - (r.skills[a] ?? 0))
      .map((k) => {
        const xp = r.skills[k] ?? 0,
          level = skillLevel(r, k),
          expert = specialists.find((s) => s.kind === k && r.specialty === k);
        const name = expert?.role ?? workerJobs[k as Job];
        if (!name) return "";
        return (
          "<div>" +
          (expert ? art(k === "flint" ? "copper" : k) : jobIcon(k as Job)) +
          "<span><b>" +
          name +
          "</b><small>" +
          (level === 5 ? "Max" : (xp % 600) + " / 600 XP") +
          '</small><progress aria-label="' +
          name +
          '" value="' +
          (level === 5 ? 600 : xp % 600) +
          '" max="600"></progress></span><strong>Lv ' +
          level +
          "</strong></div>"
        );
      })
      .join("") +
    "</div>"
  );
}
export function residentPanel(
  p: Player,
  t: number,
  btn: Button,
  hint: QuestHint | undefined,
  page: number,
  openHome: number,
  selected: number,
  tab: ResidentTab,
  thumb: (id: Item) => string,
) {
  const guide = assignmentGuide(p, hint);
  const homes = homeOptions(p);
  const byUid = new Map(homes.map((h) => [h.uid, h]));
  const people = p.residents;
  const current = Math.min(
    page,
    Math.max(0, Math.ceil(people.length / workersPerPage) - 1),
  );
  const r = people.find((a) => a.id === selected);
  const role = (a: Resident) =>
    specialists.find((s) => s.kind === a.specialty)?.role ?? workerJobs[a.job];
  if (r) {
    const home = byUid.get(r.home);
    const picker =
      openHome === r.id
        ? '<div class="home-picker">' +
          (homes
            .filter((h) => h.uid !== r.home)
            .map((h) => {
              const reason = !supportsHome(r.specialty, h)
                ? "Doesn’t meet housing needs"
                : !canMoveHome(p, r, h)
                  ? "No free space or compatible swap"
                  : "";
              const other = !reason && !h.free ? exchange(p, r, h) : undefined;
              const action = h.free
                ? "Move"
                : other
                  ? "Swap with " + other.name
                  : "Full";
              return btn(
                "moveHome:" + h.uid + ":" + r.id,
                action + " · " + h.label + " · Level " + h.level,
                '<span class="home-thumb">' +
                  homeIcon(h) +
                  "</span><span>" +
                  action +
                  " · #" +
                  h.uid +
                  "<small>" +
                  h.free +
                  "/" +
                  h.capacity +
                  " free" +
                  (h.hearth ? " · Hearth" : "") +
                  "</small></span>",
                reason,
              );
            })
            .join("") || "No other homes") +
          "</div>"
        : "";
    const guidingBasket = guide?.id === r.id && guide.job === "basket";
    const tabs = Object.entries(detailTabs)
      .map(([key, [title, image]]) =>
        btn(
          "residentTab:" + key,
          title,
          (guide?.id === r.id &&
          key === (guidingBasket ? "inventory" : "activities") &&
          tab !== key
            ? questCue(assignmentArt(guide.job))
            : icon(image)) +
            "<span>" +
            title +
            "</span>",
        ).replace(
          "<button ",
          "<button " +
            (key === tab
              ? 'aria-current="page" '
              : guide?.id === r.id &&
                  key === (guidingBasket ? "inventory" : "activities")
                ? 'class="return-activities" '
                : ""),
        ),
      )
      .join("");
    const content =
      tab === "companion" ? companionPanel(p,r,btn) :
      tab === "equipment"
        ? residentKit(p, r, btn, thumb, guidingBasket)
        : tab === "inventory"
          ? residentInventory(p, r) + carried(p,r)
          : tab === "skills"
            ? skills(p, r)
            : activityPanel(p, r, btn, guide);
    return (
      '<div id="resident-' +
      r.id +
      '" class="resident-card person-sheet' +
      (guide?.id === r.id ? " job-guide" : "") +
      '">' +
      '<div class="person-head">' +
      btn("townPage:roster", "Back to residents", icon(ChevronLeft)) +
      residentPortrait(r.sprite, p, r) +
      "<div><strong>" +
      r.name +
      '</strong> <span class="duty">' +
      residentStatus(visibleStatus(p, r)) +
      "</span><small>" +
      (r.job === "idle" && !r.specialty
        ? ""
        : role(r) + " · Lv " + skillLevel(r) + " · ") +
      '<span title="' +
      (traitTip[r.trait] ?? "") +
      '">' +
      r.trait +
      "</span></small>" +
      (!r.specialty && jobUnlocked(p, r.preferred)
        ? "<small>Prefers " + workerJobs[r.preferred] + "</small>"
        : "") +
      '</div><div class="home-actions">' +
      locate(p, home, btn) +
      btn("homes:" + r.id, "Change home for " + r.name, icon(ArrowRightLeft)) +
      "</div></div>" +
      picker +
      (r.need || r.stress
        ? '<small class="town-need">' +
          (r.need || "Recovering") +
          " · " +
          r.stress +
          "% stress</small>"
        : "") +
      (r.handoffSite !== undefined && r.job === "build"
        ? '<small class="learning-tip">Finishing this site before resting.</small>'
        : !r.escort &&
            !r.wounded &&
            shift(t, r.bed) === "Rest" &&
            ["Resting", "Going home"].includes(r.status)
          ? '<small class="learning-tip">Morning shift starts in ' +
            Math.ceil((dayTicks - (t % dayTicks)) / 20) +
            "s.</small>"
          : "") +
      (r.assignment ? btn("regionalRecall::"+r.id, r.assignment.returning ? "Returning home" : "Recall "+r.assignment.role,undefined,r.assignment.returning?"On the way":"") : "")+
      residentVitals(p, r, btn, tab, guidingBasket) +
      '<nav class="person-tabs" aria-label="Resident details">' +
      tabs +
      "</nav>" +
      content +
      "</div>"
    );
  }
  const available = people.filter(availableWorker).length;
  const unassigned = people.filter((a) =>
    a.specialty
      ? !p.specialists.includes(a.specialty)
      : !prioritiesOf(a).length,
  ).length;
  const beds = p.buildings.reduce((sum, b) => sum + homeCapacity(b), 0);
  const ownHome = playerHome(p);
  const occupied = people.filter((a) => a.bed).length + Number(!!ownHome);
  const forecast = foodForecast(p);
  const progress = townProgress(p);
  const reward = nextTownReward(p);
  const metric = (
    key: string,
    label: string,
    value: number | string,
    sprite: string,
    tip: string,
  ) =>
    `<div class="roll-total" data-metric="${key}" data-tip="${tip}" aria-label="${tip}">
       ${art(sprite)}<div><b>${value}</b><small>${label}</small></div>
    </div>`;
  const summary = `<div class="resident-overview roll-totals">
    <div class="town-level">
      ${art(settlementArt(p))}
      <div><div><strong>Town · Lv ${progress.level}</strong><b>${progress.current} / ${progress.required} XP</b></div>
      <progress aria-label="Town experience" value="${progress.current}" max="${progress.required}"></progress>
      ${reward ? `<small>${reward}</small>` : ""}</div>
      ${btn("inventory", "Inventory", art("farm-1"))}
    </div>
    <div class="roll-counts">
    ${metric("population", "Population", people.length + 1, "hero0", people.length + 1 + " people including you")}
    ${metric("beds", "Beds", occupied + "/" + beds, bedIcon(p), occupied + " of " + beds + " beds occupied")}
    ${metric("unassigned", "Unassigned", unassigned, "npc5", unassigned + " residents without a job or workplace")}
    ${metric("available", "Available", available, "avatar-hammer", available + " idle workers available now")}
    ${metric("food", "Food", p.storage.food, "mushroom", p.storage.food + " food stored")}
    ${metric("arrows", "Arrows", p.arrows, "kit-arrows", p.arrows + " arrows stored")}
    </div>
    <div class="town-at-glance">
      ${storageOverview(p)}
      <span data-metric="net" data-tip="Production minus meals per day">${art("kit-basket")}
      ${forecast.net > 0 ? "+" : ""}${forecast.net} meals/day · ${Number.isFinite(forecast.days) ? forecast.days.toFixed(1) + " days left" : "Sustainable"}</span>
    </div>
    ${p.campaign ? (ownHome ? `<div class="own-home">${art(ownHome.kind === "tent" ? "tent" : "house")}Your bed · ${ownHome.kind === "tent" ? "Tent" : "Cottage"} #${structureUid(ownHome)}</div>` : '<small class="town-need">You need a bed.</small>') : ""}
    </div>`;
  const guest = visitor(p, t);
  const visiting = guest
    ? '<div class="gate-offer">' +
      residentPortrait(guest.sprite) +
      "<div><b>" +
      guest.name +
      " · East gate</b><small>" +
      invitation(p, t, "settler").checks.map(requirementIcon).join("") +
      "</small></div>" +
      (guest.until ? Math.ceil((guest.until - t) / 20) + "s" : "") +
      "</div>"
    : !people.length && gateOpen(p)
      ? "<p>" +
        (p.arrival
          ? "A settler is on the way."
          : "Finish a tent to welcome Fern.") +
        "</p>"
      : "";
  const urgent = people
    .filter((a) => a.need || a.stress)
    .sort((a, b) => b.stress - a.stress);
  const alerts =
    (urgent.length
      ? '<div class="town-alert">' +
        urgent.length +
        (urgent.length === 1 ? " needs attention " : " need attention ") +
        btn(
          "findResident:" + urgent[0].id,
          urgent[0].name + " · " + (urgent[0].need || "Recovering"),
        ) +
        "</div>"
      : "") +
    (p.departure ? '<div class="town-alert">' + p.departure + "</div>" : "");
  const pages = Math.ceil(people.length / workersPerPage);
  const pager =
    pages > 1
      ? '<div class="roster-pager">' +
        btn(
          "roster:" + Math.max(0, current - 1),
          "Previous",
          icon(ChevronLeft),
          current ? "" : "First page",
        ) +
        "<b>" +
        (current + 1) +
        " / " +
        pages +
        "</b>" +
        btn(
          "roster:" + (current + 1),
          "Next",
          icon(ChevronRight),
          current === pages - 1 ? "Last page" : "",
        ) +
        "</div>"
      : "";
  const list = people
    .slice(current * workersPerPage, (current + 1) * workersPerPage)
    .map((a) => {
      const guided = guide?.id === a.id;
      const job = role(a);
      const priorities = a.specialty ? [] : prioritiesOf(a);
      const schedule =
        priorities.length > 1
          ? " · " + priorities.map((k) => workerJobs[k]).join(" → ")
          : "";
      return (
        '<div id="resident-' +
        a.id +
        '" class="roll-entry' +
        (guided ? " guided-row" : "") +
        '">' +
        btn(
          "findResident:" + a.id,
          a.name + " · " + (a.companion ? "Companion · " : "") + job + schedule,
          residentPortrait(a.sprite, p, a) +
            "<span><strong>" +
            a.name +
            "</strong><small>" +
            (a.companion ? "Companion · " + residentStatus(a.status) : guided
              ? guide.job === "basket"
                ? guide.tip
                : "Assign " + workerJobs[guide.job as Job]
              : a.need || residentStatus(visibleStatus(p, a))) +
            '</small></span><span class="roll-role">' +
            (a.specialty ? art(a.specialty === "flint" ? "copper" : a.specialty) : jobIcon(a.job)) +
            job +
            (schedule
              ? `<small class="priority-count" title="${priorities.map((k) => workerJobs[k]).join(" → ")}">${priorities.indexOf(a.job) + 1 || "–"}/${priorities.length}</small>`
              : "") +
            "</span>" +
            (guided ? questCue(assignmentArt(guide.job)) : icon(ChevronRight)),
        ) +
        locate(p, byUid.get(a.home), btn) +
        "</div>"
      );
    })
    .join("");
  return (
    summary +
    alerts +
    visiting +
    '<div class="resident-list">' +
    list +
    "</div>" +
    pager
  );
}
function pose(
  dx: number,
  dy: number,
  distance: number,
  moving: boolean,
  action = "",
  phase = 0,
) {
  const side = !!action || Math.abs(dx) > 1.7 * Math.abs(dy);
  const frame: Frame = {
    view: side ? "side" : dy < 0 ? "back" : "front",
    step: moving ? [1, 0, -1, 0][Math.floor(distance / 18) % 4] : 0,
    action,
    phase,
  };
  return { frame, left: side && dx < 0 };
}

export function residentPose(r: Resident, t: number) {
  const tool =
    r.status === "Chopping"
      ? "axe"
      : r.status === "Mining"
        ? "pick"
        : r.status === "Foraging"
          ? "gather"
          : "";
  if (r.status === "Building" || r.status === "Repairing")
    return pose(r.dx, r.dy, r.walk, r.moving, "hammer", hammerPhase(t));
  const crafting = ["Crafting", "Splitting", "Sawing", "Tanning", "Farming"].includes(r.status);
  const phase = crafting ? t % 12 : 12 - (r.cool - t);
  const action = phase >= 0 && phase < 8 ? (crafting ? "gather" : tool) : "";
  return pose(r.dx, r.dy, r.walk, r.moving, action, action ? phase : 0);
}

// Keep visitors within reach of their fixed conversation point. They turn to
// face the player when approached, otherwise they take a few steps and rest.
export function visitorPose(
  origin: Point,
  player: Player,
  t: number,
  settler: boolean,
) {
  const near = Math.hypot(origin.x - player.x, origin.y - player.y) < 115;
  const elapsed = settler ? t - player.arrival : t + Math.abs(origin.x);
  let x = origin.x,
    y = origin.y,
    dx = 0,
    dy = 1,
    walk = 0;
  if (elapsed < 0) {
    x -= elapsed * 1.4;
    y += elapsed * 0.15;
    dx = -1;
    dy = 0.15;
    walk = 112 + elapsed * 1.4;
  } else if (!near) {
    const f = elapsed % 200;
    const offset =
      f < 20 ? f : f < 80 ? 20 : f < 120 ? 100 - f : f < 180 ? -20 : f - 200;
    x += offset;
    y += offset * 0.18;
    dx = f < 20 || f >= 180 ? 1 : f >= 80 && f < 120 ? -1 : 0;
    if (dx) {
      dy = dx * 0.18;
      walk = elapsed * 1.6;
    }
  } else {
    dx = player.x - x;
    dy = player.y - y;
  }
  return { at: { x, y }, ...pose(dx, dy, walk, walk !== 0) };
}
