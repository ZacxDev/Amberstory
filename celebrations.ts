import { paintedName } from "./material-art";
import { carryingMilestones } from "./inventory";
import { townReward } from "./town";
import { Crown } from "lucide";
import { icon } from "./icons";
import { levelEffects, type LevelEffects } from "./level-effects";
import { celebrateSound } from "./audio";
import { prize, rewardText, type QuestId } from "./quest-rewards";
import type { Skill } from "./progression";
import "./celebrations.css";

export type Celebration =
  | { kind: "quest"; id: QuestId }
  | { kind: "player"; level: number }
  | { kind: "town"; townId: number; name: string; level: number }
  | { kind: "skill"; skill: Skill; name: string; level: number };

const themes: Record<Skill, [string, string]> = {
  logging: ["avatar-axe", "+1 wood per tree"],
  mining: ["avatar-pickaxe", "+1 stone or ore per deposit"],
  archery: ["kit-bow", "+2 ranged damage"],
  hunting: ["boar", "More damage against game and a closer approach"],
  processing: ["flint-knife", "Faster field dressing and better yields"],
  throwing: ["pebble", "Stronger, faster and more accurate throws"],
  looting: ["trail-open", "Better chance of extra supplies"],
  combat: ["avatar-spear", "+3 attack damage"],
  foraging: ["mushroom", "+1 food per harvest"],
  carrying: ["logs", "+1 pack slot"],
  leadership: ["house", "Expedition experience"],
  beekeeping: ["beehive", "Shorter bee pursuit"],
  fitness: ["grass", "Faster rolls and jumps"],
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const queue: Celebration[] = [];
const layer = document.createElement("div");
layer.id = "celebrations";
layer.setAttribute("popover", "manual");
layer.setAttribute("aria-live", "polite");
layer.setAttribute("aria-atomic", "true");
document.body.append(layer);
const origin = document.createElement("div");
origin.className = "reward-origin";
origin.setAttribute("aria-hidden", "true");
const banner = document.createElement("div");
banner.className = "reward-banner";
layer.append(origin, banner);
let busy = false;
let timeout: number | undefined;
let hero: { x: number; y: number } | undefined;

export function xpOrigin(quest: boolean) {
  if (quest && layer.dataset.celebration === "quest") {
    const r = banner.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.bottom - 15 };
  }
  return hero ?? { x: innerWidth / 2, y: innerHeight / 2 };
}

export function followHero(x: number, y: number) {
  hero = { x, y };
  if (busy) origin.style.transform = `translate(${x}px,${y}px)`;
}
const leaf = `<svg aria-hidden="true" viewBox="0 0 48 52"><path d="M23 50l.3-14-12 1 2-5L1 21l5-1-1-9 9 4 2-4 4 6-2-12 4 2L24 0l5 8 4-3-3 13 5-7 2 4 8-4-2 9 4 1-12 11 2 5-12-1 .5 14z" fill="currentColor" stroke="#89330c" stroke-width="1.5" stroke-linejoin="round"/><path d="M24 37V9m0 21L10 18m14 12 14-12M10 28l14 5 14-5" fill="none" stroke="#ffef9c" stroke-width="1.6"/></svg>`;

