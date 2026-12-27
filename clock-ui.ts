import { seasonText } from "./seasons.ts";
import { fullnessLimit, fasting, durationBonus } from "./food-skills.ts";
import { pantryPanel } from "./pantry.ts";
import { vitalIcon } from "./field-controls";
import {statusDetails} from "./status-ui";
import { Moon, Sun } from "lucide";
import { icon } from "./icons";
import { playerActivity, effortRates, fitnessSaving } from "./activity";
import {
  timeAt,
  timeText,
  dayTicks,
  hourTicks,
  daylightTicks,
  calendarDate,
  fatigue,
} from "./clock";
import { bedRate, nearBed, sleepDuration, sleepReason } from "./sleep";
import { safetyReport } from "./lighting";
import { hungerInterval } from "./needs";
import { art } from "./icons";
import type { World, Player } from "./world";
import "./clock.css";

const phaseArt = (t: number) =>
  ({
    Sunrise: "sunrise",
    Morning: "day-cloud",
    Afternoon: "sun",
    Sunset: "sunset",
    Night: "moon",
    "Deep night": "midnight",
    Predawn: "sunrise",
  })[timeAt(t).phase] ?? "sun";
const percent = (rate: number) => Math.round((rate - 1) * 100);
export function restDescription(p: Player) {
  const r = fatigue(p.rest,p.refreshed);
  return (
    r.name +
    " · " +
    (p.rest >= 50
      ? r.work > 1
        ? "+5% gathering and crafting"
        : "Normal pace"
      : percent(r.work) +
        "% work · " +
        percent(r.move) +
        "% movement · " +
        percent(r.damage) +
        "% damage" +
        (r.recovery > 1 ? " · 40% longer attack recovery" : ""))
  );
}
export const restMeter = (p: Player) =>
  `<div tabindex="0" class="rest-meter" data-vitals data-tip="Rest · ${Math.ceil(p.rest)} / 100 · ${restDescription(p)}" role="meter" aria-label="Rest" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.ceil(p.rest)}"><i style="width:${Math.ceil(p.rest)}%"></i>${vitalIcon("rest")}</div>`;
