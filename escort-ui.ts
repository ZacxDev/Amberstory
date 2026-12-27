import { explored } from "./fog";
import { region } from "./geography";
import { nextExit, place } from "./geography";
import { Heart, Navigation } from "lucide";
import { art, icon } from "./icons";
import { residentPortrait } from "./resident-ui";
import type { Resident } from "./residents";
import { doors, type Player } from "./world";
import { revivalFood } from "./escort";
import "./escort.css";

export function escortDestination(p: Player, r: Resident,w?:import("./world").World) {
  const zone = r.escort?.zone;
  if (!zone) return;
  if (zone === p.zone)
    return { at: r, key: (r.hp ? "escort-" : "revive-") + r.id };
  const kind = nextExit(p.zone, zone,w);
  const door = doors(p,w).find((d) => d.kind === kind);
  if (door) return { at: door, key: kind };
}

export function escortPanel(p: Player, map = false) {
  const rows = p.residents.flatMap((r) => {
    if(!map&&r.starvingTicks&&!r.escort)return [`<small class="leaving-warning">${r.name} is starving · Stock the shelves before they leave</small>`];
    if (!r.escort || (!map && (r.companion || (r.assignment && r.hp)))) return [];
    const zone = r.escort.zone;
    if (map && !explored(p, region(zone))) return [];
    const hp = r.hp + " / 100 HP";
    const action =
      zone === p.zone
        ? r.hp
          ? "Walk to " + r.name
          : "Revive " + r.name + " · Bring " + revivalFood + " food"
        : "Follow the trail to " + r.name;
    const cost = r.hp ? "" : art("mushroom") + " × " + revivalFood;
    const location = zone === p.name ? "Home" : place(zone);
    const details = r.leavingFor!==undefined ? `<small>${r.status} · Follow to protect them or offer a meal</small>` : map
      ? `<small>${r.hp ? (r.assignment?r.status:r.companion ? "Companion" : "Walking home") : "Downed · Bring food"} · ${Math.round(r.x)}, ${Math.round(r.y)}</small>`
      : "";
    return [
      `<button data-op="escort:${r.id}" class="escort-row${r.hp ? "" : " downed"}" aria-label="${action} · ${location} · ${hp}">
      ${residentPortrait(r.sprite,p,r)}
      <span><b>${r.name}</b> · ${location}
      <span class="escort-health">${icon(Heart)} ${r.hp} <progress max="100" value="${r.hp}"></progress>${cost}</span>
      ${details}</span>${icon(Navigation)}</button>`,
      ...(r.leavingFor!==undefined&&zone===p.zone?[`<button class="offer-meal" data-op="offerMeal:${r.id}">Offer a meal to ${r.name}</button>`]:[]),
    ];
  });
  if (!rows.length) return "";
  return (map ? "<h3>Travelling residents</h3>" : "") + rows.join("");
}
