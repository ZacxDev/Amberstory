import { townProgress, townLevel, nextTownReward } from "./town";
import { Meter } from "./xp-meter";
import { settlementArt } from "./settlement";
import {
  celebrate,
  resetCelebrations,
  refreshTownBanner,
} from "./celebrations";
import { questIds, type QuestId } from "./quest-rewards";
import {
  playerProgress,
  skillNames,
  skillProgress,
  type Skill,
} from "./progression";
import type { Player } from "./world";

const labels: Record<Skill, string> = {
  mining: "Mining",
  logging: "Logging",
  combat: "Combat",
  archery: "Archery",
  throwing: "Throwing",
  hunting: "Hunting", processing: "Processing",
  looting: "Looting",
  carrying: "Carrying",
  fitness: "Fitness",
  foraging: "Foraging",
  beekeeping: "Beekeeping",
  leadership: "Leadership",
};
const playerBar = document.querySelector<HTMLElement>("#player-xp")!;
const tip = document.querySelector<HTMLElement>("#xp-tooltip")!;
const flashes = document.querySelector<HTMLElement>("#skill-gains")!;
let lastPlayer: Player["id"] | undefined;
let previous: Player["skills"];

const player = new Meter(
  playerBar,
  playerProgress,
  "#73f4ff",
  ({ level, current, required, percent }, total) => {
    const fraction = Number(percent.toFixed(1)) + "%";
    playerBar.querySelector("b")!.textContent = "Lv " + level;
    playerBar.querySelector("small")!.textContent = fraction;
    tip.innerHTML = `<strong>Level ${level} · ${fraction}</strong><br>${current} / ${required} XP this level<br>${required - current} XP to level ${level + 1}<br>${total} total XP`;
  },
);

const skills = new Map<Skill, { meter: Meter; timer: number }>();
function clearSkill(skill: Skill) {
  const item = skills.get(skill);
  if (!item) return;
  clearTimeout(item.timer);
  item.meter.reset(item.meter.target);
  item.meter.bar.remove();
  skills.delete(skill);
}

function skillFlash(skill: Skill, total: number, quest: boolean) {
  let item = skills.get(skill);
  if (!item) {
    const el = document.createElement("div");
    el.className = "skill-gain";
    el.id = "gain-" + skill;
    el.setAttribute("role", "progressbar");
    el.setAttribute("aria-label", labels[skill]);
    el.innerHTML =
      '<div><b></b><span></span></div><div class="xp-track"><i></i></div>';
    flashes.append(el);
    const start = previous[skill];
    const meter = new Meter(
      el,
      total=>skillProgress(total,skill),
      "#baff82",
      ({ level, current, required }, value) => {
        el.querySelector("b")!.textContent = labels[skill] + " · Lv " + level;
        el.querySelector("span")!.textContent = "+" + (value - start) + " XP";
        el.setAttribute(
          "aria-valuetext",
          labels[skill] + ": " + current + " of " + required + " XP",
        );
      },
    );
    meter.reset(start);
    item = { meter, timer: 0 };
    skills.set(skill, item);
  }
  item.meter.gain(total, quest);
  clearTimeout(item.timer);
  item.timer = window.setTimeout(() => clearSkill(skill), 3200);
}

const townBar = document.querySelector<HTMLElement>("#town-xp")!;
const townIcon = townBar.querySelector("img")!;
let townId: number | undefined;
let townName = "";
const townMeter = new Meter(
  townBar,
  (xp) => townProgress({ townXP: xp }),
  "#ffca53",
  ({ level, current, required }, total) => {
    townBar.querySelector("b")!.textContent = townName + " · Lv " + level;
    townBar.querySelector("small")!.textContent =
      current + " / " + required + " XP";
    townBar.setAttribute(
      "aria-valuetext",
      `${townName} · Level ${level} · ${current} of ${required} XP`,
    );
    const next = nextTownReward({ townXP: total });
    townBar.title = `${townName} · ${total} total town XP\n${required - current} XP to level ${level + 1}${next ? "\n" + next : ""}`;
  },
);

function paintTown(town: Player | undefined, initial: boolean, quest: boolean) {
  const switched = town?.id !== townId;
  if (switched || initial) {
    resetCelebrations(true);
    townBar.getAnimations().forEach((a) => a.cancel());
    townBar.hidden = !town;
    townId = town?.id;
    if (!town) {
      delete townBar.dataset.town;
      townMeter.reset(0);
    }
  }
  if (!town) return;
  const src = "/art/" + settlementArt(town) + ".webp";
  if (townIcon.getAttribute("src") !== src) {
    townIcon.src = src;
    refreshTownBanner(src);
  }
  if (switched || initial || townName !== town.name) {
    townBar.dataset.town = String(town.id);
    townName = town.name;
    return townMeter.reset(town.townXP);
  }
  if (town.townXP === townMeter.target) return;
  const level = townLevel(town);
  if (level > townLevel({ townXP: townMeter.target }))
    celebrate({ kind: "town", townId: town.id, name: town.name, level });
  townMeter.gain(town.townXP, quest);
}

const seen = new Set<QuestId>();
export function paintExperience(
  p: Player,
  town: Player | undefined,
  initial = false,
) {
  const baseline = initial || lastPlayer !== p.id;
  if (baseline) {
    resetCelebrations();
    playerBar.getAnimations().forEach((a) => a.cancel());
    seen.clear();
    for (const id of questIds)
      if (Object.hasOwn(p.questHistory, id)) seen.add(id);
    lastPlayer = p.id;
    player.reset(p.xp);
    previous = { ...p.skills };
    for (const skill of skills.keys()) clearSkill(skill);
  }
  let quest = false;
  for (const id of questIds) {
    if (seen.has(id) || !Object.hasOwn(p.questHistory, id)) continue;
    seen.add(id);
    if (p.questHistory[id]! >= 0) {
      quest = true;
      celebrate({ kind: "quest", id });
    }
  }
  if (player.target !== p.xp) {
    const level = playerProgress(p.xp).level;
    if (level > playerProgress(player.target).level)
      celebrate({ kind: "player", level });
    player.gain(p.xp, quest);
  }
  paintTown(town, baseline, quest);
  for (const k of skillNames) {
    if (p.skills[k] > previous[k]) {
      skillFlash(k, p.skills[k], quest);
      const level = skillProgress(p.skills[k],k).level;
      if (level > skillProgress(previous[k],k).level)
        celebrate({ kind: "skill", skill: k, name: labels[k], level });
    } else if (p.skills[k] < previous[k]) clearSkill(k);
    previous[k] = p.skills[k];
  }
}
