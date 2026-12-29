import { actionHub } from "./action-hub";
import { staminaMeter } from "./combat-hud";
import { craftHandoff } from "./craft-handoff-ui";
import {rivalPanel} from "./rival-panel";
import { fullnessLimit } from "./food-skills.ts";
import {atlasDialog} from "./atlas-dialog";
import { bindAtlas, decorateAtlas } from "./atlas-links";
import "./atlas-links.css";
import {recipeBrowser,catalogLink,catalogShell} from "./recipe-browser";
import {stationFor,type Entry} from "./recipe-book";
import {catalogId,guideGoal} from "./catalog-guide";
import {pathGuide,recipeBook,targetName} from "./unlock-path";
import {beyondReach,goalTracker,nextAction,pathSteps,toggleSteps} from "./goal-tracker";
import {destination} from "./field-book";
import {nearestRecovery} from "./thrown";
import {kitLife,kitName} from "./armory";
import "./field-hud.css";
import { bindTrackerDrag, bindWorldZoom, vitalIcon } from "./field-controls";
import { chosenSpear } from "./throw-choice";
import {agreed,raidBlock} from "./diplomacy";
import {diplomacyPanel} from "./diplomacy-ui";
import {isFern} from "./civilian-state";
import {socialTabs,socialPage,socialPanel,socialLink} from "./social-ui";
import {actorId,person,residentId,merchantId} from "./social-identity";
import {publicPlacement,isRegion,publicTitle,type PublicKind} from "./public-works";
import {publicPanel,publicPlans} from "./public-works-ui";
import {staffPanel} from "./regional-staff-ui";
import {commerceAction,commercePanel} from "./commerce-ui";
import {maintenanceWarning,partBars,wearLevel} from "./maintenance";
import { soloPause } from "./solo-pause";
import { selectSettings, bindSettings, fullscreen, restoreFullscreen, loadZoom, returnPrompt, saveZoom, settingsPanel } from "./settings";
import { activeId, canLead, cycle, founderId, founderJobs, members, rosterPanel, switchButton } from "./roster-ui";
import { ammo, hasBow, rangedWeapon, improvisedMelee } from "./archery";
import {activeResident} from "./character-control";
import { bowCost } from "./workshop-parts.ts";
import {headTool,toolNames,toolHeads,fromFlake,isHead} from "./axe-model";
import { linkTerrain } from "./terrain-state.ts";
import { axeIcon } from "./axe-art";
import "./craft-catalog.css";
import { updateAxeMotion } from "./axe-motion";
import { axeGuide } from "./axe-guide";
import { selectAssemblyCord, axePanel, chooseBinding, loadPartChoices, chooseAxePart, assemblyCord, selectSlot, selectedSlot } from "./axe-panel";
import { isCarcass, nearbyCarcass } from "./carcass";
import { resinPanel, paintResin } from "./resin-ui";
import { currentPine } from "./pine-resin";
import { stopDressingSound, carcassPanel, paintCarcass } from "./carcass-ui";
import { campCookingPanel } from "./camp-cooking-ui";
import { isCampCraft } from "./camp-cooking";
import { componentHold } from "./component-hold";
import { assemblyCost, isComponent } from "./axe-model";
import {nightWatch,watchAlert,attackSummary,damagedSites,siteKey} from "./night-watch-ui";
import {dist as watchDistance, interactionReach as watchReach} from "./world";
import { serviceEquipment, serviceSite } from "./work-slot-ui";
import "./build-catalog.css";
import { fieldsLink, fieldTool } from "./fields-ui";
import { pathLink, pathTool } from "./path-ui";
import {paintHints} from "./binding-hints";
import { focusCraftAction, rememberLootFocus, rememberStationFocus } from "./control-menu";
import { createControls, controlsPanel, bindControlsPanel, keyHint, rebindAction, type Action } from "./controls";
import { secondaryButtons, actionHints, applyLayout } from "./secondary-actions";
import { touchControls, touchPanel } from "./touch-controls";
import { atHive, hivePanel, paintHive, flowerPanel, flowerNames } from "./hive-ui";
import { hive } from "./colonies";
import {bindOrders,makeAction} from "./order-picker";
import {orderRows} from "./industry-ui";
import {multiplayer} from "./multiplayer-ui";
import {applyWorldPatch} from "./world-wire";
import {namesOnline,playerName} from "./multiplayer-client";
import { recipePicture, bindRecipePreview } from "./recipe-preview.ts";
import { working } from "./activity";
import {issuedWeapon,equippedMelee, isHaftWeapon} from "./weapons";
import {weaponSkills, throwStatus} from "./weapon-ui";
import {paintWork,craftMeter,workMeter,seconds} from "./craft-progress";
import {stationTicks} from "./station-xp";
import {stationHeader} from "./station-menu";
import {paintStationUpgrade,bindStationUpgrade,openStationUpgrade} from "./station-upgrade";
import { paintedName } from "./material-art";
import {worksMenu,localWorks} from "./industry-ui";
import {isWorks,works,worksName,worksArt,foundryCost} from "./works";
import {industryStatus} from "./industry";
import {smithArt} from "./gear";
import {playerAppearance,wearableIcon} from "./avatar";
import {equipmentPane,updateEquipmentPreview} from "./equipment-pane";
import { Gem, ChevronUp } from "lucide";
import { visiblePackSlots, overflowCount, nextCarryingLevel } from "./inventory";
import { nearCart, nearWorkshop } from "./cart";
import {successionView, transferBlocked, slowTransfer, rescueRoute,trackRescue} from "./succession-view";
import { travelBlocked } from "./travel-fade";
import {statusCue} from "./status-ui";
import {clockPanel,paintClock,restMeter} from "./clock-ui";
import {advanceWorld} from "./sleep";
import {calendarDate,timeText} from "./clock";
import { lightingPanel, lightingLink, lightingMenu, lightingHint } from "./lighting-ui";
import { placementReason } from "./lighting";
import {
  arrowBench,
  recipeTarget,
  guideButton,
  type RecipeTarget,
} from "./craft-guide";
import { explored, paintFog, visibleRegions } from "./fog";
import { guide, naturePanel, regionalMap } from "./field-guide";
import { animals, dens, patchKeys, patches, setIcon } from "./field-data";
import { animalPoint, postSite } from "./regional";
import { atlas, atlasGestures, atlasPanel } from "./atlas";
import {
  activities,
  book,
  fieldBook,
  questTools,
  type Goal,
} from "./field-book";
import {
  region,
  place as placeName,
  nextExit,
  regions,
  valley,
  type Region,
} from "./geography";
import {partyHud,toggleParty} from "./party-ui";
import {companionSlots,fieldJobs} from "./party";
import { escortDestination, escortPanel } from "./escort-ui";
import { entry, restoreEntries } from "./journal-entry";
import {
  spareHammer,
  residentAlerts,
  type ResidentGuide,
} from "./resident-help";
import { stationInventory } from "./exchange-ui";
import { stackKey, nearResident, stationAddress } from "./exchanges";
import { awaitingPickup, craftSite } from "./craft-site";
import { stationSite } from "./stations";
import { woodworkingBench } from "./woodworking";
import {
  footerCue,
  nextFurniture,
  panelCue,
  planAction,
  questCue,
} from "./quest-cues";
import { exercise } from "./playtest";
import {
  gearStation,
  isStation,
  serviceCap,
  serviceFor,
  canService,
  type GearStation,
} from "./stations";
import { arrowCard, selectArrowPart,stationTitle, workshopPanel, workshopLink } from "./workshop-ui";
import { activeChest, lootChance } from "./chests";
import { canPlaceChest, cartReason } from "./cart";
import {
  treasurePanel,
  wagonPanel,
  cartStatus,
  cartHud,
  wagonQuest,
  wagonObjective,
} from "./treasure-ui";
import { priorityControls } from "./priority-controls";
import { applyNodeChanges } from "./node-updates";
import { basketCost } from "./weaving-data.ts";
import { nearWeaver } from "./weaving";
import { knowsRecipe } from "./unlocks";
import { arrowReason } from "./tutorial";
import { campRoom } from "./camps";
import { nearestTreasure } from "./treasure";
import { mountQuestMap } from "./quest-map";
import { journalMapState, journalMapActions } from "./journal-map";
import { chapterFor, chapters } from "./chapters";
import { questIds, rewardText, type QuestId } from "./quest-rewards";
import { startPlaytest, playtestMenu } from "./playtest-ui";
import { icon, art } from "./icons";
import { nearbyRack, tanTicks, dryTicks, rackRails, crossbarReason } from "./tanning";
import {
  roomSite,
  placement,
  fits,
  price,
  stages,
  duration,
  needed,
  unlock,
  progress,
  supplied,
  furnitureCost,
} from "./construction";
import { localTown, townLevel } from "./town";
import { containerPanel } from "./storage-ui";
import { currentContainer, containerRoom } from "./storage";
import { furnishReason, upgradeReason } from "./construction";
import { roomArt, furnishings } from "./rooms";
import { buildingMaxHP, missingDefense, raidAdvice, raidStatus } from "./raids";
import {
  assignmentGuide,
  assignmentArt,
  invitationPanel,
  recruitmentJournal,
  recruitmentTracker,
  residentPanel,
  type ResidentTab,
  residentPortrait,
  workersPerPage,
} from "./resident-ui";
import { townTabs, civicPanel, hungerHud, type TownPage } from "./civic-ui";
import { hungry } from "./needs";
import { livestockPanel } from "./wildlife";
import { packControls, itemName } from "./pack-controls";
import {
  catalog,
  toolSlots,
  isTool,
  type Tool,
  type Condition,
  type Item,
} from "./equipment";
import { thumb } from "./thumbnail";
import { editor, portrait } from "./creator";
import { decodeLook, type Look } from "./appearance";
import { fitness } from "./movement";
import {
  capacity,
  load,
  materials,
  atHome,
  accessible,
  hasStorage,
  roomFor,
  isMaterial,
  maxStack,
  type Stack,
  packs,
  available,
} from "./inventory";
import {
  requirements,
  decorateAmounts,
  message,
  symbolFor,
  materialSprite,
} from "./material-ui";
import {
  craftTicks,
  availableToolIndex,
  toolSpecs,

  maxUses,
} from "./tools";
import { objective, findPip } from "./journal";
import { controllerAudio, regionAmbience, footsteps, beep, toggleAudio, goldSound } from "./audio";
import { drain, type Impact } from "./feedback";
import { paintExperience } from "./experience";
import { skillProgress, huntingDamageBonus, huntingStealth, processingSpeedBonus, processingYieldChance, type Skill } from "./progression";
import "@fontsource/nunito/latin-800.css";
import "@fontsource/lora/latin-700.css";
import "./style.css";
import "./atlas.css";
import "./inventory-shell.css";
import "./pack-drag.css";
import "./pointer";
import "./button-tips";
import {
  gearControls,
  gearAttributes,
  gearTitle,
  equippedSummary,
} from "./gear-ui";
import { shopCost } from "./gear";
import {
  Hammer,
  LayoutGrid,
  Users,
  Handshake,
  Map as MapIcon,
  ArrowLeftRight, HeartPulse,
  Settings,
  GitFork,
  ScrollText,
  ChevronDown,
  Shield,
  Backpack,
  X,
  Castle,
  type IconNode,
} from "lucide";
import {
  world,
  addSoloNeighbor,
  restoreWorld,
  nearestDrop,
  command,
  tick,
  plans,
  levels,
  isBuildable,
  maxHP,
  score,
  zoneType,
  type Player,
  type Site,
  type Kind,
  type Command,
} from "./world";
import { diagnostics, toggleLogging } from "./telemetry";
import { hosts } from "./rooms";
import { scene } from "./scene";
import { firstInput, playable } from "./launch";
import "./woodland.css";
import "./candle-theme.css";
import "./candle-core.css";
import "./candle-secondary.css";
document.documentElement.classList.add("woodland");
const el = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const modal = document.querySelector("dialog")!;
bindRecipePreview(modal,()=>p);
const btn = (op: string, title: string, body = title, reason = "") =>
  '<button data-op="' +
  op +
  (reason ? '" disabled aria-label="' : '" aria-label="') +
  title +
  (reason ? " · " + reason : "") +
  '">' +
  body +
  "</button>";
const params=new URLSearchParams(location.search);
const invite=new URLSearchParams(location.hash.slice(1)).get("join");
if(invite!==null) params.set("join",invite);
window.addEventListener("hashchange",()=>{
  if(new URLSearchParams(location.hash.slice(1)).has("join"))location.reload();
});
const room=params.has("room")||params.has("join")||params.has("host")
  ? params.get("room")||"pending" : undefined;
const run = room?undefined:await startPlaytest(params);
let w = run?.world ?? world(undefined, true),
  id = 0,
  tab = "",
  building = "",
  planFlip = false,
  zoom = loadZoom(),
  lastZone = "";
const pause = soloPause(!room);
bindSettings(modal, refreshPanel);
const reference=atlasDialog(!!room,()=>{
  clearActions();cancelAim();
  if(walking){send("stop");walking=false;}
  if(run)playtest?.save();
});
bindAtlas(reference.show);
const saveKey = "maple.world.7";
const appearanceKey = room ? "maple.look.online."+room : run ? "maple.playtest.look" : "maple.look";
loadPartChoices(room ? "room."+room : run ? "playtest" : "solo");
const creator = editor(),
  face = portrait();
function startLook() {
  if (run) return;
  if(room){
    if(!p.customized && tab!=="creator")show("creator");
    return;
  }
  const saved = localStorage.getItem(appearanceKey);
  if (saved && decodeLook(saved)) {
    if (!p.customized) send("look", saved);
  } else if (!p.customized) show("creator");
}
if (!room && !run) {
  let fresh = true;
  try {
    const saved = localStorage.getItem(saveKey);
    if (saved) {
      w = restoreWorld(JSON.parse(saved));
      fresh = false;
    }
  } catch {}
  addSoloNeighbor(w, fresh);
}
let p = w.players[id];
const notesKey =
  "maple.atlas." + (room ?? (run ? "test." + run.scenario : "solo"));
let pin = localStorage.getItem(notesKey + ".quest") || "";
atlas.pins = regions.filter(
  (k) => localStorage.getItem(notesKey + "." + k) === "yes",
);
atlasGestures(modal);
function filterHistory() {
  const search = modal.querySelector<HTMLInputElement>("#chronicle");
  if (!search) return;
  const rows = modal.querySelectorAll<HTMLButtonElement>(
    ".pages>div:first-child .record",
  );
  let found = false;
  for (const row of rows) {
    row.hidden = !row.textContent
      .toLowerCase()
      .includes(search.value.trim().toLowerCase());
    if (!row.hidden) found = true;
  }
  el("#no-match").hidden = found;
}
modal.addEventListener("input", filterHistory);
const trace = diagnostics(() => ({ w, p, zoom, multi: !!room, speed:run?.speed??1, paused:!!run?.paused||pause.paused }), room ? undefined : run ? "playtest" : "campaign");
function send(op: string, key = "", i = -1, x = 0, y = 0, cells?: number[], movingUse = false) {
  if (op !== "go" && op !== "use")
    trace.log("command", { op, target: key, node: i });

  const c: Command = { op, key, i, x, y, member:activeId(p) };
  if (cells) c.cells = cells;
  if (movingUse) c.movingUse = true;
  if (op === "build") c.flip = planFlip;
  if (room) {
    online.send(c);
  } else {
    command(w, p, c);
    if (run) playtest?.observe();
  }
}
const handoff=craftHandoff(send);
const releaseComponent = componentHold((op, key, count) => {
  if(op==="holdService"){ gear.repair.replace(true); refreshPanel(); return; }
  if (op === "craftBasket") {
    const loom = craftSite(p, "basket");
    if (!loom || !nearWeaver(p)) return;
    send("industryWeave","basket",1,0,stationAddress(p,loom));
    if(collecting?.action==="craftBasket")collecting=undefined;
  } else if (op === "craftTool" && isTool(key) && assembling && assemblyTool === key) {
    send("assembleTool", key + ":" + assemblyCord(p,key));
    if (collecting?.action === "craftTool:" + key) collecting = undefined;
  } else {
    if (op === "makeComponent") chooseAxePart(op, key, count);
    send(op, key, count);
  }
  refreshPanel();
}, (key, op, id) => {
  if(op==="holdService"){ gear.repair.replace(false);return; }
  if (op === "craftBasket") send("releaseLoom");
  else if (op === "gatherResin") send("stopResin");
  else if (op === "processCarcass") { stopDressingSound(); send("stopCarcass", key, id); }
  else send("releaseComponent", key);
});
bindControlsPanel(modal);
el("#ui").insertAdjacentHTML("beforeend", '<div id="escort-hud"></div><div id="night-veil" hidden></div>');
el("#moves").innerHTML=secondaryButtons()+'<div id="cart-hud"></div>';
el("#ui").addEventListener("contextmenu",e=>{
  const button=(e.target as Element).closest<HTMLButtonElement>("[data-secondary]");
  if(!button || tab || online.open || p.dead) return;
  e.preventDefault();
  const action=button.dataset.secondary as Action;
  const key=action==="toggleWeapon"&&canFlip()?"flip":action;
  show("controls");
  rebindAction(key);
});
const launchScreen = el("#launch-status");
launchScreen.querySelector("a")!.href = location.href;
const phase = launchScreen.querySelector('[role="status"]')!;
phase.textContent = "Growing your village…";
performance.mark("amberstory:scene-start");
const { render, highlightHome, gamepadAim, gamepadUse, chopPine, resetTarget, padDevice, releasePad, aim, cancelAim, repeatTarget, holdingTarget, steeringHold, guardTarget } =
  await scene(
    (a, key, networkId) => {
      if (p.dead || building === "paths" || building === "fields") return;
      firstInput();
      if (!building && key.startsWith("fieldgate-")) return send("fence","toggle",-1,0,0,[Number(key.slice(10))]);
      if (building) {
        if(building.startsWith("public-")){
          const kind=building.slice(7);
          if(publicPlacement(w,p,kind,a))return;
          send("publicBuild",kind,-1,a.x,a.y);
        } else if (building.startsWith("light-")) {
          const key = building.slice(6);
          if (placementReason(w, p, key, a)) return;
          send("placeLight", key, -1, a.x, a.y);
        } else if (building === "hauled") {
          if (!canPlaceChest(w, p, a)) return;
          send("placeChest", "", -1, a.x, a.y);
        } else if (building.includes(":")) {
          const [sprite, flip, move, free] = building.split(":");
          const pt = placement(a, free === "1"),
            b = roomSite(w, p);
          if (!b || !fits(b, pt, +move)) return;
          send("furnish", sprite.slice(-1) + "-" + flip, +move, pt.x, pt.y);
        } else {
          if (!isBuildable(w, p, a, building as Kind, planFlip)) return;
          send("build", building, -1, a.x, a.y);
        }
        building = "";
      } else if (key.startsWith("ruin-") || key.startsWith("damage-")) {
        const b=key.startsWith("ruin-")?p.rubble[Number(key.slice(5))]:p.buildings[Number(key.slice(7))];
        if(b)reviewDamage(b);
      } else if (key.startsWith("fixture-")) {
        show("lighting");
      } else if(key==="resident-"+founderId) {
        show("roster");
      } else if (key.startsWith("resident-")) {
        show("town", Number(key.slice(9)));
        if (p.residents.some(r=>r.id===selectedResident && r.companion)) {
          residentTab = "companion";
          refreshPanel();
          modal.scrollTop = 0;
        } else if (
          p.basket &&
          currentGoal().hint === "assign-basket" &&
          isFern(p,p.residents.find((r) => r.id === selectedResident))
        ) {
          residentTab = "inventory";
          followResident = true;
          refreshPanel();
        }
      } else if (key.startsWith("flower-")) {
        flowerIndex = Number(key.slice(7));
        if (inspectedFlower()) show("flower");
      } else if (key === "waystation") {
        guide.zone = region(p.zone);
        guide.page = 5;
        show("nature");
      } else {
        const before = p.interacted;
        const stick = input.move();
        // Pad attacks resolve in place, including when the target moved
        // between rendering, send and authoritative room processing.
        const moving = !!key && input.device() === "gamepad" &&
          (!!(stick.dx || stick.dy) || /^(enemy-|boar-)/.test(key));
        send("go", key, networkId ?? -1, a.x, a.y, undefined, moving);
        // A nearby interaction can complete without another simulation tick.
        if (run?.paused && p.interacted !== before) paint();
      }
    },
    trace.log,
    () => send("stop"),
    () => send("counterPress"),
    p,
    w,
  ).catch((error) => {
    phase.textContent = "The game couldn’t start. Check your connection and retry.";
    launchScreen.querySelector("progress")?.remove();
    throw error;
  });
performance.mark("amberstory:scene-ready");
const nav: [string, string, IconNode][] = [
  ["build", "Build", Hammer],
  ["town", "Town", Castle],
  ["inventory", "Character", Backpack],
  ["map", "World map", MapIcon],
  ["diplomacy", "Diplomacy", Handshake],
  ["raid", "Defense", Shield],
];
el("footer").innerHTML = nav
  .map(([op, title, n]) => {
    const button = btn(op, title, icon(n) + "<b>" + title + "</b>");
    return op === "inventory" ? `<div class="character-split"><span id="tool-warnings"></span>${button}<button id="character-arrow" popovertarget="character-tabs" aria-label="Character tabs">${icon(ChevronUp)}</button></div>` : button;
  })
  .join("");
