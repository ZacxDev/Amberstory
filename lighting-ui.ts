import { paintedName } from "./material-art";
import { roomArt } from "./rooms";
import { art } from "./icons";
import { available, atHome } from "./inventory";
import { requirements } from "./material-ui";
import { place } from "./geography";
import { nightActivity, localSamples } from "./night";
import { timeAt } from "./clock";
import {
  lightSources,
  surveyCoverage,
  surveyGround,
  regionalGround,
  spawnPressure,
  lightAt,
  nightFuel,
  fuelLimit,
  safetyReport,
  canRefill,
  lampKinds,
  lampPlans,
  lightCostReason,
  isLampKind,
  lampOn,
  type LightSource,
} from "./lighting";
import type { Point, Player, World } from "./world";
import "./lighting.css";

type Send = (op: string, key?: string, i?: number) => void;
const button = (op: string, label: string, why = "") =>
  `<button data-op="${op}" aria-label="${label}${why ? " · " + why : ""}" ${why ? "disabled" : ""}>${label}</button>`;

export function lightingLink(_w: World, p: Player) {
  return `<button class="lighting-link" data-op="lighting" aria-label="Lighting · L">${art("lamppost")}Lighting ${p.lighting.fixtures.length ? "· " + p.lighting.fixtures.length : ""}<kbd>L</kbd></button>`;
}
export function lightingHint(placing: string) {
  const k = placing.slice(6);
  if (!isLampKind(k)) return "";
  const a = lampPlans[k].anchor;
  return (
    (a ? "Aim at the " + a + " base" : "Choose a clear spot") +
    " · " +
    lampPlans[k].label +
    " · Gold protects · Esc cancels"
  );
}

function lightingMap(
  w: World,
  p: Player,
  zone: string,
  sources: LightSource[],
  danger: Point[],
) {
  const townSamples = surveyGround(zone);
  const home = zone === p.name;
  const bounds = home ? "-577 -338 1154 676" : "-942 -585 1884 1170";
  const fixtures = w.players.flatMap((owner) =>
    owner.lighting.fixtures.filter((f) => (f.zone ?? owner.name) === zone),
  );
  const lamps = w.publicWorks.sites.filter(
    (s) => s.zone === zone && s.kind === "lamp" && s.built && s.hp > 0,
  );
  const paths = ["", ""];
  // Elliptical simulation distance becomes a circle in the scaled chart.
  for (const spot of townSamples) {
    const value = lightAt(sources, spot);
    if (value > 0)
      paths[value >= 1 ? 1 : 0] +=
        "M" + (spot.x - 13) + " " + (spot.y - 9) + "h26v19h-26Z";
  }
  const landmarks = home
    ? p.buildings.filter((b) =>
        [
          "house",
          "tent",
          "market",
          "tower",
          "forge",
          "hall",
          "rack",
          "crate",
          "farm",
          "storehouse",
          "bench",
        ].includes(b.kind),
      )
    : [];
  const stamp = (pt: Point, name: string, size: number) =>
    `<image x="${pt.x - size / 2}" y="${pt.y - size * 0.58}" width="${size}" height="${size * 0.72}" href="/art/${paintedName(name)}.webp" />`;
  return `<svg class="light-chart" viewBox="${bounds}" role="img" aria-label="Lighting at night, excluding handheld lights">
 <rect x="-942" y="-585" width="1884" height="1170" fill="#293653"/>
 <path d="${paths[0]}" fill="#bf7230"/><path d="${paths[1]}" fill="#f5c962"/>
 ${home ? '<path d="M-455 -200Q-88 32 2 30T465 166 M2 30L550 265" stroke="#ffefc5" stroke-width="10" opacity=".45" fill="none"/>' : ""}
 ${landmarks.map((b) => stamp(b, roomArt(b.kind), b.kind === "house" || b.kind === "tent" ? 87 : 59)).join("")}
 ${p.zone === zone ? `<circle cx="${p.x}" cy="${p.y}" r="17" fill="#2d907e" stroke="#fffde8" stroke-width="7" />` : ""}
 ${fixtures.map((a) => stamp(a, a.kind, 73)).join("")}
 ${lamps.map((s) => stamp(s, "lamppost", 73)).join("")}
 ${danger.map((a) => `<circle cx="${a.x}" cy="${a.y}" r="32" fill="#b52c2b" stroke="#ffb0a5" stroke-width="6"/>`).join("")}
 </svg>
 <div class="light-legend"><span>Protected</span><span>Dim</span><span>Dark</span><span>Activity</span></div>`;
}
function nights(fuel: number) {
  if (!fuel) return "Empty";
  const percent = Math.floor((fuel * 100) / nightFuel);
  return percent >= 100
    ? percent / 100 + " night" + (percent > 100 ? "s" : "")
    : Math.max(1, percent) + "% of a night";
}

