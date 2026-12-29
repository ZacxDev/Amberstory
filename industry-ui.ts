import { makeAction } from "./order-picker";
import { recipePicture } from "./recipe-preview.ts";
import { workMeter, orderPace, seconds } from "./craft-progress";
import { stationTicks } from "./station-xp";
import { atStation } from "./craft-site";
import { art, icon } from "./icons";
import {
  Pause,
  Play,
  Minus,
  Plus,
  X,
  ChevronUp,
  ChevronDown,
  UserRound,
  Flame,
} from "lucide";
import { guideButton } from "./craft-guide";
import { available, isMaterial } from "./inventory";
import { requirements } from "./material-ui";
import { stationAddress } from "./exchanges";
import { finishedInventory } from "./exchange-ui";
import { flintAssigned } from "./mining";
import {
  industryStatus,
  industryRecipes,
  townWorkshop,
  generalCraft,
  needsCraftHammer,
  industryReason,
  usesHeat,
  queueLimit,
  newIndustry,
  manualOnly,
  queueCapacity,
  type IndustryRecipe,
} from "./industry";
import { isWorks } from "./works";
import { thumb } from "./thumbnail";
import type { Player, Site } from "./world";
import "./industry.css";

export function localWorks(player: Player) {
  return player.buildings.find(
    (b) =>
      b.uid === player.activeWorkshop &&
      isWorks(b.kind) &&
      atStation(player, b),
  );
}
const display = (r: IndustryRecipe) =>
  r.art ? art(r.art) : isMaterial(r.id) ? art(r.id) : thumb(r.id);
const command = (
  op: string,
  title: string,
  face: string,
  disabled = "",
  pressed?: boolean,
) =>
  `<button data-op="${op}" aria-label="${title}${disabled ? " · " + disabled : ""}"${disabled ? " disabled" : ""}${pressed === undefined ? "" : ' aria-pressed="' + pressed + '"'}>${face}</button>`;
