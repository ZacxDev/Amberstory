import { art } from "./icons";
import { stationProgress } from "./station-xp";
import { stationUpgrade } from "./station-upgrade";
import { isWorks, worksArt, worksName } from "./works";
import { plans, type Player, type Site, type Kind } from "./world";
import "./station-menu.css";

export function stationHeader(p: Player, b: Site) {
  const name = isWorks(b.kind) ? worksName(b) : plans[b.kind as Kind][0];
  const { level, percent, current, required, bonus } = stationProgress(b);
  const benefits =
    bonus > 0
      ? ["+" + Number((100 * bonus).toFixed(2)) + "% crafting speed"]
      : [];
  const badge = benefits.length
    ? `<button type="button" class="station-benefits" data-tip="${benefits.join(" · ")}" aria-expanded="false">Lv ${level}</button>`
    : `<strong>Lv ${level}</strong>`;
  return `<section class="bench-head" data-required="${required}" data-work-level="${level}" data-site-id="${b.uid ?? 0}">
    ${art(worksArt(b))}
    <div class="bench-summary">
      <b>${name}</b><small>Tier ${b.level}</small>
      <div class="station-level">${badge}
        <div class="station-xp" role="progressbar" aria-label="Station experience" aria-valuenow="${current}" aria-valuemax="${required}"><i style="width:${percent}%"></i></div>
      </div>
    </div>${stationUpgrade(p, b)}
  </section>`;
}
