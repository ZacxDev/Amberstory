import { fullnessLimit, fasting } from "./food-skills.ts";
import { vitalIcon } from "./field-controls";
import {partBars,wearLevel} from "./maintenance";
import { isTool } from "./equipment";
import { axeIcon } from "./axe-art";
import { recipePicture } from "./recipe-preview.ts";
import { stationTicks } from "./station-xp";
import { visibleStatus, residentAlerts } from "./resident-help";
import { roomArt } from "./rooms";
import { questCue } from "./quest-cues";
import type { Player } from "./world";
import { levels } from "./world";
import {
  type Job,
  type Resident,
  workerJobs,
  farmCapacity,
  recommendations,
  availableWorker,
  prioritiesOf,
} from "./residents";
import { jobUnlocked, nextJob, nextJobHint, nextRecipe, kitUnlocked } from "./unlocks";
import { atHome, isMaterial, space, materials } from "./inventory";
import type { Item } from "./equipment";
import { symbolFor } from "./material-ui";
import { currentContainer } from "./storage";
import { townStorage } from "./storage-ui";
import { art, icon, residentStatus } from "./icons";
import {
  TriangleAlert,
  LockKeyhole,
  LockKeyholeOpen,
  Undo2,
  type IconNode,
} from "lucide";
import { rallyPoints, backupInUse } from "./military";
import {statusDetails} from "./status-ui";
import { foodForecast, hungry } from "./needs";
import {
  kitSlots,
  kitName,
  kitRecipes,
  kitStation,
  kitDescription,
  kitLife,
  kitRequirements,
  kitStats,
  kitSlot,
  kitShortage,
  basketReason,
  toolType,
  weaponType,
  issueReason,
  craftReason,
  stock,
  stockLocked,
  type KitId,
} from "./armory";
import "./civic-ui.css";

type Button = (
  op: string,
  title: string,
  body?: string,
  reason?: string,
) => string;
type Thumb = (id: Item) => string;
type StockItem = ReturnType<typeof stock>[number]["item"];

const tabs = {
  roster: ["Residents", "npc5"],
  workforce: ["Workforce", "avatar-pickaxe"],
  armory: ["Armory", "forge-2"],
  defense: ["Defense", "tower"],
  buildings: ["Buildings", "house"],
  storage: ["Storage", "house-2"],
} as const;
export type TownPage = keyof typeof tabs;

function attr(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}
export function iconButton(
  op: string,
  label: string,
  graphic: IconNode | string,
  selected = false,
  reason = "",
) {
  const name = attr(label);
  return `<button type="button" class="town-icon" data-op="${attr(op)}" aria-label="${name}${reason ? " · " + attr(reason) : ""}" ${selected ? 'aria-current="page"' : ""} ${reason ? "disabled" : ""}>
    <span aria-hidden="true">${typeof graphic === "string" ? art(graphic) : icon(graphic)}</span>
  </button>`;
}
export function townTabs(page: TownPage, _btn?: Button) {
  return `<nav class="town-tabs" aria-label="Town management">
    ${Object.entries(tabs)
      .map(([key, [label, graphic]]) =>
        iconButton("townPage:" + key, label, graphic, page === key),
      )
      .join("")}
  </nav>`;
}

export function hungerHud(p: Player) {
  const label =
    p.hunger === 0 ? "Starving" : p.hunger <= hungry ? "Hungry" : "Hunger";
  const help = fasting(p)?"Fasting · Automatic meals paused":atHome(p)
    ? "At 25, eat 1 food from storage or your pack."
    : "At 25, eat 1 food from your pack.";
  return `<div class="hunger-hud${p.hunger <= hungry ? " low" : ""}" data-vitals tabindex="0" role="meter" aria-label="Hunger" aria-valuemin="0" aria-valuemax="${fullnessLimit(p)}" aria-valuenow="${p.hunger}" data-tip="Hunger · ${p.hunger} / ${fullnessLimit(p)} · ${label} · ${help}"><i style="width:${100*p.hunger/fullnessLimit(p)}%"></i>${vitalIcon("hunger")}</div>`;
}