function decorate(fx: LevelEffects) {
  const { tier, milestone, strength } = fx;
  layer.dataset.tier = String(tier);
  layer.classList.toggle("milestone", milestone);
  layer.style.setProperty("--radiance", String(strength));
  if (!tier) return;
  const crest = document.createElement("div");
  crest.className = "reward-crest";
  crest.setAttribute("aria-hidden", "true");
  const gem = tier >= 3 ? icon(Crown) : "✦";
  const side = "✦".repeat(Math.min(4, tier - 1));
  crest.innerHTML = `<span>${side}</span><i>${gem}</i><span>${side}</span>`;
  banner.append(crest);
  if (tier >= 2) {
    for (const direction of ["left", "right"]) {
      const wing = document.createElement("div");
      wing.className = "reward-wing " + direction;
      wing.setAttribute("aria-hidden", "true");
      wing.innerHTML = leaf.repeat(Math.min(4, tier - 1));
      banner.append(wing);
    }
  }
}
function burst(fx: LevelEffects, skill: boolean) {
  const { tier, milestone, strength, particles } = fx;
  const size = (skill ? 0.65 : 1) * (1 + strength * 0.62);
  origin.style.setProperty("--burst-size", String(size));
  origin.innerHTML =
    '<div class="reward-shine"></div><div class="reward-ring"></div><div class="reward-ring echo"></div>';
  if (tier) {
    const rays = document.createElement("div");
    rays.className = "reward-rays";
    rays.style.setProperty(
      "--ray-step",
      360 / (12 + Math.min(20, tier * 2)) + "deg",
    );
    origin.prepend(rays);
  }
  if (milestone) {
    const wave = document.createElement("div");
    wave.className = "reward-ring reward-wave";
    origin.append(wave);
  }
  const colors = skill
    ? ["#5cd58c", "#cbffb0", "#fffbbe", "#92eda3", "#86ffe3", "#fff9ea"]
    : ["#ffab21", "#fffab6", "#fff1a9", "#ec6423", "#ffdf68", "#fff9ea"];
  for (let i = 0; i < particles; i++) {
    const particle = document.createElement("i");
    const angle = i * 2.4,
      radius = (75 + (i % 6) * 18) * size;
    particle.className = "reward-particle";
    particle.innerHTML = i % 3 === 0 ? leaf : "✦";
    particle.style.color = colors[i % 6];
    const x = Math.cos(angle) * radius;
    const y = -95 + Math.sin(angle) * radius * 0.74;
    const spin = i % 2 === 0 ? 1 : -1;
    const late = milestone && i % 4 === 1;
    const frames: Keyframe[] = [
      { transform: "translate(0,-8px) scale(.1)", opacity: 0 },
      { opacity: 1, offset: 0.12 },
    ];
    if (tier >= 2) {
      // Sweep outwards on a curved path as the light rises from the player.
      const turn = spin * (0.45 + strength);
      frames.push({
        transform: `translate(${Math.cos(angle + turn) * radius * 0.68}px,${-60 + Math.sin(angle + turn) * radius * 0.45}px) rotate(${spin * 60}deg)`,
        offset: 0.29,
      });
    }
    frames.push(
      {
        transform: `translate(${x}px,${y}px) rotate(${spin * 130}deg) scale(1)`,
        opacity: 1,
        offset: 0.52,
      },
      {
        transform: `translate(${x * 1.4}px,${y + 70}px) rotate(${spin * 340}deg) scale(.5)`,
        opacity: 0,
      },
    );
    particle.animate(frames, {
      duration: (1500 + (i % 5) * 170) * (skill ? 0.66 : 1),
      delay: 65 + (i % 7) * 56 + (late ? (skill ? 500 : 900) : 0),
      fill: "both",
      easing: "ease-out",
    });
    origin.append(particle);
  }
}
function trail(selector: string, color: string) {
  const target = document.querySelector(selector)?.getBoundingClientRect();
  if (!target?.width) return;
  const from = banner.getBoundingClientRect();
  const x = from.left + from.width / 2,
    y = from.bottom - 15,
    dx = target.left + target.width / 2 - x,
    dy = target.top + target.height / 2 - y;
  for (let i = 0; i < 7; i++) {
    const star = document.createElement("i");
    star.className = "reward-mote";
    star.style.cssText = `left:${x}px;top:${y}px;color:${color}`;
    layer.append(star);
    star.animate(
      [
        { transform: "scale(.1)", opacity: 0 },
        {
          transform: `translate(${dx * 0.35}px,${dy * 0.35 - 44}px)`,
          opacity: 1,
          offset: 0.42,
        },
        { transform: `translate(${dx}px,${dy}px) scale(.4)`, opacity: 0 },
      ],
      { delay: 900 + i * 45, duration: 600, fill: "both", easing: "ease-in" },
    );
  }
}
function showNext() {
  let event = queue.shift();
  // A pending town reveal belongs to the town where the milestone happened.
  while (
    event?.kind === "town" &&
    document.getElementById("town-xp")?.dataset.town !== String(event.townId)
  )
    event = queue.shift();
  if (!event) {
    busy = false;
    return;
  }
  busy = true;
  layer.dataset.celebration = event.kind;
  const fx =
    event.kind === "quest" ? undefined : levelEffects(event.kind, event.level);
  const duration = fx?.duration ?? 1950;
  if (event.kind === "quest") {
    const reward = prize(event.id);
    banner.innerHTML = `<small>Quest complete</small><strong>${reward.title}</strong><b>${rewardText(event.id)}${reward.supplies ? " · In storage" : ""}</b>`;
  } else if (event.kind === "town") {
    const reward = townReward(event.level);
    banner.innerHTML = `<small></small><strong><img alt="">Town Level ${event.level}</strong>${reward ? "<b>Unlocked · " + reward + "</b>" : ""}`;
    banner.querySelector("img")!.src =
      document.querySelector<HTMLImageElement>("#town-xp img")!.src;
    banner.querySelector("small")!.textContent = event.name;
  } else if (event.kind === "player") {
    banner.innerHTML = `<small>Level up</small><strong>${leaf}Level ${event.level}${leaf}</strong>`;
  } else {
    let [sprite, perk] = themes[event.skill];
    if (
      event.skill === "carrying" &&
      !carryingMilestones.includes(event.level)
    ) {
      const next = carryingMilestones.find((level) => level > event.level);
      perk = next
        ? "Next pack slot at level " + next
        : "All Carrying slots unlocked";
    }
    banner.innerHTML = `<img alt="" src="/art/${paintedName(sprite)}.webp"><div><small>Skill up</small><strong>${event.name} · Level ${event.level}</strong><b>${event.skill === "leadership" && [3,8].includes(event.level) ? "+1 companion slot" : event.skill === "fitness" && event.level > 11 ? "Fitness training" : event.skill === "beekeeping" && event.level > 11 ? "Beekeeping mastery" : perk}</b></div>`;
  }
  if (fx) decorate(fx);
  if (layer.showPopover) layer.showPopover();
  celebrateSound(event.kind, fx);
  if (!reduced.matches) {
    // Give the skill name and perk the extra time, keeping the entrance short.
    const skill = event.kind === "skill";
    banner.animate(
      [
        { opacity: 0, transform: "translateY(20px) scale(.7)" },
        { opacity: 1, transform: "translateY(-4px) scale(1.06)", offset: skill ? 0.06 : 0.15 },
        { opacity: 1, transform: "none", offset: skill ? 0.1 : 0.24 },
        { opacity: 1, transform: "none", offset: skill ? 0.92 : 0.82 },
        { opacity: 0, transform: "translateY(-24px) scale(.96)" },
      ],
      { duration, easing: skill ? "linear" : "ease-out" },
    );
    if (fx && (event.kind !== "skill" || fx.tier > 0))
      burst(fx, event.kind === "skill");
    if (event.kind === "player" || event.kind === "town") {
      const bar = document.getElementById(event.kind + "-xp")!;
      bar.animate(
        [
          { boxShadow: "0 0 2px #ffe076" },
          { boxShadow: "0 0 18px 6px #ffcb45" },
          { boxShadow: "0 0 2px #ffe076" },
        ],
        { duration: 800, iterations: 3 },
      );
    } else if (event.kind === "quest") {
      const r = prize(event.id);
      if (r.gold) trail('header [title="gold"]', "#ffdf55");
      if (r.supplies) trail('footer [data-op="town"]', "#ffda67");
      if (r.unlock) trail('footer [data-op="inventory"]', "#ffd971");
    }
  }
  timeout = window.setTimeout(clearBanner, duration);
}

function clearBanner() {
  clearTimeout(timeout);
  layer.hidePopover?.();
  delete layer.dataset.celebration;
  delete layer.dataset.tier;
  layer.classList.remove("milestone");
  banner.getAnimations().forEach((a) => a.cancel());
  origin.replaceChildren();
  banner.replaceChildren();
  layer.querySelectorAll(".reward-mote").forEach((el) => el.remove());
  showNext();
}

export function resetCelebrations(townOnly = false) {
  for (let i = queue.length - 1; i >= 0; i--)
    if (!townOnly || queue[i].kind === "town") queue.splice(i, 1);
  if (busy && (!townOnly || layer.dataset.celebration === "town"))
    clearBanner();
}
export function refreshTownBanner(src: string) {
  if (layer.dataset.celebration === "town")
    banner.querySelector("img")!.src = src;
}
export function celebrate(event: Celebration) {
  if (document.hidden) return;
  queue.push(event);
  if (!busy) showNext();
}
