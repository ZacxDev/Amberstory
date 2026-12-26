import {
  agreement,
  accordReason,
  openCase,
  standing,
  type Agreement,
} from "./diplomacy";
import type { World, Player } from "./world";
import "./diplomacy.css";

const descriptions: [Agreement, string, string][] = [
  ["trade", "Timber trade", "Buy 11 wood for 10 gold. AI buyers pay more."],
  [
    "defense",
    "Mutual defense",
    "No mutual raids. Send 5 arrows per raid if stock and space allow.",
  ],
  ["works", "Joint works", "Help build and repair each other’s projects."],
  [
    "access",
    "Guest access",
    "Bring supplies to their camps and workshops. Storage stays private.",
  ],
];
const escape = (s: string) =>
  s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
export function diplomacyPanel(w: World, p: Player, other: Player) {
  const id = other.id;
  const opinion = standing(w, id, p.id);
  const button = (
    op: string,
    key: string,
    label: string,
    why = other.offline ? "Town offline" : "",
  ) =>
    `<button data-op="${op}:${key}:${id}" ${why ? `disabled data-tip="${escape(why)}" aria-label="${label} · ${escape(why)}"` : ""}>${label}</button>`;
  const claim = openCase(w, p, other);
  const cost = claim?.accepted ? 10 : 15;
  const rows = descriptions
    .map(([key, title, description]) => {
      const deal = agreement(w, p.id, id, key);
      const incoming = deal?.to === p.id;
      const lock = accordReason(w, p, other, key);
      const state = deal?.active
        ? "Active"
        : deal
          ? incoming
            ? "Offered to you"
            : "Waiting for reply"
          : "";
      const controls = deal?.active
        ? button("endAccord", key, "End")
        : deal
          ? incoming
            ? button("accord", key, "Accept") +
              button("rejectAccord", key, "Decline")
            : button("endAccord", key, "Cancel")
          : button("accord", key, other.bot ? "Agree" : "Propose", lock);
      return `<div class="treaty"><div><strong>${title}</strong> ${state ? `<em>${state}</em>` : ""}<small>${description}</small>
    ${!deal && lock ? `<small class="treaty-lock">${escape(lock)}</small>` : ""}</div><span>${controls}</span></div>`;
    })
    .join("");
  return `<div class="town-terms">
   <strong>How ${escape(other.name)} sees your town</strong>
   <dl>${[
     ["Trust", opinion.trust],
     ["Grievances", opinion.grievances],
     ["Trade reliance", opinion.reliance],
     ["Threat", opinion.threat],
   ]
     .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
     .join("")}</dl>
   <small>${opinion.reasons.map(escape).join(" · ") || "No recorded dealings yet."}</small>
   ${
     claim
       ? `<div class="town-claim"><strong>Unsettled grievance</strong><small>${claim.accepted ? "Responsibility accepted." : "Accept responsibility to lower the payment from 15 to 10 gold."}</small>
    ${claim.accepted ? "" : button("responsibility", "", "Accept responsibility")}
    ${button("compensate", "", "Compensate · " + cost + " gold", other.offline ? "Town offline" : p.gold < cost ? "Need " + cost + " gold" : "")}</div>`
       : ""
   }
   ${rows}
 </div>`;
}
