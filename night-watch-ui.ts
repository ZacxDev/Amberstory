import { timeAt } from "./clock";
import { nightRisk } from "./night-risk";
import { nocturnal } from "./night";
import {
  safetyReport,
  lightSources,
  townSamples,
  protectedBy,
} from "./lighting";
import { brokenEquipment, defenseWeapon, kitName } from "./armory";
import { buildingMaxHP } from "./raids";
import {
  plans,
  dist,
  interactionReach,
  type Site,
  type Kind,
  type Player,
  type World,
} from "./world";
import { art } from "./icons";
import {
  repairCost,
  rebuildCost,
  salvageCost,
  repairReason,
  rebuildReason,
  clearReason,
} from "./night-damage";
import { requirements } from "./material-ui";
import { roomArt } from "./rooms";
import "./night-watch.css";

const local = (p: Player) =>
  p.residents.filter(
    (r) => !r.escort || (r.companion && r.escort.zone === p.name),
  );
const attackers = (w: World, p: Player) =>
  w.mobs.filter((m) => m.zone === p.name && m.hp > 0 && nocturnal(m)).length;
export function attackSummary(w: World, p: Player) {
  const count = attackers(w, p);
  if (!count) return "";
  const hurt = local(p).filter((r) => r.wounded || !r.hp).length;
  return (
    count +
    " night attacker" +
    (count === 1 ? "" : "s") +
    " · " +
    hurt +
    " wounded"
  );
}
export function watchAlert(w: World, p: Player) {
  const status = attackSummary(w, p);
  if (status)
    return `<button data-op="raid" class="watch-alert">${art("status-alarm")}${status}</button>`;
  return p.lastWatch && p.watchNotice > w.t
    ? `<button data-op="watchReport" class="watch-alert dawn">${art("fieldbook")}Night watch report · Day ${p.lastWatch.day}</button>`
    : "";
}
function report(p: Player) {
  const a = p.lastWatch;
  if (!a) return "";
  return `<div class="watch-report" tabindex="-1"><strong>Night watch report · Day ${a.day}</strong>
 <div class="watch-totals">${[
   [a.sightings, "Arrivals"],
   [a.kills, "Defeated"],
   [a.glass, "Nightglass"],
   [a.wounded.length, "Wounded"],
   [a.broken, "Weapons broken"],
   [a.damaged.length, "Buildings hit"],
   [a.destroyed.length, "Destroyed"],
 ]
   .map(([n, title]) => `<span><b>${n}</b> ${title}</span>`)
   .join("")}</div></div>`;
}
export function nightWatch(w: World, p: Player) {
  const risk = nightRisk(w, p),
    { night, deep } = timeAt(w.t);
  const { coverage, unlitHomes } = safetyReport(w, p);
  const lights = lightSources(w, p.name, !night);
  const pressure =
    risk.day === 1
      ? 0
      : Math.ceil(
          (100 * townSamples.filter((s) => !protectedBy(lights, s)).length) /
            townSamples.length,
        );
  const home = local(p);
  const sentries = home.filter(
    (r) => !r.escort && (r.job === "guard" || r.job === "archer"),
  );
  const active = sentries.filter((r) => !r.wounded && r.hp);
  const militia = home.filter(
    (r) =>
      !r.escort &&
      r.militia &&
      !sentries.includes(r) &&
      !r.wounded &&
      r.hp &&
      !defenseWeapon(r).unarmed,
  );
  const status = attackSummary(w, p);
  const alerts = home.flatMap((r) => {
    const down = r.wounded || !r.hp,
      broken = brokenEquipment(r);
    const fists =
      (sentries.includes(r) ||
        r.militia ||
        (r.fieldJobs?.includes("defend") && r.companion)) &&
      defenseWeapon(r).unarmed;
    if (!down && !broken && !fists) return [];
    const label = down
      ? "Wounded"
      : (broken ? "Broken " + kitName(broken) : "") +
        (fists
          ? (broken ? " · " : "") + (status ? "Fighting unarmed" : "Unarmed")
          : "");
    return [
      `<button class="watch-person" data-op="${down ? "helpWounded" : "watchKit"}:${r.id}">${art(down ? "status-heal" : "status-guard")}<span><b>${r.name}</b> · ${label}</span><small>${down ? "1 food" : "Equipment"} ›</small></button>`,
    ];
  });
  const why = `${risk.residents} residents × 3 · ${risk.buildings} productive buildings × 2 · Town +${(risk.townLevel - 1) * 2} · Player +${Math.min(5, Math.floor(risk.playerLevel / 5))}`;
  const cap =
    pressure === 0
      ? "No new visitors"
      : risk.day === 2
        ? "First visitors · 1 maximum"
        : `Up to ${risk.normal} at dusk · ${risk.deep} in deep night`;
  return `<div class="watch-card">
 <div class="watch-title">${art("moon")}<strong>Night watch</strong><span tabindex="0" data-tip="${why}">${risk.label} · ${risk.score}</span></div>
 <div class="watch-readiness"><div>${art("lamppost")} <b>${coverage}%</b> lit</div><div>${art("status-guard")} <b>${active.length}/${sentries.length}</b> ready</div><div>${art("kit-woodenSpear")} <b>${militia.length}</b> militia</div></div>
 <strong>${cap}</strong>
 <small>${risk.day === 1 ? "First night protected" : night ? (deep ? "Deep night" : "Night") + " · Threat fixed at dusk" : "Forecast · Threat updates at dusk"} · Deep night 02:00–05:00</small>
 <small>${coverage === 100 ? "Light prevents new spawns, but existing attackers remain." : pressure + "% spawn pressure · " + unlitHomes + " unlit " + (unlitHomes === 1 ? "home" : "homes")}</small>
 ${status ? `<b class="watch-danger">${status}</b>` : ""}
 <div class="watch-links"><button data-op="lighting">View lighting</button><button data-op="townPage:defense">Manage defenders</button></div>
 ${alerts.join("")}</div>${report(p)}`;
}
export const siteKey = (b: Site) => b.uid ?? b.x + "," + b.y;
export function damagedSites(p: Player, confirm?: string | number) {
  const atHome = p.zone === p.name;
  function card(site: Site, i: number, ruin: boolean) {
    const title = plans[site.kind as Kind][0],
      hp = buildingMaxHP(site);
    const why = ruin ? rebuildReason(p, site) : repairReason(p, site);
    const clear = ruin ? clearReason(p, site) : "";
    const cost = ruin ? rebuildCost(site) : repairCost(site);
    const recovery = ruin ? salvageCost(site) : undefined;
    const walk = !atHome || dist(site, p) >= interactionReach;
    const suffix = site.kind + ":" + i;
    return `<div class="damage-site" data-damage="${siteKey(site)}">
 ${art(ruin ? "foundation" : roomArt(site.kind))}<div><strong>${title} · ${ruin ? "Rubble" : hp - (site.raidDamage ?? 0) + " / " + hp + " HP"}</strong>
 ${requirements(p, cost)}
 ${
   walk
     ? `<button data-op="${atHome ? (ruin ? "walkRubble" : "walkDamage") + ":" + suffix : "home"}">${atHome ? "Walk over" : "Return home"}</button>`
     : `<button data-op="${ruin ? "rebuildSite" : "repairSite"}:${suffix}" ${why ? "disabled" : ""}>${ruin ? "Rebuild" : "Repair"}</button>
 ${why ? "<small>" + why + "</small>" : ""}
 ${ruin ? (confirm === siteKey(site) ? `<div class="clear-confirm">Remove these ruins permanently? Recover ${recovery!.wood} wood and ${recovery!.stone} stone.<br><button data-op="cancelClear">Keep</button> <button data-op="clearRubble:${suffix}" ${clear ? "disabled" : ""}>Confirm clear</button>${clear ? "<small>" + clear + "</small>" : ""}</div>` : `<button data-op="askClear:${suffix}">Clear…</button>`) : ""}`
 }
 </div></div>`;
  }
  const rows =
    (p.rubble ?? []).map((b, i) => card(b, i, true)).join("") +
    p.buildings.map((b, i) => (b.raidDamage ? card(b, i, false) : "")).join("");
  return rows
    ? `<div class="damage-list"><h3>Repairs and rebuilding</h3>${rows}</div>`
    : "";
}