bindWorldZoom((change) => {
  if (tab || online.open || document.querySelector("dialog[open]")) return;
  zoom = saveZoom(zoom + change);
  paint();
});
const secs = (t: number) => Math.max(0, Math.ceil((t - w.t) / 20));
const warning = () => p.underAttack;
const row = (picture: string, text: string, button = "") =>
  "<section>" + picture + "<div>" + text + "</div>" + button + "</section>";
function checklist(q: ReturnType<typeof objective>) {
  return (
    '<span class="checklist">' +
    q.steps
      .map(
        ({ label, current, total, picture }) =>
          '<span class="' +
          (current === total ? "done" : "") +
          '">' +
          (picture
            ? `<img class="quest-item" src="/art/${paintedName(picture)}.webp" title="${label}" alt="${label}">`
            : label.replace(
                / (wood|stone|ore|leather|planks?|hides?|food|fiber|reed|fern)$/,
                (_, k) => " " + symbolFor(k.replace(/s$/, "")),
              )) +
          "<b>" +
          current +
          "/" +
          total +
          "</b></span>",
      )
      .join("") +
    "</span>"
  );
}
const cost = (k: Kind) => requirements(p, price(k));
function mainGoal() {
  return (run && exercise(run)) ?? objective(p, w.t, w.drops, w);
}
function activeQuests() {
  return activities(p, w.t, mainGoal(), w);
}
function tracked() {
  const list = activeQuests();
  return list.find((a) => a.key === pin) ?? list[0];
}
let collecting: (RecipeTarget & { arrowsBeforePickup?: number; path?: string; made?: number; done?: boolean }) | undefined;
function beginGuide(target: NonNullable<typeof collecting>) {
  collecting = target;
  show();
  paint();
  craftingGuide.open = true;
  craftingGuide.scrollTop = 0;
}
// Any goal at all, worked out from what is still in the way.
function beginPath(id:string){
  const name=targetName(id);
  if(name)beginGuide({path:id,name,cost:{},action:"path",made:goalCount(id)});
}
const pathCord=(id:string)=>{const r=recipeBook().byId.get(id);return r&&recipeCord(r)};
function goalCount(id:string){
  const r=recipeBook().byId.get(id);
  if(r?.family==="plan")return p.buildings.filter(b=>b.kind===r.key).length;
  if(r&&isMaterial(r.output))return p[r.output]+p.storage[r.output];
}
function currentGoal(): Goal {
  if(collecting?.done)return questGoal();
  if(collecting?.path)return pathGuide(w,p,collecting.path,pathCord(collecting.path)).goal;
  return collecting ? guideGoal(p, collecting, w) : questGoal();
}
function questGoal(): Goal {
  const selected = pin ? tracked() : undefined;
  const q = selected?.goal ?? mainGoal();
  const auto =
    q.hint==="Willowfen"||q.hint==="meetflint"?"Willowfen":q.hint === "Crossroads" || q.reward === "pip"
      ? "Crossroads"
      : q.hint === "Outskirts" || q.hint === "rescue"
        ? "Outskirts"
        : (q.reward === "ore" || q.gather.includes("ore")) && p.zone !== "Ridge"
          ? "Deepwood"
          : undefined;
  const to =
    rescueRoute(p) ?? atlas.waypoint ?? (pin === "main" ? auto : (selected?.zone ?? auto));
  if (
    to &&
    (region(p.zone) !== to || p.zone.includes("/") || (to==="town" && p.zone!==p.name))
  ) {
    const hint = (to==="town" && region(p.zone)==="town"&&!p.zone.includes("/")?"Outskirts":nextExit(p.zone, to,w)) as Goal["hint"];
    const first = hint === "Outside" ? "the exit" : valley[region(hint!)].name;
    const tip =
      first === valley[to].name
        ? "Follow the path to " + first + "."
        : "Follow " + first + " toward " + valley[to].name + ".";
    return {
      ...q,
      ...(atlas.waypoint==="town"?{title:"Return home",steps:[],picture:"house",reward:undefined}:{}),
      hint,
      tip,
      plan: undefined,
      gather: [],
      tool: undefined,
      action: "map",
    };
  }
  return q;
}
// A resident shortcut guides just this menu visit. The tracked quest stays active.
let residentGuide: ResidentGuide | undefined;
const planGroups = {
  "Housing & storage": ["tent", "house", "crate", "storehouse"],
  Workshops: ["rack", "weaver", "bench", "wagonshop", "haft", "leatherworks", "kiln", "furnace", "forge", "jeweler"],
  Town: ["farm", "market", "hall", "tower"],
} satisfies Record<string, Kind[]>;
let planFilter = "All";
function buildPanel() {
  const room = roomSite(w, p);
  if (room?.placed && p.zone.startsWith(p.name + "/")) {
    const choices = furnishings[room.kind];
    const guided = residentGuide
      ? undefined
      : nextFurniture(w, p, currentGoal());
    return (
      (room.kind === "tent"
        ? "<p>Two bedrolls and one pouch fit here. Build a cottage for more space.</p>"
        : '<p class="pointer-help">Choose a piece, then click a clear spot. Press G for free placement or R to mirror it. Moving is free.</p><p class="pad-help">Choose a piece. Aim with the right stick and press A to place it. B cancels.</p>') +
      choices
        .map((name, i) => {
          if (
            (room.kind === "tent" && i === 1) ||
            (room.kind === "storehouse" && i === 1 && townLevel(p) < 3)
          )
            return "";
          const recipe = furnitureCost(room.kind, i);
          const short = materials.some(
            (k) => available(p, k) < (recipe[k] ?? 0),
          );
          const craft = btn(
            "furniture:" + i,
            "Craft & place",
            undefined,
            furnishReason(p, room, i) ||
              (short ? "Gather the missing materials first" : ""),
          );
          return row(
            art(roomArt(room.kind + "-" + i)).replace("<img",`<img data-record="furnishing:${room.kind}:${i}"`),
            "<b>" + name + "</b><br>" + requirements(p, recipe),
            guided && i === guided.index
              ? planAction(craft, guided.picture)
              : craft,
          );
        })
        .join("") +
      (room.placed.length ? "<h3>In this room</h3>" : "") +
      room.placed
        .map((f, i) =>
          row(
            art(roomArt(room.kind + "-" + f.index)),
            choices[f.index],
            btn("furniture:" + f.index + ":" + i, "Move"),
          ),
        )
        .join("")
    );
  }
  if(isRegion(p.zone))return publicPlans(w,p)+lightingLink(w,p);
  if (p.zone !== p.name)
    return (
      "<p>" +
      (room && !room.placed
        ? "This original building is already furnished. New buildings can be furnished individually."
        : "Build in your own clearing or furnish a room at home.") +
      "</p>"
    );
  const recommended = residentGuide ? residentGuide.plan : currentGoal().plan;
  const choices=!residentGuide&&currentGoal().reward==="firstShop"&&!currentGoal().hint;
  const full =
    p.buildings.length + p.rubble.length + p.projects.filter((j) => !j.upgrade).length >= 24;
  const unlocked = (Object.keys(plans) as Kind[]).filter(k =>
    !unlock(p,k) && (k !== "hall" || (!levels(p,k) && !p.projects.some(j => j.kind === "hall"))));
  const groups = Object.entries(planGroups)
    .map(([label,kinds]) => [label, new Set<Kind>(kinds)] as const)
    .filter(([,kinds]) => unlocked.some(k => kinds.has(k)));
  const filterable = unlocked.length >= 6 && groups.length > 1;
  const selected = filterable && groups.find(([label]) => label === planFilter);
  const filters = filterable ? `<div class="plan-filters" role="group" aria-label="Filter building plans">
    ${["All", ...groups.map(([label]) => label)].map(label =>
      `<button data-op="planFilter:${label}" aria-pressed="${label === (selected ? selected[0] : "All")}">${label}</button>`).join("")}
  </div>` : "";
  const projects =
    p.projects
      .map((j) =>
        row(
          art(roomArt(j.kind)).replace("<img",`<img data-record="plan:${j.kind}"`),
          "<b>" +
            plans[j.kind][0] +
            "</b>" +
            (supplied(j)
              ? progress(j) + `<progress aria-label="Construction progress" value="${j.progress}" max="${duration(j)}"></progress>`
              : stages(j.kind,j.fromLevel)[j.stage].name +
                requirements(p, stages(j.kind,j.fromLevel)[j.stage].cost, j.paid)),
          (supplied(j)
            ? btn("help:" + j.uid, "Hammer")
            : btn(
                "supply::" + j.uid,
                "Deliver",
                undefined,
                materials.some((k) => needed(j, k) > 0 && p[k] > 0)
                  ? ""
                  : "Bring the supplies in your pack",
              )) +
            btn(
              "abandon::" + j.uid,
              "Remove plan and refund current stage only",
              "×",
            ),
        ),
      )
      .join("");
  const suggested = (k: Kind) => k === recommended || (choices && ["haft","leatherworks"].includes(k));
  const cards = unlocked
      .filter(k => !selected || selected[1].has(k))
      .sort((a,b) => Number(suggested(b)) - Number(suggested(a)))
      .map(k => {
        const [name,,,desc] = plans[k];
        const place = btn(
          "place:" + k,
          "Place " + name + " plan",
          "Place plan",
          full ? "Town has reached the building limit" : "",
        );
        return row(
          art(roomArt(k)).replace("<img",`<img data-record="plan:${k}"`),
          `<b>${name}</b><small>${desc}</small>` + cost(k),
          suggested(k) && !full && !residentGuide
            ? planAction(place, k)
            : place,
        );
      })
      .join("");
  return `<div class="build-catalog">
    <div class="plan-intro">Place a plan now and deliver materials later. <span><kbd>${keyHint("flip") || "R"}</kbd> Flip</span></div>
    ${filters}
    <div class="plan-list" data-scroll="plans-${planFilter}">
      ${projects && !selected ? `<h3>In progress</h3>
        ${p.projects.some(j => !supplied(j)) ? "<p>Counts show materials already delivered.</p>" : ""}
        ${p.projects.some(supplied) && !p.toolCondition.hammer?.hp ? "<p>Equip a hammer to build or assign a builder with one.</p>" : ""}${projects}
        <h3>Building plans</h3>` : ""}
      ${cards}${planFilter==="All"?publicPlans(w,p):""}
    </div>
    <div class="build-extras"><h3>Landscaping</h3>
      <div>${pathLink()}${fieldsLink()}${lightingLink(w,p)}</div>
    </div>
  </div>`;
}
function meter(id: Tool, state: Condition) {
  if(state.parts)return partBars(state.parts) + (state.hp ? "" : "<small>Worn out</small>");
  const max = maxUses(id, state);
  return `<progress class="condition ${state.hp <= max / 5 ? "low" : ""}" value="${state.hp}" max="${max}"></progress><small>${state.hp}/${max}${state.reinforced ? " · Reinforced" : ""}</small>`;
}
function toolBelt() {
  const quest = currentGoal();
  return (
    '<div class="tool-belt">' +
    toolSlots
      .map((id) => {
        const item = p.equipped[id];
        const melee = p.wornGear[id];
        const issued=id==="spear" && issuedWeapon(p,"spear");
        if(issued)return `<div class="slot" data-issued="true" data-tool-slot="spear" data-tip="Issued to ${activeResident(p)?.name}">${art("kit-"+issued.id)}<div><b>${kitName(issued)}</b><small>${kitLife(issued)}</small></div></div>`;
        if (item && isHaftWeapon(item) && melee?.maxDurability) {
          const hp=melee.durability??0,max=melee.maxDurability;
          return `<div data-tool-slot="spear" class="slot" data-item="${item}" data-amount="1" ${gearAttributes(melee)}>
            ${art(smithArt(melee)??"stone-"+item)}<div><b>Weapon</b>
            <progress class="condition ${hp<=max/5?"low":""}" value="${hp}" max="${max}"></progress>
            <small>${hp}/${max}</small></div></div>`;
        }
        const state = p.toolCondition[id];
        return `<div data-tool-slot="${id}" data-wear="${state?wearLevel(id,state):"ok"}" class="slot ${!residentGuide && quest.tool === id && !state ? "suggested" : ""}" ${state ? `data-item="${id}" data-amount="1" ${gearAttributes(p.wornGear[id])}` : ""} title="${id === "spear" ? "Weapon · " : ""}${state?.parts ? toolNames[headTool[state.parts.head.id]] : catalog[id].name} · ${toolSpecs[id].use}">${state?.parts ? axeIcon(state.parts.cord.id,state.parts.head.id) : smithArt(p.wornGear[id])?art(smithArt(p.wornGear[id])!):thumb(id)}<div><b>${id === "spear" ? "Weapon" : id}</b>${state ? meter(id, state) : "<small>Empty</small>"}</div></div>`;
      })
      .join("") +
    rangedSlot(quest.reward === "equip_bow") +
    "</div>"
  );
}

function canFlip(){
  return !!building && building!=="paths" && building!=="fields" && !building.startsWith("public-") && !building.startsWith("light-") && building!=="hauled";
}
function secondaryHints(){
  actionHints(a=>keyHint(a),a=>keyHint(a,"keyboard"),canFlip(),document.documentElement.classList.contains("pad-mode"));
}
let previousFlip=false;
const displayedWeapons = new WeakMap<HTMLElement,string>();
function updateMoves(){
  const flip=canFlip();
  if(flip!==previousFlip){previousFlip=flip;secondaryHints();}
  const ranged=rangedWeapon(p);
  const aim=p.weaponMode==="ranged" && !!ranged;
  const status=throwStatus(w,p);
  const mode=flip?"Flip":aim?(ranged==="bow"?"Shoot":"Throw"):p.weaponMode==="auto"&&ranged?"Auto":"Melee";
  for(const button of moveButtons){
    const op=button.dataset.secondary;
    if(op==="toggleWeapon"){
      const melee=improvisedMelee(p)??equippedMelee(p);
      const weaponArt = (id: typeof melee | typeof ranged, throwing = false) => {
        if (!id) return "";
        if (id === "branch" || id === "pebble") return art(id);
        if (id === "bow") return art("kit-" + (issuedWeapon(p,"bow")?.id ?? "bow"));
        if (throwing) {
          const spear = chosenSpear(p);
          const sprite = smithArt(spear?.gear);
          if (sprite) return art(sprite);
          if (spear?.tool?.parts) return axeIcon(spear.tool.parts.cord.id,spear.tool.parts.head.id);
        }
        if (id === "spear" && issuedWeapon(p,"spear")) return art("kit-"+issuedWeapon(p,"spear")!.id);
        const parts = isTool(id) && p.toolCondition[id]?.parts;
        if (parts) return axeIcon(parts.cord.id,parts.head.id);
        return art(smithArt(p.wornGear[isTool(id)?id:"spear"]) ?? (isTool(id)?"avatar-"+id:"stone-"+id));
      };
      const pictures=flip ? "" : (aim ? "" : weaponArt(melee)) +
        (aim || p.weaponMode==="auto" ? weaponArt(ranged,true) : "");
      const holder=button.querySelector<HTMLElement>(".weapon-pictures")!;
      if (displayedWeapons.get(holder) !== pictures) {
        holder.innerHTML = pictures;
        displayedWeapons.set(holder,pictures);
      }
      button.dataset.weapon=flip ? "flip" : p.weaponMode;
      if(!flip){
        const key=keyHint("toggleWeapon");
        const info=[mode,status.tip,status.recovery?status.recovery+" ("+(keyHint("pickup")||"Pick up")+")":"","Switch melee / ranged"+(key?" ("+key+")":"")].filter(Boolean).join(" · ");
        button.dataset.tip=info+(document.documentElement.classList.contains("pad-mode")?"":" · Right-click to rebind");
        button.setAttribute("aria-label",info);
      }
      const badge=button.querySelector("em");
      if(!flip && (status.active||status.fallback)){
        const value=(status.fallback?"↪":"")+status.count;
        if(!badge)button.insertAdjacentHTML("beforeend","<em>"+value+"</em>");
        else if(badge.textContent!==value)badge.textContent=value;
      }else badge?.remove();
      button.setAttribute("aria-pressed",String(aim&&!flip));
      button.disabled=p.dead || (!!building&&!flip);
      continue;
    }
    const remaining=Math.max(0,p.motion[op==="roll"?"rollReady":"jumpReady"]-w.t);
    button.disabled=remaining>0||p.dead||p.motion.rollUntil>w.t||p.motion.jumpUntil>w.t||!!building||p.cart.hitched;
    button.style.setProperty("--sweep",remaining ? Math.min(1,remaining / (op==="roll"?fitness(p).rollDelay:fitness(p).jumpDelay))*360+"deg":"0deg");
    const small=button.querySelector("small")!;
    const label=remaining?(remaining/20).toFixed(1)+"s":keyHint(op as Action);
    if(small.textContent!==label)small.textContent=label;
  }
}

