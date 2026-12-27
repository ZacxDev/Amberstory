import { type World, type Player, dist } from "./world";
import { dayTicks, timeText } from "./clock";
import { place } from "./geography";
import {
  actorId,
  people,
  person,
  inReach,
  type Person,
} from "./social-identity";
import {
  opinion,
  personality,
  reputation,
  descriptions,
  type Incident,
} from "./social";
import { aidReason, cooperation } from "./social-command";
import { civilianReason } from "./civilian";
import { residentPortrait } from "./resident-ui";
import { contacts } from "./rooms";
import "./social.css";

const escape = (t: string) =>
  t
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const role = (t: Person) =>
  (
    ({
      food: "Forager",
      wood: "Woodcutter",
      idle: "Resident",
      farm: "Farmer",
      tower: "Guard",
      market: "Merchant",
      forge: "Smith",
      stone: "Quarrier",
      craft: "Crafter",
    }) as Record<string, string>
  )[t.role] ?? t.role.charAt(0).toUpperCase() + t.role.slice(1);
const code = (id: string) => id.replaceAll(":", "/");
const button = (op: string, title: string, why = "", style = "") =>
  `<button class="${style}" data-op="${op}" ${why ? `disabled data-tip="${escape(why)}"` : ""}>${title}</button>`;
const portrait = (w: World, t: Person) => {
  const sprite =
    t.resident?.sprite ??
    contacts.find((c) => c.kind === t.contact)?.sprite ??
    (t.contact === "moss"
      ? "npc8"
      : t.contact === "traveler"
        ? "npc4"
        : "npc5");
  return residentPortrait(t.role === "Founder" ? "hero0" : sprite, w.players[t.town], t.resident);
};
export type SocialPage = {
  id: string;
  mode: "people" | "journal" | "profile";
  confirm?: string;
  detail?: boolean;
};
export const socialPage: SocialPage = { id: "", mode: "people" };
export function socialTabs(active: string) {
  return `<div class="soc-tabs">${[
    ["diplomacy", "Towns"],
    ["people", "Relationships"],
    ["journal", "Journal"],
  ]
    .map(([k, v]) =>
      button("socialTab:" + k, v, "", k === active ? "current" : ""),
    )
    .join("")}</div>`;
}
export function socialLink(w: World, p: Player, id: string) {
  if (!id || actorId(p) === id) return "";
  const target = person(w, id);
  if (!target) return "";
  return `<div class="social-link">${button("person:" + code(id), `<b>${escape(target.name)}</b> · ${opinion(w, id, actorId(p)).label} <span>Relationships ›</span>`)}</div>`;
}
const description = (e: Incident) =>
  escape(e.actorName) + " " + descriptions[e.kind] + " " + escape(e.targetName);