function meter(label: string, n: number, max: number) {
  return `<div class="civic-meter${n <= max / 4 ? " low" : ""}"><b>${label}</b> <progress aria-label="${label}" max="${max}" value="${n}"></progress> ${n}/${max}</div>`;
}

function count(p: Player, job: Job) {
  return p.residents.filter((r) => !r.specialty && r.job === job).length;
}
function metric(title: string, value: string | number, warn = false) {
  return `<div class="civic-metric${warn ? " low" : ""}"><small>${title}</small><strong>${value}</strong></div>`;
}
function counter(
  btn: Button,
  label: string,
  op: string,
  value: number,
  min: number,
  max: number,
  step = 1,
  reason = "",
) {
  const down = Math.max(min, value - step);
  const up = Math.min(max, value + step);
  return `<div class="town-counter">
    ${max > 20 && step === 1 && value - min >= 10 ? btn(op + ":" + (value - 10), "Decrease " + label + " by 10", "−10") : ""}
    ${btn(op + ":" + down, "Decrease " + label, "−", value <= min ? (min > 0 ? "Manage priorities on the resident’s Activities tab" : "At minimum") : "")}
    <b>${value}</b>
    ${btn(op + ":" + up, "Increase " + label, "+", reason || (value >= max ? "At maximum" : ""))}
    ${max > 20 && step === 1 && value + 10 <= max ? btn(op + ":" + (value + 10), "Increase " + label + " by 10", "+10", reason) : ""}
  </div>`;
}
export function jobReason(p: Player, job: string, r?: Resident) {
  if (!jobUnlocked(p, job)) return nextJobHint(p) || "Not introduced yet";
  if (
    job === "farm" &&
    r?.job !== "farm" &&
    count(p, "farm") >= farmCapacity(p)
  )
    return "Furnish a farm with Produce or upgrade it for more places";
  if ((job === "plank" || job === "fletcher") && !levels(p, "bench"))
    return "Build a workbench";
  if (job === "leather" && !levels(p, "rack")) return "Build a tanning rack";
  return "";
}

export const workNotes: Record<Job, string> = {
  idle: "Available for work",
  wood: "Requires a working axe",
  stone: "Requires a working pickaxe",
  food: "Up to 8 food a day · 10 with a basket",
  farm: "Plants by hand · hoe or sickle optional",
  fiber: "Gathers grass by hand · sickle optional",
  lamp:"Tends fixtures with stored wood and lamp oil · Rechecks before dusk",
  build: "Builds projects, then repairs damage",
  repair: "Requires a working hammer and stored wood",
  craft: "Fetches local supplies and works on unattended orders",
  plank: "Splits wood with an axe or uses an installed saw",
  leather: "Tans hides",
  guard: "Patrols with a spear",
  archer: "Uses arrows from a quiver",
  fletcher: "Makes arrows at a workbench",
};
const roleArt: Record<Job, string> = {
  idle: "tent",
  wood: "avatar-axe",
  stone: "avatar-pickaxe",
  food: "kit-basket",
  farm: "kit-hoe",
  fiber: "grass",
  lamp:"status-lamp",
  build: "avatar-hammer",
  repair: "status-build",
  craft: "bench",
  plank: "plank",
  leather: "leather",
  guard: "kit-ironSpear",
  archer: "kit-bow",
  fletcher: "kit-fletcherKnife",
};

const lesson = (next: ReturnType<typeof nextJob>, btn: Button) =>
  next ? `<p class="learning-tip">${next.say} <span class="track-goal">${btn("path:" + next.id, "Guide me · " + next.say, "Guide me")}</span></p>` : "";
