import { names, place } from "./geography";
import { rivalIntent, rivalEvents, rivalGoals, forestReserve } from "./rivals";
import { rivalStock } from "./rival-report";
import type { Player, World } from "./world";
import "./rival-panel.css";

const text = (s: string) =>
  s.replace(/[&<>]/g, (c) =>
    c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;",
  );
export function rivalPanel(w: World, viewer: Player) {
  const solo = w.pvp === undefined;
  const town = (p: Player) => {
    const intent = solo
      ? rivalIntent(p)
      : (p as Player & { rivalView?: ReturnType<typeof rivalIntent> })
          .rivalView;
    const location = (zone: string) =>
      zone.startsWith(p.name + "/")
        ? "Indoors"
        : zone === p.name
          ? "At home"
          : viewer.discoveries.includes(zone)
            ? place(zone)
            : "Away";
    const action = intent?.action ?? "Assessing";
    const reason = intent?.reason ?? "Checking town supplies";
    const destination = intent?.destination
      ? " → " + location(intent.destination)
      : "";
    const subject = intent?.resource ? " · " + intent.resource : "";
    let details = "";
    if (solo) {
      const stock = rivalStock(p),
        goals = rivalGoals(p, w);
      const history = rivalEvents(p)
        .slice(-3)
        .reverse()
        .map((e) => {
          const label =
            e.event === "harvest"
              ? "Gathered " + e.to
              : e.event === "fall"
                ? "Fell in combat"
                : e.event === "respawn"
                  ? "Returned after falling"
                  : e.event === "knockback"
                    ? "Knocked back " + e.distance + " units"
                    : "Travel to " + location(e.to);
          return "<li>Tick " + e.tick + " · " + text(label) + "</li>";
        })
        .join("");
      details = `<small>Supplies held / target · ${p.projects.length} projects</small>
      <dl>${(["food", "wood", "stone", "fiber"] as const).map((k) => `<div><dt>${k}</dt><dd class="${stock[k] < goals[k] ? "short" : ""}">${stock[k]} / ${goals[k]}</dd></div>`).join("")}</dl>
      <small>HP ${p.hp} · Hunger ${p.hunger} · Rest ${Math.round(p.rest)}% · Axe ${p.toolCondition.axe?.hp ?? 0} · Pick ${p.toolCondition.pickaxe?.hp ?? 0}</small>
      ${history ? "<ul>" + history + "</ul>" : ""}`;
    }
    return `<article><strong>${text(names[p.id])} · ${text(location(p.zone))}</strong>
    <div>${text(action + subject + destination)} · ${text(reason)}</div>${details}</article>`;
  };
  const rivals = w.players.filter((p) => p.bot);
  if (!rivals.length) return "";
  const forest =
    solo && viewer.discoveries.includes("Deepwood") ? forestReserve(w) : null;
  return `<details class="rival-panel"><summary>Rival decisions</summary>
   ${rivals.map(town).join("")}
   ${forest ? `<p>Whisperwood · ${forest.standing} of ${forest.total} trees standing. Rivals leave at least ${forest.floor} standing when gathering.</p>` : ""}</details>`;
}
