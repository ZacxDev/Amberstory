import { Zap } from "lucide";
import { icon } from "./icons";
import type { Player } from "./world";

const bolt = icon(Zap);
export function staminaMeter(p: Player, t: number) {
  const value = Math.ceil(p.stamina ?? 100);
  const counter = p.counterUntil > 0 && p.counterUntil >= t;
  const guarding = p.guardSince !== undefined;
  const cost =
    p.lastCost && t >= p.lastCost.at && t - p.lastCost.at < 16
      ? "−" + p.lastCost.amount
      : "";
  const label = counter
    ? "Counter!"
    : guarding
      ? "Guard"
      : value < 10
        ? "Tired"
        : cost;
  const left = Math.max(0, p.meleeReady - t);
  const angle = left
    ? Math.round(360 * (1 - left / Math.max(1, p.meleeReady - p.meleeStart)))
    : 360;
  return `<div data-vitals class="bar stamina-meter" role="meter" aria-label="Stamina" aria-valuenow="${value}" aria-valuemin="0" aria-valuemax="100" tabindex="0" data-tip="Stamina · ${value} / 100 · Rest or walk between attacks and work to recover." data-low="${value < 22}">
    <i style="width:${value}%"></i>${bolt}
    ${label ? '<span class="effort-state" data-counter="' + counter + '">' + label + "</span>" : ""}
    ${left ? '<span class="melee-arc" role="img" aria-label="Melee ready in ' + (left / 20).toFixed(2) + ' seconds" style="--charge:' + angle + 'deg"></span>' : ""}
  </div>`;
}