function workforce(p: Player, btn: Button) {
  const f = foodForecast(p);
  const open = p.residents.filter(availableWorker).length;
  const jobs = (Object.keys(workerJobs) as Job[]).filter(
    (k) => k !== "idle" && jobUnlocked(p, k),
  );
  const suggestions = recommendations(p);
  return `<div class="food-forecast">
    <div class="civic-heading"><strong>Food</strong><b>${Number.isFinite(f.days) ? f.days.toFixed(1) + " days left" : "Sustainable"}</b></div>
    <div class="town-summary">
      ${metric("Stored", p.storage.food, f.low)}
      ${metric("Produced / day", f.production)}
      ${metric("Meals / day", f.daily)}
    ${metric("Other / day", f.spending)}
      ${metric("Net / day", (f.net > 0 ? "+" : "") + f.net, f.net < 0)}
    </div>
    <small class="forecast-source">${atHome(p) ? "Includes your meals" : "Your meals come from your pack"} · Recent activity changes meal demand · Net excludes other spending</small>
    <div class="civic-line">
      <div><b>Reserve · ${p.foodReserve} day${p.foodReserve === 1 ? "" : "s"}</b>
      <small class="${f.low ? "town-need" : ""}">${f.low ? f.reserve - p.storage.food + " short of " : "Target "}${f.reserve} meals</small></div>
      ${counter(btn, "reserve days", "reserve:", p.foodReserve, 0, 10)}
    </div>
  </div>
  ${
    suggestions.length
      ? `<div class="staffing-suggestions">
    <h3>Recommendations</h3>
    ${suggestions
      .map(
        ({
          key,
          title,
          detail,
          job,
        }) => `<div class="staff-pick" data-role="${job}">
      ${art(roleArt[job])}
      <div><b>${title}</b><small>${detail}</small></div>
      ${btn("recommend:" + key, "Assign " + title, "Assign")}
    </div>`,
      )
      .join("")}
  </div>`
      : ""
  }
  <div class="civic-heading"><h3>Workforce</h3><b>${open} available · ${p.workers} workers</b></div>
  <div class="staffing">
    ${jobs
      .map((job) => {
        const assigned = count(p, job);
        const reserved = p.residents.filter(
          (r) => !r.specialty && r.job === job && prioritiesOf(r).length > 1,
        ).length;
        const max = Math.min(
          job === "farm" ? farmCapacity(p) : p.workers,
          assigned + open,
        );
        const reason = jobReason(p, job);
        const help = reason || workNotes[job];
        return `<div class="staffing-row" data-job="${job}">
        ${art(roleArt[job])}
        <div><b>${workerJobs[job]}</b><small>${help}</small></div>
        ${counter(btn, workerJobs[job] + " workers", "target:" + job, assigned, reserved, max, 1, reason || (!open ? "No idle workers" : ""))}
      </div>`;
      })
      .join("")}
  </div>
  ${lesson(nextJob(p), btn)}`;
}

function kitArt(id: KitId) {
  return art(id === "basket" ? "basket" : "kit-" + id);
}
function itemArt(item: StockItem, thumb: Thumb) {
  if ("amount" in item)
    return isMaterial(item.id) ? symbolFor(item.id) : (item.tool?.parts ? axeIcon(item.tool.parts.cord.id,item.tool.parts.head.id) : thumb(item.id));
  return kitArt(item.id);
}
function itemLabel(item: StockItem, thumb: Thumb) {
  const life = kitLife(item),
    requirement = kitRequirements(item);
  return `<div class="kit-item">${itemArt(item, thumb)}<div><b>${kitName(item)}</b>
    <small>${kitDescription(item)}${life ? " · " + life : ""}</small>
    ${requirement ? "<small>" + requirement + "</small>" : ""}</div></div>`;
}