function rangedSlot(guide: boolean) {
  const selected = rangedWeapon(p);
  if (selected && selected!=="bow") {
    const label = selected==="branch"?"Stick":selected==="pebble"?"Pebble":"Spear";
    return `<div data-tool-slot="ranged" class="slot ranged-slot" data-tip="Switch modes to throw · Recover with Pick up">${art(selected==="spear"?"avatar-spear":selected)}<div><b>Ranged</b><small>${label} · ${selected==="spear"?throwStatus(w,p).count:p[selected]}</small></div></div>`;
  }
  const bow = p.equipped.ranged;
  const issued=issuedWeapon(p,"bow");
  return `<div data-tool-slot="ranged" data-slot="ranged" data-issued="${!!issued}" class="slot ranged-slot ${guide ? "suggested" : ""}"
    ${bow ? `data-item="bow" data-amount="1" ${gearAttributes(p.wornGear.ranged)}` : ""}>
    ${issued?art("kit-"+issued.id):thumb("bow")}<div><b>Ranged</b><small>${issued?kitName(issued)+" · "+kitLife(issued):bow ? catalog.bow.name : "Empty"}</small></div>
    ${symbolFor("arrow")}<b aria-label="Arrows carried">${ammo(p)}</b></div>`;
}
function showBasketRecipe() {
  const action =
    p.zone !== p.name
      ? "home"
      : !p.buildings.some((b) => b.kind === "weaver")
        ? "buildWeaver"
        : !nearWeaver(p)
          ? "visitWeaver"
          : "craftBasket";
  show("inventory", -1, false, {
    action,
    picture: action === "craftBasket" ? "basket" : "weaver",
    label: "Gathering basket",
  });
}
function weavingRecipe(guide: boolean) {
  if (!knowsRecipe(p, "basket")) return "";
  const station =
    awaitingPickup(p, "basket") ?? p.buildings.find((b) => b.kind === "weaver");
  const travel =
    p.zone !== p.name
      ? btn("guideHome", "Show walking route")
      : !station
        ? btn("buildWeaver", "Build station")
        : !nearWeaver(p)
          ? btn("visitWeaver", "Go to station")
          : "";
  const loom = nearWeaver(p) ? craftSite(p,"basket") : undefined;
  const carried = loom?.industry?.queue[0]?.load?.items;
  const ingredients = carried ? {reed:available(p,"reed")+(carried.reed??0),fern:available(p,"fern")+(carried.fern??0)} : undefined;
  return `<section class="ammo-recipe basket-recipe ${guide ? "guided-action" : ""}">
 ${recipePicture("kit-basket","Gathering basket",art("basket"))}<div><b>Gathering basket</b><small>Weaving station · +1 food per trip</small>
 <div class="tool-action">${requirements(p, basketCost,ingredients)}${travel}${loom && p.craft?.id !== "basket" ? makeAction(p,loom,"basket","craftBasket") : ""}${guideButton("basket")}</div>${loom ? orderRows(p,loom,"basket") : ""}
 ${loom ? '<small class="loom-tip">Assign Crafting in Town to have residents gather nearby supplies and weave when you stop.</small>' : ""}</div></section>`;
}
function fieldRepairs() {
  return toolSlots.map(id => {
    const tool = p.toolCondition[id];
    if (!tool || tool.parts || p.wornGear[id]) return "";
    const worn = tool.hp < maxUses(id, tool);
    if (!worn) return "";
    return `<button data-inspect data-work data-work-slot="${id}">Repair ${id} · ${tool.hp}/${maxUses(id, tool)}</button>`;
  }).join(" ");
}
let assembling = false;
let assemblyTool:Tool="axe";
let packExpanded = false;
function craftPanel() {
  const quest = currentGoal();
  const suggested = residentGuide ? residentGuide.tool : quest.tool;
  const inlinePart = p.craft && (assembling ? isComponent(p.craft.id) || (p.craft.cord && p.craft.id === assemblyTool) : isCampCraft(p.craft.id));
  const meter = p.craft && !inlinePart ? craftMeter(p) + btn("cancelCraft","Cancel craft") : "";
  const equip = (id: Tool) => {
    const held = p.toolCondition[id], i = availableToolIndex(p,id);
    return i >= 0 && !held?.hp
      ? btn("equip:" + id + ":" + i, held ? "Equip spare" : "Equip")
      : "";
  };
  if (assembling)
    return (meter ? `<div class="assembly-work">${meter}</div>` : "") + axePanel(p,suggested===assemblyTool,equip(assemblyTool),btn,assemblyTool);
  const cards = [...toolSlots]
    .sort((a,b) => Number(b === suggested) - Number(a === suggested))
    .map(id => {
      const cls = "tool-recipe" + (suggested === id ? " suggested" : "");
      const cord = assemblyCord(p,id);
      const cost = assemblyCost(cord,p,id);
      const required = id === "spear" ? 4 : 3;
      const total = required - Object.keys(cost).filter(k => isMaterial(k) && !available(p,k)).length;
      const segments = Array.from({length:required},(_,i)=>i+1).map(i => `<i class="${i <= total ? "filled":""}"></i>`).join("");
      return `<section class="${cls}" data-ready="${total === required}" data-axe-cord="${cord}">
        ${recipePicture(id,toolNames[id],axeIcon(cord,toolHeads[id]))}<div><b>${toolNames[id]}</b><small>${id==="axe"?"Chop trees":toolSpecs[id].use}</small></div>
        <div class="tool-action"><span class="part-count">${segments}${total}/${required} parts</span>
        ${btn(id==="axe"?"openAxe":"openTool:"+id, "Open "+toolNames[id]+" assembly", total === required ? "Assemble ›" : "Make parts ›")}</div></section>`;
    }).join("");
  const other = weavingRecipe(!residentGuide && quest.reward === "basketCraft") +
    ammunitionRecipes(!residentGuide && quest.reward === "arrowCraft");
  const tools = '<div class="craft-family">Hand tools</div><div class="craft-catalog">' + cards + '</div>';
  const supplies = other ? '<div class="craft-family">Supplies</div>' + other : "";
  return catalogLink + meter + fieldRepairs() + (quest.reward === "basketCraft" || quest.reward === "arrowCraft"
    ? supplies + tools : tools + supplies) + campCookingPanel(w,p,true);
}
function ammunitionRecipes(guide: boolean) {
  const cost = bowCost;
  const replace =
    knowsRecipe(p, "bow") &&
    !p.equipped.ranged &&
    !p.bag.some((s) => s?.id === "bow") &&
    !p.gearChest.some((s) => s.id === "bow") &&
    !p.tutorial.bowPending;
  const busy = p.craft ? "Finish or cancel the current craft" : "";
  return (
    arrowCard(p, btn, guide) +
    (replace
      ? row(
          recipePicture("bow","Replacement bow",thumb("bow")),
          "<b>Replacement bow</b><br>" +
            requirements(p, cost) +
            guideButton("bow"),
          btn(
            "replaceBow",
            "Craft replacement bow",
            "Craft",
            busy || arrowReason(p, "bow"),
          ),
        )
      : "")
  );
}
const metalMenu = worksMenu();
bindOrders(modal,()=>p,()=>inventoryView()==="crafting" && nearWeaver(p) ? craftSite(p,"basket") : viewedStation(),send,refreshPanel);
const workspaceTabs = [
  "industry",
  "inventory",
  "weaver",
  "workshop",
  "cart",
  "tanning",
  "loot",
];
let openSite = "";
type PackView = "bags" | "storage" | "skills" | "crafting" | "chest";
let packView: PackView = "bags";
function activeSite() {
  if (openSite === "loot" && activeChest(w, p)) return "loot";
  if (openSite === "weaver" && nearWeaver(p)) return "weaver";
  if (openSite === "cart" && (nearWorkshop(p) || nearCart(p))) return "cart";
  if (openSite === "tanning" && nearbyRack(p, p.activeRack)) return "tanning";
  if (localWorks(p)) return "industry";
  const station = gearStation(p);
  return station && !isWorks(station) ? "workshop" : nearWeaver(p) ? "weaver" : "";
}
function inventoryView() {
  return tab === "inventory" ? packView : tab;
}
function viewedStation(view = inventoryView()) {
  switch (view) {
    case "industry": return localWorks(p);
    case "workshop": return stationSite(p);
    case "weaver": return craftSite(p,"basket");
    case "tanning": return nearbyRack(p,p.activeRack);
    case "cart": return nearWorkshop(p) ? craftSite(p,"wheel") : undefined;
  }
}
function skillsPanel() {
      return (
        equippedSummary(p) +
        '<details class="skill-help"><summary>Training, movement and hunger</summary><p>Hunger · ' +
        p.hunger +
        "/"+fullnessLimit(p)+". Open Time and rest → Meals to train Gluttony or Fasting. Unless fasting, at 25 you eat the oldest available meal. Running out slows you down. At zero you lose health down to 1 HP. Eating to heal is separate.</p>" +
        "<p>"+keyHint("roll")+" · Combat roll (" +
        fitness(p).rollDelay / 20 +
        "s cooldown). "+keyHint("jump")+" · Jump (" +
        fitness(p).jumpDelay / 20 +
        "s cooldown). Each successful move earns 1 Fitness XP. The first ten level-ups shorten both cooldowns and raise jump height.</p>" +
        "<p>Each gathering hit earns 1 XP, plus 3 for finishing. Carrying earns 1 XP per unit collected. Extra slots unlock at levels 2, 3, 5, 8, 13, 21, 34 and 55.</p>" +
        "<p>Open new chests and search caches to train Looting. Your chance of finding extra supplies is " +
        lootChance(p) +
        "%. Each level adds 5 percentage points up to 50%.</p></details>" +
        Object.entries(p.skills)
          .map(([k, v]) => {
            const progress = skillProgress(v,k as Skill);
            const percent = (x:number)=>Number((x*100).toFixed(1))+"%";
            const training = k==="hunting"
              ? "Wildlife damage +"+percent(huntingDamageBonus(v))+" · Detection range −"+percent(huntingStealth(v))
              : k==="processing"
                ? "Dressing speed +"+percent(processingSpeedBonus(v))+" · Extra yield "+percent(processingYieldChance(v))
                : "";
            return row(
              k === "combat" || k === "carrying" || k === "fitness"
                ? actorPortrait()
                : art(
                    k === "leadership" ? "status-guard" : k === "looting"
                      ? "trail-open"
                      : k === "hunting" ? "boar" : k === "processing" ? "flint-knife" : k === "throwing" ? "pebble"
                      : k === "archery"
                        ? "kit-bow"
                        : k === "mining"
                          ? "ore"
                          : k === "logging"
                            ? "tree"
                            : k === "beekeeping"
                              ? "beehive"
                              : "mushroom",
                  ),
              "<b>" +
                k +
                " · Lv " +
                progress.level +
                '</b><br><progress value="' +
                progress.current +
                '" max="' +
                progress.required +
                '"></progress> ' +
                progress.current +
                "/" +
                progress.required +
                " XP" + (training ? "<br>"+training : k==="leadership" ? "<br>Companion slots · "+companionSlots(p)+"/3 · Unlock at Lv 3 and 8" : ""),
            );
          })
          .join("") +
        "<p>Hunt wildlife to train Hunting. Hits and kills earn XP. Finish a carcass portion to train Processing. A knife doubles your speed. Hunting and Processing start at 50 XP and need 10 more XP per level.</p>" +
        "<p>Harvest honeycomb to train Beekeeping. Up to three bees may defend their hive. At level 2, at most two give chase. Level 3 previews incoming nectar. At level 8 only one bee gives chase. Each level through 11 shortens the pursuit.</p>" +
        "<p>Land throws with sticks, pebbles or spears to train Throwing. Bow hits train Archery. Both improve damage, accuracy and attack speed. Get closer for an easier shot.</p>" +
        weaponSkills(p) +
        (!equippedMelee(p) ? "<p>Weapon · "+(p.quest>=2?"Ember blade":"Iron sword")+"</p>":"") +
        (hasBow(p)
          ? "<p>Ranged · " +
            catalog.bow.name +
            " · " +
            ammo(p) +
            " arrows carried</p>"
          : "") +
        btn(
          "eat",
          "Restore 40 HP · 4 food",
          undefined,
          p.hp >= 100
            ? "Already at full health"
            : available(p, "food") < 4
              ? "Need 4 food"
              : "",
        )
      );
}
function characterTabs() {
  const container = currentContainer(p), site = activeSite();
  const station = gearStation(p);
  const choices: [string, string, string][] = [
    ["bags", "Equipment", thumb("scout")],
    ["crafting", "Craft", art("avatar-hammer")],
    ["catalog", "Recipe catalog", art("fieldbook")],
    ["skills", "Skills", art("fieldbook")],
  ];
  if (container) choices.push(["storage", container.label, art("crate")]);
  if (!p.campaign && atHome(p))
    choices.push(["chest", "Equipment chest", art("trail-closed")]);
  if (site === "industry") {
    const b = localWorks(p)!;
    choices.push([site, worksName(b), art(worksArt(b))]);
  }
  if (site === "workshop" && station)
    choices.push([site, stationTitle[station], art(station)]);
  if (site === "tanning") choices.push([site, "Tanning rack", art("rack")]);
  if (site === "weaver") choices.push([site, "Weaving station", art("weaver")]);
  if (site === "cart")
    choices.push([
      site,
      p.cart.built ? "Handcart" : "Wagon workshop",
      art("handcart"),
    ]);
  if (site === "loot")
    choices.push([
      site,
      activeChest(w, p)?.label ?? "Shared chest",
      art("trail-open"),
    ]);
  return choices;
}
const quickTabs = el("#character-tabs");
const arrow = el("#character-arrow");
function positionTabs() {
  const rect = arrow.getBoundingClientRect();
  quickTabs.style.left = Math.max(8, Math.min(rect.right - 185, innerWidth - 232)) + "px";
  quickTabs.style.bottom = innerHeight - rect.top + 14 + "px";
}
quickTabs.addEventListener("beforetoggle", event => {
  if ((event as ToggleEvent).newState !== "open") return;
  positionTabs();
  quickTabs.innerHTML = characterTabs().map(([key,label,picture]) =>
    btn("characterTab:"+key,label,picture+"<b>"+label+"</b>")).join("");
});
window.addEventListener("resize", () => {
  if (quickTabs.matches(":popover-open")) positionTabs();
});
function inventoryPanel() {
  const view = inventoryView(), station = gearStation(p);
  const loot = view === "loot" ? activeChest(w, p) : undefined;
  const choices = characterTabs();
  const tabs = choices
    .map(([key, label, picture]) => {
      const action = [
        "industry",
        "weaver",
        "tanning",
        "cart",
        "loot",
        "storage",
      ].includes(key)
        ? "bagView:" + key
        : key;
      return `<button data-op="${action}" aria-label="${label}" aria-pressed="${view === key}">${picture}</button>`;
    })
    .join("");
  const title = choices.find(([key]) => key === view)?.[1] ?? "Equipment";
  const physical = viewedStation(view);
  const service = serviceSite(p,view);
  const batches = physical && ["weaver","bench","wagonshop","forge"].includes(physical.kind) && !(physical.kind==="wagonshop"&&(p.handcart||p.cart.built))
    ? metalMenu.panel(p,physical) : "";
  function content() {
    switch (view) {
      case "industry":
        return metalMenu.panel(p, localWorks(p)!);
      case "bags":
        return equipmentPane(p, toolBelt());
      case "storage":
        return containerPanel(p, btn, thumb);
      case "crafting":
        return craftPanel();
      case "skills":
        return skillsPanel();
      case "chest":
        return gear.chestPanel();
      case "weaver":
        return (
          (p.craft?.id === "basket" ? craftMeter(p) + btn("cancelCraft","Cancel craft") : "") +
          weavingRecipe(currentGoal().reward === "basketCraft") + stationInventory(p, "basket")
        );
      case "workshop": {
        const output =
          station === "forge"
            ? stationInventory(p, "beret")
            : station === "bench"
              ? stationInventory(p, "binding")
              : "";
        return output + workshopPanel(w, p, btn, thumb);
      }
      case "loot":
        return treasurePanel(w, p, btn, thumb);
      case "cart":
        return stationInventory(p, "wheel") + wagonPanel(w, p, btn);
      case "tanning":
        return tanningPanel();
      default:
        return "";
    }
  }
  const crafting = view === "crafting";
  const toggle = crafting ? `<button class="craft-pack-toggle" data-op="toggleCraftPack" aria-expanded="${packExpanded}">
    ${icon(Backpack)}<span>Backpack · ${load(p)}/${capacity(p)}</span>${packExpanded ? "Hide" : "Show"} ${icon(ChevronDown)}</button>` : "";
  return `<div class="inventory-grid" data-view="${view}" data-pack="${packExpanded?"open":"closed"}" ${loot ? 'data-loot="' + loot.key + '"' : ""}>
    <div class="inventory-context contents"><div class="bag-tabs" role="group" aria-label="Character tabs">${tabs}</div>
    <div class="context-scroll" data-scroll="${crafting && assembling ? "axe" : view}" aria-label="${title}">${physical ? stationHeader(p,physical) : ""}${service ? gear.workPanel(service) : ""}${view === "weaver" ? content() + batches : batches + content()}</div></div>
    <div class="pack-pane contents">${toggle}${packPanel(service)}</div></div>`;
}
function storyLoot() {
  const { bowPending, arrowsPending,featherPending } = p.tutorial;
  if (!bowPending && !arrowsPending && !featherPending) return "";
  const room =
    (featherPending&&roomFor(p,"flightFeather")) || (bowPending && roomFor(p, "bow")) || (arrowsPending && roomFor(p, "arrow"));
  return `<section class="story-loot guided-action">${art(bowPending ? "kit-bow" : "kit-arrows")}<div>
    <b>Rescue gift</b><small>${[bowPending ? "Bow" : "", arrowsPending ? arrowsPending + " arrows" : "",featherPending?"Feather":""].filter(Boolean).join(" · ")} waiting for pack space</small></div>
    ${btn("claimGift", "Collect gift", undefined, room ? "" : "Free a pack slot")}</section>`;
}
function tile(s: Stack | null | undefined, index?: number) {
  const pos =
    index === undefined
      ? 'data-stock=""'
      : 'data-cell="' +
        index +
        '"' +
        (index >= capacity(p) ? " data-overflow" : "");
  if (!s && index !== undefined && tab === "loot")
    return `<div class="cell" ${pos} tabindex="-1" role="group" aria-label="Empty pack slot ${index+1}"></div>`;
  if (!s) return '<div class="cell" ' + pos + "></div>";
  const { id, amount } = s;
  const name = s.tool?.parts ? toolNames[headTool[s.tool.parts.head.id]] : s.gear ? gearTitle(s.gear) : itemName(id);
  const wild = wearableIcon(s.gear);
  const image = wild ? `<img alt="" src="${wild}">` : s.tool?.parts ? axeIcon(s.tool.parts.cord.id,s.tool.parts.head.id) : isMaterial(id)
    ? art(materialSprite[id])
    : (smithArt(s.gear)??setIcon(s.gear))
      ? art((smithArt(s.gear)??setIcon(s.gear))!)
      : thumb(id);
  return (
    '<div class="cell" ' +
    pos +
    (s.tool && isTool(id) ? ' data-wear="'+wearLevel(id,s.tool)+'"' : "") +
    (index !== undefined && isMaterial(id)
      ? ' role="button" tabindex="0" aria-label="' +
        (packView === "storage" || tab === "loot" ? "Store " : "") +
        name +
        " · " +
        amount +
        '"'
      : "") +
    (isMaterial(id) ? "" : " " + gearAttributes(s.gear)) +
    ' data-item="' +
    id +
    '" data-amount="' +
    amount +
    (isMaterial(id) ? '" data-tip="' : '" aria-description="') +
    name +
    " · " +
    amount +
    (index === undefined ? "" : " / " + maxStack(id)) +
    '">' +
    image +
    (isMaterial(id) ? "<b>" + amount + (id === "huntingKnife" ? "/"+maxStack(id) : "") + "</b>" : "") +
    (s.tool?.parts ? partBars(s.tool.parts) : s.tool && isTool(id)
      ? `<progress class="condition ${s.tool.hp <= maxUses(id, s.tool) / 5 ? "low" : ""}" value="${s.tool.hp}" max="${maxUses(id, s.tool)}"></progress>`
      : "") +
    "<small>" +
    name +
    "</small></div>"
  );
}
function tanningPanel() {
  const rack = nearbyRack(p, p.activeRack);
  if (!rack) return "<p>Move closer to your tanning rack.</p>";
  const reason = crossbarReason(p);
  const removeLock = rack.batch || rack.secondBatch ? "Empty both slots first" : "";
  const module = rack.crossbar
    ? `<section class="crossbar-panel"><strong>Crossbar installed · 2 slots</strong>
        <small>${removeLock||"Dismantling returns 1 plank and 1 plant cord to storage."}</small>
        ${btn("rackModule:removeCrossbar","Dismantle crossbar","Dismantle",removeLock)}</section>`
    : `<section class="crossbar-panel"><strong>Rack crossbar · Add a second curing slot</strong>
        <small>${art("plank")} 2 planks + ${art("plantCord")} 2 plant cords · ${p.rackCrossbar} in pack</small>
        ${p.rackCrossbar ? btn("rackModule:installCrossbar","Install crossbar on this rack","Install crossbar") :
          btn("rackModule:craftCrossbar","Craft crossbar","Craft crossbar",reason)}
        ${!p.rackCrossbar&&reason?`<small>${reason}</small>`:""}</section>`;
  const trays = rackRails(rack).map((k,rail)=>{
  const batch = rack[k];
  const suffix=rail?":1":"";
  const output = batch?.sinew ? "driedSinew" : "leather";
  const label = batch?.sinew ? "Dried sinew" : "Leather";
  const ready = batch && batch.ready <= w.t;
  const blocked = !roomFor(p,output) ? "Make room in your pack" : "";
  const collect = batch?.sinew ? "collectSinew" : "collectLeather";
  if (!batch) {
    const inputs = [["hide","leather",tanTicks],["rawSinew","driedSinew",dryTicks]] as const;
    const hint = document.documentElement.classList.contains("pad-mode") ? "Choose hide or raw sinew in your pack and press A." : matchMedia("(any-pointer: coarse)").matches
      ? "Tap an item in your pack, then tap the slot."
      : "Drag an item here or Shift-click it in your pack.";
    return `<div class="tanning-tray">
      <button class="rack-slot" data-rack="${p.activeRack}" data-rail="${rail}" aria-label="Load one hide or raw sinew${rail?" on crossbar":""}" data-tip="${hint}">
        ${art("hide")}${art("rawSinew")}
      </button>
      <div><strong>${rail?"Crossbar · ":""}One hide or raw sinew</strong><small class="rack-hint" role="status">${hint}</small></div>
    </div>
    ${rail ? "" : `<div class="rack-recipes">${inputs.map(([input,result,duration]) =>
      `<div>${art(input)}${itemName(input)} <span>→</span> ${art(result)}${itemName(result)} <b>${seconds(stationTicks(rack,duration))}</b></div>`
    ).join("")}</div>`}`;
  }
  const visual = ready ? art(output) : art(batch.sinew ? "rawSinew" : "hide");
  const slot = ready && !batch.worker
    ? `<button class="rack-slot finished" data-op="takeRack${suffix}" aria-label="Take ${label.toLowerCase()} from ${rail?"crossbar":"rack"}" ${blocked ? "disabled" : ""}>${visual}</button>`
    : `<div class="rack-slot ${ready ? "finished" : ""}">${visual}</div>`;
  return `<div class="tanning-tray" data-curing="${rail}">${slot}
    <div>${ready ? `<strong>${label} ready</strong>${batch.worker ? "" : btn(collect+suffix, "Collect "+label.toLowerCase()+(rail?" from crossbar":""), undefined,blocked)}` : workMeter(p,rack,output,"tan",label)}</div>
  </div>${batch.worker ? "<small>Assigned to town storage</small>" : ""}`;
  });
  return trays.join("") + module;
}
function ammoPanel() {
  const index = p.bag.findIndex((s) => s?.id === "bow");
  const q = currentGoal();
  const deliver = q.reward === "arrowDelivery";
  const equip = q.reward === "equip_bow" && index >= 0;
  const take = q.hint === "inventory" && !q.reward && !p.arrow && p.arrows > 0;
  if (index < 0 && !p.equipped.ranged && !p.arrow && !knowsRecipe(p, "arrow"))
    return "";
  const shelf = currentContainer(p);
  if (!deliver && !equip && !take) return "";
  const away =
    p.campaign && !shelf
      ? "Visit a storage container"
      : !atHome(p)
        ? "Return home to transfer arrows"
        : "";
  const guide = deliver ? "deliver" : equip ? "equip" : take ? "take" : "";
  return `<div class="ammo-panel ${guide ? "guided-action" : ""}" data-guide="${guide}">
    ${index >= 0 && !p.equipped.ranged ? `<div>${thumb("bow")} ${btn("equip:bow:" + index, "Equip bow")}</div>` : ""}
    <div>${symbolFor("arrow")}<b>${p.arrow} carried · ${p.arrows} stored</b></div>
    <div>${btn("deliverArrows", "Deliver 10 arrows", undefined, away || (shelf && containerRoom(shelf, "arrow") < 10 ? "Make room in this container" : "") || (p.arrow < 10 ? "Carry 10 arrows first" : ""))}
      ${btn("takeArrows", "Take up to 10 arrows", "Take arrows", away || (shelf && !shelf.slots.some((s) => s?.id === "arrow") ? "No arrows here" : "") || (!p.arrows ? "No arrows stored" : !roomFor(p, "arrow") ? "Free a pack slot" : ""))}</div>
    </div>`;
}
function packPanel(service?: Site) {
  const cap = capacity(p),
    overflow = overflowCount(p),
    next = nextCarryingLevel(p.skills.carrying);
  const cells = gear.renderBag(
    Array.from({ length: visiblePackSlots(p) }, (_, i) => p.bag[i]),
    false,
    tile,
  );
  const gems = Object.entries(p.gems)
    .filter(([, n]) => n > 0)
    .map(([key, n]) => key + " ×" + n)
    .join(" · ");
  const legacy =
    !p.campaign && accessible(p)
      ? '<div class="store-zone"><strong>Town storage</strong><div class="cells">' +
        materials
          .filter((k) => p.storage[k] > 0)
          .map((id) => tile({ id, amount: p.storage[id] }))
          .join("") +
        "</div></div>"
      : "";
  const pin = p.storedPin
    ? row(
        thumb("wardenPin"),
        "Warden’s plume · +1 armor",
        btn(
          "takePin",
          "Take from storage",
          undefined,
          !accessible(p)
            ? "Return home"
            : !roomFor(p, "wardenPin")
              ? "Pack full"
              : "",
        ),
      )
    : "";
  const tip =
    packs[p.pack].name +
    (next
      ? " · Next slot at Carrying Lv " + next
      : " · Carrying slots complete");
  return `<div class="pack-heading">
    <strong data-tip="${tip}" tabindex="0">${icon(Backpack)}${load(p)} / ${cap}</strong>
    ${tab === "inventory" ? "" : `<span>${art("gold")}${p.gold}</span>`}
    ${gems ? '<span tabindex="0" data-tip="' + gems + '">' + icon(Gem) + Object.values(p.gems).reduce((n, v) => n + v, 0) + "</span>" : ""}
    ${btn("natural::1", "Field satchel", art("fieldbook"))}</div>
    ${overflow ? '<small class="overflow-alert">' + overflow + " extra · Move or use these items to clear overflow</small>" : ""}
    <div class="pack-scroll" data-scroll="${service?"work-pack":"pack"}">${service?serviceEquipment(p,service):""}${storyLoot()}${pin}${ammoPanel()}${cells}${legacy}</div>`;
}
let confirmClear:string|number|undefined;
let walkSite:string|number|undefined;
function reviewDamage(b:Site){
  show("raid");
  const card=Array.from(modal.querySelectorAll<HTMLElement>("[data-damage]")).find(el=>el.dataset.damage===String(siteKey(b)));
  card?.scrollIntoView({block:"center"});
}
const alertText = () => raidStatus(w, p);
function memberName(a:Player){
  const name=namesOnline.get(a.id);
  return name && playerName.test(name) ? a.name+" · "+name+(a.offline?" (offline)":"") : a.name;
}
function diplomacyLock(other: Player, action: string) {
  if (other.offline) return "This player is offline";
  if (action==="Attack" && !other.bot && !w.pvp) return "The host has disabled player raids";
  if (action === "Pact") {
    if (other.bot && p.relations[other.id] < 20)
      return "Requires 20 friendship";
    return secs(p.pacts[other.id]) ? "Truce active" : "";
  }
  if (action === "Attack") {
    const reason=raidBlock(w,p,other);if(reason)return reason;
    if (
      secs(p.pacts[other.id]) ||
      secs(p.raid) ||
      secs(other.shield) ||
      other.raidAt ||
      other.underAttack ||
      missingDefense(other)
    )
      return "Town unavailable for a raid";
    return available(p, "food") < 15 ? "Need 15 food" : "";
  }
  if (p.gold < 10) return "Need 10 gold";
  if (action === "Trade") {
    const amount=agreed(w,p.id,other.id,"trade")?11:10;
    if (other.bot && other.storage.wood < amount) return "They need more timber";
    if (!hasStorage(p) && roomFor(p, "wood") < amount)
      return "Make room in your pack";
  }
  return "";
}
function mainKey(q: ReturnType<typeof currentGoal>) {
  return "main-" + (q.reward ?? encodeURIComponent(q.title));
}
function pipObjective() {
  return p.zone === "Crossroads"
    ? "Talk to Pip, the farmer east of the crossroads."
    : "Follow the southeast path from the Maplewilds to King’s Crossing.";
}
function recipeTracker(q: Goal, target: RecipeTarget) {
  if(collecting?.done)return `<div class="gathering-guide goal-tracker"><strong>${collecting.name}</strong><small>Goal reached.</small>${btn("stopGuide","Close the guide","Close")}</div>`;
  if(collecting?.path)return goalTracker(w,p,collecting.path,btn,pathCord(collecting.path));
  const id=catalogId(target),far=!!id&&!target.action.startsWith("craftTool:")&&beyondReach(w,p,id);
  if (target.action === "craftArrows") {
    const button = q.action === "build" ? "Open Build"
      : q.action === "map" ? "Maplewilds map"
      : q.action === "questlog" ? "Quest journal"
      : q.action === "home" ? "Home map"
      : q.picture === "flake" ? "Open knapping"
      : q.hint === "inventory" ? "Open Character" : "Visit bench";
    const cost = q.plan ? price(q.plan) : q.action === "guideRecipe" ? target.cost : undefined;
    return `<div class="gathering-guide"><strong>${q.title}</strong>
      ${far?pathSteps(w,p,id,btn):""}${cost ? requirements(p, cost) : ""}<small>${q.tip}</small>${btn("viewRecipe", button)}</div>`;
  }
  if(far)return goalTracker(w,p,id,btn);
  return `<div class="gathering-guide">
    <strong>${q.title}</strong>
    ${requirements(p, target.cost)}
    <small>${q.tip}</small>
    ${btn("viewRecipe", target.axeSlot ? "Return to "+(target.assemblyTool??"axe") : target.inspect ? "View item" : "View recipe")}
  </div>`;
}
function trackedQuests(q: Goal) {
  const main = entry(
    mainKey(q),
    "<strong>" + q.title + "</strong>",
    btn(
      pin && pin !== "main" ? "openQuest:" + pin : "questlog",
      "Quest journal",
      checklist(q) + '<span class="quest-tip">' + q.tip + "</span>",
    ),
  );
  const side = (id: string, title: string, tip: string) =>
    entry(
      id,
      "<strong>" + title + "</strong>",
      btn(
        "sideQuest:" + id,
        "View " + title + " in Quest journal",
        '<span class="quest-tip">' + tip + "</span>",
      ),
    );
  const wagon = wagonObjective(p);
  return (
    main +
    (pin !== "find-pip" && findPip(p) && q.reward !== "pip"
      ? side("find-pip", "Meet Pip", pipObjective())
      : "") +
    (wagon && pin !== "wagon" && wagon.goal !== q.tip ? side("wagon", wagon.title, wagon.goal) : "")
  );
}
let flowerIndex = -1;
function inspectedFlower() {
  return w.habitats.colonies[p.zone]?.flowers[flowerIndex];
}
function actorPortrait(){
  const {look,gear}=playerAppearance(p);
  return face(look,gear);
}
function panel() {
  switch (tab) {
    case "hub": return actionHub();
    case "catalog":return catalogShell;
    case "resin": return resinPanel(w,p);
    case "carcass": return carcassPanel(w,p);
    case "hive":
      return hivePanel(w, p);
    case "flower":
      return inspectedFlower() ? flowerPanel(inspectedFlower()) : "";
    case "creator":
      return creator.panel();
    case "industry":
    case "weaver":
    case "workshop":
    case "loot":
    case "cart":
    case "tanning":
    case "inventory":
      return inventoryPanel();
    case "nature":
      return naturePanel(w, p);
    case "calendar":return clockPanel(w,p,!!room);
    case "roster": return rosterPanel(p,btn);
    case "death":
      return (
        '<div class="last-fall">'+actorPortrait()+'<strong>Everyone has fallen</strong></div>' +
        "<p>No one is able to take control. You fell in " +
        placeName(region(p.zone)) +
        ".</p><p>Lost · " +
        p.loss +
        "</p><p>The founder returns with 70 HP and six seconds of protection. There is no second loss. Rescue fallen members with one carried food each.</p>" +
        (attackSummary(w,p)?'<p class="watch-danger">'+attackSummary(w,p)+' · The fight continues. Buildings are at risk if everyone falls.</p>':"") +
        cartStatus(p, btn) +
        btn("respawn", "Emergency recovery at home")
      );
    case "social": return socialPanel(w,p);
    case "meet":
      return invitationPanel(p, w.t, btn)+socialLink(w,p,p.activePerson);
    case "lighting":
      return lightingPanel(w, p);
    case "public": return publicPanel(w,p,p.activePublic);
    case "commerce": return (counterId===-1?socialLink(w,p,merchantId(w)):"")+commercePanel(w,p,counterId);
    case "staff": return staffPanel(w,p,counterId,staffRole);
    case "build":
      return buildPanel();
    case "town":
      if (townPage === "roster") {
        const who = p.residents.find(r=>r.id===selectedResident);
        return (
          (p.residents.some((a) => a.id === selectedResident)
            ? ""
            : townTabs(townPage, btn)) +
          (who ? switchButton(who,btn)+socialLink(w,p,residentId(p,who)) : btn("roster","Switch character")) +
          residentPanel(
            p,
            w.t,
            btn,
            currentGoal().hint,
            rosterPage,
            openHome,
            selectedResident,
            residentTab,
            thumb,
          )
        );
      }
      if (townPage !== "buildings")
        return townTabs(townPage, btn) + civicPanel(townPage, p, btn, thumb);
      return (
        townTabs(townPage, btn) +
        livestockPanel(w, p, btn) +
        "<h3>Buildings</h3>" +
        p.buildings
          .map((b, i) =>
            b.hauled
              ? row(
                  art("trail-open"),
                  "<b>Treasure chest</b><br>12 storage slots",
                  btn("townPage:storage", "View storage", "Storage"),
                )
              : row(
                  art(roomArt(worksArt(b))),
                  "<b>" +
                    (isWorks(b.kind)?worksName(b):plans[b.kind as Kind][0]) +
                    (isStation(b.kind) || isWorks(b.kind) ? " · Tier " : " · Lv ") +
                    b.level +
                    "</b><br>" +
                    (isStation(b.kind)
                      ? '<small data-station-kind="' +
                        b.kind +
                        '">Gear through Lv ' +
                        serviceCap(b.kind, b.level) +
                        (b.level < 3
                          ? " → Lv " + serviceCap(b.kind, b.level + 1)
                          : "") +
                        "</small>"
                      : "") +
                    (isWorks(b.kind)? industryStatus(p,b)+(b.level<works[b.kind].length?"<br>"+requirements(p,foundryCost(b.kind,b.level)):""):cost(b.kind as Kind)),
                  b.kind === "tent" ||
                    (!Object.hasOwn(furnishings, b.kind) && !isStation(b.kind) && !isWorks(b.kind))
                    ? ""
                    : b.level < (isWorks(b.kind)?works[b.kind].length:3)
                      ? isStation(b.kind)||isWorks(b.kind)
                        ? btn("reviewTier::"+i, "Review "+plans[b.kind as Kind][0]+" upgrade", "View upgrade", !accessible(p)?"Return home":"")
                        : btn(
                          "upgrade::" + i,
                          "Upgrade",
                          undefined,
                          !accessible(p)
                            ? "Return home"
                            : b.uid &&
                                p.projects.some((j) => j.upgrade === b.uid)
                              ? "Upgrade in progress"
                              : upgradeReason(p, b),
                        )
                      : "Max",
                ),
          )
          .join("")
      );
    case "map":
      if (!explored(p, atlas.selected)) atlas.selected = region(p.zone);
      return atlasPanel(
        w,
        p,
        tracked(),
        regionalMap(w, p, atlas.selected) +
          lightingLink(w, p) +
          escortPanel(p, true) +
          (explored(p, region(p.cart.zone)) ? cartStatus(p, btn) : "") +
          rivalPanel(w,p)+
          "<h4>Empire standings</h4>" +
          [...w.players]
            .sort((a, b) => score(b) - score(a))
            .map(
              (a) =>
                "<div>" +
                memberName(a) +
                " · " +
                score(a) +
                " influence" +
                (a.bot ? " · AI" : "") +
                "</div>",
            )
            .join(""),
      );
    case "diplomacy":
      return (
        socialTabs("diplomacy")+rivalPanel(w,p)+"<p>Gift 10 gold for 20 friendship. Trade 10 gold for 10 wood, or 11 with a timber agreement. A two-minute truce prevents raids. AI requires 20 friendship.</p>" +
        (w.players[2]?.bot ? "<p>Only hostile neighbors can send raiders. Attacking sets friendship to −30. Gifts and trade can restore peace.</p>" : "") +
        w.players
          .filter((a) => a !== p)
          .map((a) =>
            row(
              art("npc3"),
              "<b>" +
                memberName(a) +
                (a.bot ? " · AI" : "") +
                "</b> · Friendship " +
                p.relations[a.id] +
                "<br>" +
                (secs(p.pacts[a.id])
                  ? "Truce · " + secs(p.pacts[a.id]) + "s"
                  : "Town HP " + a.health) +
                "<br>" +
                (a.tradeWith===p.id ?
                  "<p>Offer · Sell "+(agreed(w,p.id,a.id,"trade")?11:10)+" wood for 10 gold?</p>"+btn("acceptTrade::"+a.id,"Accept trade")+btn("declineTrade::"+a.id,"Decline trade")+"<br>":"")+
                ["Gift", "Trade", "Pact", "Attack"]
                  .map((k) =>
                    k==="Trade" && p.tradeWith===a.id ? btn("cancelTrade","Cancel offer") : btn(
                      k.toLowerCase() + "::" + a.id,
                      k === "Pact" && secs(p.offers[a.id]) ? "Accept" : k==="Trade" && !a.bot?"Offer trade":k,
                      undefined,
                      diplomacyLock(a, k),
                    ),
                  )
                  .join(" ")+diplomacyPanel(w,p,a),
            ),
          )
          .join("") +
        "<p>Send guards for 15 food. Raid cooldown · " +
        secs(p.raid) +
        "s</p>"
      );
    case "raid":
      return (
        nightWatch(w,p)+damagedSites(p,confirmClear)+
        "<h3>Town defenses</h3>"+
        row(
          art("tower"),
          "<b>Settlement · " +
            p.health +
            "/" +
            maxHP(p) +
            "</b><br>" +
            levels(p, "tower") +
            " tower levels · " +
            (warning()
              ? "Under attack"
              : secs(p.shield)
                ? "Protected for " + secs(p.shield) + "s"
                : attackSummary(w,p) ? "Night attack" : "At peace"),
        ) +
        "<p>Successful defenses · " +
        p.defenses +
        (p.underAttack || p.raidAt
          ? ""
          : missingDefense(p)
            ? "<br>New raids paused · " + missingDefense(p)
            : "<br>Next monster check · " + secs(p.nextRaid) + "s") +
        "</p>" +
        (raidAdvice(p) ? "<p>" + raidAdvice(p) + "</p>" : "") +
        (p.assault.report ? "<p>" + p.assault.report + "</p>" : "") +
        (p.assault.destroyed.length
          ? "<p>Destroyed · " + p.assault.destroyed.join(", ") + "</p>"
          : "") +
        row(
          art("wall"),
          "<b>Outer wall · Lv " +
            p.wall +
            "</b><br>" +
            p.wallHP +
            " / " +
            p.wall * 90 +
            " HP" +
            (p.wall < 3
              ? "<br>" +
                requirements(p, {
                  wood: 12 * (p.wall + 1),
                  stone: 6 * (p.wall + 1),
                })
              : ""),
          p.wall < 3
            ? btn(
                "wall",
                p.wall ? "Upgrade" : "Build wall",
                undefined,
                !p.buildings.length
                  ? "Build your first structure"
                  : available(p, "wood") < 12 * (p.wall + 1) ||
                      available(p, "stone") < 6 * (p.wall + 1)
                    ? "Gather the missing materials first"
                    : "",
              )
            : "Max",
        ) +
        (p.wallHP < p.wall * 90
          ? btn(
              "mend",
              "Restore 60 wall HP · 5 stone",
              undefined,
              available(p, "stone") < 5 ? "Need 5 stone" : "",
            )
          : "") +
        (p.health < maxHP(p)
          ? btn(
              "repair",
              "Repair town 50 HP · 10 wood",
              undefined,
              available(p, "wood") < 10 ? "Need 10 wood" : "",
            )
          : "") +
        "<p>Raids come in waves after a 20s warning. Hold Space near attackers at the east wall. After a breach, buildings can fall. Defeat costs 35% of stored supplies. Bring one meal to rescue a fallen resident.</p>" +
        btn(
          "wave",
          "Call monsters",
          undefined,
          missingDefense(p) ||
            (p.underAttack || p.raidAt || secs(p.shield)
              ? "Unavailable during a raid or protection"
              : ""),
        )
      );
    case "questlog": {
      if (book.page === 1 && book.graph) return fieldBook(p, [], "", "");
      const q = mainGoal();
      const actions: Record<string, string> = {
        home: "Show walking route",
        arrowRecipe:"Visit Trestle Bench",
        build: "Open Build",
        inventory: "Open Character",
        "townPage:storage": "Find storage",
        town: "Open Town",
        raid: "Open Defense",
        map: "Open map",
      };
      const items = activities(p, w.t, q, w);
      if (book.page === 1) return fieldBook(p, items, "", "");
      const tools = (key: string) => questTools(items, pin, key);
      const preview =
        q.reward && !Object.hasOwn(p.questHistory, q.reward)
          ? '<div class="quest-prize"><b>Quest reward</b> ' +
            rewardText(q.reward) +
            "</div>"
          : "";
      return fieldBook(
        p,
        items,
        entry(
          mainKey(q),
          "<strong>" + q.title + "</strong>",
          row(
            q.picture.startsWith("npc")
              ? residentPortrait(q.picture)
              : art(roomArt(q.picture)),
            checklist(q) + q.detail,
          ) +
            preview +
            (q.action && q.action !== "map"
              ? btn(q.action === "home" ? "guideHome" : q.action, actions[q.action])
              : "") +
            tools("main"),
        ) +
          items.filter(a=>["metals","watch-rescue","woodworking","bronze-saw","practice","charcoal","keeper"].includes(a.key)).map(({key,goal:g})=>
           entry(key,"<strong>"+g.title+"</strong>",row(g.picture.startsWith("npc")?residentPortrait(g.picture):art(g.picture),checklist(g)+g.detail)+(g.action&&g.action!=="map"?btn(g.action === "home" ? "guideHome" : g.action,actions[g.action]):"")+tools(key))).join("")+
          (findPip(p) && q.reward !== "pip"
            ? entry(
                "find-pip",
                "<strong>Optional · Meet Pip</strong>",
                row(residentPortrait("npc0"), pipObjective()) +
                  tools("find-pip"),
              )
            : "") +
          wagonQuest(p, btn, tools("wagon")),
        recruitmentJournal(p, w.t, tools),
      );
    }
    case "interior": {
      const [owner, kind] = p.zone.split("/");
      if (!kind) return "";
      const host = hosts[kind];
      if (owner !== p.name)
        return (
          row(residentPortrait(host.sprite), "Welcome to " + owner + ".") +
          socialLink(w,p,p.activePerson)+btn("diplomacy", "Meet the council")
        );
      const action =
        kind === "forge"
          ? p.quest >= 2
            ? "Ember blade equipped"
            : btn(
                "quest",
                p.quest
                  ? "Forge blade · " + available(p, "ironBar") + "/2 iron bars"
                  : "Accept quest",
                undefined,
                p.quest && available(p, "ironBar") < 2 ? "Bring 2 iron bars" : "",
              )
          : kind === "market"
            ? ["wood", "food", "stone"]
                .map((k) =>
                  btn(
                    "buy:" + k,
                    "10 " + k + " · " + shopCost(p, 10) + " gold",
                    undefined,
                    p.gold < shopCost(p, 10)
                      ? "Need " + shopCost(p, 10) + " gold"
                      : "",
                  ),
                )
                .join(" ")
            : kind === "tower"
              ? btn("raid", "Inspect defenses")
              : kind === "hall"
                ? btn("diplomacy", "Open diplomacy")
                : kind === "farm"
                  ? btn("job:food", "Assign workers to food")
                  : btn("town", "Manage settlers");
      return (
        row(
          residentPortrait(host.sprite),
          "<b>" + (person(w,p.activePerson)?.name??host.name) + "</b><br>" + host.words,
        ) +
        socialLink(w,p,p.activePerson)+action +
        (kind === "forge" ? workshopLink(p, btn) : "")
      );
    }
    case "controls":
      return controlsPanel(touchPanel());
    case "settings":
      return settingsPanel(btn,room?"room":run?"playtest":"campaign",zoom,keyHint("guide"));
    default:
      return "";
  }
}
// Keep the native disclosures mounted while their live objectives change.
function tracker(id: string, label: string, glyph: IconNode) {
  const panel = document.createElement("details");
  panel.id = id;
  panel.className = "tracker";
  const preference = "maple.tracker." + id;
  panel.open = localStorage.getItem(preference) !== "closed";
  panel.innerHTML = `<summary>${icon(glyph)}<span>${label}</span>${icon(ChevronDown)}</summary><div id="${id}-body"></div>`;
  if (id === "quest-tracker") {
    const label = panel.querySelector("summary span")!;
    label.insertAdjacentHTML("afterend", btn("journalGraph", "Show tracked quest in quest map", icon(GitFork)));
    panel
      .querySelector("summary")!
      .setAttribute("aria-label", "Collapse or expand quest tracker");
    label.setAttribute("role", "button");
    label.setAttribute("tabindex", "0");
    label.addEventListener("click", (e) => {
      e.preventDefault();
      showBook();
    });
    label.addEventListener("keydown", (e) => {
      if (e instanceof KeyboardEvent && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        showBook();
      }
    });
  }
  panel.addEventListener("toggle", () => {
    localStorage.setItem(preference, panel.open ? "open" : "closed");
    panel.scrollTop = 0;
  });
  el("aside").append(panel);
  bindTrackerDrag(panel);
  return panel;
}
const craftingGuide = tracker("craft-tracker", "Crafting guide", Hammer);
craftingGuide.hidden = true;
craftingGuide
  .querySelector("summary span")!
  .insertAdjacentHTML(
    "afterend",
    btn("stopGuide", "Cancel crafting guide", icon(X)),
  );
