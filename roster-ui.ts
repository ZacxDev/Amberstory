import { workerJobs, type Resident } from "./residents";
import { fieldLabels } from "./party";
import { place, region } from "./geography";
import { jobUnlocked } from "./unlocks";
import { residentPortrait } from "./resident-ui";
import type { Player } from "./world";
import { portrait } from "./creator";
import {playerAppearance,residentAppearance} from "./player-appearance";
import "./roster.css";

import { founderId } from "./character-control";
export { founderId };
const founderFace = portrait();
export function activeId(p: Player) {
  return p.controlledCharacterId ?? founderId;
}
export function members(p: Player) {
  return p.founder && activeId(p) !== founderId
    ? [p.founder, ...p.residents]
    : p.residents;
}
export function canLead(r: Resident) {
  return !r.controlled && !r.fallen && !r.wounded && r.hp > 0;
}
export function cycle(p: Player, step: number) {
  const ids = [founderId, ...p.residents.map((r) => r.id)];
  const start = ids.indexOf(activeId(p));
  const able = new Set(
    members(p)
      .filter(canLead)
      .map((r) => r.id),
  );
  for (let n = 1; n < ids.length; n++) {
    const id = ids[(start + n * step + ids.length) % ids.length];
    if (able.has(id)) return id;
  }
}

type Button = (
  key: string,
  label: string,
  content?: string,
  reason?: string,
) => string;
export function switchButton(r: Resident, btn: Button) {
  return r.controlled
    ? btn("roster", "Switch character")
    : !r.hp || r.fallen
      ? btn("helpMember:" + r.id, "Rescue " + r.name, "Rescue")
      : btn(
          "lead:" + r.id,
          "Take control of " + r.name,
          "Take control",
          canLead(r) ? "" : "Recovering",
        );
}
export function founderJobs(p: Player, field: boolean) {
  return field ? (p.founder?.fieldJobs ?? []) : (p.founder?.priorities ?? []);
}
function jobList(p: Player, field: boolean, btn: Button) {
  const jobs = founderJobs(p, field);
  const scope = field ? "field" : "town";
  const labels: Record<string, string> = field ? fieldLabels : workerJobs;
  const options = Object.keys(labels).filter(
    (k) => k !== "idle" && (field || jobUnlocked(p, k)),
  );
  const order = jobs
    .map(
      (job, i) =>
        "<li><b>" +
        (i + 1) +
        " · " +
        labels[job] +
        "</b>" +
        btn(
          "raiseJob:" + scope + ":" + job,
          "Move " + labels[job] + " up",
          "↑",
          i === 0 ? "At top" : "",
        ) +
        btn("dropJob:" + scope + ":" + job, "Remove " + labels[job], "×") +
        "</li>",
    )
    .join("");
  return (
    '<div class="founder-jobs"><strong>' +
    (field ? "In the field" : "In town") +
    "</strong>" +
    (order ? "<ol>" + order + "</ol>" : "<small>No duties assigned</small>") +
    "<div>" +
    options
      .filter((k) => !jobs.some((j) => j === k))
      .map((k) =>
        btn("addJob:" + scope + ":" + k, "Add " + labels[k], "+ " + labels[k]),
      )
      .join("") +
    "</div></div>"
  );
}

export function rosterPanel(p: Player, btn: Button) {
  function card(r?: Resident) {
    const active = !r || !!r.controlled;
    const hp = active ? p.hp : r.hp;
    const name = r?.name ?? "Founder";
    const zone = active ? p.zone : (r.escort?.zone ?? p.name);
    const fallen = !hp || (!active && r.fallen);
    const status = fallen ? "Fallen" : active ? "Playing" : r.status;
    const founder = !r ? playerAppearance(p) : r.id === founderId ? residentAppearance(r.sprite, p, r) : undefined;
    const icon = founder
      ? founderFace(founder.look, founder.gear)
      : residentPortrait(r!.sprite, p, r);
    const rescue =
      r && !active && !fallen
        ? '<button aria-pressed="' +
          !!r.rescue +
          '" data-op="rescueDuty:' +
          r.id +
          '">' +
          (r.rescue ? "✓ " : "") +
          "Rescue first</button>"
        : "";
    return (
      '<div class="member-row ' +
      (active ? "is-active" : fallen ? "is-fallen" : "") +
      '">' +
      icon +
      "<div><strong>" +
      name +
      "</strong> · " +
      hp +
      " HP<small>" +
      place(region(zone)) +
      (zone.includes("/") ? " · Inside" : "") +
      " · " +
      status +
      "</small></div>" +
      '<div class="member-actions">' +
      rescue +
      (!active ? switchButton(r, btn) : "") +
      (r && fallen
        ? btn("locateMember:" + r.id, "Locate " + name, "Map")
        : "") +
      "</div></div>"
    );
  }
  return (
    '<div class="roster-intro">Switch to a member where they are. Their gear and skills stay with them. Rescue first puts aid ahead of regular work.</div>' +
    (members(p).some((r) => !r.hp)
      ? "<p>Bring one food in your pack to revive a fallen member. Select Rescue to approach them or mark their region.</p>"
      : "") +
    '<div class="member-list">' +
    card(activeId(p) === founderId ? undefined : p.founder) +
    p.residents.map((r) => card(r)).join("") +
    "</div>" +
    (!p.residents.length
      ? "<p>Invite your first resident to share control.</p>"
      : "") +
    (activeId(p) !== founderId
      ? '<h3>Founder priorities</h3><p>Add duties in order. Use ↑ to raise a priority or × to remove it.</p><div class="founder-grid">' +
        jobList(p, false, btn) +
        jobList(p, true, btn) +
        "</div>"
      : "")
  );
}