function armory(p: Player, btn: Button, thumb: Thumb) {
  const inventory = stock(p);
  const nearby = currentContainer(p);
  const away = atHome(p) ? "" : "Return home to manage the armory";
  const queue = p.orders
    .map(
      (order, i) => `<div class="civic-line">
    ${kitArt(order.id)}<div><b>${kitRecipes[order.id].name}</b>
    <small>${i === 0 ? "Crafting" : "Queued"} · ${Math.ceil(stationTicks(kitStation(p, order.id), order.remaining) / 20)}s</small></div>
    ${btn("cancelKit::" + i, "Cancel " + kitRecipes[order.id].name, "Cancel", away)}
    </div>`,
    )
    .join("");
  return `<div class="civic-line">
      <strong>Issue equipment</strong>
      ${btn("autoIssue", "Toggle automatic issue", p.autoIssue ? "✓ Auto issue" : "Auto issue off", away)}
    </div>

    ${away ? "<p class='town-need'>" + away + "</p>" : ""}
    ${queue ? "<h3>Orders</h3>" + queue : ""}
    <h3>Available stock · ${inventory.length}</h3>
    ${
      inventory
        .map(({ item, key }) => {
          const locked = stockLocked(item);
          return `<div class="civic-line">${itemLabel(item, thumb)}
        ${btn("lockStock:" + key, locked ? "Unlock" : "Lock", undefined, away)}
        ${"amount" in item ? btn("reclaim:" + key, "Take to pack", undefined, away || (p.campaign && !nearby?.slots.some((s) => s?.stockKey === key) ? "Visit this item’s container" : locked ? "Unlock first" : !space(p) ? "Free a pack slot" : "")) : item.hp < kitRecipes[item.id].hp ? btn("repairKit:" + key, "Repair", "Repair · 1 wood + 1 fiber", away || (locked ? "Unlock first" : "") || (!p.storage.wood || !p.storage.fiber ? "Need 1 wood and 1 fiber in storage" : "")) : ""}
      </div>`;
        })
        .join("") || "<small>Order equipment or put spare gear in town storage.</small>"
    }
    <h3>Order equipment</h3>

    ${lesson(nextRecipe(p), btn)}
    ${(Object.keys(kitRecipes) as KitId[])
      .filter((id) => kitUnlocked(p, id))
      .map((id) => {
        const recipe = kitRecipes[id];
        const reason = craftReason(p, id);
        return `<div class="civic-line kit-recipe">
        ${recipePicture("kit-"+id,recipe.name,kitArt(id))}<div><b>${recipe.name} · ${Number((stationTicks(kitStation(p, id), recipe.ticks) / 20).toFixed(2))}s</b>
        <div class="requirements">${materials
          .map((k) => {
            const n = (recipe.cost as Partial<typeof p.storage>)[k];
            if (!n) return "";
            const have = Math.min(n, p.storage[k]);
            return `<span class="ingredient ${have === n ? "enough" : "short"}" title="${k} in storage">${symbolFor(k)}${have}/${n}</span>`;
          })
          .join("")}</div>
        ${reason ? `<small>${reason}</small>` : ""}</div>
        ${btn("kitCraft:" + id, "Order " + recipe.name, "Order", reason)}
      </div>`;
      })
      .join("")}`;
}

function soldier(r: Resident) {
  return r.job === "archer" || r.job === "guard";
}
function defense(p: Player, btn: Button) {
  if (!jobUnlocked(p, "guard")) {
    return (
      "<h3>Town watch</h3>" + lesson(nextJob(p), btn)
    );
  }
  const archers = jobUnlocked(p, "archer");
  const fletchers = jobUnlocked(p, "fletcher");
  const troops = p.residents.filter((r) => soldier(r) || r.militia);
  const fit = troops.filter(
    (r) =>
      !r.wounded &&
      !r.escort &&
      (r.job === "archer"
        ? (weaponType(r) && r.quiver > 0) || weaponType(r, true)
        : weaponType(r)),
  );
  return `<h3>Town watch</h3>
    <div class="town-summary">
      ${metric("Spearmen", count(p, "guard"))}
      ${archers ? metric("Archers", count(p, "archer")) : ""}
      ${metric("Militia", troops.filter((r) => !soldier(r)).length)}
      ${metric("Ready", fit.length)}
      ${metric("Wounded", troops.filter((r) => r.wounded).length)}
    </div>

    <div class="civic-line"><b>Rally point</b>
      ${Object.entries(rallyPoints)
        .map(([name, point]) =>
          btn(
            "rally:" + name,
            "Rally " + name,
            (point.x === p.rally.x && point.y === p.rally.y ? "✓ " : "") +
              name[0].toUpperCase() +
              name.slice(1),
          ),
        )
        .join("")}
    </div>
    ${
      fletchers
        ? `<h3>Ammunition</h3>
    <div class="civic-line">${art("kit-arrows")}<div><b>Stored · ${p.arrows}</b><small>Stock target · ${count(p, "fletcher")} fletchers</small></div>
    ${counter(btn, "arrow target", "arrowTarget:", p.arrowTarget, 0, 2000, 10)}
    </div>
    <small>10 arrows per set of shafts, points, fletching, fiber and resin · Trestle Bench</small>`
        : ""
    }

    <h3>Defenders</h3>
    ${
      troops
        .map(
          (
            r,
          ) => `<div class="civic-line"><div><b>${r.name} · ${soldier(r) ? workerJobs[r.job] : "Militia"}</b>
      <small>${residentStatus(visibleStatus(p, r))} · ${r.hp} HP${r.job === "archer" ? " · " + r.quiver + "/30 arrows" : ""}</small>
      ${kitShortage(r, p) && kitShortage(r, p) !== r.status ? `<small class="town-need">${residentStatus(kitShortage(r, p))}</small>` : ""}</div>
      ${btn("findResident:" + r.id, "Manage " + r.name, "Manage")}</div>`,
        )
        .join("") || "<small>No defenders assigned</small>"
    }`;
}

