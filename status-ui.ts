import { Skull, BedDouble, HeartPulse, Utensils, Sun } from "lucide";
import { icon } from "./icons";
import { fatigue, hungerRate, injuryRate, rates, type Vitals } from "./clock";
import type { Player } from "./world";
import "./status.css";

const pct = (value: number) => Math.round(value * 100) + "%";
const loss = (value: number) => "−" + pct(1 - value);
export function conditions(v: Vitals) {
  const rest = fatigue(v.rest, v.refreshed),
    food = hungerRate(v.hunger),
    health = injuryRate(v.hp);
  const effects = [];
  if (
    "poisonTicks" in v &&
    typeof v.poisonTicks === "number" &&
    v.poisonTicks > 0
  )
    effects.push({
      key: "poison",
      title: "Poisoned",
      image: Skull,
      brief: Math.ceil(v.poisonTicks / 20) + "s",
      detail:
        "Lose 1 HP every 2 seconds. Another sting refreshes the 10-second timer.",
    });
  if (health < 1 && v.hp > 0)
    effects.push({
      key: "health",
      title: v.hp <= 15 ? "Critical" : "Injured",
      image: HeartPulse,
      brief: loss(health) + " damage",
      detail:
        loss(health) +
        " work and damage." +
        ("militia" in v
          ? " Recovers at home when safe and fed."
          : " Heal with food or sleep while fed."),
    });
  if (food < 1)
    effects.push({
      key: "hunger",
      title:
        v.hunger === 0 ? "Starving" : v.hunger <= 10 ? "Very hungry" : "Hungry",
      image: Utensils,
      brief: loss(food) + " pace",
      detail:
        loss(food) +
        " work, movement and damage." +
        (v.hunger ? "" : " Lose 1 HP every 5s down to 1 HP."),
    });
  if (rest.work !== 1)
    effects.push({
      key: "rest",
      title: v.rest === 0 ? "Spent" : rest.name,
      image: rest.work > 1 ? Sun : BedDouble,
      brief: rest.work > 1 ? "+5% work" : loss(rest.work) + " work",
      detail:
        rest.work > 1
          ? "+5% gathering and crafting."
          : [
              loss(rest.work) + " work",
              loss(rest.move) + " movement",
              ...(rest.damage < 1 ? [loss(rest.damage) + " damage"] : []),
              ...(rest.recovery > 1 ? ["+40% attack recovery time"] : []),
            ].join(" · "),
    });
  return effects;
}
export function statusDetails(v: Vitals) {
  const active = conditions(v);
  if (!active.length || v.hp <= 0) return "";
  const combined = rates(v);
  return `<section class="condition-list" aria-label="Active effects">${active
    .map(
      (e) =>
        `<div>${icon(e.image)}<span><b>${e.title}</b> · ${e.detail}</span></div>`,
    )
    .join("")}
    ${active.length > 1 ? `<small>Combined · Work ${pct(combined.work)} · Movement ${pct(combined.move)} · Damage ${pct(combined.damage)}</small>` : ""}
  </section>`;
}

// Display one short cue at a time. Use real time so pausing or speeding up the
// simulation never leaves a label over the map or skips the announcement.
let lastPlayer = -1,
  previous = new Map<string, string>(),
  pending: string[] = [],
  until = 0;
export function statusCue(p: Player, reset = false) {
  if (reset || p.id !== lastPlayer || p.dead || p.sleepUntil) {
    lastPlayer = p.id;
    previous.clear();
    pending = [];
    until = 0;
    if (p.dead || p.sleepUntil) return "";
  }
  const active = conditions(p),
    now = performance.now();
  const current = new Map(active.map((e) => [e.key, e.title]));
  pending = pending.filter((k) => current.has(k));
  for (const [key, title] of current) {
    if (previous.get(key) === title) continue;
    pending = pending.filter((k) => k !== key);
    pending.push(key);
    if (pending.length === 1) until = now + 3400;
  }
  previous = current;
  if (now >= until && pending.length) {
    pending.shift();
    until = now + 3400;
  }
  const e =
    active.find((effect) => effect.key === "poison") ??
    active.find((effect) => effect.key === pending[0]);
  if (!e) return "";
  return `<span class="condition-cue ${e.key}" role="status">${icon(e.image)} ${e.title} · ${e.brief}</span>`;
}
