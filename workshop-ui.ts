import { industryRecipes, queueCapacity } from "./industry";
import { arrowCost, arrowParts, partNames, partStation } from "./workshop-parts";
import { makeAction } from "./order-picker";
import { orderRows } from "./industry-ui";
import { recipePicture } from "./recipe-preview.ts";
import { guideButton } from "./craft-guide";
import {
  gearStation,
  needsPractice,
  practiceUnlocked,
  stationSite,
  serviceNames,
} from "./stations";
import {
  forgeItems,
  forgeRecipes,
  partRecipes,
  partCost,
  knowsPart,
  type Part,
} from "./gear";
import { available, space } from "./inventory";
import { plankYield, sawCost, sawReason } from "./woodworking";
import { craftSite } from "./craft-site";
import { craftMeter, plankPace } from "./craft-progress";
import { stationTicks } from "./station-xp";
import { rates } from "./clock";
import { describe, price, recipes, type Cost } from "./construction";
import { art } from "./icons";
import { catalog, isTool, type Item } from "./equipment";
import { itemName } from "./pack-controls";
import { knowsRecipe } from "./unlocks";
import { requirements } from "./material-ui";
import { craftTicks } from "./tools";
import { interactions, type World, type Player } from "./world";

type Button = (
  op: string,
  title: string,
  body?: string,
  reason?: string,
) => string;
type Thumb = (id: Item) => string;
export const stationTitle = serviceNames;
export function workshopLink(p: Player, btn: Button) {
  const station = gearStation(p);
  return station ? btn("workshop", stationTitle[station]) : "";
}
// Show the destination before the recipe is learned, including at the bench
// itself. The actual work controls still require the original recipe unlock.
export function arrowCard(p: Player, btn: Button, guided = false, atBench = false) {
  const known = knowsRecipe(p, "arrow");
  const bench = p.buildings.some(b => b.kind === "bench");
  const project = p.projects.some(j => j.kind === "bench");
  const patrol = "patrol" in p.questHistory;
  const unlockText = !patrol ? "Complete Reed’s patrol, then rescue Moss in the Maplewilds."
    : !bench ? "Finish a Trestle Bench to unlock Moss’s rescue."
    : "Rescue Moss in the northwest Maplewilds to learn this recipe.";
  const station = p.zone !== p.name ? "Return home"
    : !bench ? project ? "Finish bench" : "Build bench" : "Visit bench";
  const visit = !atBench && (known || !bench)
    ? btn("arrowRecipe", station === "Visit bench" ? "Visit Trestle Bench" : station, station)
    : "";
  return `<section class="ammo-recipe arrow-guide ${guided ? "guided-action" : ""}">
    ${art("kit-arrows")}<div><b>Arrows ×10</b> · ${known ? "" : "Locked · "}Trestle Bench
    <small>${known ? "Make shafts from wood, points from a flint flake and fletching from a feather. Assemble with fiber and pine resin." : unlockText}</small>
    ${!bench ? '<small>Bench · ' + (project ? "Under construction" : describe(price("bench"))) + '</small>' : ""}
    ${known ? requirements(p, arrowCost) : ""}
    <div class="tool-action">${visit}${btn("guideRecipe:arrow", "Track arrows")}</div>
    </div></section>`;
}