export function lightingPanel(w: World, p: Player) {
  const regional = regionalGround(p.zone);
  const zone = regional ? p.zone : p.name;
  const sources = lightSources(w, zone, true);
  const lights = p.lighting;
  const fixtures = lights.fixtures.filter((f) => (f.zone ?? p.name) === zone);
  const coverage = surveyCoverage(sources, surveyGround(zone));
  const home = atHome(p) || regional ? "" : "Return home";
  const clock = timeAt(w.t);
  const personal =
    lights.carried === "off"
      ? "None"
      : lights.carried === "torch"
        ? "Hand torch"
        : "Enchanted lantern";
  const empty = fixtures.filter((f) => !lampOn(p, f)).length;
  const standing = fixtures
    .map((f) => {
      const d = lampPlans[f.kind];
      return `<div class="fixture-row">${art(f.kind)}<div><b>${d.label} #${f.uid}</b><small>${f.x}, ${f.y} · ${d.fuel ? nights(f.fuel) : "Permanent"} ${!lampOn(p, f) ? "· Unlit" : ""}</small></div>
 ${d.fuel ? button("refuelLight::" + f.uid, "Use 1 " + d.fuel, home || (!canRefill(p, f) ? (f.fuel > fuelLimit - nightFuel ? "Tank full" : "Check fuel and mounting") : "")) : ""}
 ${button("removeLight::" + f.uid, "Remove", home)}</div>`;
    })
    .join("");
  const plans = lampKinds
    .map((k) => {
      const d = lampPlans[k];
      const why = lightCostReason(p, k);
      const input =
        k === "moonlamp"
          ? art("moonstone") + " ×1 " + art("resin") + " ×1"
          : "";
      const mount =
        d.anchor === "house"
          ? "Furnished hearth"
          : d.anchor === "tower"
            ? "Mount on tower"
            : d.anchor === "wall"
              ? "Mount on wall"
              : "Clear ground";
      return `<article class="fixture-card">${art(k)}<div><b>${d.label}</b><small>Radius ${d.radius} · ${d.fuel ?? "Permanent"}</small><div class="fixture-mat">${requirements(p, d.cost)}${input}</div><small>${why || mount}</small></div>${button("lightPlan:" + k, "Place", why)}</article>`;
    })
    .join("");
  return `<div class="light-layout">
 <div class="light-watch">
 <h3>${place(zone)} · ${coverage}% protected</h3>
 ${lightingMap(w, p, zone, sources, nightActivity(w, zone))}
 <p>${clock.night ? "Night watch" : "After-dark preview"} · ${regional ? spawnPressure(surveyCoverage(sources, localSamples(p))) + "% pressure here" : safetyReport(w, p).unlitHomes + " unlit homes"} · ${empty} unlit fixtures</p>
 <small>Light keeps new arrivals out of lit areas. Even at full coverage, 5% pressure remains at the edges. Coverage excludes travelers.</small>
 <h3>Personal light · ${personal}</h3>
 <div class="fixture-row">${art("torch")}<div><b>Hand torch · 100</b><small>${nights(lights.torch)}</small>${requirements(p, { wood: 1, fiber: 1 })}</div>${button("makeTorch", "Craft", lights.torch > fuelLimit - nightFuel ? "Holder full" : !available(p, "wood") || !available(p, "fiber") ? "Gather wood and fiber" : "")}
 ${lights.torch && lights.carried !== "torch" ? button("carryLight:torch", "Carry") : ""}</div>
 <div class="fixture-row">${art("lantern")}<div><b>Enchanted lantern · 240</b><small>Permanent · B → Workshop</small></div>${button("carryLight:lantern", "Carry", lights.carried === "lantern" ? "Equipped" : !p.field.crafted.lantern ? "Make a lantern first" : "")}</div>
 ${lights.carried !== "off" ? button("carryLight:off", "Put away") : ""}
 </div>
 <div>
 <h3>${regional ? "Regional lights" : "Town lights"}</h3>
 <small>New fixtures include the first night of fuel. Fires, hearths and wall torches use wood. Lanterns and beacons use oil. Each consumes one unit per full night.</small>
 <div class="fixture-plans">${plans}</div>
 <div class="fixture-row">${art("oil")}<div><b>Lamp oil × ${lights.oil}</b>${requirements(p, { food: 1, fiber: 1 })}</div>
 ${button("makeOil", "Press 2 oil", home || (!available(p, "food") || !available(p, "fiber") ? "Gather food and fiber" : ""))}</div>
 <h3>Installed here · ${fixtures.length}</h3>
 <small>${regional ? "Use carried supplies here. All travelers benefit from shared lighting." : "Assign a Lamplighter in Town to refill lights from storage. Occupied cottages also cast a small passive glow."} · ${lights.fixtures.length}/80 fixtures</small>
 ${standing}
 </div></div>`;
}

export function lightingMenu(
  op: string,
  k: string | undefined,
  i: string | undefined,
  send: Send,
  show: (tab?: string) => void,
  refresh: () => void,
  start: (id: string) => void,
) {
  if (op === "lighting") {
    show("lighting");
    return true;
  }
  if (op === "lightPlan" && k && isLampKind(k)) {
    show();
    start("light-" + k);
    return true;
  }
  if (
    ![
      "makeOil",
      "makeTorch",
      "carryLight",
      "refuelLight",
      "removeLight",
    ].includes(op)
  )
    return false;
  if (
    op === "removeLight" &&
    !confirm(
      "Remove this fixture? Its materials and remaining fuel will be lost.",
    )
  )
    return true;
  send(op, k ?? "", Number(i ?? -1));
  refresh();
  return true;
}