tracker("quest-tracker", "Quest journal", ScrollText);
const recruitment = tracker("recruitment-tracker", "Recruitment", Users);

const cache = new Map<string, string>();
function update(sel: string, html: string) {
  if (cache.get(sel) !== html) {
    const root = el(sel);
    // Visitor timers and work status update while players navigate with Tab.
    const settingsSection = root === modal && tab === "settings"
      ? modal.querySelector<HTMLElement>('[data-settings-tab][aria-pressed=true]')?.dataset.settingsTab : undefined;
    const restoreStation = root===modal && workspaceTabs.includes(tab) ? rememberStationFocus(modal) : undefined;
    const restoreLoot = root === modal && tab === "loot" ? rememberLootFocus(modal) : undefined;
    const focused =
      root === modal && (tab === "settings" || tab === "roster" || tab === "town" || tab === "meet" || tab === "nature" || tab === "hive" || workspaceTabs.includes(tab))
        ? modal.querySelector<HTMLButtonElement>("button:focus")?.dataset.op
        : undefined;
    const disclosures = root === modal
      ? Array.from(root.querySelectorAll(".guide-topics details[open],.skill-help[open],.pantry[open],.rival-panel[open]"),d=>d.matches(".pantry")?"pantry":d.querySelector("summary")?.textContent)
      : [];
    const foldedTools=!!root.querySelector(".service-equipment:not([open])");
    const offsets=Array.from(root.querySelectorAll<HTMLElement>("[data-scroll]"),node=>[node.dataset.scroll!,node.scrollTop] as const);
    const scroll = root.querySelector(".viewport");
    const side = root.querySelector(".gazette");
    const results = root.querySelector(".pages>div:first-child");
    const search = root.querySelector<HTMLInputElement>("#chronicle");
    root.innerHTML = html;
    if (settingsSection) selectSettings(modal, settingsSection);
    if (root === modal && tab === "settings") document.dispatchEvent(new Event("amberstory:display"));
    if(foldedTools)root.querySelector(".service-equipment")?.removeAttribute("open");
    if (disclosures.length) for(const d of root.querySelectorAll<HTMLDetailsElement>(".guide-topics details,.skill-help,.pantry,.rival-panel"))
      d.open=disclosures.includes(d.matches(".pantry")?"pantry":d.querySelector("summary")?.textContent);
    if (root===modal || sel==="#toast" || sel.endsWith("-tracker-body")) paintHints(root);
    for(const [key,top] of offsets){
      const pane=root.querySelector<HTMLElement>('[data-scroll="'+key+'"]');
      if(pane)pane.scrollTop=top;
    }
    const fog = root.querySelector<HTMLCanvasElement>(".valley-fog");
    if (fog) paintFog(fog, visibleRegions(p));
    if (scroll)
      root
        .querySelector(".viewport")
        ?.scrollTo(scroll.scrollLeft, scroll.scrollTop);
    if (side) root.querySelector(".gazette")?.scrollTo(0, side.scrollTop);
    if (results)
      root
        .querySelector(".pages>div:first-child")
        ?.scrollTo(0, results.scrollTop);
    if (search) {
      const field = root.querySelector<HTMLInputElement>("#chronicle");
      if (field) {
        field.value = search.value;
        filterHistory();
      }
    }
    if (
      sel === "#quest-tracker-body" ||
      sel === "#recruitment-tracker-body" ||
      (root === modal && tab === "questlog")
    )
      restoreEntries(root);
    if (restoreLoot) restoreLoot();
    else if (focused)
      modal
        .querySelector<HTMLButtonElement>(
          '[data-op="' + CSS.escape(focused) + '"]',
        )
        ?.focus({ preventScroll: true });
    if (sel !== "#character-info") decorateAmounts(root);
    if(root===modal || sel.endsWith("-tracker-body") || sel==="#escort-hud" || sel==="#toast") decorateAtlas(root);
    if (root === modal) {
      if (assembling && tab === "inventory" && packView === "crafting") {
        const slot = selectedSlot(p,assemblyTool);
        const compatible = slot === "head" ? [toolHeads[assemblyTool],...(fromFlake(assemblyTool)?["flake","flintStone"]:["stone"])] :
          slot === "handle" ? ["wood"] : ["plantCord","binding","sinewCord","fiber","rawSinew","driedSinew"];
        if (assemblyTool==="spear") compatible.push("treeResin");
        for (const cell of modal.querySelectorAll<HTMLElement>(".pack-pane [data-item]"))
          cell.classList.toggle("part-match",compatible.includes(cell.dataset.item!));
      }
      controls.decorate();
      restoreStation?.();
      paintStationUpgrade(modal,p);
      if (residentGuide) {
        const button = modal.querySelector<HTMLButtonElement>(
          `button[data-op="${residentGuide.action}"]`,
        );
        button?.closest("section")?.classList.add("resident-target");
        if (button && !button.disabled)
          button.insertAdjacentHTML(
            "afterbegin",
            questCue(residentGuide.picture),
          );
      } else if (collecting?.action === "craftArrows") {
        panelCue(modal, tab, currentGoal(), p);
      } else if (collecting) {
        if(tab==="workshop" && (collecting.axeSlot || collecting.action.startsWith("industryQueue:")) && currentGoal().hint==="bench")
          panelCue(modal,tab,currentGoal(),p);
        const target = modal.querySelector<HTMLElement>(
          collecting.inspect ?? '[data-op="' + collecting.action + '"]',
        );
        target
          ?.closest("section,.station-recipe")
          ?.classList.add("guided-recipe");
        if (target && !target.matches(":disabled"))
          target.insertAdjacentHTML("afterbegin", questCue("fieldbook"));
      } else panelCue(modal, tab, currentGoal(), p);
    }
    cache.set(sel, html);
  }
}
bindStationUpgrade(modal,send,refreshPanel);
const gear = gearControls(
  modal,
  () => p,
  send,
  thumb,
  refreshPanel,
  beginGuide,
  visitStation,
  () => {
    if (collecting?.inspect) collecting = undefined;
  },
);
const controls = packControls(modal, gear.inspect, send, () => p, refreshPanel, key=>{
  show("catalog");browserRecipes.material(key);
});
let townPage: TownPage = "roster";
const ranking = priorityControls(modal, send, refreshPanel);
let rosterPage = 0,
  selectedResident = -1,
  residentTab: ResidentTab = "activities",
  openHome = -1,
  seenDeparture = "";