export function orderRows(p: Player, b: Site, key: string) {
  const order = b.industry?.queue[0];
  if (!order || order.key !== key) return "";
  const r = industryRecipes[key];
  const who = order.delegate
    ? generalCraft(r)
      ? "Resident"
      : "Flint"
    : r.name;
  return `<div class="order-row">${workMeter(p, b, key, "industry", who)}</div>`;
}
function queuePanel(p: Player, b: Site) {
  const st = b.industry;
  if (!st?.queue.length) return "";
  const busy =
    industryRecipes[st.queue[0].key].passive && st.queue[0].elapsed > 0;
  return `<div class="work-queue" data-status="${encodeURIComponent(industryStatus(p,b))}"><div class="queue-head"><strong>Queue · ${st.queue.length}/${queueLimit}</strong>
 ${b.kind!=="weaver" && !st.queue[0].delegate && !st.manual ? command("industryWork", "Resume work", "Work") : ""}
 ${command("industryPause", st.paused ? "Resume" : "Pause", icon(st.paused ? Play : Pause))}
 </div>${st.queue
   .map((o, i) => {
     const key = o.key,
       r = industryRecipes[key];
     const op = (name: string) => name + ":" + key + ":" + i;
     const name = r.name;
     const max = queueCapacity(p, b, key, o.delegate, i);
     const handoff =
       !generalCraft(r) && !(o.elapsed && r.passive) &&
       !manualOnly(key) &&
       (!townWorkshop(b.kind) || o.mode === "quantity") &&
       (o.delegate || flintAssigned(p));
     const label =
       o.mode === "process"
         ? "All"
         : o.mode === "maintain"
           ? "Keep " + o.count
           : "×" + o.count;
     return `<div class="queue-item">${display(r)}<b>${name}</b>
 ${o.mode !== "process" ? command(op("industryLess"), "Decrease " + name, icon(Minus), o.count <= 1 ? "Minimum" : "") : ""}
 <span>${label}</span>
 ${o.mode !== "process" ? command(op("industryMore"), "Increase " + name, icon(Plus), o.count >= max ? "Maximum" : "") : ""}
 ${st.queue.length > 1 ? command(op("industryUp"), "Move " + name + " earlier", icon(ChevronUp), !i || (i === 1 && busy) ? "Already first" : "") + command(op("industryDown"), "Move " + name + " later", icon(ChevronDown), i === st.queue.length - 1 || (!i && busy) ? "Cannot move" : "") : ""}
 ${handoff ? command(op("industryDelegate"), o.delegate ? "Continue yourself" : "Assign Flint", icon(UserRound) + (o.delegate ? " You" : " Flint")) : ""}
 ${command(op("industryCancel"), "Cancel " + name, icon(X))}</div>`;
   })
   .join("")}</div>`;
}
export function worksMenu() {
  let uid: number | undefined,
    lastLevel = 0,
    delegate = false,
    tier = 1;
  function panel(p: Player, b: Site) {
    const town = townWorkshop(b.kind) || b.kind === "forge";
    if (!isWorks(b.kind) && !town) return "";
    if (uid !== stationAddress(p, b) || lastLevel !== b.level) {
      lastLevel = b.level;
      uid = stationAddress(p, b);
      delegate = false;
      tier = b.level;
    }
    const st = b.industry ?? newIndustry(),
      order = st.queue[0],
      hot = usesHeat(b),
      flint = flintAssigned(p);
    const level = Math.min(tier, b.level);
    const local =
      town || (level === 1 && ["haft", "leatherworks"].includes(b.kind));
    if (local || !flint) delegate = false;
    const operator = "Flint";
    const fuel = hot
      ? `<div class="heat-box ${st.heat ? "burning" : ""}">${art(st.heat ? "furnace-fire" : "charcoal")}<strong>${st.heat ? "Lit" : "Cold"}</strong>
    ${(["wood", "charcoal"] as const).map((f) => command("industryAuto:" + f, "Select " + f + " · " + (f === "wood" ? 30 : 120) + "s", art(f === "wood" ? "logs" : f) + (delegate ? p.storage[f] : available(p, f)), "", st.fuel === f)).join("")}
    ${command("industryFuel:" + st.fuel, "Light with " + st.fuel, icon(Flame) + "Light", st.heat ? "Already lit" : !available(p, st.fuel) ? "Need " + st.fuel : "")}
    ${command("industryAuto:toggle", "Refill while work is pending", "Auto", "", st.autoFuel)}
    <progress aria-label="Fire remaining" max="120" value="0"></progress></div>`
      : "";
    if (town) return queuePanel(p, b);
    const controls =
      flint && !local
        ? command(
            "orderWorker",
            "Operator · " + (delegate ? operator : "You"),
            icon(UserRound) + (delegate ? operator : "You"),
            "",
            delegate,
          )
        : "";
    const patterns = Object.entries(industryRecipes).filter(
      ([, r]) =>
        r.kind === b.kind &&
        (b.kind === "furnace" ? r.level <= b.level : r.level === level),
    );
    const firstAssembly=patterns.findIndex(([,r])=>r.material);
    const recipes = patterns
      .map(([key, r],index) => {
        const reason = industryReason(p, b, key, delegate);
        const group=b.kind==="haft"?(index===0?"Heads and weights":index===firstAssembly?"Assembly":""):"";
        return `${group?'<h3 class="craft-family">'+group+"</h3>":""}<div class="station-recipe" data-recipe="${key}">${r.material ? recipePicture(key, r.name, display(r)) : display(r)}<div><b>${r.name}${r.amount > 1 ? " ×" + r.amount : ""}</b> <small>${seconds(stationTicks(b, r.ticks) / orderPace(p, key, delegate))}</small>
     ${requirements(p, r.cost, delegate ? p.storage : undefined)}${guideButton(key)}${delegate && needsCraftHammer(r) ? "<small>Worker needs a hammer</small>" : ""}
     ${reason ? '<small class="order-need">' + reason + "</small>" : ""}</div>
     ${makeAction(p, b, key, undefined, delegate)}
     ${orderRows(p, b, key)}</div>`;
      })
      .join("");
    const reserve =
      flint || hot
        ? `<div class="order-options">Keep wood in reserve
    ${command("industryReserve:down", "Reduce wood reserve", icon(Minus), st.reserve ? "" : "Minimum")}${st.reserve}
    ${command("industryReserve:up", "Increase wood reserve", icon(Plus))}</div>`
        : "";
    return `<div class="works-panel" data-station="${b.kind}">
   <div class="works-sign${order || controls ? "" : " empty"}"><div><small>${hot ? "Heated metalwork" : b.kind === "kiln" ? "Slow burn" : "Hand tools"} · ${st.queue.length}/${queueLimit} orders</small></div>
   ${controls}
   </div>
   ${fuel}${b.finished?.some(Boolean) ? finishedInventory(p, b) : ""}
   ${queuePanel(p, b)}
   ${delegate ? "<small>Flint · Town supplies → Town storage</small>" : ""}
   ${
     b.level > 1 && b.kind !== "furnace"
       ? '<div class="order-options">' +
         ["Local", "Copper", "Bronze"]
           .slice(0, b.level)
           .map((m, i) =>
             command("orderTier::" + (i + 1), m, m, "", level === i + 1),
           )
           .join("") +
         "</div>"
       : ""
   }
   ${st.queue.map((o, i) => (patterns.some(([key]) => key === o.key) ? "" : command("orderTier::" + industryRecipes[o.key].level, "Show " + industryRecipes[o.key].name, "#" + (i + 1) + " · " + industryRecipes[o.key].name + " ↗"))).join("")}
   ${recipes}

   ${reserve}</div>`;
  }
  function handle(
    p: Player,
    op: string,
    k: string,
    i: string,
    send: (op: string, key: string, i: number, x: number, y: number) => void,
    selected?: Site,
  ) {
    const b = selected ?? localWorks(p);
    if (!b || uid !== stationAddress(p, b)) return false;
    const st = b.industry ?? newIndustry(),
      idx = Number(i);
    const call = (name: string, key = "", n = -1, x = 0) =>
      send(name, key, n, x, stationAddress(p, b));
    switch (op) {
      case "industryLess":
      case "industryMore":
        call(
          "industryAdjust",
          k,
          idx,
          st.queue[idx].count + (op === "industryMore" ? 1 : -1),
        );
        break;
      case "industryUp":
      case "industryDown":
        call("industryMove", k, idx, idx + (op === "industryUp" ? -1 : 1));
        break;
      case "orderTier":
        tier = idx;
        break;
      case "orderWorker":
        delegate = !delegate;
        break;
      case "industryDelegate":
        call(op, k, idx, Number(!st.queue[idx]?.delegate));
        break;
      case "industryCancel":
        call(op, k, idx);
        break;
      case "industryPause":
        call(op, "", -1, Number(!st.paused));
        break;
      case "industryWork":
        call(op, "", -1, 1);
        break;
      case "industryReserve":
        call(
          op,
          "",
          Math.max(0, Math.min(999, st.reserve + (k === "up" ? 1 : -1))),
        );
        break;
      case "industryFuel":
        call(op, k);
        break;
      case "industryAuto":
        call(
          op,
          k === "toggle" ? st.fuel : k,
          -1,
          Number(k === "toggle" ? !st.autoFuel : st.autoFuel),
        );
        break;
      default:
        return false;
    }
    return true;
  }
  return { panel, handle };
}