export function civicPanel(
  page: TownPage,
  p: Player,
  btn: Button,
  thumb: Thumb,
) {
  if (page === "storage") return townStorage(p, btn, thumb);
  if (page === "armory") return armory(p, btn, thumb);
  if (page === "defense") return defense(p, btn);
  if (page === "workforce") return workforce(p, btn);
  return "";
}

function missingBasket(r: Resident) {
  return !r.specialty && r.job === "food" && toolType(r) !== "basket";
}

function basketAction(p: Player, r: Resident, btn: Button, guided: boolean) {
  if (!missingBasket(r)) return "";
  const reason = p.basket ? basketReason(p, r) : "";
  const name = "Craft a gathering basket for " + r.name;
  const recipe = btn(
    "basketRecipe:" + r.id,
    name,
    art("basket") +
      '<span class="basket-warning" aria-hidden="true">' +
      icon(TriangleAlert) +
      "</span>",
  );
  const give = p.basket
    ? btn(
        "giveBasketTab",
        "Open " + r.name + "’s inventory",
        (guided && !reason ? questCue("basket") : "") + "Give basket",
        reason,
      )
    : "";
  return `<span class="basket-action${guided ? " job-next" : ""}">${recipe}${give}${reason ? `<small class="town-need">${reason}</small>` : ""}</span>`;
}

export function residentVitals(
  p: Player,
  r: Resident,
  btn: Button,
  tab: string,
  guided: boolean,
) {
  const alerts = residentAlerts(p, r);
  const shortage = kitShortage(r, p);
  const alert = alerts
    .map(
      (
        help,
        i,
      ) => `<div class="resident-alert town-need" aria-label="${help.title}">
    <div class="alert-picture">${art(roomArt(help.picture))}${icon(TriangleAlert)}</div>
    <div role="status"><strong>${help.title === "Needs hammer" ? "Builder equipment" : help.title}</strong><span>${help.message}</span></div>
    <div class="alert-actions">
      ${help.guide ? btn(i ? "residentHelp:" + i : "residentHelp", help.guide.label) : ""}
      ${help.next ? btn(...help.next) : ""}
 ${help.handoff ? btn("giveHammer", "Give hammer") : ""}
 ${help.walk ? btn("walkHammer", "Walk to " + r.name) : ""}
      ${help.storage ? btn("townPage:storage", "View storage") : ""}
      ${help.equipment && tab !== "equipment" ? btn("residentTab:equipment", "Open Equipment") : ""}
    </div>
  </div>`,
    )
    .join("");
  return `${alert}<div class="resident-vitals">
    ${meter("HP", r.hp, 100)}${meter("Hunger", r.hunger, fullnessLimit(r))}${meter("Rest", Math.ceil(r.rest??100), 100)}
    ${(r.job === "archer" || r.companion && r.quiver>0) ? meter("Quiver", r.quiver, 30) : ""}
    ${statusDetails(r)}
    ${r.wounded ? "<small class='town-need'>Wounded</small>" : ""}
    ${r.companion || tab === "companion" || tab === "equipment" || tab === "inventory" ? "" : basketAction(p, r, btn, guided)}
    ${shortage && !alerts.some((h) => h.title === shortage) ? `<small class="town-need">${residentStatus(shortage)}</small>` : ""}</div>`;
}