let pendingChest = 0;
let followResident = false;
function show(
  k = "",
  residentId = -1,
  visitingContainer = false,
  guide?: ResidentGuide,
  requested?: PackView,
) {
  if (quickTabs.matches(":popover-open")) quickTabs.hidePopover();
  const repairReturn=k==="inventory"&&!requested&&!visitingContainer&&!guide ? collecting?.repair : undefined;
  releaseComponent();
  if (tab === "resin" && k !== "resin" && p.activePine !== undefined) send("leavePine");
  if(k!=="workshop")selectArrowPart(p);
  if (k === "build") planFilter = "All";
  if (building === "paths") pathTool.close();
  fieldTool.close();
  if (guide || residentGuide) cache.delete("dialog");
  confirmClear=undefined;
  walkSite=undefined;
  residentGuide = guide;
  followResident = false;
  if ((openSite === "loot" || pendingChest) && k !== "loot" && p.openChest)
    send("closeLoot", p.openChest);
  pendingChest = 0;
  if (k === "town") {
    townPage = "roster";
    openHome = -1;
    selectedResident = residentId;
    residentTab = "activities";
    seenDeparture = p.departure;
    const focus =
      residentId >= 0 ? residentId : assignmentGuide(p, currentGoal().hint)?.id;
    const index = p.residents.findIndex((r) => r.id === focus);
    rosterPage = index < 0 ? 0 : Math.floor(index / workersPerPage);
  }
  gear.reset();
  packView="bags";
  ranking.reset();
  controls.reset();
  if (tab === "creator" && !p.customized && !k && !p.dead) return;
  if (p.dead) k = "death";
  const wasPaused = pause.paused;
  k = pause.panel(tab, k);
  if (!wasPaused && pause.paused) {
    walking = false;
    if (p.target || p.focus || p.harvest >= 0) send("stop");
  }
  clearActions(true);
  cancelAim();
  if (k === "creator")
    creator.open(p.look, p.customized ? playerAppearance(p).gear : undefined);
  openSite=k!=="inventory"&&workspaceTabs.includes(k)?k:"";
  modal.dataset.panel = k;
  if (k === "inventory") {
    const { tool: id, hint, reward } = currentGoal();
    const returning = !visitingContainer && !guide && collecting?.axeSlot;
    const guidedTool = collecting?.assemblyTool ?? (collecting?.action.startsWith("craftTool:") ? collecting.action.split(":")[1] : guide?.tool);
    const jobId=p.craft?.id;
    const inProgress=jobId && (p.craft?.cord || isComponent(jobId));
    assembling = !visitingContainer && (!!returning || isTool(guidedTool??"") || !!inProgress);
    if (p.craft?.cord && isTool(p.craft.id)) assemblyTool = p.craft.id;
    else if(guidedTool && isTool(guidedTool)) assemblyTool=guidedTool;
    else if(jobId && isTool(jobId)) assemblyTool=jobId;
    else if(jobId && isHead(jobId)) assemblyTool=headTool[jobId];
    else if(inProgress && id) assemblyTool=id;
    packExpanded = false;
    if (returning) {
      selectSlot(returning);
      craftingGuide.hidden = true;
      collecting = undefined;
    } else if (assembling) selectSlot();
    const crafting =
      !visitingContainer &&
      (assembling || !!guide ||
        reward === "basketCraft" ||
        reward === "arrowCraft" ||
        (!!collecting && !collecting.inspect) ||
        (!!id &&
          hint === "inventory" &&
          !p.equipped[id] &&
          availableToolIndex(p, id) < 0));
    packView = requested ?? (crafting ? "crafting" : currentContainer(p) ? "storage" : "bags");
    if (requested === "crafting") assembling = !!inProgress;
    if(repairReturn){assembling=false;packView="bags";}
  }
  const previousPanel = tab;
  tab = k;
  building = "";
  if (!k) {
    hubOrigin="";
    modal.close();
    return;
  }
  if (!modal.open) modal.showModal();
  refreshPanel();
  modal.scrollTop = 0;
  if (k === "settings") {
    selectSettings(modal, "game");
    const back = ["controls","creator","questlog"].includes(previousPanel) ? previousPanel : "closeSettings";
    modal.querySelector<HTMLElement>('.game-settings [data-op="' + back + '"]')?.focus({preventScroll:true});
  }
  focusStationRecipe();
  if(repairReturn){gear.repair.open(repairReturn);return;}
  // On narrow screens a recipe or its action can start below the fold.
  // Scroll only when opening the panel, never during live updates.
  if (modal.querySelector(".resident-alert")) return;
  const cue =
    modal.querySelector(".resident-target") ??
    modal.querySelector(".quest-cue");
  if (cue) {
    const target =
      cue.closest(
        ".resident-target, .guided-row, .guided-action, .tool-recipe, .quest-plan, button",
      ) ?? cue;
    target.scrollIntoView({ block: k === "inventory" ? "center" : "nearest" });
  } else if (k === "inventory")
    modal.querySelector(".guided-action")?.scrollIntoView({ block: "center" });
}
let counterId=-1,staffRole:"guard"|"merchant"="guard";
function openPerson(id:string){
  socialPage.id=id;
  socialPage.mode="profile";
  socialPage.confirm=undefined;
  socialPage.detail=false;
  show("social");
}
modal.addEventListener("input",e=>{
 if(!(e.target instanceof HTMLInputElement)||!e.target.matches(".soc-search"))return;
 const term=e.target.value.toLowerCase().trim();
 for(const row of modal.querySelectorAll<HTMLElement>("[data-social-record]"))
   row.hidden=!row.textContent.toLowerCase().includes(term);
});
let requestedQuest: QuestId | undefined;
const mapRevisions = new WeakMap<HTMLElement, string>();
function refreshJournalMap() {
  const root = modal.querySelector<HTMLElement>(".journal-quest-map");
  if (!root) return;
  const items = activeQuests();
  const { revision, ...state } = journalMapState(p, items, pin);
  const focus = requestedQuest && state.visible.includes(requestedQuest) ? requestedQuest : undefined;
  requestedQuest = undefined;
  if (!focus && mapRevisions.get(root) === revision) return;
  mountQuestMap(root, {
    mode: "journal",
    player: p,
    ...state,
    focus,
    actions(id) {
      const tools = document.createElement("div");
      tools.innerHTML = journalMapActions(p, items, pin, id);
      return tools;
    },
  });
  mapRevisions.set(root, revision);
}
function refreshPanel() {
  if(reference.open)return;
  if(tab==="catalog"&&modal.querySelector(".recipe-book")){browserRecipes.mount();return;}
  if(tab==="social"&&modal.querySelector(".soc-search:focus"))return;
  if(tab==="commerce"&&modal.querySelector("input:focus,select:focus"))return;
  if (!tab || controls.busy() || ranking.busy()) return;
  // Live room and playtest updates must not replace a slider mid-drag.
  if (tab==="settings" && modal.querySelector("[data-volume]:focus")) return;
  if(packView==="storage"&&!currentContainer(p))packView="bags";
  if(tab!=="inventory"&&workspaceTabs.includes(tab)&&activeSite()!==tab){show("inventory");return}
  modal.classList.toggle("inventory-shell",workspaceTabs.includes(tab));
  modal.dataset.containerOpen=String(packView==="storage");
  modal.dataset.equipmentChest=String(packView==="chest" && !p.campaign);
  modal.dataset.handCraft=String(tab==="inventory" && packView==="crafting");
  gear.refresh();
  const title =
    (tab === "town" && p.residents.some((r) => r.id === selectedResident)
      ? "Resident"
      : "") ||
    (tab === "build" && roomSite(w, p)?.placed ? "Furnish room" : "") ||
    nav.find(([k]) => k === tab)?.[1] ||
    (
      {
        hub:"Action menu",catalog:"Recipe catalog",public:"Site",commerce:"Trade",staff:"Assign workers",
        resin: "Gather pine resin",
        carcass: "Field dressing",
        hive: "Wild beehive",
        flower: tab === "flower" && inspectedFlower() ? flowerNames[inspectedFlower().kind] : "Wildflower",
        industry:"Workshop",
        weaver: "Weaving station",
        workshop: stationTitle[gearStation(p) ?? "bench"],
        loot: activeChest(w, p)?.label ?? "Treasure",
        cart: p.cart.built ? "Handcart" : "Wagon workshop",
        tanning: "Tanning rack",
        creator: "Your adventurer",
        questlog: "Quest journal",
        calendar:"Time and rest",inventory: "Character",
        nature: "Regional actions",
        lighting: "Lighting",
        settings: "Settings",
        controls: "Controls",
        interior: "Conversation",
        social: socialPage.mode==="journal"?"Social journal":"Relationships",
        roster: "Switch character", death: "Emergency recovery",
        meet: "A new neighbor",
      } as Record<string, string>
    )[tab];
  update(
    "dialog",
    "<h2>" +
      title +
      (workspaceTabs.includes(tab) && viewedStation()
        ? '<button type="button" data-station-next aria-live="polite"></button>' : "") +
      (tab === "inventory" ? `<span class="character-gold" aria-label="${p.gold} gold">${art("gold")}${p.gold}</span>` : "") +
      (tab === "town" ? '<small id="feedback"></small>' : "") +
      (tab === "questlog" && book.page === 1
        ? book.graph ? btn("journalList", "List view") : btn("journalGraph", "Map view")
        : "") +
      (p.dead || (tab === "creator" && !p.customized)
        ? ""
        : btn("close", pause.paused && tab!=="settings" ? "Back to Settings" : "Close", icon(X))) +
      "</h2>" +
      panel() +
      (tab === "town" ? "" : '<div id="feedback"></div>'),
  );
  if (tab === "questlog" && book.page === 1 && book.graph) refreshJournalMap();
  if(tab==="catalog"){browserRecipes.mount();return;}
  paintStationUpgrade(modal,p);
  if(tab==="inventory" && packView==="bags")updateEquipmentPreview(modal,p);
  if (tab === "resin") paintResin(modal,w,p);
  if (tab === "carcass") paintCarcass(modal,w,p);
  if (tab === "hive") paintHive(modal,w,p);
  updateAxeMotion(modal,p);
  if (workspaceTabs.includes(tab)) paintWork(modal,w,p,viewedStation(),!!run?.paused);
  message(
    el("#feedback"),
    [
      alertText(),
      tab === "settings" && performance.now() < markedUntil
        ? "Issue marked"
        : "",
      p.until > w.t && tab !== "meet" && !(tab === "carcass" && p.notice.startsWith("Press F")) ? p.notice : "",
    ]
      .filter(Boolean)
      .join(" · "),
  );
}
// Observe only the local purse. Loading a save or joining a room sets
// the baseline, and a batch of rewards in one snapshot makes one sound.
let lastGold: number | undefined;
let markedUntil = 0;
const changes=successionView();
let shownMember: number | undefined;
function lead(member:number) {
  if(!members(p).some(r=>r.id===member && canLead(r)))return;
  building="";
  show();
  send("switchCharacter","",member);
  if(!room)paint();
}
let lastInteraction = -1,
  lastRaid = 0;