// Never expose a partially decoded icon, including when switching phases
// on a slow link. The dial and its button stay mounted across time updates.
const phases = new Map<string, HTMLImageElement>();
for (const key of [
  "sunrise",
  "day-cloud",
  "sun",
  "sunset",
  "moon",
  "midnight",
]) {
  const img = new Image();
  img.alt = "";
  img.src = "/art/" + key + ".webp";
  phases.set(key, img);
}
function face(key: string, night: boolean) {
  const img = phases.get(key)!;
  return img.complete && img.naturalWidth ? art(key) : icon(night ? Moon : Sun);
}
export function paintClock(root: HTMLElement, w: World, p: Player) {
  const c = timeAt(w.t);
  const remaining = c.night
    ? dayTicks - c.sinceDawn
    : daylightTicks - c.sinceDawn;
  const minute = Math.floor(c.sinceDawn / 25);
  const voting = w.players.some((a) => a.sleepVote);
  const key = c.night ? "moon" : "sun",
    img = phases.get(key)!;
  const marker = [
    c.day,
    minute,
    Number(img.complete),
    voting,
    p.sleepVote,
    p.sleepUntil,
  ].join("/");
  if (root.dataset.sample === marker) return;
  root.dataset.sample = marker;
  if (!root.firstChild)
    root.innerHTML =
      '<button data-op="calendar"><span class="dial"></span><small></small></button>';
  const button = root.firstElementChild as HTMLButtonElement;
  button.setAttribute(
    "aria-label",
    calendarDate(w.t-w.spring) +
      " · " +
      c.phase +
      " · " +
      Math.ceil(remaining / 1200) +
      " min until " +
      (c.night ? "dawn" : "night"),
  );
  const dial = button.querySelector<HTMLElement>(".dial")!;
  const progress = c.night ? (c.sinceDawn-daylightTicks)/(dayTicks-daylightTicks) : c.sinceDawn/daylightTicks;
  dial.classList.toggle("night",c.night);
  dial.style.setProperty("--sky-x", (progress*64+18)+"%");
  dial.style.setProperty("--sky-y", (84-55*Math.sin(Math.PI*progress))+"%");
  button.dataset.tip = timeText(w.t)+" · "+button.getAttribute("aria-label");
  if (dial.firstChild !== img) {
    if (img.complete && img.naturalWidth) dial.replaceChildren(img);
    else if (dial.dataset.phase !== key) dial.innerHTML = face(key, c.night);
    dial.dataset.phase = key;
  }
  button.querySelector("small")!.textContent = "Day " + c.day;
  const extra = p.sleepVote
    ? p.sleepUntil
      ? "Wake"
      : "Cancel vote"
    : voting
      ? "Sleep vote"
      : "";
  if (button.nextElementSibling?.textContent !== extra) {
    button.nextElementSibling?.remove();
    if (extra)
      button.insertAdjacentHTML(
        "afterend",
        '<button data-op="' +
          (p.sleepVote ? "wake" : "calendar") +
          '">' +
          extra +
          "</button>",
      );
  }
}
export function clockPanel(w: World, p: Player, multi: boolean) {
  const c = timeAt(w.t),
    mode = c.night ? "dawn" : "nap",
    duration = sleepDuration(w, mode),
    inBed = nearBed(w, p);
  const activity = playerActivity(p, w.t);
  const effort = effortRates(p, activity);
  const safety = safetyReport(w, p);
  const guards = p.residents.filter(
    (r) => !r.escort && !r.wounded && r.status !== "Resting" && r.status !== "Going home" && (r.job === "guard" || r.job === "archer"),
  ).length;
  const reason = sleepReason(w, p, mode);
  const drains = Math.floor((duration/durationBonus(p) + p.hungerTicks) / hungerInterval);
  const eat = !fasting(p)&&drains >= p.hunger - 25 && p.storage.food + p.food > 0;
  const afterHunger = Math.max(
    0,
    Math.min(fullnessLimit(p), p.hunger - drains + (eat ? 75 : 0)),
  );
  const rest = Math.min(
    100,
    Math.round(p.rest + (duration / hourTicks) * bedRate(w, p)),
  );
  const waiting = w.players.filter((a) => a.sleepVote).length;
  const title = c.night ? "Sleep until dawn" : "Take a 2-hour nap";
  return `<div class="calendar-panel">
 <div class="calendar-banner">${face(phaseArt(w.t), c.night)}<div><strong>${c.phase} · ${timeText(w.t)}</strong><small>${calendarDate(w.t-w.spring)} · Day ${c.day} overall</small></div></div>
 <div class="sunline"><i style="left:${Math.floor((100 * c.sinceDawn) / dayTicks)}%"></i></div>
 <div class="sun-hours"><span>06:00</span><span>22:00</span><span>06:00</span></div>
 <div class="bed-info">${art("rest-bed")}<div><b>Rest · ${Math.ceil(p.rest)} / 100</b><small>${p.rest < 50 ? "Nap during the day or sleep after 22:00 to recover." : "Work and movement slow below 50 rest."}</small></div></div>
 <p class="season-note">${seasonText(w,p)}</p>
 ${pantryPanel(w,p)}
 ${statusDetails(p)}
 <div class="clock-effort"><strong>${activity}</strong><span>Hunger ×${Number(effort.hunger.toFixed(2))} · Rest drain ×${Number(effort.rest.toFixed(2))}</span>
 <small>Fitness offsets ${Number((fitnessSaving(p) * 100).toFixed(1))}% of extra effort. Hard work and combat use more food and rest.</small></div>
 <div class="night-safety"><strong>Overnight safety</strong><button data-op="lighting">Lighting · L</button>
 <span>${safety.coverage}% town lit</span><span>${safety.unlitHomes} unlit homes</span><span>${guards} on guard duty</span><span>${Number.isFinite(safety.fuelNights) ? safety.fuelNights.toFixed(1) + " nights of fuel" : "No fuel required"}</span></div>
 <small>${c.day === 1 ? "Your first night is sheltered." : safety.coverage < 100 ? "Monsters can emerge in dark areas. Immediate threats wake you." : "The town is lit. Watch for raids and approaching enemies."}</small>
 ${inBed ? `<div class="bed-info">${art("nap-bed")}<div><strong>${bedRate(w, p) === 10 ? "Tent bedroll" : bedRate(w, p) === 16 ? "Cottage with hearth" : "Cottage bed"} · +${bedRate(w, p)} rest/hour</strong><small>Wake at ${timeText(w.t + duration)} · Rest ≈ ${rest} · Hunger ≈ ${afterHunger}${eat ? " · 1 meal" : ""}</small></div></div>` : ""}
 ${multi ? "<p>Every connected player must choose the same rest period at their own bed. " + waiting + " ready.</p>" : ""}
 ${p.sleepVote ? '<button data-op="wake">Cancel rest</button>' : `<button class="sleep-button" data-op="sleep:${mode}" ${reason ? "disabled" : ""}>${title}</button>`}
 ${reason ? "<p>" + reason + "</p>" : "<small>Health recovers gradually while fed. The settlement keeps running.</small>"}
 </div>`;
}