function bench(p: Player, btn: Button, thumb: Thumb) {
  const plank = recipes.plank;
  const site = stationSite(p)!;

  const seconds =
    Math.ceil(
      stationTicks(site, craftTicks) / (2 * plankPace(p, site) * rates(p).work),
    ) / 10;

  const lumber =
    recipeCard(
      art("plank"),
      `Planks ×${plankYield(site)} · ${site.bronzeSaw ? "Bronze saw" : "Axe"} · ${seconds}s`,
      p,
      { [plank.input]: plank.cost },
      makeAction(p, site, "plank", "saw"),
      "plank",
    ) +
    (!site.bronzeSaw && "firstBronze" in p.questHistory
      ? recipeCard(
          art("bronze-bench"),
          "Bronze saw · 4 planks per batch",
          p,
          sawCost,
          btn(
            "installSaw",
            "Install bronze saw with a hammer",
            "Install",
            sawReason(p),
          ),
        )
      : "");
  if (!Object.hasOwn(p.questHistory, "patrol"))
    return lumber + "<p>Finish Reed’s patrol to learn equipment work.</p>" + arrowCard(p, btn, false, true);
  const spare = needsPractice(p);
  const lesson =
    !practiceUnlocked(p) || Object.hasOwn(p.questHistory, "salvage")
      ? ""
      : `<div class="bench-lesson">${thumb("spear")}<div><b>Reed’s practice spear · Optional</b>
    <small>${!Object.hasOwn(p.questHistory, "repair") ? "Make a binding, then put the spare in the work slot to repair it." : "Salvage the spare to learn your first improvements."}</small></div>
    ${spare ? btn("practice", "Take practice spear", "Take spare", space(p) ? "" : "Free a pack slot") : ""}</div>`;
  const parts = partCards(p, "bench");
  const ammo = (["bow"] as const)
    .filter(
      (key) =>
        knowsRecipe(p, key) &&
        (queueCapacity(p, site, key) > 0 ||
          site.industry?.queue.some((o) => o.key === key)),
    )
    .map((key) => {
      const r = industryRecipes[key];
      return recipeCard(
        recipePicture("bow", r.name, thumb("bow")),
        r.name,
        p,
        r.cost,
        makeAction(p, site, key, "replaceBow"),
        key,
      );
    })
    .join("");
  const axe = p.crafted.axe
    ? recipeCard(
        recipePicture("axe", industryRecipes.fieldAxe.name, thumb("axe")),
        industryRecipes.fieldAxe.name,
        p,
        industryRecipes.fieldAxe.cost,
        makeAction(p, site, "fieldAxe"),
        "fieldAxe",
      )
    : "";
  const arrows = knowsRecipe(p, "arrow") ? arrowProject(p) : arrowCard(p, btn, false, true);
  const first = !("arrowCraft" in p.questHistory);
  return (
    `<div class="station-recipes">${first ? arrows : ""}${lumber}<h3 class="craft-family">Parts</h3>${parts}${ammo || axe ? '<h3 class="craft-family">Assembly</h3>' : ""}${ammo}${axe}${first ? "" : arrows}</div>` +
    lesson
  );
}
const arrowSteps = ["arrowShaft", "arrowPoint", "fletching", "arrow"] as const;
type ArrowStep = (typeof arrowSteps)[number];
let selection: { key: ArrowStep; count: number } | undefined;
export function selectArrowPart(p: Player, key?: string) {
  const part = arrowSteps.find((id) => id === key);
  selection = part ? { key: part, count: available(p, part) } : undefined;
}
function arrowProject(p: Player) {
  const site = stationSite(p)!;
  const waiting = (k: ArrowStep) =>
    site.finished?.some((slot) => slot?.id === k);
  const job = arrowSteps.find(
    (k) => p.craft?.id === k || site.industry?.queue[0]?.key === k,
  );
  if (selection && available(p, selection.key) !== selection.count)
    selection = undefined;
  const next =
    arrowSteps.find((k) => waiting(k)) ??
    arrowSteps.find((k) => k !== "arrow" && !available(p, k)) ??
    "arrow";
  const key = selection?.key ?? job ?? next;
  const steps = arrowSteps
    .map((id, i) => {
      const name = ["Shafts", "Points", "Feathers", "Assemble"][i];
      const count = available(p, id);
      const status = waiting(id)
        ? "Tray"
        : id === "arrow"
          ? "×10"
          : count
            ? "✓ " + count
            : "0";
      return `<button type="button" data-op="arrowPart:${id}" aria-pressed="${key === id}" aria-label="${name} · ${status}">${art(id === "arrow" ? "kit-arrows" : id)}<b>${name}</b><small>${status}</small></button>`;
    })
    .join("");
  const r = industryRecipes[key];
  return `<div class="arrow-project"><h3>Arrows ×10</h3>
    <div class="arrow-steps">${steps}</div>
    ${recipeCard(art(key === "arrow" ? "kit-arrows" : key), key === "arrow" ? "Assemble ten arrows" : partNames[key], p, r.cost, makeAction(p, site, key, key === "arrow" ? "craftArrows" : "craftPart:" + key), key)}
    <small>${waiting(key) ? "Move the finished items from the tray to your pack." : key === "arrow" ? "One set of each part, plus fiber and pine resin." : key === "arrowPoint" && !available(p, "flake") ? "Knap a flint flake in Character → Craft." : key === "fletching" && !available(p, "flightFeather") ? "Collect Moss’s feather or pluck a hunted bird." : "Make one set for ten arrows. Collect it from the tray."}</small>
    ${job && job !== key ? orderRows(p, site, job) : ""}
  </div>`;
}
function partCards(p: Player, station: "bench" | "forge") {
  return (Object.keys(partRecipes) as Part[])
    .filter(
      (key) =>
        partStation(key) === station &&
        !Object.hasOwn(arrowParts, key) &&
        knowsPart(p, key),
    )
    .map((key) =>
      recipeCard(
        art(key),
        (key === "spearhead" ? "Stone spearhead" : itemName(key)) +
          " · " +
          available(p, key),
        p,
        partCost(p, key),
        makeAction(p, stationSite(p)!, key, "craftPart:" + key),
        key,
      ),
    )
    .join("");
}
function recipeCard(
  icon: string,
  name: string,
  p: Player,
  cost: Cost,
  action: string,
  key?: string,
) {
  const active = key && p.craft?.id === key;
  return `<div class="station-recipe">${icon}<div><b>${name}</b>${requirements(p, cost)}${key && !active ? guideButton(key) : ""}</div>
    ${active ? '<button data-op="cancelCraft" aria-label="Cancel craft">Cancel</button>' : action}
    ${active ? craftMeter(p) : ""}${key ? orderRows(p, stationSite(p)!, key) : ""}</div>`;
}
function forge(w: World, p: Player, btn: Button, thumb: Thumb) {
  const anvil = interactions(w, p).find((a) => a.label === "Stone anvil");
  const key = anvil?.key.startsWith("placed-")
    ? p.roomId + "-" + anvil.key
    : "Stone anvil";
  const wait = Math.ceil((p.restock[key] - w.t) / 20);
  const hone = recipeCard(
    thumb("spear"),
    "Hone edge · +8 damage for 90s",
    p,
    { stone: 3 },
    btn(
      "hone",
      "Hone edge · 3 stone",
      "Hone",
      !anvil
        ? "Place an anvil in the forge"
        : wait > 0
          ? "Ready in " + wait + "s"
          : available(p, "stone") < 3
            ? "Need 3 stone"
            : "",
    ),
  );
  return `<div class="station-recipes">${hone}${forgeItems
    .filter((id) => knowsRecipe(p, id))
    .map((key) =>
      recipeCard(
        recipePicture(key, catalog[key].name, thumb(key)),
        catalog[key].name,
        p,
        forgeRecipes[key],
        makeAction(p, stationSite(p)!, key, "craftGear:" + key),
        key,
      ),
    )
    .join(
      "",
    )}<h3 class="craft-family">Parts</h3>${partCards(p, "forge")}</div>`;
}
export function workshopPanel(w: World, p: Player, btn: Button, thumb: Thumb) {
  const station = gearStation(p);
  if (!station) return "";
  const site = stationSite(p)!;

  const active =
    p.craft &&
    (["bow", "basket"].includes(p.craft.id) ||
      isTool(p.craft.id) ||
      craftSite(p, p.craft.id, p.craft.station) !== site)
      ? `<div class="station-task">${craftMeter(p)} ${btn("cancelCraft", "Cancel craft")}</div>`
      : "";
  const recipes =
    station === "bench"
      ? bench(p, btn, thumb)
      : station === "forge"
        ? forge(w, p, btn, thumb)
        : "";
  return `<div class="station-panel" data-station="${station}">${active}${station === "jeweler" ? "<p>Select a socketed item in your pack to set a gem, or choose an equipped piece below.</p>" : ""}${recipes}</div>`;
}