function paint(impacts: Impact[] = drain(w), initial = false) {
  p = w.players[id];
  const member=activeId(p);
  changes.watch(p,shownMember,initial);
  if(shownMember!==undefined && member!==shownMember){
    releaseComponent(); cancelAim(); clearActions(); building=""; collecting=undefined; pendingChest=0; walking=false;
    lastInteraction=p.interacted; lastGold=undefined;
    show(); initial=true;
  }
  shownMember=member;
  footsteps(w, p, initial);
  if (!initial && lastGold !== undefined && p.gold > lastGold) goldSound();
  lastGold = p.gold;
  trace.sample();
  paintExperience(p, localTown(w, p), initial);
  if (p.dead) {
    if (tab !== "death") show("death");
  } else if (tab === "death") show();
  if (lastZone !== p.zone) {
    if (building === "paths") pathTool.close();
    fieldTool.close();
    if (lastZone) clearActions();
    lastZone = p.zone;
    regionAmbience(p.zone);
    building = "";
    document.body.classList.toggle("inside", zoneType(p.zone) === "indoor");
    document.body.classList.toggle("abandoned-tent", campRoom(p.zone));
    const label = p.zone.includes("/") ? "Furnish" : "Build";
    const buildButton = el('footer [data-op="build"]');
    buildButton.setAttribute("aria-label", label);
    el('footer [data-op="build"] b').textContent = label;
    if (tab && tab !== "death") show();
  }
  if (tab === "resin" && !currentPine(w,p)) show();
  if (tab === "carcass" && !nearbyCarcass(w,p)) show();
  if (tab === "hive" && !atHive(w,p)) show();
  if (tab === "flower" && !inspectedFlower()) show();
  if (tab === "weaver" && !nearWeaver(p)) show();
  if (tab === "workshop" && !gearStation(p)) show();
  if (tab === "loot" && !activeChest(w, p)) show();
  if (building === "hauled" && (!p.cart.hitched || !p.cart.cargo))
    building = "";
  if (tab === "tanning" && !nearbyRack(p, p.activeRack)) show();
  if (lastInteraction !== p.interacted) {
    if (lastInteraction >= 0 && p.interaction === "loot" && activeChest(w, p)) {
      pendingChest =
        performance.now() +
        (matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 320);
    } else if (lastInteraction >= 0 && p.interaction === "weaver" && !p.dead)
      show("weaver");
    else if(lastInteraction>=0 && p.interaction==="social"&&!p.dead){openPerson(p.activePerson);}
    else if(lastInteraction>=0 && p.interaction==="traveler"&&!p.dead){counterId=-1;show("commerce");}
    else if (lastInteraction >= 0 && p.interaction && !p.dead)
      show(
        (
          {
            public:"public",bridgePlans:"build",resin:"resin",carcass:"carcass",hive:"hive",industry:"industry",sleep:"calendar",cart: "cart",
            workshop: "workshop",
            storage: "inventory",
            tanning: "tanning",
            talk: "interior",
            "Battle map": "raid",
            Ledger: "town",
            Throne: "diplomacy",
          } as Record<string, string>
        )[p.interaction] || "meet",
        -1,
        p.interaction === "storage",
      );
    lastInteraction = p.interacted;
  }
  if (pendingChest && performance.now() >= pendingChest) {
    pendingChest = 0;
    if (activeChest(w, p)) show("loot");
  }
  if(walkSite!==undefined&&!tab){
    const site=[...p.rubble,...p.buildings].find(b=>siteKey(b)===walkSite);
    if(!site||p.zone!==p.name||p.dead)walkSite=undefined;
    else if(watchDistance(site,p)<watchReach && !p.target) reviewDamage(site);
    else if(!p.target)walkSite=undefined;
  }
  if (p.raidAt !== lastRaid) {
    lastRaid = p.raidAt;
    if (lastRaid) beep(155);
  }
  update(
    "#alarm",
    alertText()
      ? btn("raid", "View defense", icon(Shield) + alertText())
      : watchAlert(w,p),
  );
  document.body.classList.toggle("placing", !!building);
  if (atlas.waypoint === region(p.zone) && (atlas.waypoint!=="town" || p.zone===p.name)) atlas.waypoint = undefined;
  if (pin && !activeQuests().some((a) => a.key === pin)) {
    pin = "";
    localStorage.removeItem(notesKey + ".quest");
  }
  if(collecting?.path&&!collecting.done){
    const {next}=pathGuide(w,p,collecting.path);
    const count=goalCount(collecting.path);
    if(!next||(count!==undefined&&count>(collecting.made??count)))collecting.done=true;
  }
  if (collecting?.action === "craftArrows") {
    // A rejected transfer (for example a full pack) must keep the guide open.
    if (awaitingPickup(p, "arrow")) collecting.arrowsBeforePickup = p.arrow;
    else if (collecting.arrowsBeforePickup !== undefined && p.arrow > collecting.arrowsBeforePickup)
      collecting = undefined;
    else delete collecting.arrowsBeforePickup;
  }
  const quest = currentGoal();
  render(w, p, tab, building, zoom, impacts, quest, planFlip);
  handoff.paint(w,p,!tab && !building && !p.dead && !travelBlocked() && !document.querySelector("dialog[open]"),
    keyHint("give"),keyHint("giveAll"));
  const buildButton = el('footer [data-op="build"]');
  const guiding = !building && !tab && !p.dead;
  const canPlan =
    p.buildings.length + p.projects.filter((j) => !j.upgrade).length < 24;
  const nextBuild =
    nextFurniture(w, p, quest)?.picture ?? (canPlan ? quest.plan??(quest.reward==="firstShop"&&!quest.hint?"haft":undefined) : undefined);
  footerCue(buildButton, guiding ? nextBuild : undefined);
  const townButton = el('footer [data-op="town"]');
  const attention = p.residents.some(
    (r) => r.need || r.stress || r.wounded || r.hunger <= hungry,
  );
  const departure = p.departure && p.departure !== seenDeparture;
  const townLabel = departure
    ? "Town · " + p.departure
    : attention
      ? "Town · Residents need attention"
      : "Town";
  townButton.classList.toggle("town-warning", Boolean(departure || attention));
  if (townButton.getAttribute("aria-label") !== townLabel) {
    townButton.setAttribute("aria-label", townLabel);
  }
  const assignment = guiding ? assignmentGuide(p, quest.hint) : undefined;
  const townCue = assignment
    ? assignmentArt(assignment.job)
    : quest.hint === "storage"
      ? "kit-arrows"
      : quest.action === "townPage:storage"
        ? "basket"
        : undefined;
  footerCue(townButton, guiding ? townCue : undefined);
  update("#cart-hud", cartHud(w, p, btn, !!building));
  updateMoves();
  const place = campRoom(p.zone)
    ? "Abandoned tent"
    : (plans[p.zone.split("/")[1] as Kind]?.[0] ?? placeName(p.zone));
  const controlled=p.residents.find(r=>r.id===member);
  const rosterKey=keyHint("roster");
  const switchLabel="Switch character"+(rosterKey?" ("+rosterKey+")":"");
  const portraitArt=actorPortrait();
  const returnHome=controlled&&p.founder&&canLead(p.founder)
    ? '<button class="founder-return" data-op="lead:'+founderId+'">← Founder</button>':"";
  update(
    "#character-info",
      '<button class="switch-face" aria-label="'+switchLabel+'" data-op="roster">'+portraitArt+'<span class="switch-icon">'+icon(members(p).some(r=>!!r.fallen)?HeartPulse:ArrowLeftRight)+'</span></button>'+returnHome+
      "<div><strong>" +
      (controlled?controlled.name:place) +
      '</strong><div class="bar" role="meter" aria-label="Health" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + p.hp + '" tabindex="0" data-vitals data-tip="Health · ' + p.hp + ' / 100 · Below 36 HP, work and damage drop. Open the clock for effects."><i style="width:' +
      p.hp +
      '%"></i>' + vitalIcon("health") + '</div>' +
      hungerHud(p)+restMeter(p)+staminaMeter(p,w.t) + statusCue(p,initial) + '</div>',
  );
  update(
    "header .buttons",
      (run ? "" : btn("online", "Multiplayer", icon(Users)+(room?"<small>"+online.count+"</small>":""))) +
      btn("settings", "Settings", icon(Settings))+
      btn("hub","Action menu",icon(LayoutGrid)+"Menu<small>"+keyHint("hub","gamepad")+"</small>"),
  );
  paintClock(el("#world-clock"),w,p);
 el("#night-veil").hidden=!p.sleepUntil;
 update("#night-veil",p.sleepUntil?art("rest-bed")+"<strong>"+timeText(w.t)+"</strong><span>"+calendarDate(w.t-w.spring)+" · Rest "+Math.ceil(p.rest)+"%</span>"+btn("wake","Wake now"):"");
 update("#escort-hud", partyHud(p,residentPortrait)+escortPanel(p));
  craftingGuide.hidden = !collecting;
  update(
    "#craft-tracker-body",
    collecting ? recipeTracker(quest, collecting) : "",
  );
  update(
    "#quest-tracker-body",
    trackedQuests(collecting ? questGoal() : quest),
  );
  const contacts = recruitmentTracker(p, w.t);
  recruitment.hidden = !contacts;
  update("#recruitment-tracker-body", contacts);
  update(
    "#tool-warnings",
    maintenanceWarning(p),
  );
  const drop = nearestDrop(w, p);
  const recovery=nearestRecovery(w,p);
  const pad = document.documentElement.classList.contains("pad-mode");
  const pickupKey=pad ? keyHint("pickup") || keyHint("use") : "F";
  // Bind the displayed drop ID, even if a second item moves closer before the click.
  const pickupPrompt = (label:string) => drop && label.startsWith("F ·")
    ? pad ? label.replace(/^F ·/, pickupKey+" ·") : `<button class="nearby-pickup" data-op="pickup::${drop.id}">${label}</button>`
    : label;
  const cacheInReach =
    !drop && !p.dead && !p.target && p.harvest < 0 && nearestTreasure(w, p);
  update(
    "#toast",
    building
      ? building === "paths" || building === "fields" ? "" :
        pad ? "Right stick to aim · "+keyHint("use")+" to place"+(canFlip()?" · "+keyHint("flip")+" to flip":"")+" · B to cancel" :
        building.startsWith("public-") ? (building==="public-bridge"?"Place at the southern river marker":"Choose clear ground · "+publicTitle[building.slice(7) as PublicKind]) : building.startsWith("light-") ? lightingHint(building) : building === "hauled"
        ? "Click nearby when green to place the chest · Esc cancels"
        : building.includes(":")
          ? (building.endsWith(":1") ? "Free" : "Grid") +
            " · G to switch · R to turn · Esc cancels"
          : `Click when green to place ${plans[building as Kind][0]} · ${btn("flipPlan", keyHint("flip")?"Flip ("+keyHint("flip")+")":"Flip")} · Esc cancels`
      : recovery?.kind==="arrow" && !p.dead && !p.target && p.harvest<0 ? pad ? pickupKey+" · Recover arrow" : `<button class="nearby-pickup" data-op="pickup::${recovery.id}">F · Recover arrow</button>`
      : drop && !p.dead && !p.target && p.harvest < 0
        ? (p.until > w.t && p.notice.startsWith("Found · ")
            ? '<small class="loot-receipt">' + p.notice + "</small>"
            : "") +
          pickupPrompt(isCarcass(drop) ? "F · Harvest " + drop.species : drop.kind === "gold"
            ? "F · Pick up " + drop.amount + " gold"
            : drop.kind === "gem"
              ? "F · Pick up " + drop.gem
              : drop.kind === "recipe"
                ? p.recipes.includes(drop.recipe)
                  ? "Pattern already known"
                  : "F · Learn " + catalog[drop.recipe].name + " pattern"
                : roomFor(p, drop.kind === "gear" ? drop.source : drop.kind)
                  ? "F · Pick up " +
                    (drop.kind === "gear"
                      ? drop.gear
                        ? gearTitle(drop.gear)
                        : catalog[drop.source].name
                      : Math.min(roomFor(p, drop.kind), drop.amount) +
                        " " +
                        (drop.kind === "rawSinew" ? "raw sinew" : drop.kind === "rawMeat" ? "raw meat" : drop.kind === "treeResin" ? "tree resin" : drop.kind === "huntingKnife" ? "knife durability" : drop.kind))
                  : "Pack full · I to manage inventory")
        : cacheInReach && !cacheInReach.guarded
          ? cacheInReach.kind === "discovery" || cacheInReach.kind === "guard"
            ? pickupKey+" · Open chest"
            : cacheInReach.kind === "camp"
              ? p.cart.hitched
                ? "Unhitch to enter the tent"
                : pickupKey+" · Enter abandoned tent"
              : pickupKey+" · Break supply cache"
          : p.until > w.t
            ? p.notice
            : warning()
              ? "Your town is under attack!"
              : w.players.some(a=>a.tradeWith===p.id)
                ? "Trade offer · Open Diplomacy"
                : "",
  );
  refreshPanel();
}
const playtest = room
  ? undefined
  : playtestMenu(run, advanceTime, () => {
      clearActions();
      cancelAim();
      if (walking) send("stop");
      walking = false;
    },()=>paint(),()=>({player:p,tracked:tracked()?.goal.reward}));
function advanceTime() {
  advanceWorld(w);
  if (run) playtest?.observe();
  paint();
}
const online=multiplayer(params,()=>w,data=>{
    id = data.id ?? id;
    if (data.patch) data.state=applyWorldPatch(w,data.patch);
    if (data.changes) {
      applyNodeChanges(w.nodes, data.changes);
      data.state.nodes = w.nodes;
    }
    w = data.state;
    linkTerrain(w.players, w.terrain);
    if (data.activity) working(w.players[id],w.t,data.activity);
    paint(data.impacts, data.id !== undefined);
    if (data.id !== undefined) { startLook(); playable(); }
  },()=>{
    clearActions();
    cancelAim();
    if(walking)send("stop");
    walking=false;
  });
if (!room) {
  const save = run
    ? playtest!.save
    : () => localStorage.setItem(saveKey, JSON.stringify(w));
  if (run) save();
  setInterval(save, 3000);
  window.addEventListener("pagehide", save);
}
let guardHeading: {x:number;y:number} | undefined;
function updateGuard() {
  const aim = input.aim(), target = guardTarget(), motion = keyboard();
  const dx=aim.dx||aim.dy ? aim.dx : target ? target.x-p.x : motion.dx;
  const dy=aim.dx||aim.dy ? aim.dy : target ? target.y-p.y : motion.dy;
  const length=Math.hypot(dx,dy)||1;
  const x=dx/length, y=dy/length;
  // Small stick jitter should not create new network commands.
  if (guardHeading && Math.hypot(x-guardHeading.x,y-guardHeading.y)<0.16) return;
  guardHeading={x,y};
  send("guard","on",-1,x,y);
}
function endGuard() {
  if(!guardHeading)return;
  guardHeading=undefined;
  send("guard","off");
}
const touch = touchControls(modal, (action) => pressAction(action, true), endGuard);
const moveButtons=document.querySelectorAll<HTMLButtonElement>("[data-secondary]");
applyLayout();
let singleThrow=false;
document.addEventListener("click", (e) => {
  if ((e.target as Element).closest?.("button:enabled")) firstInput();
}, true);
const input = createControls({
  controllerInput() {
    controllerAudio();
    restoreFullscreen();
  },
  canGuard: () => p.weaponMode !== "ranged",
  press: pressAction,
  release: (action) => {
    if(action==="guard")endGuard();
    if(action==="attack")singleThrow=false;
    if(action==="use")releasePad();
    if (building === "paths" && action === "use") pathTool.release();
    if (building === "fields" && action === "use") fieldTool.release();
  },
  changed: refreshHints,
  placing: () => !!building,
  inMenu: () => !!tab || online.open || travelBlocked(),
});
function refreshHints() {
  for (const key of [
    "#character-info",
    "#toast",
    "#quest-tracker-body",
    "#craft-tracker-body",
  ])
    cache.delete(key);
  const hint = el("#inventory-key");
  const key = keyHint("inventory");
  hint.setAttribute("aria-keyshortcuts", keyHint("inventory", "keyboard"));
  hint.innerHTML = key ? "Press <kbd>" + key + "</kbd>" : "Character";
  for (const [op] of nav) {
    const control = el('footer [data-op="' + op + '"]');
    const action = (op === "raid" ? "defense" : op) as Action;
    control.dataset.shortcut = keyHint(action);
    control.setAttribute("aria-keyshortcuts", keyHint(action, "keyboard"));
  }
  secondaryHints();
  padDevice(input.device() === "gamepad");
}
refreshHints();
function clearActions(keepUsed = false) {
  pathTool.abort();
  fieldTool.abort();
  input.clear();
  touch.reset();
  resetTarget(keepUsed);
}

function keyboard() {
  const drift = touch.move();
  return drift.dx || drift.dy ? drift : input.move();
}
function perform(op: "roll" | "jump") {
  if (tab || p.dead || p.cart.hitched || building) return;
  if (holdingTarget()) cancelAim();
  const { dx, dy } = keyboard(),
    pointer = aim();
  if (dx || dy) send(op, "", -1, dx * 95, dy * 80);
  else if (pointer) send(op, "", -1, pointer.x - p.x, pointer.y - p.y);
  else send(op);
}

let walking = false;
let clockCredit = 0;
const returnToGame = returnPrompt(()=>{
  clearActions();
  pause.resume();
});
document.addEventListener("visibilitychange",()=>{
  if (reference.open || room || !p.customized) return;
  if (document.hidden) {
    pause.hide();
    releaseComponent();
    clearActions();
    cancelAim();
    if(walking)send("stop");
    walking=false;
  } else if(pause.away) returnToGame.open();
});
function frame() {
  if (reference.open || pause.paused || (!room && document.hidden)) return;
  if (transferBlocked()) {clearActions(); if (!room) advanceTime();return;}
  if (travelBlocked()) clearActions();
  if (online.open || (room && !online.connected)) return;
  if (!room && tab === "creator" && !p.customized) return;
  if (p.sleepVote) {
    if (!room) advanceTime();
    return;
  }
  const { dx, dy } = keyboard(),
    pointer = aim();
  const stick = input.aim();
  if (building === "fields") fieldTool.steer(stick.dx, stick.dy);
  else if (building === "paths") pathTool.steer(stick.dx, stick.dy);
  else if (!tab && (stick.dx || stick.dy || (input.device()==="gamepad" && (dx || dy)))) gamepadAim(stick.dx, stick.dy);
  if (guardHeading && !tab && !building) updateGuard();
  const steer = steeringHold() && input.device() === "gamepad";
  if (holdingTarget() && (dx || dy) && !steer) cancelAim(input.device() === "gamepad");
  if (holdingTarget() && !steer) {
    walking = false;
    repeatTarget();
  } else if (pointer) {
    send("go", "", -1, pointer.x, pointer.y);
    walking = true;
  } else if (dx || dy) {
    firstInput();
    send("go", "", -1, p.x + dx * 95, p.y + dy * 80);
    walking = true;
  } else if (walking) {
    send("stop");
    walking = false;
  }
  if (steer) repeatTarget(!!(dx || dy));
  if (!tab && building !== "paths" && building !== "fields" && !holdingTarget() && !travelBlocked()) {
    if (input.held("attack")) {
      if (!singleThrow && !p.focus && (!p.target || walking) && w.t>=p.cool && !(p.weaponMode==="ranged" && p.readyThrow)){
        gamepadUse(true);
      }
    } else if ((input.held("use") && input.device()!=="gamepad") || touch.held("use")) send("use");
  }
  if (followResident) {
    const r = p.residents.find((a) => a.id === selectedResident);
    if (
      tab !== "town" ||
      townPage !== "roster" ||
      residentTab !== "inventory" ||
      !r ||
      r.escort ||
      p.zone !== p.name ||
      p.dead
    )
      followResident = false;
    else if (!nearResident(p, r) && w.t % 4 === 0) send("go", "", -1, r.x, r.y);
  }
  if (!room) advanceTime();
}
setInterval(() => {
  if (reference.open || playtest?.held || run?.paused) return;
  clockCredit += !room && slowTransfer() ? 0.25 : run?.speed ?? 1;
  while (clockCredit >= 1) {
    clockCredit--;
    frame();
  }
}, 50);
function pressAction(action: Action, touchPress = false): boolean {
  const accepted = handleAction(action, touchPress);
  if (accepted) firstInput();
  return accepted;
}
function handleAction(action: Action, touchPress: boolean): boolean {
  if(reference.open)return false;
  if(pause.away){
    if(action==="cancel")returnToGame.close();
    return true;
  }
  if(pause.paused && !["cancel","settings","playtest"].includes(action))return false;
  if (
    online.open ||
    (room && !online.connected) ||
    transferBlocked() || travelBlocked() ||
    gear.active()
  )
    return false;
  if (p.sleepVote) {
    if (action === "cancel") send("wake");
    return true;
  }
  if(action==="hub" && !p.dead && !building && !controls.busy() && !playtest?.held && (!tab || tab==="hub")){
    if(tab==="hub") closePanel(); else show("hub");
    return true;
  }
  if (action === "playtest" && playtest) {
    playtest.open();
    return true;
  }
  if (controls.busy() || ranking.busy() || playtest?.held) return false;
  if (action === "cancel") {
    if (quickTabs.matches(":popover-open")) {
      quickTabs.hidePopover();
      arrow.focus();
      return true;
    }
    if (building === "paths") pathTool.close();
    if (!tab && !building) {
      if (!p.dead && !holdingTarget()) {
        show("settings");
        return true;
      }
      send("stop");
    }
    building = "";
    closePanel();
    return true;
  }
  if (p.dead || tab === "creator") return false;
  if (building === "fields") return fieldTool.press(action);
  if (building === "paths") {
    if (["up", "down", "left", "right"].includes(action)) return true;
    return pathTool.press(action, input.device() === "gamepad");
  }
  if (building) {
    if (action === "use" && input.device() === "gamepad") {
      gamepadUse();
      return true;
    }
    if(action==="toggleWeapon" && (touchPress || input.device()==="gamepad"))action="flip";
    if(action==="toggleWeapon") return true;
    if (building.includes(":") && (action === "grid" || action === "flip")) {
      const fields = building.split(":"),
        i = action === "grid" ? 3 : 1;
      fields[i] = fields[i] === "1" ? "0" : "1";
      building = fields.join(":");
      return true;
    }
    if (
      action === "flip" &&
      !building.startsWith("public-") && !building.startsWith("light-") &&
      building !== "hauled"
    ) {
      planFlip = !planFlip;
      return true;
    }
  }
  const moving = ["up", "down", "left", "right"].includes(action);
  if ((tab === "hive" || tab === "flower") && (moving || action === "roll"))
    show();
  if (moving) return !tab;
  if (!tab) {
    if (action==="give" || action==="giveAll") return !building && handoff.give(action==="giveAll");
    if (action==="guard") {
      if(building || p.weaponMode==="ranged") return false;
      updateGuard();
      return true;
    }
    if (!building && (action==="use" || action==="attack")) send("counterPress");
    if (action === "roll" || action === "jump") {
      perform(action);
      return true;
    }
    if (action === "toggleWeapon") {
      resetTarget();
      if(input.device()==="gamepad" && p.weaponMode==="melee" && rangedWeapon(p))
        send("readyWeapon","auto");
      else send("toggleWeapon");
      return true;
    }
    if (action === "pickup") {
      send("pickup");
      return true;
    }
    if (action === "use") {
      if (input.device() === "gamepad") {
        if(gamepadUse()){
          const {dx,dy}=input.move();
          walking=!!(dx||dy);
        }
        return true;
      }
      trace.log("interact");
      send("use");
      return true;
    }
    if (action === "attack") {
      singleThrow=p.weaponMode==="ranged" && !!p.readyThrow;
      if (!p.focus && (!p.target || walking) && w.t >= p.cool) gamepadUse(true);
      return true;
    }
    if (action === "lock" || action === "previous" || action === "next") {
      gamepadAim(
        0,
        0,
        action === "next" ? 1 : action === "previous" ? -1 : 0,
        action === "lock",
      );
      return true;
    }
  }
  if (building) return false;
  if(action==="nextMember" || action==="previousMember"){
    const target=cycle(p,action==="nextMember"?1:-1);
    if(target!==undefined)lead(target);
    return true;
  }
  if (action === "guide") {
    reference.show("/atlas");
    return true;
  }
  const panels: Partial<Record<Action, string>> = {
    roster:"roster",
    inventory: "inventory",
    character: "inventory",
    craft: "inventory",
    map: "map",
    skills: "inventory",
    town: "town",
    party: "town",
    build: "build",
    journal: "questlog",

    lights: "lighting",
    diplomacy: "diplomacy",
    defense: "raid",
    settings: "settings",
  };
  const panel = panels[action];
  if (!panel) return false;
  if (
    (action === "inventory" && workspaceTabs.includes(tab)) ||
    (tab === panel &&
      !(action === "party" && residentTab !== "companion") &&
      !(action === "skills" && packView !== "skills") &&
      !(action === "craft" && packView !== "crafting") &&
      !(action === "character" && packView !== "bags"))
  ) {
    show();
    return true;
  }
  if (action === "journal") showBook();
  else if (action === "party") {
    const member =
      p.residents.find((r) => r.companion) ??
      p.residents.find((r) => !r.escort);
    show("town", member?.id);
    if (member) {
      residentTab = "companion";
      refreshPanel();
    }
  } else {
    if (action === "map") {
      atlas.selected = atlas.waypoint ?? region(p.zone);
      atlas.zoom = 1;
    }
    show(panel, -1, false, undefined, action === "skills" ? "skills" :
      action === "craft" ? "crafting" : action === "character" ? "bags" : undefined);
  }
  return true;
}
window.onblur = () => {
  clearActions();
  cancelAim();
  if (walking) {
    walking = false;
    send("stop");
  }
};
let hubOrigin = "";
function closePanel() {
  const from=hubOrigin;
  const hub=tab==="hub";
  show();
  if (!tab && from && !hub && !p.dead) {
    show("hub");
    const entry=modal.querySelector<HTMLElement>('[data-hub="'+from+'"]');
    entry?.setAttribute("data-return","");
    entry?.focus();
  } else if (!tab && hub) {
    el('header [data-op="hub"]').focus({preventScroll:true});
  }
}
modal.oncancel = (e) => {
  e.preventDefault();
  closePanel();
};
function showBook(key = "main", page = 0) {
  book.page = page;
  book.id = undefined;
  show("questlog");
  const id = key === "main" ? mainKey(mainGoal()) : key;
  const item = modal.querySelector<HTMLDetailsElement>(
    'details[data-entry="' + CSS.escape(id) + '"]',
  );
  if (item) {
    item.open = true;
    if (key !== "main") item.scrollIntoView({ block: "nearest" });
  }
}
function openEquipment(selector: string, action = "") {
  const basic = /^(repairTool|oreRepair)/.test(action);
  const tool = selector.match(/data-tool-slot="(\w+)"/)?.[1];
  const uid = selector.match(/data-gear="([^"]+)"/)?.[1];
  const slot = Object.entries(p.wornGear).find(([, g]) => uid && g?.uid === uid)?.[0];
  const worn = !!tool || !!slot;
  if (worn) selector = '[data-work-slot="' + (tool ?? slot) + '"]';
  if (basic) {
    show("inventory", -1, true);
    assembling = false;
    packView="crafting";
  } else {
    const found = [...Object.values(p.wornGear), ...p.bag.map(s=>s?.gear)].find(g=>g && g.uid===uid);
    const station = gearStation(p);
    const target = found ? serviceFor(found) : "bench";
    if (!station || (found ? !canService(found, station) : station!=="bench"))
      return visitStation(target,found?.level ?? 1,false);
    show(isWorks(station) ? "industry" : "workshop");
  }
  refreshPanel();
  const source = modal.querySelector<HTMLElement>(selector);
  if (source) gear.inspect(source);
}
function visitStation(kind: GearStation, level: number, upgrade: boolean) {
  const here = stationSite(p);
  if (upgrade && here?.kind === kind) {
    openStationUpgrade(p,here);
    show(isWorks(kind) ? "industry" : "workshop");
    return;
  }
  if (p.zone !== p.name) {
    atlas.selected = "town";
    atlas.zoom = 1;
    show("map");
    return;
  }
  const site = p.buildings.find(
    (s) => s.kind === kind && (upgrade || serviceCap(kind, s.level) >= level),
  );
  if (!site) {
    show("build");
    return;
  }
  if (upgrade) openStationUpgrade(p,site);
  show();
  send("go", kind, -1, site.x, site.y);
}
function guideHome(){
  trackRescue(undefined);
  collecting=undefined;
  atlas.waypoint="town";
  show();
  (el("#quest-tracker") as HTMLDetailsElement).open=true;
  paint();
}
function visitBench(arrows = false) {
  const preferred = arrows ? arrowBench(p) : collecting?.action === "saw"
    ? awaitingPickup(p, "plank") ??
      (p.craft?.id === "plank" ? craftSite(p, "plank", p.craft.station) : woodworkingBench(p))
    : undefined;
  const b = preferred ?? p.buildings.find((b) => b.kind === "bench");
  if (b && p.zone === p.name) {
    if (gearStation(p) === "bench" && (!preferred || stationSite(p) === preferred)) show("workshop");
    else {
      show();
      send("go", "bench", -1, b.x, b.y);
    }
  } else show("build");
}
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && (e.target as Element).closest?.("[data-vitals]")) {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.repeat) show("calendar");
  }
}, true);
let pendingRecipe:Entry|undefined;
const recipeCord=(r:Entry)=>r.family==="hand"&&isTool(r.key)?assemblyCord(p,r.key):undefined;

