import { kitName } from "./armory";
import { staffReason, type Assignment } from "./regional-staff";
import type { World, Player } from "./world";
import { publicTitle } from "./public-works";
import { place } from "./geography";
export function staffPanel(
  w: World,
  p: Player,
  id: number,
  role: Assignment["role"],
) {
  const site = w.publicWorks.sites.find((s) => s.id === id);
  if (!site) return "<p>This site is gone.</p>";
  return (
    `<h3>${publicTitle[site.kind]} · ${place(site.zone)}</h3>
 <p>${role === "guard" ? "Guards defend everyone nearby. Equip a weapon in Town first." : "A merchant keeps your stall open during trading hours while you’re away."} Workers pack up to two meals from home. Provide a camp and stocked supply shed nearby for longer shifts.</p>` +
    (p.residents
      .filter((r) => !r.specialty)
      .map((r) => {
        const why = staffReason(w, p, id, r, role);
        const a = r.assignment;
        return `<div class="public-heading"><div><strong>${r.name}</strong> · ${r.hp} HP · ${r.kit.weapon ? kitName(r.kit.weapon) : "Unarmed"}<br>
 ${a ? a.role + " · " : ""}${r.status} · ${place(r.escort?.zone ?? p.name)}</div>
 ${
   a
     ? `<button data-op="regionalRecall::${r.id}" ${a.returning ? "disabled" : ""}>${a.returning ? "Returning" : "Recall"}</button>`
     : `<button data-op="assignRegional:${role}:${r.id}" ${why ? "disabled" : ""}>${why || "Assign " + role}</button>`
 }</div>`;
      })
      .join("") || "<p>Recruit a worker first.</p>")
  );
}