export function kitButtons(p: Player, r: Resident, btn: Button) {
  if (soldier(r) || !jobUnlocked(p, "guard")) return "";
  return btn(
    "militia::" + r.id,
    "Toggle militia for " + r.name,
    r.militia ? '<span aria-pressed="true">✓ Militia</span>' : "Militia",
  );
}

const slotTitles = {
  backup: "Backup spear",
  weapon: "Weapon",
  tool: "Tool",
  hat: "Hat",
  accessory: "Pin",
  body: "Outfit",
  pants: "Pants",
  boots: "Boots",
  gloves: "Gloves",
};
export function residentKit(
  p: Player,
  r: Resident,
  btn: Button,
  thumb: Thumb,
  guided = false,
) {
  const upkeep = (item:StockItem, slot:string) => {
    if (!("amount" in item) || !item.tool?.parts || !isTool(item.id))return "";
    return `<button class="kit-maintain" data-wear="${wearLevel(item.id,item.tool)}" data-op="residentRepair:${item.id}:${r.id}:${slot}">${partBars(item.tool.parts)}${item.tool.hp?"Components":"Worn out"}</button>`;
  };
  const backup = backupInUse(r);
  const stats = kitStats(r, backup);
  const away = r.companion && r.escort?.zone !== p.name ? "Bring your companion home to change equipment" : atHome(p) ? "" : "Return home to manage equipment";
  const reserve = stock(p);
  return `<div class="resident-kit">
    <div class="town-summary">
      ${metric(backup ? "Backup hit" : "Damage", stats.damage)}
      ${metric("Armor", stats.armor)}
      ${metric("Range", stats.range)}
      ${metric("Work", Math.round(100 * stats.work) + "%")}
    </div>
    ${r.priorityTool ? `<div class="priority-tool">${itemLabel(r.priorityTool, thumb)}${upkeep(r.priorityTool,"priority")}<b>In use · ${r.companion?"Companion":workerJobs[r.job]}</b></div>` : ""}
    <div class="kit-slots">
    ${kitSlots
      .map((slot) => {
        const item = r.kit[slot];
        const basket = !r.companion && slot === "tool" ? basketAction(p, r, btn, guided) : "";
        const label = slotTitles[slot];
        const locked = r.kitLocks[slot];
        const lock = iconButton(
          "lockKit:" + slot + ":" + r.id,
          (locked ? "Unlock " : "Lock ") + label,
          locked ? LockKeyhole : LockKeyholeOpen,
          false,
          away,
        );
        const release = item
          ? iconButton(
              "returnKit:" + slot + ":" + r.id,
              "Return " + kitName(item),
              Undo2,
              false,
              away || (locked ? "Unlock slot first" : ""),
            )
          : "";
        return `<div class="kit-slot${item || basket ? " equipped" : ""}" data-kit-slot="${slot}">
        <div class="kit-side">
          <b>${label}</b>
          ${item ? itemLabel(item, thumb)+upkeep(item,slot) : basket ? "" : "<small>Empty</small>"}
        </div>
        ${basket}
        <div class="kit-ops">${lock}${release}</div>
      </div>`;
      })
      .join("")}</div>
    <div class="civic-heading"><h3>Stock · ${reserve.length}</h3>${btn("townPage:armory", "Open armory", "Armory")}</div>
    ${reserve
      .map(({ item, key }) => {
        const slot = kitSlot(item, r);
        const reason = away || issueReason(r, item);
        return `<div class="civic-line">${itemLabel(item, thumb)}<div class="issue-item">
       ${btn("issue:" + key + ":" + r.id, "Issue " + kitName(item), "Issue · " + slotTitles[slot], reason)}
       ${reason ? `<small>${reason}</small>` : ""}
      </div></div>`;
      })
      .join("")}
  </div>`;
}