function highlightRecipe(selector:string){
  const node=modal.querySelector<HTMLElement>(selector);
  if(!node)return;
  const card=node.closest<HTMLElement>(".station-recipe,section,.fixture-card,.fixture-row,.ec-card")??node;
  card.classList.add("book-target");
  card.scrollIntoView({block:"center"});
}
function openStep(){
  const id=collecting&&(collecting.path??catalogId(collecting));
  if(!id)return;
  const {next,goal}=pathGuide(w,p,id,pathCord(id));
  if(next?.entry)return openCatalogRecipe(next.entry);
  const [op]=nextAction(next,goal);
  if(op.startsWith("visit:")){
    const kind=op.slice(6),site=p.buildings.filter(b=>b.kind===kind).sort((a,b)=>b.level-a.level)[0];
    if(site&&p.zone===p.name){show();send("go",kind,-1,site.x,site.y);return;}
    atlas.selected="town";atlas.zoom=1;return show("map");
  }
  const place=goal.action||(goal.hint?"map":"questlog");
  if(place==="fields"&&!p.dead)return openFields();
  if(place==="map"||place==="home"){
    atlas.selected=place==="home"?"town":next?.zone??destination(goal);
    atlas.zoom=1;
    return show("map");
  }
  if(place.startsWith("townPage:")){
    show("town");
    townPage=place.slice(9) as TownPage;
    return refreshPanel();
  }
  show(["town","inventory","build","nature"].includes(place)?place:"questlog");
}
function openCatalogRecipe(r:Entry,track=false){
  const key=r.key;
  pendingRecipe=undefined;
  if(track){
    if(key==="arrow")return beginGuide(recipeTarget("arrow",p)!);
    return beginPath(r.id);
  }
  function build(kind:string){
    if(p.zone!==p.name){atlas.selected="town";atlas.zoom=1;show("map");return;}
    show("build");
    highlightRecipe('[data-op="place:'+kind+'"]');
  }
  if(r.family==="plan")return build(key);
  if(r.family==="lighting"){
    show("lighting");
    return highlightRecipe('[data-op="'+(key.startsWith("make")?key:"lightPlan:"+key)+'"]');
  }
  if(r.family==="public"||r.family==="road"){
    if(r.key==="bridge"&&p.zone!=="Crossroads"){atlas.selected="Crossroads";atlas.zoom=1;return show("map");}
    if(!isRegion(p.zone)&&p.zone!==p.name)return show("map");
    show("build");
    return highlightRecipe('[data-op="'+(r.family==="road"?"paths":"publicPlan:"+key)+'"]');
  }
  if(r.family==="region"||r.family==="set"){
    const set=r.family==="set";
    guide.zone=set?key.split("-")[0] as Region:region(p.zone);
    guide.page=set?2:3;guide.owned=false;
    show("nature");
    return highlightRecipe('[data-op="'+(set?"fieldCraft:"+guide.zone+":"+r.slot:"fieldMake:"+key)+'"]');
  }
  if(r.family==="hand"||r.family==="component"||r.family==="camp"){
    show("inventory",-1,false,undefined,"crafting");
    if(r.family==="camp")return highlightRecipe('[data-camp="'+key+'"]');
    if(p.craft&&(isComponent(p.craft.id)||p.craft.cord))return;
    assemblyTool=isTool(key)?key:isHead(key)?headTool[key]:"axe";
    assembling=true;
    selectSlot(r.family==="hand"?undefined:key.endsWith("Cord")?"cord":"head");
    if(key==="sinewCord"||key==="plantCord") selectAssemblyCord(assemblyTool,key);
    if(isComponent(key))chooseAxePart("partStep",key,1);
    refreshPanel();
    if (focusCraftAction(modal)) return;
    return highlightRecipe(r.family==="hand"?".axe-plan":'[data-op^="makeComponent:'+key+':"]');
  }
  const site=key==="arrow"?arrowBench(p):stationFor(p,r);
  if(!site&&r.site)return build(r.site);
  if(!site)return;
  if(r.family==="room"&&p.zone===p.name+"/"+site.kind){
    show("build");return highlightRecipe('[data-op="furniture:'+r.slot+'"]');
  }
  if(p.zone!==p.name&&!(site.kind==="forge"&&p.zone===p.name+"/forge")){
    atlas.selected="town";atlas.zoom=1;show("map");return;
  }
  pendingRecipe=r;
  if(stationSite(p)===site&&r.family!=="room")show(isWorks(site.kind)?"industry":"workshop");
  else {show();send("go",site.kind,-1,site.x,site.y);}
}

function focusStationRecipe(){
  const r=pendingRecipe;
  if(!r||!workspaceTabs.includes(tab)||tab==="inventory")return;
  const b=viewedStation();
  if(!b||b.kind!==r.site){pendingRecipe=undefined;return;}
  pendingRecipe=undefined;
  if(tab==="industry"&&r.tier>b.level){openStationUpgrade(p,b);refreshPanel();return;}
  if(tab==="industry"&&r.tier<=b.level){
    metalMenu.handle(p,"orderTier","",String(r.tier),send,b);
    refreshPanel();
  }
  if(tab==="workshop"&&["arrow","arrowPoint","arrowShaft","fletching"].includes(r.key)){
    selectArrowPart(p,r.key==="arrow"?undefined:r.key);
    refreshPanel();
    return highlightRecipe(".arrow-project,.arrow-guide");
  }
  const selector=r.family==="saw"?'[data-op="installSaw"]':r.key==="bow"?'[data-op="replaceBow"]':
    '[data-recipe="'+r.key+'"],[data-queue-key="'+r.key+'"],[data-op="craftPart:'+r.key+'"],[data-op="craftGear:'+r.key+'"]';
  highlightRecipe(selector);
}

const browserRecipes=recipeBrowser(modal,()=>p,openCatalogRecipe,()=>show("inventory",-1,false,undefined,"crafting"));