function memories(
  w: World,
  active: string,
  all: Person[],
  filter = "",
  share = "",
) {
  const records = w.social.memories[active] ?? [];
  return records
    .slice()
    .reverse()
    .flatMap((m) => {
      const e = w.social.events.find((event) => event.id === m.id);
      if (!e || (filter && e.actor !== filter && e.target !== filter))
        return [];
      const reporter =
        all.find((t) => t.id === m.via)?.name ??
        w.social.events.find((o) => o.actor === m.via)?.actorName ??
        "a traveler";
      const origin =
        m.source === "direct"
          ? "Personal"
          : m.source === "witness"
            ? "Witnessed"
            : m.source === "corroborated"
              ? "Independently confirmed"
              : (m.source === "report" ? "Report from " : "Rumor via ") +
                escape(reporter);
      const mayShare =
        share &&
        !["work", "trade", "chat"].includes(e.kind) &&
        ![e.target, e.actor].includes(share);
      if (share && !mayShare) return [];
      return [
        `<div class="soc-record" data-social-record><small>Day ${1 + Math.floor(e.t / dayTicks)} · ${timeText(e.t)} · ${escape(place(e.zone))}</small>
     <b>${description(e)}</b><span>${origin}${m.confidence < 100 ? " · " + m.confidence + "% confidence" : ""}</span>
     ${mayShare ? button("socialTell:" + code(share) + ":" + m.id, "Tell them") : ""}</div>`,
      ];
    })
    .slice(0, share ? 4 : 32)
    .join("");
}
function attitude(w: World, t: Person, actor: string) {
  const view = opinion(w, t.id, actor);
  if (!t.hp) return "Downed · Needs help";
  const reason = w.social.events
    .slice()
    .reverse()
    .find(
      (e) =>
        e.actor === actor &&
        e.target === t.id &&
        ["harm", "betray", "repair", "rescue", "promise"].includes(e.kind),
    );
  if (reason?.kind === "repair")
    return "“I appreciate the gesture. It takes time to put things right.”";
  if (reason?.kind === "harm") return "“You hurt me. I haven’t forgotten.”";
  if (reason?.kind === "betray")
    return "“You promised me food. I waited all day.”";
  if (reason?.kind === "rescue") return "“You came back for me. Thank you.”";
  if (reason?.kind === "promise") return "“You kept your word. That matters.”";
  if (view.fear >= 42) return "“Please keep your distance.”";
  if (view.trust <= -16) return "“I won’t risk going with you.”";
  if (view.trust < 0) return "“After what happened, I need time to trust you.”";
  if (view.affection >= 40)
    return "“I’m glad you came. What can I do for you?”";
  if (view.respect >= 25) return "“You’ve earned my respect.”";
  if (view.trust >= 15) return "“I know I can count on you.”";
  return "“What news do you bring?”";
}
function profile(w: World, p: Player, t: Person, all: Person[]) {
  const actor = actorId(p),
    id = code(t.id),
    view = opinion(w, t.id, actor);
  const near = inReach(p, t);
  const reason = cooperation(w, t.id, actor);
  const obligation = w.social.promises.find((task) => task.actor === actor);
  const pledge = obligation?.target === t.id;
  const personal = t.town === p.id && !!t.resident && !t.controlled;
  const act = (op: string, name: string, why = "", style = "") =>
    button(op + ":" + id, name, why, style);
  const score = (
    k: "affection" | "trust" | "respect" | "fear",
    name: string,
  ) => {
    const value = view[k],
      tone = value < 0 || k === "fear" ? "#ac573c" : "#477853";
    return `<div><span>${name}</span><b>${socialPage.detail ? value : value < 0 ? (k === "trust" ? "Distrust" : "Dislike") : Math.abs(value) < 10 ? "Low" : Math.abs(value) < 30 ? "Some" : Math.abs(value) < 60 ? "Strong" : "Very high"}</b><i><em style="width:${Math.abs(value)}%;background:${tone}"></em></i></div>`;
  };
  const danger = t.hp ? "civilianAttack" : "civilianFinish";
  const blocked = civilianReason(w, p, t, danger);
  const ask = near && t.hp && personal ? aidReason(w, p, t) : "";
  const spoken = memories(w, actor, all, t.id);
  const last = spoken || "<small>No shared memories yet.</small>";
  const conversation = t.hp
    ? `<div class="soc-actions">${act("socialChat", "Talk", reason)}${act("socialNews", "Ask for news", reason)}
   ${!t.controlled ? act("socialGift", "Give a meal", p.food ? "" : "Carry a meal") : ""}
   ${personal ? act("socialAid", "Ask for food", ask) : ""}
   ${!t.controlled ? (pledge ? act("socialRepay", "Deliver promised meal", p.food ? "" : "Carry a meal") : act("socialPromise", "Promise a meal", obligation ? "One outstanding promise at a time" : "")) : ""}
   ${!t.controlled && (view.fear || view.trust < 0 || view.affection < 0) ? act("socialAtone", "Make amends · 2 meals", p.food < 2 ? "Carry two meals" : "") : ""}
 </div>${reason || ask ? `<small>${escape(reason || ask)}</small>` : ""}`
    : act(
        "civilianRevive",
        "Revive · 1 meal",
        civilianReason(w, p, t, "civilianRevive"),
      );
  const conflict =
    w.pvp === undefined &&
    !t.controlled &&
    near &&
    !p.zone.includes("/") &&
    (t.contact || t.resident)
      ? socialPage.confirm === danger
        ? `<div class="soc-danger"><b>${t.hp ? "Attack " : "Permanently kill "}${escape(t.name)}?</b>
  <p>${t.hp ? "This will hurt them. Witnesses can spread the story and guards may intervene." : "This person will never return. A successor can take over an essential role."}</p>
  ${act(danger, t.hp ? "Confirm attack" : "Confirm permanent death", blocked, "danger")}${act("socialCancel", "Cancel")}</div>`
        : `<div class="soc-bottom">${act("socialConfirm", t.hp ? "Hostile action…" : "Permanent death…", blocked, "danger")}${blocked ? "<small>" + escape(blocked) + "</small>" : ""}</div>`
      : "";
  const here = t.zone === p.zone && t.room === p.roomId;
  const share = near && t.hp ? memories(w, actor, all, "", t.id) : "";
  return `<div class="soc-profile">
  <div class="soc-id">${portrait(w,t)}<div><h3>${escape(t.name)}</h3><small>${escape(role(t))} · ${personality(w, t.id)} · ${escape(place(t.zone))}</small></div><b>${view.label}</b></div>
  <div class="soc-scores">${score("affection", "Affection")}${score("trust", "Trust")}${score("respect", "Respect")}${score("fear", "Fear")}</div>
  <div class="soc-meta">${button("socialDetails", socialPage.detail ? "Hide values" : "Show values")}<span>How ${escape(t.name)} sees you</span></div>
  ${near ? `<div class="soc-talk">${attitude(w, t, actor)}</div>${conversation}` : here ? act("socialWalk", "Walk over") : "<p>Meet in " + escape(place(t.zone)) + " to talk.</p>"}
  <h4>Shared history</h4>${last}
  ${share ? "<h4>Pass on news</h4>" + share : ""}
  ${conflict}
 </div>`;
}
export function socialPanel(w: World, p: Player) {
  const all = people(w),
    actor = actorId(p),
    me = all.find((n) => n.id === actor);
  const page = socialPage,
    who = all.find((n) => n.id === page.id);
  const obligation = w.social.promises.find((t) => t.actor === actor);
  const active = `<div class="soc-you">Playing as <b>${escape(me?.name ?? p.name)}</b> · ${p.food} meals
 ${obligation ? `<br>Meal promised to ${escape(all.find((t) => t.id === obligation.target)?.name ?? "a traveler")} · due day ${1 + Math.floor(obligation.due / dayTicks)} at ${timeText(obligation.due)}` : ""}</div>`;
  let body = "";
  if (page.mode === "journal") {
    body = `<input type="search" class="soc-search" placeholder="Search names, places or events" aria-label="Search personal history">
   ${memories(w, actor, all) || "<p>Talk to someone nearby to start your journal.</p>"}`;
  } else if (page.mode === "profile") {
    body = who
      ? profile(w, p, who, all)
      : "<p>This person is no longer here. Your journal retains your memories.</p>";
  } else {
    const known = new Set((w.social.memories[actor] ?? []).map((m) => m.via));
    for (const e of w.social.events)
      if (e.target === actor || e.actor === actor) {
        known.add(e.actor);
        known.add(e.target);
      }
    const list = all.filter(
      (t) =>
        t.id !== actor &&
        (!t.contact || t.town < 0 || t.town === p.id) &&
        (t.town === p.id ||
          inReach(p, t) ||
          known.has(t.id) ||
          t.zone === p.zone),
    );
    list.sort(
      (a, b) =>
        Number(!inReach(p, a)) - Number(!inReach(p, b)) ||
        Number(a.zone !== p.zone) - Number(b.zone !== p.zone) ||
        dist(p, a) - dist(p, b),
    );
    body =
      '<h4>Local reputation</h4><div class="soc-rep">' +
      w.players
        .map((t) => {
          const rep = reputation(w, t.id, actor);
          return `<div><small>${escape(t.name)}</small><b>${rep.label}</b><small>${rep.known} opinions</small></div>`;
        })
        .join("") +
      '</div><h4>People</h4><div class="soc-list">' +
      list
        .map((t) => {
          const label = t.hp ? opinion(w, t.id, actor).label : "Downed";
          return button(
            "person:" + code(t.id),
            `${portrait(w,t)}<span><b>${escape(t.name)}</b><small>${escape(role(t))} · ${inReach(p, t) ? "Nearby" : escape(place(t.zone))}</small></span><em>${label}</em>`,
          );
        })
        .join("") +
      "</div>";
  }
  return (
    socialTabs(page.mode === "journal" ? "journal" : "people") +
    `<div class="soc-body">${active}${body}</div>`
  );
}