function openFields(){
    if(p.zone!==p.name)return guideHome();
    show();
    if(!p.fields.queue.length)send("stop");
    building="fields";
    fieldTool.open({world:()=>w,player:()=>p,send,close:()=>{show();paint();}});
    paint();
    return;
}
document.onclick = (e) => {
  if (gear.active()) return;
  const target = e.target as HTMLElement;
  if (target === modal && !controls.busy() && !(pause.paused && tab==="settings")) {
    const r = modal.getBoundingClientRect();
    if (
      e.clientX < r.left ||
      e.clientX > r.right ||
      e.clientY < r.top ||
      e.clientY > r.bottom
    )
      show();
  }
  if (target.closest("[data-vitals]")) return show("calendar");
  const button = target.closest("button") ??
    target.closest(".craft-catalog [data-axe-cord]")?.querySelector<HTMLButtonElement>('[data-op="openAxe"],[data-op^="openTool:"]');
  if (button?.disabled) return;
  const data = button?.dataset.op;
  if (!data) return;
  if(commerceAction(data,send)){refreshPanel();return;}
  const [op, k, i] = data.split(":");
  if(op==="hub"){pressAction("hub");return;}
  if(op==="hubAction" && tab==="hub"){
    if(k==="calendar")show("calendar");
    else pressAction(k as Action);
    if(tab!=="hub")hubOrigin=k;
    return;
  }
  if(op==="catalog"){show("catalog");return;}
  if(op==="path"){beginPath(k);return;}
  if(op==="pathSteps"){toggleSteps();paint();return;}
  if((op==="openStep"||op==="visit")&&collecting){openStep();return;}
  if(op==="socialTab"){
    if(k==="diplomacy"){show("diplomacy");return;}
    socialPage.mode=k==="journal"?"journal":"people";socialPage.confirm=undefined;
    show("social");return;
  }
  if(op==="socialDetails"){socialPage.detail=!socialPage.detail;refreshPanel();return;}
  if(op==="person"){openPerson(k.replaceAll("/",":"));return;}
  if(tab==="social"&&(op.startsWith("social")||op.startsWith("civilian"))){
    const id=k.replaceAll("/",":");
    const target=person(w,id);
    if(id!==socialPage.id||!target||target.id===actorId(p))return;
    if(op==="socialWalk"){show();send("go","social:"+id,-1,target.x,target.y);return;}
    if(op==="socialConfirm"){
      socialPage.confirm=target.hp?"civilianAttack":"civilianFinish";
      refreshPanel();modal.querySelector(".soc-danger")?.scrollIntoView({block:"nearest"});return;
    }
    if(op==="socialCancel"){socialPage.confirm=undefined;refreshPanel();return;}
    if((op==="civilianAttack"||op==="civilianFinish")&&socialPage.confirm!==op)return;
    socialPage.confirm=undefined;
    send(op,id,op==="civilianFinish"?1:Number(i??-1));
    if(op==="civilianAttack"||op==="civilianFinish")show();else refreshPanel();
    return;
  }
  if(op==="inspectPublic"){
    const site=w.publicWorks.sites.find(s=>s.zone===p.zone&&s.id===Number(i));
    if(site){show();send("go","inspect-"+site.id,-1,site.x,site.y);}
    return;
  }
  if(op==="guideHome")return guideHome();
  if(op==="publicPlan"){show();building="public-"+k;return;}
  if(op==="openCommerce"){counterId=Number(k);show("commerce");return;}
  if(op==="publicMerchant"||op==="publicStaff"){
    counterId=Number(i);staffRole=op==="publicStaff"?"guard":"merchant";show("staff");return;
  }
  if(op==="assignRegional"){send(op,k,Number(i),counterId);refreshPanel();return;}
  if (op === "characterTab") {
    quickTabs.hidePopover();
    if (!characterTabs().some(([view]) => view === k)) return;
    if (k === "bags" || k === "crafting" || k === "skills" || k === "storage" || k === "chest")
      show("inventory", -1, false, undefined, k);
    else show(k);
    return;
  }
  if(op==="stayHere"){changes.dismiss();paint();return}
  if(op==="trackRescue"){changes.toggle(Number(k));paint();return}
  if(op==="roster"){show("roster");return}
  if(op==="lead"){lead(Number(k));return}
  if(op==="rescueDuty"){
    const r=members(p).find(a=>a.id===Number(k));
    if(r)send("rescuePriority", r.rescue?"off":"on",r.id);
    refreshPanel();return;
  }
  if(op==="helpMember"||op==="locateMember"){
    const r=members(p).find(a=>a.id===Number(k));
    if(!r)return;
    const zone=r.escort?.zone??p.name;
    if(op==="locateMember"||zone!==p.zone){
      atlas.selected=region(zone);
      atlas.waypoint=atlas.selected;
      atlas.zoom=1;
      show("map");
    }else{
      show();
      if(watchDistance(p,r)<watchReach)send("aidRevive","",r.id);
      else send("go","revive-"+r.id,-1,r.x,r.y);
    }
    return;
  }
  if(op==="addJob"||op==="raiseJob"||op==="dropJob"){
    const field=k==="field", jobs:string[]=[...founderJobs(p,field)], index=jobs.indexOf(i);
    if(op==="addJob"&&index<0)jobs.push(i);
    if(op==="raiseJob"&&index>0)[jobs[index-1],jobs[index]]=[jobs[index],jobs[index-1]];
    if(op==="dropJob"&&index>=0)jobs.splice(index,1);
    send(field?"founderField":"founderTown",jobs.join(","),founderId);
    refreshPanel();return;
  }
  if(op==="watchReport"){
    show("raid");
    modal.querySelector<HTMLElement>(".watch-report")?.focus();
    return;
  }
  if(op==="watchKit"){
    show("town",Number(k));residentTab="equipment";refreshPanel();return;
  }
  if(op==="helpWounded"){
    const r=p.residents.find(a=>a.id===Number(k));
    if(!r)return;
    if(p.zone!==p.name)return guideHome();
    if(r.escort){show();send("go","revive-"+r.id,-1,r.x,r.y);return}
    if(watchDistance(p,r)<=watchReach){send("aidResident","",r.id);refreshPanel();return}
    show();send("go","aid-"+r.id,-1,r.x,r.y);return;
  }
  if(op==="walkDamage"||op==="walkRubble"){
    const site=(op==="walkDamage"?p.buildings:p.rubble)[Number(i)];
    if(!site||site.kind!==k)return;
    show();walkSite=siteKey(site);send("go","",-1,site.x,site.y);return;
  }
  if(op==="askClear"||op==="cancelClear"){
    const site=p.rubble[Number(i)];
    confirmClear=site && site.kind===k?siteKey(site):undefined;
    refreshPanel();return;
  }
  if(op==="clearRubble"){
    const site=p.rubble[Number(i)];
    if(!site||site.kind!==k||confirmClear!==siteKey(site))return;
    confirmClear=undefined;
  }
  if (op === "planFilter" && tab === "build") {
    planFilter = k;
    refreshPanel();
    modal.querySelector<HTMLElement>(".plan-filters [aria-pressed=true]")?.focus({preventScroll:true});
    return;
  }
  if (op==="pipFallback"){
    send("field","pip:"+k);
    refreshPanel();
    return;
  }
  if(op==="fields"&&!p.dead)return openFields();
  if (op === "paths" && (p.zone === p.name||isRegion(p.zone)) && !p.dead) {
    show();
    send("stop");
    building = "paths";
    pathTool.open({
      world: () => w, player: () => p,
      send: (key, cells) => send("path", key, -1, 0, 0, cells),
      close: () => { show(); paint(); },
    });
    paint();
    return;
  }
  if (op === "comb" || op === "swat") {
    send("use", op + "-" + k);
    refreshPanel();
    return;
  }
  if (op === "hiveRetreat") {
    show();
    const dx = p.x - hive.x, dy = p.y - hive.y;
    const angle = dy >= 0 && (dx || dy) ? Math.atan2(dy, dx) : Math.PI / 2;
    send("go", "", -1, hive.x + 285 * Math.cos(angle), hive.y + 285 * Math.sin(angle));
    return;
  }
  if(op==="online"){online.show();return;}
  if(op==="reviewTier"){
    const site=p.buildings[Number(i)];
    if(!site)return;
    openStationUpgrade(p,site);
    if(stationSite(p)===site && !isWorks(site.kind))show("workshop");
    else if(localWorks(p)===site)show("industry");
    else {show();send("go",site.kind,-1,site.x,site.y);}
    return;
  }
  if (op === "pauseCraft" || op === "handoffCraft") {
    send(op); refreshPanel(); return;
  }
  if (op === "toggleCraftPack") {
    packExpanded = !packExpanded;
    refreshPanel(); return;
  }
  if (op === "chopPine" && tab === "resin") {
    if (p.activePine !== Number(k) || !currentPine(w,p)) return;
    const tree = w.nodes[p.activePine];
    show();
    paint();
    chopPine(tree,input.device()==="gamepad");
    return;
  }
  if (op === "openAxe" || op === "openTool" || op === "axeBack") {
    assembling = op !== "axeBack";
    if (assembling) assemblyTool = op==="openTool" && isTool(k) ? k : "axe";
    selectSlot();
    refreshPanel();
    if (assembling && focusCraftAction(modal)) return;
    modal.querySelector<HTMLElement>(assembling ? ".axe-slot[aria-pressed=true]" : assemblyTool==="axe" ? '[data-op="openAxe"]' : '[data-op="openTool:'+assemblyTool+'"]' )?.focus({preventScroll:true});
    return;
  }
  if (op === "axeSlot") {
    selectSlot(k); refreshPanel(); focusCraftAction(modal); return;
  }
  if (op === "findPart") {
    const target = axeGuide(k,Number(i),assemblyTool);
    if (target) beginGuide(target);
    return;
  }
  if (op === "pickPart" && k === "cord" && button && assembling) {
    chooseBinding(button, p, assemblyTool, () => {
      if (collecting?.action === "craftTool:"+assemblyTool)
        collecting.cost = assemblyCost(assemblyCord(p,assemblyTool),p,assemblyTool);
      refreshPanel();
      focusCraftAction(modal);
    });
    return;
  }
  if (op === "partCount" || op === "partStep") {
    chooseAxePart(op, k, Number(i));
    refreshPanel();
    if (op === "partStep") focusCraftAction(modal);
    return;
  }
  if (op === "craftBasket" || op === "makeComponent" || op === "holdComponent" || op === "campCraft" || op === "processCarcass" || op === "gatherResin") return;
  if (op === "craftTool" && assembling) return;
  if((op.startsWith("industry") || op.startsWith("order")) && metalMenu.handle(p,op,k,i,send,viewedStation())){
    if(collecting?.action===data)collecting=undefined;
    refreshPanel();
    if (op === "industryQueue") modal.querySelector(".work-meter")?.scrollIntoView({block:"nearest"});
    return;
  }
  if (lightingMenu(op, k, i, send, show, refreshPanel, (key) => {
    building = key;
    paint();
  })) return;
  if(op==="meal"||op==="cookMeal"||op==="fast"||op==="feast"){send(op,k);refreshPanel();return;}
 if(op==="calendar"){show("calendar");return}
 if(op==="sleep"||op==="wake"){send(op,k);show();if(run&&op==="sleep")run.paused=false;paint();return}
 if(p.sleepVote)return;
 if (op === "guideRecipe") {
    const target = recipeTarget(k,p);
    if (target && isTool(k)) target.cost = assemblyCost(assemblyCord(p,k),p,k);
    if (target) beginGuide(target);
    return;
  }
  if (op === "stopGuide") {
    e.preventDefault();
    collecting = undefined;
    paint();
    return;
  }
  if(op==="arrowPart"){selectArrowPart(p,k);refreshPanel();return;}
  if (op === "arrowRecipe" || (op === "viewRecipe" && collecting?.action === "craftArrows")) {
    const goal = op === "viewRecipe" ? currentGoal() : undefined;
    if (goal?.action === "questlog") return show("questlog");
    if (goal?.action === "map" || goal?.action === "home") {
      atlas.selected = goal.action === "map" ? "Outskirts" : "town";
      atlas.zoom = 1;
      return show("map");
    }
    if (goal?.hint === "inventory") {
      show("inventory");
      if (goal.picture === "flake" && !p.craft) {
        assemblyTool = "axe";
        assembling = true;
        selectSlot("head");
        chooseAxePart("partStep", "flake", 1);
        refreshPanel();
        modal.querySelector('[data-op^="makeComponent:flake:"]')?.scrollIntoView({ block: "center" });
      }
      return;
    }
    if (p.zone !== p.name) return guideHome();
    if (!p.buildings.some(b => b.kind === "bench")) {
      show("build");
      const project = p.projects.find(j => j.kind === "bench");
      const plan = unlock(p, "bench") ? unlock(p, "tent") ? "rack" : "tent" : "bench";
      const action = project ? (supplied(project) ? "help:" : "supply::") + project.uid : "place:" + plan;
      const row = modal.querySelector('[data-op="' + action + '"]')?.closest("section");
      row?.classList.add("guided-recipe");
      row?.scrollIntoView({ block: "center" });
      return;
    }
    selectArrowPart(p);
    visitBench(true);
    modal.querySelector(".arrow-project")?.scrollIntoView({block:"nearest"});
    return;
  }
  if (op === "viewRecipe" && collecting) {
    if (collecting.axeSlot) { show("inventory"); return; }
    if (collecting.inspect) {
      if (collecting.inspect.startsWith("[data-service-item]")) {
        const site=p.buildings.find(b=>b.uid===collecting?.worksite&&b.workItem);
        if(!site){collecting=undefined;show("inventory");return;}
        if (stationSite(p)===site) {
          show(isWorks(site.kind)?"industry":"workshop");
          modal.querySelector(".work-tray")?.scrollIntoView({block:"nearest"});
        } else if (p.zone===p.name) {
          show();send("go",site.kind,-1,site.x,site.y);
        } else {atlas.selected="town";atlas.zoom=1;show("map");}
        return;
      }
      openEquipment(collecting.inspect, collecting.action);
      return;
    }
    if(collecting.station && isWorks(collecting.station)){
      const site=p.buildings.filter(b=>b.kind===collecting?.station).sort((a,b)=>b.level-a.level)[0];
      if(!site)show("build");
      else if(p.zone!==p.name)show("map");
      else if(localWorks(p)===site)show("industry");
      else {show();send("go",site.kind,-1,site.x,site.y)}
      return;
    }
    if (collecting.station === "bench") {
      if(p.zone!==p.name)return guideHome();
      visitBench();
      return;
    }
    if (collecting.station === "forge") {
      if (gearStation(p) === "forge") show("workshop");
      else {
        const b = p.buildings.find((b) => b.kind === "forge");
        if (b && p.zone === p.name) {
          show();
          send("go", "forge", -1, b.x, b.y);
        } else show("map");
      }
      return;
    }
    show("inventory");
    packView="crafting";
    refreshPanel();
    modal.querySelector(".guided-recipe")?.scrollIntoView({ block: "center" });
    return;
  }
  if (op === "roll" || op === "jump" || op==="toggleWeapon") {
    pressAction(op,true);
    return;
  }
  clearActions(true);
  if (op === "natural") {
    guide.zone = regions.find((r) => r === k) ?? region(p.zone);
    guide.page = Number(i || 0);
    guide.owned = false;
    show("nature");
    return;
  }
  if (op === "fieldMap") {
    atlas.selected = k as Region;
    atlas.zoom = 1;
    show("map");
    return;
  }
  if (
    op === "fieldPage" ||
    op === "fieldRegion" ||
    op === "fieldSort" ||
    op === "fieldFilter"
  ) {
    if (op === "fieldPage") guide.page = Number(k);
    if (op === "fieldRegion") {
      guide.zone = regions[Number(k)];
      guide.owned = false;
    }
    if (op === "fieldSort") guide.order = !guide.order;
    if (op === "fieldFilter") guide.owned = !guide.owned;
    refreshPanel();
    modal.scrollTop = 0;
    return;
  }
  if (op === "fieldWalk") {
    const idx = Number(i);
    const patch = patches[patchKeys[idx]];
    const point =
      k === "post"
        ? postSite
        : k === "den"
          ? dens[idx]
          : k === "wild"
            ? animalPoint(idx, w.t, w, p.zone)
            : { x: patch![1], y: patch![2] };
    show();
    send(
      "go",
      k === "patch" ? k + "-" + i : "",
      -1,
      point.x,
      point.y,
    );
    return;
  }
  if (op === "removePost") {
    if (
      confirm(
        "Abandon this post? The supplies will be lost and the wilderness will return.",
      )
    )
      send("fieldAbandon");
    refreshPanel();
    return;
  }
  if (op.startsWith("field")) {
    send(op, k, Number(i ?? -1));
    refreshPanel();
    return;
  }
  if (op === "placeChest") {
    if (cartReason(w, p, op)) return;
    show();
    planFlip = false;
    building = "hauled";
    return;
  }
  if (op === "findCart" || op === "findShop") {
    const at =
      op === "findCart"
        ? p.cart
        : p.buildings.find((b) => b.kind === "wagonshop");
    if (at) {
      show();
      send("go", op === "findCart" ? "handcart" : "wagonshop", -1, at.x, at.y);
    }
    return;
  }
  if (op === "style") {
    creator.cycle(k as keyof Look, Number(i));
    refreshPanel();
    modal
      .querySelector<HTMLButtonElement>('[data-op="' + data + '"]')
      ?.focus({ preventScroll: true });
    return;
  }
  if (op === "wear") {
    const choice = creator.choice();
    send("look", choice);
    localStorage.setItem(appearanceKey, choice);
    if (run) playtest!.save();
    else if (!room) localStorage.setItem(saveKey, JSON.stringify(w));
    tab = "";
    show();
    return;
  }
  beep();

  if (op === "playtest") {
    playtest?.open();
    return;
  }
  if (op === "toggleParty") {
    toggleParty();
    update("#escort-hud",partyHud(p,residentPortrait)+escortPanel(p));
    return;
  }
  if (op === "partyInspect") {
    show("town",Number(k));
    residentTab="companion";
    refreshPanel();
    modal.scrollTop=0;
    return;
  }
  if (op === "partyTask" || op === "partyJoin" || op === "partyJobs" || op === "partyOrder") {
    if (op === "partyTask") {
      const r=p.residents.find(a=>a.id===Number(i));
      const job=fieldJobs.find(a=>a===k);
      if(!r || !job)return;
      const list=r.fieldJobs??[];
      send("partyJobs",(list.includes(job)?list.filter(a=>a!==job):[...list,job]).join(), r.id);
    } else send(op,k,Number(i));
    if (!room) paint();
    return;
  }
  if(op==="offerMeal"){send(op,"",Number(k));return;}
  if (op === "escort") {
    const r = p.residents.find((a) => a.id === Number(k));
    if (!r || p.dead) return;
    const target = escortDestination(p,r,w);
    if (target) {
      show();
      send("go", target.key, -1, target.at.x, target.at.y);
    }
    return;
  }
  if (op === "giveHammer" || op === "walkHammer") {
    const r = p.residents.find((a) => a.id === selectedResident);
    if (!r) return;
    const idx = spareHammer(p, r);
    if (op === "walkHammer") {
      residentTab = "inventory";
      followResident = true;
    } else if (idx >= 0 && nearResident(p, r))
      send("givePersonal", stackKey(p.bag[idx]!), idx, -1, r.id);
    refreshPanel();
    return;
  }
  if (op === "residentHelp") {
    const resident = p.residents.find((r) => r.id === selectedResident);
    const guide =
      resident && residentAlerts(p, resident)[Number(k || 0)]?.guide;
    if (guide) show(guide.tool ? "inventory" : "build", -1, false, guide);
    return;
  }
  if (
    op === "viewRecruitment" ||
    op === "questlog" ||
    op === "sideQuest" ||
    op === "openQuest"
  ) {
    return showBook(
      op === "openQuest" || op === "sideQuest" ? k : k ? "invite-" + k : "main",
      k && (op === "questlog" || op === "viewRecruitment") ? 3 : 0,
    );
  }
  if (op === "journalGraph" || op === "journalList") {
    e.preventDefault();
    book.graph = op === "journalGraph";
    const fromTracker = !!target.closest("#quest-tracker");
    requestedQuest = fromTracker ? tracked()?.goal.reward : questIds.find((id) => id === k);
    const current = requestedQuest ?? tracked()?.goal.reward;
    if (current) book.chapter = chapters.indexOf(chapterFor(current));
    if (fromTracker) return showBook("main", 1);
    book.page = 1;
    book.id = undefined;
    refreshPanel();
    modal.scrollTop = 0;
    return;
  }
  if (op === "book" || op === "chapter" || op === "record") {
    book.page = op === "chapter" ? 1 : op === "record" ? 2 : Number(k);
    if (op === "chapter") book.chapter = Number(k);
    book.id = op === "record" ? questIds.find((id) => id === k) : undefined;
    refreshPanel();
    modal.scrollTop = 0;
    if (op !== "book" && innerWidth < 720)
      modal.querySelector(".folio")?.scrollIntoView({ block: "start" });
    return;
  }
  if (op === "track") {
    collecting = undefined;
    pin = pin === k ? "" : k;
    localStorage.setItem(notesKey + ".quest", pin);
    atlas.waypoint = undefined;
    show();
    paint();
    return;
  }
  if (op === "map" || op === "locate") {
    atlas.selected =
      (k ? activeQuests().find((a) => a.key === k)?.zone : undefined) ??
      atlas.waypoint ??
      region(p.zone);
    atlas.zoom = 1;
    show("map");
    return;
  }
  if (op === "waypoint") {
    trackRescue(undefined);
    collecting = undefined;
    if (!explored(p, k as Region)) return;
    atlas.waypoint = k as Region;
    show();
    paint();
    return;
  }
  if (["zoomMap", "clearRoute", "pinMap", "region"].includes(op)) {
    const zone = k as Region;
    if ((op === "region" || op === "pinMap") && !explored(p, zone)) return;
    if (op === "region") atlas.selected = zone;
    if (op === "clearRoute") atlas.waypoint = undefined;
    if (op === "pinMap") {
      atlas.pins = atlas.pins.includes(zone)
        ? atlas.pins.filter((id) => id !== zone)
        : [...atlas.pins, zone];
      localStorage.setItem(
        notesKey + "." + zone,
        atlas.pins.includes(zone) ? "yes" : "no",
      );
    }
    if (op === "zoomMap")
      atlas.zoom =
        k === "reset"
          ? 1
          : Math.min(3, Math.max(1, atlas.zoom + (k === "in" ? 0.5 : -0.5)));
    refreshPanel();
    if (op === "zoomMap") {
      const view = el(".viewport"),
        area = valley[atlas.selected];
      view.scrollTo(
        (view.scrollWidth * area.x) / 100 - view.clientWidth / 2,
        (view.scrollHeight * area.y) / 100 - view.clientHeight / 2,
      );
    }
    if (op === "region") {
      el(".gazette").scrollTop = 0;
      if (innerWidth < 720) el(".gazette").scrollIntoView({ block: "nearest" });
    }
    return;
  }
  if (op === "townPage") {
    if (tab !== "town") show("town");
    townPage = k as TownPage;
    openHome = selectedResident = -1;
    refreshPanel();
    modal.scrollTop = 0;
    return;
  }
  if (op === "locateHome") {
    if (highlightHome(Number(k))) show();
    return;
  }
  if (op === "giveBasketTab") {
    residentTab = "inventory";
    followResident = p.zone === p.name;
    refreshPanel();
    modal.scrollTop = 0;
    return;
  }
  if (op === "walkToResident") {
    followResident = true;
    return;
  }
  if (op === "residentTab") {
    followResident = false;
    residentTab = k as ResidentTab;
    openHome = -1;
    refreshPanel();
    modal.scrollTop = 0;
    return;
  }
  if (op === "homes") {
    openHome = openHome === Number(k) ? -1 : Number(k);
    refreshPanel();
    modal.querySelector(".home-picker")?.scrollIntoView({ block: "nearest" });
    return;
  }
  if (op === "moveHome") openHome = -1;
  if (op === "roster") {
    rosterPage = Number(k);
    openHome = selectedResident = -1;
    refreshPanel();
    modal.scrollTop = 0;
    return;
  }
  if (op === "findResident") {
    show("town", Number(k));

    return;
  }

  if (op === "basketRecipe") {
    const at = awaitingPickup(p, "basket");
    if (!at || p.zone !== p.name) return showBasketRecipe();
    show();
    send("go", "weaver", -1, at.x, at.y);
    return;
  }
  if (op === "buildWeaver") {
    show("build", -1, false, {
      action: "place:weaver",
      picture: "weaver",
      plan: "weaver",
      label: "Build weaving station",
    });
    return;
  }
  if (op === "visitWeaver") {
    const station =
      awaitingPickup(p, "basket") ??
      p.buildings.find((b) => b.kind === "weaver");
    if (station && p.zone === p.name) {
      show();
      send("go", "weaver", -1, station.x, station.y);
    }
    return;
  }
  if(op==="bagView" || (op==="workshop"&&workspaceTabs.includes(tab))){
    const view=op==="workshop"?op:k;
    if(view==="storage"?!currentContainer(p):!view||view!==activeSite())return;
    residentGuide=undefined;
    gear.reset();
    packView=view==="storage"?"storage":"bags";
    tab=modal.dataset.panel=view==="storage"?"inventory":view;
    refreshPanel();
    return;
  }
  if (op === "workshop") {
    if (gearStation(p)) show("workshop");
    return;
  }
  if (op === "visitBench") {
    visitBench();
    return;
  }
  if(op==="toolWarning"){
    show("inventory",-1,false,undefined,"bags");
    const worn=modal.querySelector<HTMLElement>('.tool-belt [data-wear=broken],.tool-belt [data-wear=low]');
    worn?.scrollIntoView({block:"nearest"});
    worn?.focus({preventScroll:true});
    return;
  }
  if(op==="residentRepair" && isTool(k)){
    gear.repair.open({tool:k,index:Number(i),residentSlot:data.split(":")[3]});
    return;
  }
  if (op === "maintain" && isTool(k)) {
    const item = p.wornGear[k];
    if (item) openEquipment('[data-gear="' + item.uid + '"]', "repairGear");
    else openEquipment('[data-tool-slot="' + k + '"][data-item]', "repairTool");
    return;
  }
  if (gear.toolbar(op, k)) {
    refreshPanel();
    return;
  }
  if (
    op === "craftTool" ||
    op === "craftGear" ||
    op === "craftPart" ||
    op === "craftArrows" ||
    op === "replaceBow"
  ) {
    send(op, k);
    if (op !== "craftArrows" && collecting?.action === data) collecting = undefined;
    if (op === "craftTool" && !matchMedia("(any-pointer: coarse)").matches) show();
    else {
      if (tab === "inventory" && p.craft) {
        const station = craftSite(p,p.craft.id,p.craft.station);
        if (station && p.craft.id === "basket" && nearWeaver(p)) show("weaver");
        else if (station && station === stationSite(p)) show("workshop");
      }
      refreshPanel();
      modal.querySelector(".work-meter")?.scrollIntoView({block:"nearest"});
    }
    return;
  }
  if (
    op === "skills" ||
    op === "bags" ||
    op === "crafting" ||
    op === "chest"
  ) {
    residentGuide = undefined;
    gear.reset();
    tab=modal.dataset.panel="inventory";
    if (op === "crafting") assembling = !!(p.craft?.cord || (p.craft && isComponent(p.craft.id)));
    packView=op;
    refreshPanel();
    return;
  }
  if (op === "saveResume" || op === "closeSettings") {
    if(tab!=="settings" || !pause.paused)return;
    if (op === "saveResume" && !run && !room) {
      try {
        localStorage.setItem(saveKey, JSON.stringify(w));
      } catch {
        el("[data-settings-status]").textContent="Could not save. Check available browser storage.";
        return;
      }
    }
    show();
    return;
  }
  if(op==="adjustZoom"){
    zoom = saveZoom(k === "reset" ? 1 : zoom + (k === "in" ? 0.14 : -0.14));
    paint();
    return;
  }
  if(op==="fullscreen"){
    void fullscreen(modal);
    return;
  }
  if (op === "logging") {
    toggleLogging();
    refreshPanel();
    return;
  }
  if (op === "marker") {
    trace.log("marker");
    markedUntil = performance.now() + 3000;
    refreshPanel();
    return;
  }
  trace.log("menu", { op, target: k ?? "" });
  if (op === "rackModule" && tab === "tanning") {
    send("tan",k,p.activeRack);
    refreshPanel();
    return;
  }
  if (op === "collectLeather" || op === "collectSinew" || op === "takeRack") {
    send("tan", "collect", p.activeRack, 0, k==="1"?1:0);
    return;
  }
  if (op === "tame") {
    show();
    send("go", "tame-" + i);
    return;
  }
  if (op === "flipPlan" && building && !building.includes(":")) {
    planFlip = !planFlip;
    return;
  }
  if (op === "close") closePanel();
  else if (op === "furniture") {
    const room = roomSite(w, p);
    if (!room?.placed) return;
    const move = Number(i ?? -1),
      flip = room.placed[move]?.flip ? 1 : 0;
    show();
    building = [room.kind + "-" + k, flip, move, 0].join(":");
  } else if (op === "help" || op === "supply") {
    const j = p.projects.find((j) => j.uid === Number(op === "help" ? k : i));
    show();
    if (j) send("go", "work-" + j.uid, -1, j.x, j.y);
  } else if (op === "place") {
    show();
    planFlip = false;
    building = k;
    paint();
  } else if (op === "music" || op === "effects") {
    toggleAudio(op);
  } else if (op === "wave") {
    show();
    send("raid");
  } else if (op === "leave") {
    show();
    send("go", "Outside", -1, 0, 175);
  } else if (
    [
      "creator",
      "settings",
      "controls",
      "inventory",
      ...nav.map((a) => a[0]),
    ].includes(op)
  )
    show(op);
  else {
    send(op, k, Number(i ?? -1));
    if (op === "equip" && assembling && k === assemblyTool && packView === "crafting") {
      show(); return;
    }
    if (op === "saw" && collecting?.action === "saw" && p.craft?.id === "plank")
      collecting = undefined;
    if (
      [
        "quest",
        "attack",
        "pact",
        "recruit",
        "inviteMoss",
        "hitch",
        "unhitch",
        "loadCart",
        "welcome",
        "respawn",
      ].includes(op)
    )
      show();
  }
  refreshPanel();
  if (op === "saw" || op === "craftWheel" || op === "craftCart")
    modal.querySelector(".work-meter")?.scrollIntoView({block:"nearest"});
};
window.addEventListener("amberstory:avatar-restored", () => {
  if (tab === "creator") {
    creator.refresh();
    refreshPanel();
  }
}, { once: true });
launchScreen.remove();
if (room) online.start();
else {
  paint();
  startLook();
  playable();
}
