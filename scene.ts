import {boarHint, combatReach, lockRange, choosePadTarget, padSelection, combatPick, padPrompt, samePick, type Pickable} from "./pad-target";
import {targetOutline} from "./target-outline";
import {publicAsset,publicTitle,publicProgress,publicPlacement,bridgeSite,crossingBlocked,type PublicKind} from "./public-works";
import {residentId} from "./social-identity";
import {travelerAt} from "./commerce";
import {signPosition} from "./paths";
import {toolSlots} from "./equipment";
import { terrainInspector } from "./terrain-inspector";
import { axeSprite } from "./axe-art";
import { cords, headTool } from "./axe-model";
import {creatureFrames, creaturePose, locomotion, poseBody, strideArt} from "./creature-motion";
import {riverLayer} from "./river-paint";
import {pathLayer} from "./path-render";
import { fieldTool } from "./fields-ui";
import { fieldLayer, nearbyGate } from "./field-render";
import {pathTool} from "./path-ui";
import {pathCenter,pathWidth,pathHeight,pathId} from "./paths";
import { hiveInfo } from "./colonies";
import { flowerInfo } from "./hive-ui";
import {namesOnline,playerName} from "./multiplayer-client";
import { meleeTicks } from "./weapons";
import { roomBackground, sceneArt } from "./scene-art";
import {isWorks,worksName,worksArt} from "./works";
import {industryStatus,industryRecipes} from "./industry";
import {isMineOre} from "./mining";
import {daylightView,statusArt} from "./daylight-view";
import {timeAt} from "./clock";
import {monsterLevel} from "./night";
import {lightArt} from "./lighting";
import {drawLights,drawCoverage} from "./lighting-view";
import {depositFrame,growthSprites} from "./growth";
import { visibleStatus } from "./resident-help";
import {
  animals, airborne, huntable, quarry,
  artFor,
  beasts,
  dens,
  goods,
  patchKeys,
  patches,
  type Species,
} from "./field-data";
import { animalPoint, animalPresent, postSite, postLabels } from "./regional";
import { region } from "./geography";
import { place } from "./geography";
import { cameraStep, collapsePose,transferBlocked } from "./succession-view";
import {isPreferredThrow, recoveryLabel} from "./thrown";
import { travelFade } from "./travel-fade";
import "./trail-sign.css";
import { enemyTarget, pinTarget } from "./held-target";
import { arrowBench } from "./craft-guide";
import { awaitingPickup, craftSite } from "./craft-site";
import { woodworkingBench, plankYield } from "./woodworking";
import { activeBadges, craftBadge, type CraftBadge } from "./craft-badge";
import { boarHealth } from "./wildlife";
import { canPlaceChest } from "./cart";
import { buildingHeight, buildingWidth } from "./footprints";
import "./loot-hud.css";
import "./home-locator.css";
import { preyHealth,isBuck } from "./prey";
import { accuracy, bowRange, canShoot, rangedWeapon } from "./archery";
import { rescueHud } from "./rescue-hud";
import { enemiesFor, mossSpot, mossSprite, mossVisible } from "./rescue";
import { brokenKitIcon } from "./broken-kit-ui";
import { fieldWeapon } from "./companion-combat";
import { defenseWeapon, brokenEquipment, kitName, weaponType, toolType } from "./armory";
import { deployed, backupInUse } from "./military";
import type { Resident } from "./residents";
import { rarityColor } from "./gear";
import { treasures } from "./treasure";
import { followHero } from "./celebrations";
import { visitor, gate, gateOpen } from "./recruitment";
import { nextSettler, restingPlaces, workCrew } from "./residents";
import { animalPose, maskColumn } from "./sprite-rules";
import { craftBeat, handYield, toolError } from "./tools";
import { worksiteView, type SiteMarker } from "./worksite-view";
import { box } from "./worksite";
import {
  PackagePlus,
  Shield,
  ChevronsUp,
  ArrowRight,
  House,
} from "lucide";
import { art, icon, residentStatus } from "./icons";
import { workshopEffects } from "./production-fx";
import {
  productionStatus,
  stationActivity,
  farmSite,
  type Activity,
} from "./production";
import { message, symbolFor, pickupSprite } from "./material-ui";
import { questTargets, type objective, type QuestHint } from "./journal";
import {
  hammerPhase,
  hammerTicks,
  homeCapacity,
  structureUid,
  roomSite,
  placement,
  fits,
} from "./construction";
import { furnishings, roomArt } from "./rooms";
import { containers, containerRoom } from "./storage";
import {
  assignmentGuide,
  residentPose,
  visitorPose,
} from "./resident-ui";
import { buildingMaxHP } from "./raids";
import { playerAppearance, residentAppearance } from "./player-appearance";
import { isTool, itemsList } from "./equipment";
import { avatarReady, itemArt, wardrobe, type Frame } from "./avatar";
import { fitness, rollTicks, jumpTicks } from "./movement";
import { effects } from "./effects";
import { rockFragment } from "./rock-fragments";
import {resinPine, resinAvailable, resinPrompt} from "./pine-resin";
import { gameBodies, isCarcass, nearbyCarcass } from "./carcass";
import { carcassArt } from "./carcass-ui";
import { harvestMotion } from "./harvest-motion";
import type { Impact } from "./feedback";
import { lootTextures } from "./loot";
import { guardingRaider, showEnemyHealth, sporeRadius, warning } from "./combat";
import { paintThreat, showCloud } from "./threat-view";
import { raiderNames, roleTint } from "./raider-roles";
import { Application, Container, Graphics, Sprite, Texture } from "pixi.js";
import {
  resources,
  plans,
  swingTicks,
  mobHealth,
  isBuildable,
  type Kind,
  covered,
  interactions,
  canPickUp,
  type World,
  type Site,
  type Player,
  type Point, interactionReach,
  doors,
  zoneType,
  dist,
} from "./world";
import { hosts, contacts } from "./rooms";
import { regrowthArt } from "./growth";
import {snowCover,winterTree} from "./winter-view";
import {season} from "./seasons";
import { treeDepth } from "./terrain";
import { axeHits, dismantleReason } from "./camps";
import { inTent, tent, tentFits } from "./tent";
const furnitureHeight = (id: string) =>
  id === "tent-0" ? 74 : id === "tent-1" ? 76 : 145;
export async function scene(
  move: (p: Point, key: string, networkId?: number) => void,
  log: (event: string, details: Record<string, string | number>) => void,
  stop: () => void,
  freshAttack: () => void,
  initialPlayer: Player,
  initialWorld: World,
) {
  const costume = wardrobe();
  const residentCostume = wardrobe();
  const app = new Application();
  const masks = new Map<string, ImageData>();
  const textures: Record<string, Texture> = {};
  const stride = locomotion();
  const initialZone = zoneType(initialPlayer.zone);
  const initial = initialZone === "indoor"
    ? roomBackground(initialPlayer.zone.split("/")[1], !!roomSite(initialWorld, initialPlayer)?.placed)
    : "vale-" + initialZone;
  const names =
    "flower-sprout clover dandelion daisy fireweed lavender honeycomb bronze-bench haft leatherworks furnace kiln haft-hot leatherworks-hot furnace-hot kiln-hot copperOre tinOre bronze copper tin charcoal furnace-fire tongs gold jeweler fitting binding spearhead wagonshop handcart trail-closed trail-ajar trail-open room-tent room-timber storehouse weaver reed fern basket kit-arrows kit-bow branch pebble grass resin-pine resin-beads treeResin sap rabbit-rest doe0 doe1 doe2 doe3 bone raw-antler feather deer-rest buck-rest squirrel-rest chipmunk-rest bluebird-rest pigeon-rest duck-rest otter-rest frog-rest heron-rest turtle-rest owl-rest marmot-rest eagle-rest boar-carcass fox-rest goat-rest muskrat-rest hare-rest rawMeat flint-knife flintStone flake axeHead pickHead hammerHead spearPoint plantCord rawSinew driedSinew sinewCord fiber logs rack bench tent crate foundation frame room-wood room-stone autumn-maple willow produce-stall ridge-mine vale-town vale-Deepwood vale-Outskirts vale-Willowfen vale-Ridge vale-Crossroads hide leather plank boar boar1 boar2 boar3 herb wall room-house room-farm room-hall room-market room-tower room-forge house farm market tower hall forge gate bush tree stump ore rock mushroom rabbit0 rabbit1 rabbit2 rabbit3 deer0 deer1 deer2 deer3 slime wolf cap"
      .split(" ").concat(growthSprites).concat(lightArt)
      .concat(
        Object.entries(furnishings).flatMap(([k, choices]) =>
          choices.map((_, i) => k + "-" + i),
        ),
      )
      .concat(
        strideArt,
        animals.map((a) => a.id),
        Object.keys(beasts).map((k) => artFor(k as Species)),
        patchKeys.map((k) => patches[k]![3]),
        ["waystation", "fieldbook","kit-hoe"],
      )
      .concat(Array.from({ length: 6 }, (_, i) => "npc" + i));
  const [artwork, loot] = await Promise.all([
    sceneArt(names, textures, masks, initial),
    lootTextures(),
    avatarReady(),
    app.init({
      resizeTo: window,
      resolution: Math.min(2, devicePixelRatio),
      autoDensity: true,
      antialias: true,
      background: 0x9fc856,
      preference: "webgl",
    }),
  ]);
  const restoreEquipment = () => {
    for (const id of toolSlots)
      for (const cord of cords) textures[id + "-" + cord] = Texture.from(axeSprite(cord, id));
    for (const id of itemsList) textures[id] = Texture.from(itemArt(id));
  };
  restoreEquipment();
  window.addEventListener("amberstory:avatar-restored", restoreEquipment, { once: true });
  // Limb cutouts are cached. Only generate them with full-resolution masks.
  const frames = creatureFrames(textures, masks);
  const creatureTexture = (skin: string, frame: number) =>
    artwork.ready(skin) ? frames(skin, frame) : skin;
  const arrowCanvas=document.createElement("canvas");
  arrowCanvas.width=14;arrowCanvas.height=38;
  const ctxArrow=arrowCanvas.getContext("2d")!;
  ctxArrow.fillStyle="#432819";ctxArrow.fillRect(5,4,4,34);
  ctxArrow.fillStyle="#ffcf66";ctxArrow.fillRect(6,4,2,32);
  ctxArrow.fillStyle="#bd4927";ctxArrow.strokeStyle="#49241a";
  const flight=new Path2D("M7 4L1 1L2 10L7 14L12 10L13 1Z");
  ctxArrow.fill(flight);ctxArrow.stroke(flight);
  ctxArrow.fillStyle="#fff2bb";ctxArrow.fillRect(6,3,2,13);
  textures["landed-arrow"]=Texture.from(arrowCanvas);
  // Let the canvas CSS choose the idle, hover or placement cursor.
  app.renderer.events.cursorStyles.default = () =>
    app.canvas.style.removeProperty("cursor");
  document.querySelector("main")!.append(app.canvas);
  const root = new Container(),
    bg = new Sprite(),
    things = new Container();
  app.stage.addChild(root);
  // Match the snap positions, including the clear path to the door.
  const gridCanvas = document.createElement("canvas");
  gridCanvas.width = 912;
  gridCanvas.height = 264;
  const gridContext = gridCanvas.getContext("2d")!;
  for (let x = 24; x < 912; x += 24)
    for (let y = 24; y < 264; y += 24) {
      gridContext.fillStyle = "rgba(255,239,173,.68)";
      gridContext.fillRect(x - 1.5, y - 1.5, 3, 3);
      gridContext.strokeStyle = "rgba(255,247,204,.23)";
      gridContext.strokeRect(x - 12, y - 12, 24, 24);
    }
  const grid = new Sprite(Texture.from(gridCanvas));
  grid.position.set(-456, 24);
  const warnings = new Graphics();
  const tentGrid = new Graphics(),coverage=new Graphics();
  const banks = riverLayer();
  const inspectTerrain=terrainInspector(app.canvas,point);
  const roads=pathLayer();
  const fields=fieldLayer(things);
  const snow=new Sprite();
  snow.anchor.set(.5);
  const flakes=new Graphics();
  flakes.eventMode="none";app.stage.addChild(flakes);
  const reduceMotion=matchMedia("(prefers-reduced-motion: reduce)");
  root.addChild(bg, snow,banks.sprite, roads.sprite, fields.ground, inspectTerrain.sprite, grid, tentGrid,coverage, warnings, things,fields.overlay);
  things.sortableChildren = true;
  bg.anchor.set(0.5);
  const dot = document.createElement("canvas");
  dot.width = 128;
  dot.height = 48;
  const ctx = dot.getContext("2d")!;
  ctx.scale(64, 24);
  const shade = ctx.createRadialGradient(1, 1, 0, 1, 1, 1);
  shade.addColorStop(0, "#301c0ab5");
  shade.addColorStop(0.52, "#36220b63");
  shade.addColorStop(1, "#41341b00");
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 2, 2);
  textures.shadow = Texture.from(dot);
  Object.assign(textures, loot);
  const fx = effects(root, artwork.get);
  const harvest = harvestMotion(fx.burst);
  const illuminate=daylightView(app,root);
  const workshops = workshopEffects(things);
  const statuses = new Map<Site, Activity>();
  let hint: QuestHint | undefined;
  let exploring = false;
  let gatheringForLoom = false;
  let guidingRecipe = false;
  const edgeGuide = (kind: string) =>
    guidingRecipe ||
    kind === "flintStone" ||
    kind === "reed" ||
    kind === "fern" ||
    (gatheringForLoom && (kind === "grass" || kind === "tree"));
  let activeReward = "";
  let plankBench: Site | undefined;
  let arrowSite: Site | undefined;
  let targets: ReturnType<typeof questTargets> = new Map();
  let w: World,
    p: Player,
    mode = "",
    zoom = 1,
    area = "",
    placing = "",
    flipPlan = false,
    mouse = { x: 0, y: 0 };
  const poseMembers = new Map<number,number|undefined>();
  const poses = new Map<
    number,
    { x: number; y: number; stride: number; dir: Frame["view"]; flip: boolean }
  >();
  let camX = 0,
    camY = 0;
  const sprites = new Map<string, Sprite>();
  const fades = new WeakMap<Sprite, number>();
  const pickDepth = new Map<Sprite, number>();
  // Sample the head, torso and feet against the painted silhouette. Transparent
  // corners of a canopy shouldn't fade a tree when walking beside it.
  function hidesPlayer(s: Sprite, kind: string) {
    const feet = poses.get(p.id) ?? p;
    if (
      p.dead ||
      s.zIndex <= feet.y ||
      s.y - s.height > feet.y ||
      Math.abs(s.x - feet.x) > s.width / 2 + 12
    )
      return false;
    const mask = masks.get(kind);
    if (!mask) return true;
    for (const lift of [54, 32, 9]) {
      const v = 1 + (feet.y - lift - s.y) / s.height;
      if (v < 0 || v >= 1) continue;
      for (const offset of [0, -12, 12]) {
        const u = 0.5 + (feet.x + offset - s.x) / s.width;
        if (u < 0 || u >= 1) continue;
        const px = maskColumn(u, mask.width, s.scale.x);
        if (
          mask.data[4 * (Math.floor(v * mask.height) * mask.width + px) + 3] >
          32
        )
          return true;
      }
    }
    return false;
  }
  const hits: {
    a: Point;
    k: string;
    h: number;
    width: number;
    sprite?: Sprite;
    mask?: string;
    pickupDepth?: number;
  }[] = [];
  // Resolve against the current rendered targets. A network snapshot may
  // replace the objects or reorder the monsters between successive strikes.
  const padExtras: Pickable[] = [];
  const focusRing = targetOutline(root);
  const prompt = document.createElement("span");
  prompt.id = "pad-focus";
  prompt.className = "pad-description";
  prompt.hidden = true;
  const outOfRange = document.createElement("span");
  outOfRange.className = "pad-out-of-range";
  outOfRange.textContent = "Out of range";
  outOfRange.hidden = true;
  document.body.append(prompt, outOfRange);
  let selected: Pickable | undefined;
  let controllerZone = "";
  let controllerRoom = -1;
  let locked = false;
  let manual = false;
  let aimedFrom: Point = { x: 0, y: 0 };
  let padActive = false;
  let used = false;
  function resetTarget(keepUsed=false) {
    prompt.hidden = outOfRange.hidden = true;
    focusRing.clear();
    if (keepUsed && used && selected) {
      manual=false;
      return;
    }
    used=false;
    selected = undefined;
    manual = locked = false;
    controllerZone = "";
  }
  function padDevice(active:boolean) {
    padActive = active;
    if (!active) resetTarget();
  }
  function candidates() {
    const list: Pickable[] = [];
    const all:Pickable[]=[...padExtras,...hits];
    // The simulation interrupts harvesting while a monster is in melee reach.
    const threatened=w.mobs.some(m=>m.zone===p.zone && dist(p,m)<interactionReach);
    for(const hit of all){
      if(threatened && Object.hasOwn(resources,hit.k))continue;
      const at=hit.post??hit.a;
      const x=root.x+at.x*root.scale.x,y=root.y+at.y*root.scale.y;
      if((x<0 || y<0 || x>innerWidth || y>innerHeight) &&
          !(locked && selected && samePick(selected,hit)))continue;
      if(!hit.post && padExtras.some(o=>o.post && o.k===hit.k))continue;
      list.push(hit);
    }
    return list;
  }
  function checkZone(){
    if (controllerZone !== p.zone || controllerRoom !== p.roomId) {
      resetTarget();
      controllerZone = p.zone;
      controllerRoom = p.roomId;
      if (placing) mouse = { x: p.x, y: p.y };
    }
  }
  function gamepadAim(dx: number, dy: number, cycle = 0, lock = false) {
    if (!p || mode || p.dead) return;
    checkZone();
    if (placing) {
      mouse = { x: mouse.x + 10 * dx, y: mouse.y + 8 * dy };
      return;
    }
    if (lock && locked) return resetTarget();
    if (locked && !cycle && !dx && !dy) return;
    if(!dx && !dy && !cycle && !lock){
      if (manual && dist(p,aimedFrom)>64) manual=false;
      return;
    }
    const choice=padSelection(p,candidates(),selected,{
      dx,dy,cycle,combatOnly:lock,pinned:lock||manual,engaged:locked,used
    }).target;
    if(!choice)return;
    if(!selected || !samePick(selected,choice)){
      if(targetPress?.id===-1)cancelAim();
      used=false;
    }
    selected=choice;
    locked=lock || (locked && combatPick(choice.k));
    manual=!locked;
    aimedFrom={x:p.x,y:p.y};
  }
  function gamepadUse(attack = false) {
    if (placing) {
      if(!attack)activate(mouse, "");
      return !attack;
    }
    if(!p || p.dead || mode || transferBlocked())return false;
    checkZone();
    const list=candidates();
    let pick=selected;
    // RT may seek a monster, but never switches from a resource to neutral prey.
    if(attack && (!pick || !combatPick(pick.k))){
      pick=choosePadTarget(p,list.filter(o=>o.k.startsWith("enemy-")||o.k.startsWith("boar-")),undefined,0,0,0,true);
      if(!pick)return false;
      locked=true;
    } else if(!pick)pick=choosePadTarget(p,list);
    if(!pick)return false;
    const intended=pick;
    const current=choosePadTarget(p,list.filter(o=>samePick(intended,o)),intended,0,0,0,attack,true);
    if(!current)return false;
    selected=current;
    locked=combatPick(current.k);
    used=true;
    manual=false;
    if (boarHint(p,current)) return true;
    const {a,k}=current;
    if(!attack && !targetPress){
      const repeat=pinTarget(w,p,k,a);
      if(repeat && !(combatPick(k) && p.readyThrow && canShoot(p) && dist(p,a)>interactionReach)){
        targetPress={id:-1,key:k,zone:p.zone,room:p.roomId,started:performance.now(),lastTick:w.t,repeat};
      }
    }
    activate(a,k);
    return true;
  }
  // The resin panel can hand a held controller press back to the trunk.
  function chopPine(tree: Point, controller: boolean) {
    resetTarget();
    checkZone();
    if(controller) {
      selected={a:tree,k:"tree"};
      used=true;
      targetPress={id:-1,key:"tree",zone:p.zone,room:p.roomId,started:performance.now(),
        lastTick:w.t,repeat:pinTarget(w,p,"tree",tree)};
    }
    activate(tree,"tree");
  }
  function releasePad(){
    if(targetPress?.id!==-1)return;
    if(performance.now()-targetPress.started<holdDelay)targetPress=undefined;
    else cancelAim();
  }
  function point(e: Pick<MouseEvent, "clientX" | "clientY">) {
    return {
      x: (e.clientX - root.x) / root.scale.x,
      y: (e.clientY - root.y) / root.scale.y,
    };
  }
  pathTool.attach(app.canvas,point);
  fieldTool.attach(app.canvas,point);
  function containsPoint(a: Point, target: (typeof hits)[number]) {
    const { a: b, k, h, width, sprite, mask: art } = target;
    const moving = sprite && /^(enemy|boar|animal|wild)-/.test(k);
    const u = (a.x - (sprite?.x ?? b.x)) / (moving ? sprite.width : width) + 0.5,
      v = (sprite?.anchor.y ?? 1) + (a.y - (sprite?.y ?? b.y)) / (moving ? sprite.height : h);
    if (u < 0 || u >= 1 || v < 0 || v >= 1) return false;
    const mask = masks.get(art ?? k);
    if (!mask) return true;
    const x = maskColumn(u, mask.width, sprite?.scale.x ?? 1);
    return mask.data[4 * (Math.floor(v * mask.height) * mask.width + x) + 3] > 32;
  }
  function hit(a: Point) {
    return hits.findLast(target => containsPoint(a, target));
  }
  let press:
    | {
        id: number;
        start: Point;
        clientX: number;
        clientY: number;
        drag: boolean;
        ground: boolean;
        time: number;
      }
    | undefined;
  // Capture to the canvas even when pressing a label: quest labels may
  // disappear, move or be reused as the camera and simulation advance.
  let targetPress:
    | {
        id: number;
        key: string;
        zone: string;
        room: number;
        started: number;
        lastTick: number;
        repeat: ReturnType<typeof pinTarget>;
      }
    | undefined;
  const holdDelay = 250;
  function activate(at: Point, key: string) {
    if(transferBlocked())return;
    if (key.startsWith("enemy-")) {
      const enemy = enemyTarget(w, p, at);
      if (enemy) move(enemy.at, enemy.key, enemy.networkId);
    } else move(at, key);
  }
  function beginTarget(e: PointerEvent, at: Point, key: string) {
    if (e.button !== 0 || !e.isPrimary || mode || placing || p.dead) return;
    e.preventDefault();
    if (combatPick(key)) freshAttack();
    if (key.startsWith("work-")) worksites.pin(key);
    app.canvas.setPointerCapture(e.pointerId);
    press = undefined;
    targetPress = {
      id: e.pointerId,
      key,
      zone: p.zone,
      room: p.roomId,
      started: performance.now(),
      lastTick: w.t,
      repeat: pinTarget(w, p, key, at),
    };
    const pointAt = point(e);
    log("click", {
      cx: Math.round(pointAt.x),
      cy: Math.round(pointAt.y),
      target: key,
      tx: at.x,
      ty: at.y,
    });
    activate(at, key);
  }
  function cancelAim(steering = false) {
    if (targetPress && !(steering && targetPress.id === -1) && (p.focus === targetPress.key || targetPress.repeat))
      stop();
    targetPress = undefined;
    press = undefined;
  }
  function repeatTarget(steering = false) {
    if (!targetPress) return;
    const held = targetPress;
    if (
      mode ||
      placing ||
      p.dead ||
      p.zone !== held.zone ||
      p.roomId !== held.room
    ) {
      cancelAim();
      return;
    }
    if (
      !held.repeat ||
      performance.now() - held.started < holdDelay ||
      (p.target && !steering) ||
      p.focus ||
      w.t === held.lastTick ||
      p.motion.rollUntil > w.t ||
      p.motion.jumpUntil > w.t
    )
      return;
    // Resource strikes are consumed by the following simulation tick.
    if (p.cool > w.t + Number(Object.hasOwn(resources, held.key))) return;
    const next = held.repeat(w, p);
    if (!next) return cancelAim(steering);
    if (held.id === -1) {
      const gap=dist(p,next.at);
      if (combatPick(held.key)) {
        if (!locked || gap > lockRange(p)) return cancelAim(steering);
        // Wait for reach; holding X does not issue an approach.
        if (gap > combatReach(p)) return;
      } else if (gap > interactionReach) return cancelAim(steering);
    }
    held.lastTick = w.t;
    move(next.at, next.key, next.networkId);
  }
  function aim() {
    if (!press || mode || placing || p.dead) return;
    if (press.ground && performance.now() - press.time > 125) press.drag = true;
    if (press.drag) return point(press);
  }
  app.canvas.onpointerdown = (e) => {
    if(transferBlocked())return;
    if (e.button !== 0 || !e.isPrimary || mode || !p || p.dead) return;
    const start = point(e),
      picked = hit(start);
    if (picked && !placing)
      return beginTarget(e, picked.a, picked.k === "rescue" ? "" : picked.k);
    app.canvas.setPointerCapture(e.pointerId);
    press = {
      id: e.pointerId,
      start: { x: e.clientX, y: e.clientY },
      clientX: e.clientX,
      clientY: e.clientY,
      drag: false,
      ground: !placing,
      time: performance.now(),
    };
  };
  app.canvas.onpointercancel = app.canvas.onlostpointercapture = (e) => {
    if (e.pointerId === press?.id || e.pointerId === targetPress?.id)
      cancelAim();
  };
  app.canvas.onpointermove = (e) => {
    if (press && press.id === e.pointerId) {
      press.clientX = e.clientX;
      press.clientY = e.clientY;
      if (
        !placing &&
        Math.hypot(e.clientX - press.start.x, e.clientY - press.start.y) > 4
      )
        press.drag = true;
    }
    hoveringEnemy = e.pointerType === "mouse";
    mouse = point(e);
    const picked = hit(mouse);
    app.canvas.classList.toggle("over-target", !!picked);
    if (!e.buttons && e.pointerType !== "touch")
      worksites.hover(picked?.k.startsWith("work-") ? picked.k : "", e);
  };
  app.canvas.onpointerup = (e) => {
    if (e.pointerId === targetPress?.id) {
      // A tap keeps the one walk-and-act command; releasing a hold stops pursuit.
      if (performance.now() - targetPress.started < holdDelay)
        targetPress = undefined;
      else cancelAim();
      return;
    }
    if (!press || press.id !== e.pointerId) return;
    const { drag } = press;
    cancelAim();
    if (drag || mode || p.dead) return;
    const a = point(e);
    log("click", {
      cx: Math.round(a.x),
      cy: Math.round(a.y),
      target: placing || "ground",
    });
    move(a, "");
  };
  const labels = document.querySelector<HTMLElement>("#places")!;
  const showRescueHud=rescueHud();
  const worksites = worksiteView(labels, beginTarget, activate);
  let hoveringEnemy = false;
  app.canvas.onpointerleave = () => {
    hoveringEnemy = false;
    worksites.hover();
  };
  const inventoryKey =
    document.querySelector<HTMLButtonElement>("#inventory-key")!;
  // A locator belongs only to the local view. Resolve the address again on
  // each frame because multiplayer snapshots replace the building objects.
  const locator = document.createElement("div");
  locator.className = "home-locator";
  locator.setAttribute("role", "status");
  let home: { uid: number; until: number } | undefined;
  function findHome(uid: number) {
    if (!p || p.dead || p.zone !== p.name || p.roomId || !uid) return;
    return p.buildings.find(
      (site) =>
        structureUid(site) === uid &&
        ["tent", "house", "crate", "storehouse"].includes(site.kind),
    );
  }
  function highlightHome(uid: number) {
    const site = findHome(uid);
    if (!site) {
      home = undefined;
      locator.remove();
      return false;
    }
    home = { uid, until: performance.now() + 8000 };
    locator.dataset.homeUid = String(uid);
    const storage = site.kind === "crate" || site.kind === "storehouse";
    locator.innerHTML =
      icon(storage ? PackagePlus : House) + "<b></b>" + icon(ArrowRight);
    locator.querySelector("b")!.textContent =
      (site.kind === "tent"
        ? "Tent"
        : site.kind === "house"
          ? "Cottage"
          : site.kind === "crate"
            ? "Crate"
            : "Storehouse") +
      " #" +
      uid;
    labels.append(locator);
    return true;
  }
  function guideHome(site: Site, height: number) {
    const x = root.x + site.x * root.scale.x;
    const feet = root.y + site.y * root.scale.y;
    const roof = feet - height * root.scale.y;
    const y = (feet + roof) / 2;
    const offscreen = x < 0 || x > innerWidth || y < 0 || y > innerHeight;
    const side = Math.min(innerWidth / 2, 94);
    const edge = Math.min(innerHeight / 3, innerWidth <= 740 ? 130 : 108);
    const left = Math.max(side, Math.min(innerWidth - side, x));
    // Above the roof whenever possible. Near the top, point up from below.
    const anchor = offscreen ? y : roof >= edge + 32 ? roof - 32 : feet + 32;
    // Leave the quest tracker and playtest controls readable on narrow screens.
    let top = Math.max(edge, Math.min(innerHeight - edge, anchor));
    for (const selector of ["#playtest-bar", "aside"]) {
      const bounds = document.querySelector(selector)?.getBoundingClientRect();
      if (
        bounds?.width &&
        left + side > bounds.left &&
        left - side < bounds.right &&
        top + 24 > bounds.top &&
        top - 24 < bounds.bottom
      )
        top = Math.min(innerHeight - edge, bounds.bottom + 28);
    }
    locator.dataset.offscreen = String(offscreen);
    locator.style.transform = `translate3d(${left}px, ${top}px,0) translate(-50%, -50%)`;
    locator.style.setProperty(
      "--bearing",
      Math.atan2(y - top, x - left) + "rad",
    );
  }

  const hinges = new Map<string, number>();
  function healthBar(el: HTMLElement, hp: number, max: number, expiry: number) {
    const opacity = fx.reduced.matches ? 1 : Math.min(1, (expiry - w.t) / 10);
    el.style.opacity = String(opacity);
    el.classList.add("enemy-health");
    el.style.setProperty("--health", Math.min(100, (100 * hp) / max) + "%");
  }
  const tagMap = new Map<string, HTMLElement>();
  const liveSigns = new Set<HTMLElement>();
  function tag(
    key: string,
    text: string,
    a: Point,
    offset: number,
    kind = "",
    markup?: string,
  ) {
    const interactive = key.startsWith("act") || key.startsWith("d");
    const id = markup ? "icon-" + key : key;
    let el = tagMap.get(id);
    if (!el) {
      el = document.createElement(markup && interactive ? "button" : "span");
      labels.append(el);
      tagMap.set(id, el);
    }
    if (interactive) {
      el.style.pointerEvents = "auto";
      el.style.cursor = "var(--maple-action)";
      const action = key.startsWith("d")
        ? (a as { kind?: string }).kind || ""
        : key === "actrescue"
          ? ""
          : key.slice(3).replace(/^collect:/, "");
      if (/^(fieldgate-|aid-|revive-|damage-|ruin-|fixture-|resin-)/.test(action))
        padExtras.push({a,k:action,h:offset,label:text});
      el.onpointerdown = (e) => {
        if (!placing) log("label", { target: text, tx: a.x, ty: a.y });
        beginTarget(e, a, action);
      };
      el.onclick = (e) => {
        // Keyboard and assistive activation have no preceding pointerdown.
        if (!placing && !e.detail) activate(a, action);
      };
    }
    el.className = markup ? "building-marker " + kind : kind;
    el.hidden = false;
    if (markup) {
      if (el.dataset.message !== text || el.dataset.kind !== kind) {
        el.dataset.message = text;
        el.dataset.kind = kind;
        el.innerHTML = markup;
        el.setAttribute("aria-label", text);
      }
    } else message(el, text);
    positionTag(el, a, offset);
    return el;
  }
  function positionTag(el: HTMLElement, a: Point, offset: number) {
    // Match the fractional Pixi camera, including during eased motion.
    let x = a.x * root.scale.x + root.x;
    let y = (a.y - offset) * root.scale.y + root.y;
    if (
      el.classList.contains("camp-enter") ||
      el.classList.contains("camp-axe")
    ) {
      x = Math.max(85, Math.min(innerWidth - 85, x));
      y = Math.max(164, Math.min(innerHeight - 115, y));
    }
    if (el.classList.contains("broken-kit") && x > 0 && x < 340) {
      const journal = document.querySelector("aside")?.getBoundingClientRect();
      if (journal?.width && y > journal.top && y < journal.bottom + 38 && x < journal.right + 21) {
        x = Math.round(journal.right + 21);
        y -= 40;
      }
    }
    const contact = el.classList.contains("contact-label");
    if (
      (contact ||
        el === inventoryKey ||
        (p.zone.includes("/") && el.classList.contains("building-marker"))) &&
      x < 300
    ) {
      const tracker = document.querySelector("aside")?.getBoundingClientRect();
      // The anvil button may already be pinned below the journal. Clear
      // both the journal and the button when placing its crafting badge.
      const craft = el.classList.contains("craft-status");
      const margin = contact
        ? 78
        : el === inventoryKey || craft
          ? 56
          : 28;
      if (
        tracker?.width &&
        x < tracker.right + margin &&
        y > tracker.top &&
        y - (craft ? 52 : 44) < tracker.bottom
      ) {
        if (craft && x >= 0 && tracker.right + 144 <= innerWidth)
          x = Math.round(tracker.right + 88);
        // Keep nearby contact labels and shortcuts beside the expanded tracker.
        else if (
          (contact || el === inventoryKey) &&
          x >= tracker.right - margin &&
          tracker.right + 2 * margin <= innerWidth
        )
          x = Math.round(tracker.right + margin);
        else
          y = Math.min(innerHeight - 48, tracker.bottom + (craft ? 104 : 48));
      }
    }
    el.style.transform = `translate(-50%,-100%) translate3d(${x}px,${y}px,0)`;
  }
  // Each hit keeps its own world anchor even when the camera follows a knockback.
  // These are transient, unlike persistent tags for health and loot.
  const numbers = new Set<{
    el: HTMLElement;
    at: Point;
    zone: string;
    start: number;
  }>();
  function showDamage(e: Extract<Impact, { type: "combat" | "hurt" }>) {
    if (!e.damage || document.hidden) return;
    const kind =
      e.type === "combat"
        ? e.resident !== undefined
          ? "ally"
          : e.tower
            ? "tower"
            : e.player === p.id
              ? "outgoing"
              : "ally"
        : e.resident !== undefined
          ? "incoming"
          : e.player === undefined
            ? "structure"
            : e.player === p.id
              ? "incoming"
              : "ally";
    const el = document.createElement("div");
    el.className = "damage-number " + kind;
    el.dataset.damage = String(e.damage);
    el.textContent =
      (kind === "tower" ? "Tower " : kind === "ally" ? "Ally " : "") +
      (e.type === "hurt" ? "−" : "") +
      e.damage;
    const start = performance.now();
    const at = { x: e.x, y: e.y };
    const direction = e.type === "hurt" ? -1 : 1;
    at.x += 22 * direction;
    for (const other of numbers)
      if (start - other.start < 420 && dist(other.at, at) < 46)
        at.x += direction * 38;
    labels.append(el);
    numbers.add({ el, at, zone: e.zone, start });
    positionTag(el, at, 100);
  }
  function indicator(key: string, status: Activity, at: Point, offset: number) {
    const rack = status.state === "working" && (status.item === "leather" || status.item === "driedSinew");
    const el = tag(
      key,
      rack ? (status.item === "leather" ? "Tanning leather" : "Drying sinew") : status.label,
      at,
      offset,
      "production " + status.state + (rack ? " rack-progress" : ""),
      (status.item === "arrows"
        ? art("kit-arrows")
        : status.item === "piglet"
          ? art("boar")
          : status.item === "smith"
            ? art("forge-0")
            : symbolFor(status.item)) +
        (rack || status.seconds === undefined ? "" : "<b>" + status.seconds + "</b>"),
    );
    if (status.fraction !== undefined)
      el.style.setProperty(
        "--progress",
        Math.floor(status.fraction * 100) + "%",
      );
    else el.style.removeProperty("--progress");
  }
  let finished: (CraftBadge & { until: number }) | undefined;
  let badges: ReturnType<typeof craftBadge>[] = [];
  function showCraft(
    badge: ReturnType<typeof craftBadge>,
    at: Point,
    offset: number,
    action = "",
  ) {
    const el = tag(
      action || badge.key,
      badge.label,
      at,
      offset,
      badge.kind,
      badge.html,
    );
    if (!action) el.setAttribute("role", "group");
    el.querySelector("progress")!.value = badge.progress;
  }
  const fade = travelFade(cancelAim);
  app.ticker.add(() => {
    if (!p || fade.hold(area, p.zone, w.t, fx.reduced.matches)) return;
    harvest.frame(w.t);
    const zone = zoneType(p.zone),
      indoor = zone === "indoor",
      now = performance.now() / 1000;
    const interior = indoor ? roomSite(w, p) : undefined;
    // Empty rooms draw their actual furnishings separately. Only the forge
    // retains its workshop backdrop once built.
    const camping = inTent(p);
    const backdrop = indoor
      ? roomBackground(p.zone.split("/")[1], !!interior?.placed)
      : "vale-" + zone;
    banks.update(p.zone, w.terrain, indoor, artwork.get("pebble").source.resource);
    roads.update(w,p.zone,indoor);
    inspectTerrain.update(w,p,indoor);
    grid.visible = indoor && !camping && placing.endsWith(":0");
    tentGrid.visible = camping && placing.endsWith(":0");
    if (interior && tentGrid.visible) {
      const move = Number(placing.split(":")[2]);
      tentGrid.clear();
      for (let x = -168; x <= 168; x += tent.grid)
        for (let y = 48; y <= 144; y += tent.grid) {
          if (!tentFits(interior, { x, y }, move)) continue;
          tentGrid
            .rect(x - 12, y - 12, 24, 24)
            .fill({ color: 0xffdd88, alpha: 0.12 })
            .stroke({ color: 0xffefac, width: 1, alpha: 0.47 });
        }
    }
    // A sharper painting can arrive after entry. Preserve camera, movement
    // and the travel fade when only the texture changes.
    const painting = artwork.get(backdrop);
    if (bg.texture !== painting) {
      bg.texture = painting;
      // Room art can change resolution independently of world coordinates.
      app.renderer.background.color = camping ? 0x21100d : 0x9fc856;
      if (camping) bg.setSize(tent.width, tent.height);
      else if (indoor) bg.setSize(1246, 828);
      else bg.scale.set(1);
    }
    if (area !== p.zone) {
      cancelAim();
      area = p.zone;
      camX = p.x;
      camY = p.y;
      stride.reset();
      poses.clear();
      sprites.forEach((s) => (s.visible = false));
    }
    fx.frame(w.players, p.zone);
    const weather=season(w),winter=!indoor&&weather==="Winter";
    snow.visible=winter;
    bg.tint=indoor?0xffffff:winter?0x9fb7dc:weather==="Autumn"?0xffdcad:weather==="Summer"?0xfff6dd:0xffffff;
    flakes.clear();
    if(winter){
      if(!textures["bare-tree0"]){
        for(let n=0;n<4;n++)textures["bare-tree"+n]=Texture.from(winterTree(n));
        snow.texture=Texture.from(snowCover());
      }
      snow.setSize(bg.width,bg.height);
      if(!reduceMotion.matches){
        const time=w.t/20;
        const n=Math.ceil(innerWidth*innerHeight/9600);
        for(let i=0;i<n;i++){
          const cycle=innerHeight+20;
          const y=((i*113.19+time*(23+i%5*5))%cycle)-10;
          const x=((i*211.11+time*8+Math.sin(i+time*.74)*9)%(innerWidth+24))-12;
          flakes.circle(x,y,.8+(i%4)*.34);
        }
        flakes.fill({color:0xffffff,alpha:.76});
      }
    }
    const sun=timeAt(w.t);
    const scale = Math.max(
      (innerWidth+2) / bg.texture.width,
      (innerHeight+2) / bg.texture.height,
      Math.min(
        1.45,
        Math.max(0.82, Math.min(innerWidth / 1240, innerHeight / 730)),
      ) * zoom,
    );
    const blend = 1 - Math.exp(-app.ticker.deltaMS / 63);
    const pan = cameraStep(blend);
    camX += (p.x - camX) * pan;
    camY += (p.y - camY) * pan;
    const tentScale = Math.min(
      innerWidth / 448,
      innerHeight / tent.height,
      2.5,
    );
    const sx = camping
      ? tentScale
      : indoor
        ? Math.max(innerWidth / 1246, innerHeight / 1100)
        : scale;
    const sy = camping ? tentScale : indoor ? innerHeight / 828 : scale;
    root.scale.set(sx, sy);
    root.x =
      innerWidth / 2 -
      (indoor
        ? Math.max(
            -623 * sx + innerWidth / 2,
            Math.min(623 * sx - innerWidth / 2, camX * sx),
          )
        : Math.min(1, Math.max(0, 1 - innerWidth / (scale * 1730))) *
          camX *
          scale);

    // Follow the western approach far enough to keep arrivals clear of the quest HUD.
    if (zone === "Outskirts" && camX < 0)
      root.x =
        innerWidth / 2 + Math.min(-camX * sx, 1170 * sx - innerWidth / 2);
    root.y = indoor
      ? innerHeight / 2
      : innerHeight * 0.51 -
        Math.min(1, Math.max(0, 1 - innerHeight / (scale * 990))) *
          camY *
          scale;
    if (zone === "Outskirts" && innerWidth < innerHeight && camY < 0) {
      // On phones the tracker fills the top left of the western trail.
      root.y = Math.min(
        sy * 760,
        innerHeight * 0.51 - camY * sy + Math.min(30, -camY * sy),
      );
    }
    if (camping) {
      root.x = innerWidth / 2;
      // Leave the bedside buttons below the mobile quest tracker.
      root.y += Math.min(
        52,
        Math.max(0, (innerHeight - tent.height * sy) / 2 - 110),
      );
    }
    if (!indoor) {
      // Follow beyond the original town, keeping the outer bank inside the textured map.
      const follow = (
        origin: number,
        pos: number,
        dimension: number,
        half: number,
        unit: number,
      ) => {
        // Follow the last stretch of road more closely. Blend in gradually
        // so the central clearing retains its original framing.
        const outer = Math.min(1, Math.max(0, (Math.abs(pos) / half - 0.43) / 0.25));
        const centered = dimension / 2 - pos * unit;
        const desired = origin + (centered - origin) * outer * outer * (3 - 2 * outer);
        const edge = Math.min(dimension * 0.32, 164);
        const aligned = Math.min(
          dimension - edge - pos * unit,
          Math.max(edge - pos * unit, desired),
        );
        return Math.max(
          dimension - half * unit,
          Math.min(half * unit, aligned),
        );
      };
      root.x = follow(root.x, camX, innerWidth, 1169, sx);
      root.y = follow(root.y, camY, innerHeight, 759, sy);
      // Keep the nodule, shoreline and water in view above the touch bar.
      if (camY > 0)
        root.y = Math.max(innerHeight - 759 * sy,
          Math.min(root.y, innerHeight * .67 - camY * sy));
      // Leave space above the guardian's head for the warning and below it for the player.
      const guardian = w.mobs.find(
        (m) =>
          m.zone === p.zone &&
          m.den !== undefined &&
          dens[m.den].rank === "guardian" &&
          dist(m, p) < 480,
      );
      if (guardian) {
        const weight = Math.min(1, (480 - dist(guardian, p)) / 185);
        const focus = (
          original: number,
          mid: number,
          span: number,
          extent: number,
          unit: number,
        ) => {
          const goal = Math.max(
            span - extent * unit,
            Math.min(extent * unit, span / 2 - mid * unit),
          );
          return original + (goal - original) * weight;
        };
        root.x = focus(root.x, (camX + guardian.x) / 2, innerWidth, 1169, sx);
        root.y = focus(
          root.y,
          (camY + guardian.y) / 2 - 58,
          innerHeight,
          759,
          sy,
        );
      }
    }
    if(!indoor){
      // Clamp last, after all trail, portrait and guardian camera adjustments.
      const halfW=bg.texture.width*sx/2-1,halfH=bg.texture.height*sy/2-1;
      root.x=Math.max(innerWidth-halfW,Math.min(halfW,root.x));
      root.y=Math.max(innerHeight-halfH,Math.min(halfH,root.y));
    }
    for (const hit of numbers) {
      if (hit.zone !== p.zone || performance.now() - hit.start >= 920) {
        hit.el.remove();
        numbers.delete(hit);
      } else positionTag(hit.el, hit.at, 100);
    }
    const live = new Set<string>();
    hits.length = 0;
    padExtras.length = 0;
    pickDepth.clear();
    warnings.clear();
    // Temporarily hiding a focused sign each frame drops keyboard focus.
    liveSigns.clear();
    tagMap.forEach((t) => {
      if (!t.classList.contains("trail-sign")) t.hidden = true;
    });
    if (finished && now >= finished.until) {
      finished = undefined;
      badges = badges.filter((job) => !job.handheld || job.progress < 1);
    }
    const handCraft = badges.find((job) => job.handheld);
    // Measure exactly the same displacement as draw(), including interpolation
    // between simulation snapshots. A stopped foot shouldn't finish a timed loop.
    function gait(key:string,skin:string,at:Point,h:number,left:boolean){
      const last=sprites.get(key);
      const pos=last?.visible&&dist(last,at)<190
        ?{x:last.x+(at.x-last.x)*blend,y:last.y+(at.y-last.y)*blend}:at;
      return stride.sample(key,skin,pos,w.t,h,left);
    }
    function draw(
      id: string,
      k: string,
      a: Point,
      h: number,
      click = "",
      smooth = false,
      shadow = true,
    ) {
      let s = sprites.get(id);
      if (!s) {
        s = new Sprite();
        s.label = id;
        s.anchor.set(0.5, 1);
        things.addChild(s);
        sprites.set(id, s);
      }
      const lerp = smooth && s.visible && dist(s, a) < 190 ? blend : 1;
      s.x += (a.x - s.x) * lerp;
      s.y += (a.y - s.y) * lerp;
      s.zIndex = s.y;
      s.texture = artwork.get(k);
      s.visible = true;
      live.add(id);
      s.scale.set(
        (h / s.texture.height) * (indoor ? sy / sx : 1),
        h / s.texture.height,
      );
      // The hide lies on the ground plane, including in the placement preview.
      const bedding = k === "tent-0";
      if (bedding) s.width = 78;
      if (bedding || id === "ghost" || id.startsWith("decor"))
        s.anchor.y = bedding ? 0.78 : 1;
      s.alpha = 1;
      s.tint = indoor ? 0xffead8 : 0xfff9ea;
      if (click)
        hits.push({
          a,
          k: click,
          h,
          width: s.width,
          sprite: s,
          mask:
            click === "tree" || click === "waystation" ||
            click.startsWith("public-") || click==="traveler" ||
            click.startsWith("work-") ||
            click.startsWith("patch-") ||
            click.startsWith("flower-") ||
            click.startsWith("wild-") ||
            click.startsWith("animal") ||
            click.startsWith("boar-") ||
            click.startsWith("enemy-") ||
            click.startsWith("placed-") ||
            click.startsWith("cache-")
              ? k
              : undefined,
        });
      if (shadow) {
        const structure = [
          "tower",
          "gate",
          "house",
          "hall",
          "forge",
          "market",
          "storehouse",
          "farm",
          "wall",
        ].includes(k);
        const flora = [
          "tree",
          "bush",
          "rock",
          "ore",
          "herb",
          "mushroom",
          "reed",
          "fern",
          "stump",
        ].includes(k);
        const base = structure ? 0.095 : flora ? 0.055 : 0.014;
        s.zIndex = k === "tree" ? treeDepth(s.y) : s.y - h * base;

        const sh = draw(
          "s" + id,
          "shadow",
          { x: s.x, y: s.y + h * (structure ? 0.1 : flora ? 0.065 : 0.07) },
          h * (structure ? 0.4 : flora ? 0.24 : 0.18),
          "",
          false,
          false,
        ) as Sprite;
        if(!indoor){
        const incline=sun.night?0:Math.cos((w.t%36000)/24000*Math.PI);
        sh.x+=incline*h*.24;sh.rotation=incline*.17;sh.alpha=sun.night?.32:1;
        }
        sh.width = structure
          ? s.width * 1.26
          : flora
            ? s.width * 1.12
            : Math.min(h * 0.78, s.width * 1.05);
        if(!indoor&&!sun.night)sh.width*=1+.65*Math.abs(Math.cos((w.t%36000)/24000*Math.PI));
        if (bedding) {
          s.zIndex = -1000;
          sh.width = s.width * 1.15;
          sh.height = h;
          sh.y = s.y + h * 0.32;
        }
        sh.zIndex = -2000;
        sh.alpha = structure ? 0.95 : 0.73;
      }
      return s;
    }
    function punchPose(r:Resident, pose:ReturnType<typeof residentPose>) {
      if (r.status!=="Fighting unarmed" || !r.hp) return;
      pose.frame.view="side";
      pose.left=r.dx<0;
      pose.frame.action="punch";
      pose.frame.phase=fx.reduced.matches?0:Math.min(7,Math.max(0,w.t-(r.lastStrike??-100)));
    }
    function residentSprite(
      id: string,
      sprite: string,
      at: Point,
      h: number,
      click: string,
      pose: ReturnType<typeof residentPose>,
      pack = 0,
      resident?: Resident,
      town?: Player,
    ) {
      const { look, gear } = residentAppearance(sprite, town, resident, pack);
      textures[id] = residentCostume(
        resident ? "resident/" + town?.id + "/" + resident.id : "visitor/" + sprite + "/" + pack,
        look,
        gear,
        pose.frame,
      );
      const sleeping = pose.frame.action === "sleep";
      const s = draw(id, id, at, h, "", !sleeping, !sleeping);
      if (click) hits.push({ a: at, k: click, h, width: h * 0.55, sprite: s });
      if (pose.left) s.scale.x *= -1;
      return s;
    }
    const owner = w.players.find((a) => a.name === p.zone);
    fields.update(w,owner,placing==="fields"?fieldTool.preview(w,p):undefined);
    if(!placing&&!mode&&owner===p&&!p.dead){
      const gate=nearbyGate(p,interactionReach);
      if(gate)tag("actfieldgate-"+gate.id,gate.open?"Close field gate":"Open field gate",gate.at,34,"resident duty-icon",art(gate.open?"trail-open":"trail-closed"));
    }
    const located =
      home && performance.now() < home.until ? findHome(home.uid) : undefined;
    if (home && !located) {
      home = undefined;
      locator.remove();
    }
    workshops.begin();
    const occupiedLabels: Point[] = [];
    function huntLabel(name:string,at:Point,moving:boolean) {
      if (canShoot(p) && (dist(p,at)>interactionReach || p.weaponMode==="ranged")) {
        const chance = accuracy(p, {x:at.x,y:at.y}, moving);
        return name + (chance ? " · " + chance + "% hit" : " · Out of range");
      }
      return "Hunt · " + name;
    }
    function labelOffset(
      at: Point,
      offset: number,
      width = 165,
      clearance = 28,
    ) {
      while (
        occupiedLabels.some(
          (other) =>
            Math.abs(other.x - at.x) * sx < width &&
            Math.abs(other.y - at.y + offset) * sy < clearance,
        )
      )
        offset += (clearance + 1) / sy;
      occupiedLabels.push({ x: at.x, y: at.y - offset });
      return offset;
    }
    // Reserve stationary harvest targets before animated labels. A passing
    // resident or enemy must not push the knife to a new row on each frame.
    const harvestOffsets = new Map<number,number>();
    for (const drop of w.drops) {
      if (drop.zone !== p.zone || !isCarcass(drop)) continue;
      const texture = artwork.get(carcassArt(drop.species));
      const height = gameBodies[drop.species][1] * texture.height / texture.width;
      harvestOffsets.set(drop.id,labelOffset(drop,height+4,29/sx,29/sy));
    }
    // Keep issuing the original world interaction even at a screen edge.
    const guides: Point[] = [];
    function expeditionMarker(
      key: string,
      target: Point,
      at: Point,
      offset: number,
      text: string,
      picture?: string,
    ) {
      const exit = key.startsWith("d");
      const pulse = fx.reduced.matches ? 0 : Math.sin(now * 4);
      const ring = draw(
        "exploration-ring-" + key,
        "halo",
        at,
        (exit ? 72 : 44) + 4 * pulse,
        "",
        false,
        false,
      );
      ring.anchor.y = 0.5;
      ring.width = (exit ? 156 : 90) + 9 * pulse;
      ring.zIndex = at.y - 1;
      const el = tag(
        key,
        text,
        target,
        offset,
        picture
          ? "quest-target expedition room-guide " +
              (picture === "basket" ? "weaver" : "")
          : "quest-target expedition",
        icon(ArrowRight) + (picture ? art(picture) : "<b>" + text + "</b>"),
      );
      const x = root.x + at.x * sx,
        y = root.y + at.y * sy;
      const margin = Math.min(
        innerWidth / 2,
        key.startsWith("actrevive-")
          ? Math.max(86, el.offsetWidth / 2 + 8)
          : 86,
      );
      const top = Math.min(innerHeight / 3, 92);
      const bottom = Math.max(
        top,
        innerHeight - Math.min(120, innerHeight / 3),
      );
      const left = Math.max(margin, Math.min(innerWidth - margin, x));
      let center = Math.max(top, Math.min(bottom, y - offset * sy - 24));
      for (const selector of [
        "#playtest-bar",
        "#escort-hud",
        "#experience",
        "header .profile",
        "#town-xp",
        "header .screen-actions",
        "#moves",
      ]) {
        const rect = document.querySelector(selector)?.getBoundingClientRect();
        if (
          !rect?.width ||
          left + margin < rect.left ||
          left - margin > rect.right ||
          center + 26 < rect.top ||
          center - 26 > rect.bottom
        )
          continue;
        center =
          selector === "#moves"
            ? Math.max(top, rect.top - 30)
            : Math.min(bottom, rect.bottom + 30);
      }
      // Clear the target without moving a clamped marker back over the HUD.
      if (center > y - offset * sy - 20 && center < y + 44 && y + 44 <= bottom)
        center = y + 44;
      for (const guide of guides) {
        if (Math.abs(guide.x - left) < 160 && Math.abs(guide.y - center) < 48)
          center = guide.y + 50 <= bottom ? guide.y + 50 : guide.y - 50;
      }
      guides.push({ x: left, y: center });
      el.dataset.offscreen = String(
        x < 0 || x > innerWidth || y < 0 || y > innerHeight,
      );
      el.style.transform = `translate3d(${left}px,${center}px,0) translate(-50%,-50%)`;
      el.style.setProperty(
        "--bearing",
        Math.atan2(y - center, x - left) + "rad",
      );
      return el;
    }
    const markers: SiteMarker[] = [];
    owner?.projects.forEach((j) => {
      // Confine the temporary foundation and frame to the planned site.
      const h = j.stage
        ? Math.min(110, buildingHeight(j.kind))
        : Math.min(62, (buildingWidth(j.kind) * 241) / 360);
      if (!j.upgrade) {
        const shape = !j.stage
          ? "foundation"
          : j.kind === "tent"
            ? "tent"
            : j.stage === 2
              ? j.kind
              : "frame";
        const frame = draw("project" + j.uid, shape, j, h, "work-" + j.uid);
        if (j.flip) frame.scale.x *= -1;
        fx.building(frame, j.uid);
        if (shape === j.kind) {
          frame.alpha = 0.65;
          frame.tint = 0xffdb99;
        }
        if (hidesPlayer(frame, shape)) frame.alpha = 0.38;
      }
      if (owner === p && !placing && !mode && !p.dead) {
        const height = j.upgrade ? buildingHeight(j.kind, j.fromLevel ?? 1) : h;
        markers.push({
          project: j,
          at: { x: root.x + j.x * sx, y: root.y + j.y * sy },
          height: height * sy,
          tracked: hint === "work-" + j.uid,
        });
      }
    });
    // Prefer nearby usable storage. Choosing a container only draws a marker,
    // it never initiates a transfer or sends movement input.
    const storageChoices =
      p.campaign && hint === "storage" && !placing && !mode
        ? containers(p).filter((c) => c.uid && containerRoom(c, "arrow") >= 10)
        : [];
    const pickup = hint === "weaver" ? awaitingPickup(p, "basket") : undefined;
    const guided =
      owner === p &&
      !mode &&
      !placing &&
      (hint === "tent" ||
        hint === "storage" ||
        (hint === "weaver" && (!p.craft || p.craft.paused)))
        ? p.buildings
            .filter((b) =>
              hint === "weaver"
                ? b.kind === "weaver" && (!pickup || pickup === b)
                : hint === "tent"
                  ? b.kind === "tent" && homeCapacity(b) < 2
                  : storageChoices.some((c) => c.uid === b.uid),
            )
            .sort((a, b) => dist(a, p) - dist(b, p))[0]
        : undefined;
    const inRoom = storageChoices.find((c) => c.uid === p.roomId);
    function lid(at: Point, viewing: boolean) {
      const key = p.zone + "/" + at.x + "/" + at.y;
      const age = now - (hinges.get(key) ?? -1);
      if (!fx.reduced.matches && age < 0.2)
        return age < 0.065 ? "closed" : "ajar";
      return viewing || age < 0.45 ? "open" : "closed";
    }
    owner?.buildings.forEach((b, i) => {
      if (furnishings[b.kind] && dist(p, b) < 180)
        artwork.warm(roomBackground(b.kind, !!b.placed));
      const height = buildingHeight(b.kind as Kind, b.exteriorLevel ?? b.level);
      const structure = draw(
        "b" + i,
        b.hauled
          ? "trail-" +
              lid(
                b,
                owner === p &&
                  mode === "inventory" &&
                  p.openStorage === b.uid + "--1",
              )
          : worksArt(b),
        b,
        height,
        b.kind,
      );
      // Avoid hiding the builder or patrolling guards behind a foreground roof.
      const obscured = (a: Point) =>
        Math.abs(a.x - b.x) < structure.width * 0.46 &&
        a.y < structure.zIndex &&
        a.y - 35 > b.y - height;
      if (
        !owner.underAttack &&
        (obscured(p) ||
          (!owner.offline && owner.residents.some(
            (r) => (r.job === "guard" || r.job === "archer") && obscured(r),
          )))
      )
        structure.alpha = 0.48;
      if (!owner.offline && isWorks(b.kind)) {
        const st = b.industry,
          order = st?.queue[0];
        if (st?.heat || (b.kind === "kiln" && order?.elapsed && !st?.paused)) {
          const flame = draw(
            "fire-" + i,
            "furnace-fire",
            { x: b.x, y: b.y - height * 0.15 },
            height *
              (fx.reduced.matches ? 0.25 : 0.25 + 0.018 * Math.sin(now * 12)),
            "",
            false,
            false,
          );
          flame.zIndex = structure.zIndex + 1;
          flame.alpha = structure.alpha * 0.88;
          if (!fx.reduced.matches)
            workshops.paint(
              i,
              b,
              structure,
              { state: "working", item: "smith", label: "Hot" },
              now,
            );
        }
        if (
          owner === p &&
          !placing &&
          !mode &&
          (order || b.finished?.some(Boolean) || hint === b.kind)
        ) {
          const name = worksName(b) + " · " + industryStatus(p, b);
          const amount = order
            ? Math.floor(
                (100 * order.elapsed) / industryRecipes[order.key].ticks,
              ) + "%"
            : "";
          tag(
            "dworks" + i,
            name + " " + amount,
            b,
            height + 8,
            hint === b.kind ? "station quest-target" : "station",
            art(
              order
                ? (industryRecipes[order.key].art ??
                    (b.kind === "furnace" ? order.key : "tongs"))
                : b.finished?.some(Boolean)
                  ? "status-delivered"
                  : worksArt(b),
            ) + amount,
          );
        }
      }
      if (b === located) {
        const pulse = fx.reduced.matches ? 0 : Math.sin(now * 5);
        const ring = draw(
          "home-ring",
          "halo",
          b,
          96 + 5 * pulse,
          "",
          false,
          false,
        );
        ring.anchor.y = 0.58;
        ring.width = structure.width * (1.65 + pulse * 0.08);
        ring.alpha = 0.9 + 0.1 * pulse;
        ring.zIndex = structure.zIndex - 1;
        guideHome(b, height);
      }
      if (b.kind === "storehouse") {
        // Reuse the painted cottage, with stacked crates beside the door.
        for (const [index, offset] of [48, 75].entries()) {
          const box = draw(
            "store-crate" + i + "-" + index,
            "crate",
            { x: b.x + (b.flip ? -offset : offset), y: b.y + 5 + index },
            37 - index * 7,
          );
          hits.push({
            a: b,
            k: b.kind,
            sprite: box,
            width: box.width,
            h: box.height,
            mask: "crate",
          });
        }
      }
      const craft = owner === p && badges.find((job) => job.site === b);
      const lift = craft ? 54 / sy : 0;
      if (craft) {
        showCraft(
          craft,
          b,
          height + 8,
          craft.progress === 1 ? "dcollect" + i : "",
        );
        occupiedLabels.push({ x: b.x, y: b.y - height - 8 });
      }
      if (b === guided) {
        const label =
          hint === "weaver"
            ? "Open weaving station"
            : hint === "tent"
              ? "Enter tent"
              : b.kind === "crate"
                ? "Open crate"
                : "Visit storage";
        expeditionMarker(
          "act" + b.kind,
          b,
          b,
          height + 8 + lift,
          label,
          hint === "weaver"
            ? "basket"
            : hint === "tent"
              ? "tent"
              : "kit-arrows",
        );
        occupiedLabels.push({ x: b.x, y: b.y - height - 8 - lift });
      }
      if (b.flip) structure.scale.x *= -1;
      if (b.uid !== undefined) fx.building(structure, b.uid);
      const status = statuses.get(b);
      if (b.crossbar || (status && !fx.reduced.matches))
        workshops.paint(i, b, structure, fx.reduced.matches ? undefined : status, now);
      if (owner === p && !placing && mode !== "build") {
        if (status) {
          // A running station is independent of the active quest. Automatic
          // deliveries are informational and must never spend more resources.
          const clickable =
            b.kind === "rack" ||
            (b.kind !== "bench" && status.state === "ready");
          indicator(
            (clickable ? "dproduction" : "production") + i,
            status,
            b,
            height + 8 + lift,
          );
          occupiedLabels.push({ x: b.x, y: b.y - height - 8 - lift });
        }
        if (
          b.kind === "weaver" &&
          !p.craft &&
          !guided &&
          !craft &&
          hit(mouse)?.k === "weaver"
        )
          tag(
            "dweaver" + i,
            "Open weaving station",
            b,
            height + 6,
            "station weaver",
            art("basket"),
          );
        if (
          hint === b.kind &&
          (!status || b.kind !== "rack") &&
          !(craft && craft.progress === 1)
        ) {
          const offset = height + 4 + lift + (status ? 46 / sy : 0);
          if (hint === "forge")
            tag(
              "dforge" + i,
              "Visit the forge",
              b,
              offset,
              "station",
              art("forge-0"),
            );
          if (hint === "bench" && arrowSite) {
            if (b === arrowSite)
              tag("dservice" + i, "Visit the Trestle Bench", b, offset, "station quest-target", art("kit-arrows"));
          } else if (hint === "bench" && plankBench) {
            if (b === plankBench && !craft)
              tag(
                "dsite" + i,
                b.bronzeSaw ? "Saw · 4 wood" : "Split with an axe · 4 wood",
                b,
                offset,
                "station quest-target",
                symbolFor("wood") + "<b>4</b>" + icon(ArrowRight) +
                  symbolFor("plank") + "<b>" + plankYield(b) + "</b>",
              );
          } else if (hint === "bench" || hint === "jeweler") {
            const installing = activeReward === "bronzeSaw";
            if (!installing || !b.bronzeSaw)
              tag(
                "dservice" + i,
                hint === "jeweler" ? "Visit the jeweler" : installing ? "Install bronze saw" : "Visit the workbench",
                b,
                offset,
                "station quest-target",
                art(hint === "jeweler" ? "jeweler"
                  : installing ? "bronze-bench"
                  : activeReward === "enhance" ? "fitting"
                  : activeReward === "practice" || activeReward === "salvage" ? "spearhead"
                  : "binding"),
              );
          } else if (hint === "rack")
            tag(
              "dsite" + i,
              "Open rack",
              b,
              offset,
              guidingRecipe ? "station quest-target" : "station",
              symbolFor(guidingRecipe ? "rawSinew" : "hide") + icon(ArrowRight) +
                symbolFor(guidingRecipe ? "driedSinew" : "leather"),
            );
        }
      }
      if (mode === "build")
        tag(
          "b" + i,
          b.kind + " · " + b.level,
          b,
          height,
          "level",
          icon(ChevronsUp) + "<b>" + b.level + "</b>",
        );
    });
    if (owner) {
      const guide = owner === p && !mode ? assignmentGuide(p, hint) : undefined;
      const jobTarget = guide && owner.residents.find((r) => r.id === guide.id);
      const assignment =
        hint === "assign-guard"
          ? "Assign guard"
          : hint === "assign-fletcher"
            ? "Assign fletcher"
            : hint === "assign-basket" && guide?.job === "basket"
              ? "Give basket"
              : "Assign job";
      // Keep the clearing usable as the roster grows. All residents still
      // have clickable sprites, but distant nameplates stay in the Town list.

      for (const r of owner.offline ? [] : workCrew(owner)) {
        if (r.escort) continue;
        const key = (r.fallen?"revive-":"resident-") + r.id;
        const pose = residentPose(r, w.t);
        const serving = deployed(owner, r, ["Defending","Intercepting","Fighting unarmed","Backup spear"].includes(r.status));
        const weapon = serving && !defenseWeapon(r).unarmed ? weaponType(r, backupInUse(r)) : undefined;
        const broken=serving && r.hp ? brokenEquipment(r):undefined;
        const needsAid=owner===p && r.wounded;
        punchPose(r,pose);
        const implement =
          [
            "Farming",
            "Foraging",
            "Fletching",
            "Finding food",
            "To farm",
            "To workbench",
          ].includes(r.status) ||
          (r.status === "Hauling" && r.job === "food")
            ? toolType(r)
            : undefined;
        if (weapon || implement) {
          pose.frame.view = "side";
          pose.left = r.dx < 0;
          pose.frame.action = weapon === "club" || weapon === "flail" || weapon === "spear" ? weapon : "carry-" + (weapon || implement);
          const elapsed = w.t - (r.lastStrike ?? -100);
          pose.frame.phase =
            fx.reduced.matches || r.moving
              ? 0
              : weapon
                ? Math.max(0, 7 - elapsed)
                : Math.floor((w.t % 16) / 2);
        }
        const home=r.status==="Resting" && r.home ? owner.buildings.find(b=>structureUid(b)===r.home):undefined;
        if(home){
          const sleeping=owner.residents.filter(a=>a.home===r.home&&a.status==="Resting");
          if(sleeping[0]===r&&!placing)tag((owner===p?"act":"")+key,sleeping.map(a=>a.name).join(", ")+" · Sleeping",home,buildingHeight(home.kind as Kind,home.level)+9,"resident duty-icon",statusArt("Resting",r.job));
          continue;
        }
        const s = residentSprite(
          "v" + r.id,
          r.sprite,
          r,
          70,
          p === owner ? key : "social:"+residentId(owner,r),
          pose,
          r.cargo || (r.job==="craft" && r.status!=="Crafting" && owner.buildings.some(b=>{const load=b.industry?.queue[0]?.load;return load?.worker===r.id && Object.keys(load.items).length;})) ? 1 : 0,
          r,
          owner,
        );
        const fall=r.fallen?(owner===p?collapsePose(r.id):1):0;
        s.rotation=fall*1.3;
        s.anchor.y=1-.36*fall;
        if(r.fallen){
          s.tint=0xdf9680;
          if(owner===p&&!placing&&!mode){
            const marker=expeditionMarker("act"+key,r,r,labelOffset(s,55,150,35),"Revive "+r.name+" · 1 food");
            marker.classList.add("escort-revive");
          }
          continue;
        }
        if (owner.underAttack && serving) s.zIndex += 180;
        if (r.wounded) s.tint = 0xf49381;
        const idle = r.status === "Idle";
        const blockedDelivery = owner===p && r.deliveryBlocked && !!r.cargo;
        if (!placing && (broken || needsAid || blockedDelivery || r===jobTarget)) {
          const offset=labelOffset(s,74,42,39);
          const status=owner===p?visibleStatus(p,r):r.status;
          const accessible=r.name+" · "+(r===jobTarget?assignment+" · ":"")+status+(r.wounded||serving?" · "+r.hp+" HP":"")+(r.job==="archer"?" · "+r.quiver+"/30 arrows":"");
          const title=accessible+(needsAid?" · Give 1 food":broken?" · Broken "+kitName(broken):"");
          const label=tag(needsAid?"actaid-"+r.id:(p===owner?"act":"")+key,title,s,offset,
            "resident duty-icon"+(needsAid?" wounded-aid":broken?" broken-kit":r===jobTarget?" quest-target":idle?" free":""),
            needsAid?art("status-heal"):broken?brokenKitIcon(broken):statusArt(status,r.job));
          label.dataset.resident=String(r.id);
          label.dataset.tip=title;
        }
      }
      if (!owner.offline && owner.arrival > w.t && owner.arrival - w.t <= 80 && gateOpen(owner)) {
        const coming = nextSettler(owner);
        const pose = visitorPose(gate, owner, w.t, true);
        if (!owner.tutorial.legacy && coming.name === "Reed") {
          pose.frame.action = "carry-woodenSpear";
          pose.frame.view = "side";
        }
        const s = residentSprite(
          "arrival",
          coming.sprite,
          pose.at,
          69,
          "",
          pose,
        );

      }
      owner.rubble?.forEach((b,i)=>{
        const own=owner===p;
        const h=Math.min(80,buildingHeight(b.kind as Kind,b.level)*.58);
        const base=draw("ruin-"+i,"foundation",b,h,own?"ruin-"+i:"");
        base.tint=0xb79c85;
        const logs=draw("ruin-beams-"+i,"logs",{x:b.x-12,y:b.y-8},h*.62,"",false,false);
        logs.tint=0xa2826a;
        const rock=draw("ruin-stone-"+i,"small-rock",{x:b.x+18,y:b.y-1},h*.59,"",false,false);
        logs.zIndex=rock.zIndex=b.y+1;
        if(!placing && own)tag("actruin-"+i,plans[b.kind as Kind][0]+" rubble · Rebuild or clear",b,h+5,"resident duty-icon ruin",art("avatar-hammer"));
      });
      owner.buildings.forEach((b, i) => {
        if (b.raidDamage) {
          const hp = buildingMaxHP(b);
          tag(
            (owner===p?"actdamage-":"siteHP") + i,
            hp - b.raidDamage + "/" + hp + " HP",
            b,
            6,
            "enemy structure-health",
            icon(Shield) + "<b>" + (hp - b.raidDamage) + "/" + hp + "</b>",
          );
        }
      });
      if (owner.wall) {
        for (let i = -2; i <= 2; i++)
          if (i) {
            const a = { x: 454 + i * 66, y: 160 - i * 33 };
            const part = draw(
              "wall" + i,
              "wall",
              a,
              owner.wallHP ? 85 + owner.wall * 13 : 28,
            );
            part.scale.x *= -1;
            if (!owner.wallHP) part.tint = 0x99796a;
          }
        tag(
          "wall",
          "Wall " + owner.wall + " · " + owner.wallHP + " HP",
          { x: 384, y: 225 },
          5,
          "defense",
          art("wall") +
            icon(ChevronsUp) +
            "<b>" +
            owner.wall +
            "</b>" +
            icon(Shield) +
            "<b>" +
            owner.wallHP +
            "</b>",
        );
      }
    }
    // A recruit occupies a single map on the journey. Visitors see
    // travelling townspeople when they reach the host's settlement.
    for (const town of w.players) {
      if (town.offline) continue;
      for (const r of workCrew(town)) {
        if(p.zone.includes("/") && (r.body?.roomId??0)!==p.roomId)continue;
        if (r.escort?.zone !== p.zone || (r.leavingFor===undefined && !r.assignment && !r.companion && town !== p && town !== owner)) continue;
        const self = town === p;
        const key = (r.hp ? "resident-" : "revive-") + r.id;
        const pose = residentPose(r, w.t);
        if(r.hp && r.companion) {
          const choice = fieldWeapon(r);
          punchPose(r,pose);
          const weapon = choice && !choice.unarmed && weaponType(r, choice.backup);
          if(weapon && r.fieldJobs?.includes("defend") && !pose.frame.action) {
            pose.frame.view="side";
            pose.frame.action=weapon==="club"||weapon==="flail"||weapon==="spear"?weapon:"carry-"+weapon;
            pose.left=r.dx<0;
            pose.frame.phase=fx.reduced.matches || r.moving ? 0 : Math.max(0,7-(w.t-(r.lastStrike??-100)));
          }
        } else if (r.hp && (r.name === "Reed" || r.name === "Moss")) {
          pose.frame.view = "side";
          pose.left = r.dx < 0;
          const weapon = weaponType(r, backupInUse(r));
          if (weapon) pose.frame.action = weapon === "club" || weapon === "flail" || weapon === "spear" ? weapon : "carry-" + weapon;
        }
        const s = residentSprite(
          "traveller-" + town.id + "-" + r.id,
          r.sprite,
          r,
          70,
          self ? key : "social:"+residentId(town,r),
          pose,
          0,
          r,
          town,
        );
        const fall=r.hp?0:self?collapsePose(r.id):1;
        s.rotation=fall*1.3;
        s.anchor.y=1-.36*fall;
        if (!r.hp) s.tint = 0xdf9680;
        if (placing || mode) continue;
        const broken = r.hp && r.companion ? brokenEquipment(r) : undefined;
        const offset = broken
          ? labelOffset(r, 71, 36, 39)
          : labelOffset(s, r.hp ? 76 : 55, 150, 35);
        if (self && !r.hp) {
          const marker = expeditionMarker(
            "act" + key,
            r,
            r,
            offset,
            "Revive " + r.name + " · 1 food",
          );
          marker.classList.add("escort-revive");
        } else {
          if (broken) {
            tag((self ? "act" : "traveller-"+town.id+"-") + key,
              r.name + " · Broken " + kitName(broken) + " · " + r.status,
              r, offset, "resident duty-icon broken-kit", brokenKitIcon(broken));
            continue;
          }
          if (r.hp && assignmentGuide(p,hint)?.id!==r.id) continue;
          const guided = !r.companion && self && assignmentGuide(p, hint)?.id === r.id;
          tag(
            (self ? "act" : "traveller-"+town.id+"-") + key,
            r.name + " · " + (r.companion||r.assignment ? r.status + " · " : "") + (guided ? "Assign job" : r.hp + " HP"),
            r,
            offset,
            guided ? "resident duty-icon quest-target" : "resident duty-icon",statusArt(r.companion||r.assignment?r.status:"Walking home",r.job),
          );
        }
      }
    }
    for (const spot of interactions(w, p)) {
      const room = p.zone.split("/")[1];
      const npc =
        spot.key === "talk"
          ? hosts[room]
          : spot.key === "settler"
            ? visitor(p, w.t)
            : spot.key === "moss"
              ? { name: "Moss", sprite: mossSprite }
              : contacts.find((a) => spot.key === "meet" + a.kind);
      const h = indoor ? 116 : 69;
      let at: Point = spot;
      if (npc) {
        const pose = visitorPose(spot, p, w.t, spot.key === "settler");
        if (spot.key === "moss") {
          const tent = draw(
            "moss-camp",
            "tent",
            { x: spot.x - 38, y: spot.y - 14 },
            70,
          );
          hits.push({
            a: spot,
            k: spot.key,
            sprite: tent,
            width: tent.width,
            h: tent.height,
            mask: "tent",
          });
          pose.frame.action = "carry-bow";
          pose.frame.view = "side";
        } else if (!p.tutorial.legacy && npc.name === "Reed") {
          pose.frame.action = "carry-woodenSpear";
          pose.frame.view = "side";
        }
        const hostTown = spot.key === "talk" ? w.players.find(t => t.name === p.zone.split("/")[0]) : undefined;
        const agent = residentSprite(
          "agent" + spot.key,
          npc.sprite,
          pose.at,
          h,
          spot.key,
          pose,
          0,
          hostTown?.residents.find(r => r.specialty === room),
          hostTown,
        );
        if("hp" in spot && spot.hp===0){
          agent.rotation=1.25;agent.anchor.y=.62;agent.tint=0xe9b598;
          if(!placing)tag("act"+spot.key,"Needs help",spot,46,"resident duty-icon wounded-aid",art("status-heal"));
          continue;
        }
        if (spot.key === "moss") agent.zIndex += 100;
        at = agent;
      } else if (interior?.placed) {
        const f = interior.placed[Number(spot.key.slice(7))];
        if (!f) continue;
        const id = interior.kind + "-" + f.index;
        const sprite = draw(
          "decor" + spot.key,
          id,
          f,
          furnitureHeight(id),
          spot.key,
        );
        if (f.flip) sprite.scale.x *= -1;
        if (placing) continue;
      } else hits.push({ a: spot, k: spot.key, h: 212, width: 295 });
      const slot = spot.key.startsWith("placed-")
        ? Number(spot.key.slice(7))
        : spot.key.startsWith("item")
          ? Number(spot.key.slice(4))
          : -1;
      const activity =
        slot >= 0 && interior && p.zone.startsWith(p.name + "/")
          ? stationActivity(p, interior, slot, w.t)
          : undefined;
      if (activity) {
        indicator("act" + spot.key, activity, at, interior?.placed ? 146 : 110);
        continue;
      }
      const offset =
        npc && !indoor
          ? labelOffset(at, h + 8, 130)
          : npc
            ? h + 8
            : interior?.kind === "tent"
              ? spot.label === "Pouch"
                ? 82
                : 64
              : interior?.placed
                ? 146
                : 110;
      if (interior && room === "forge" && spot.label === "Stone anvil") {
        const craft = badges.find((job) => job.site === interior);
        if (craft)
          showCraft(
            craft,
            at,
            offset + 44 / sy,
            craft.progress === 1 ? "actcollect:" + spot.key : "",
          );
      }
      if (
        exploring &&
        (hint === "meetfarm" || hint === "meetreed") &&
        spot.key === hint
      ) {
        expeditionMarker(
          "act" + spot.key,
          spot,
          at,
          offset,
          "Talk",
        );
        continue;
      }
      if(npc){
        // Keyboard access without a permanent nameplate or a second hitbox.
        const name=spot.key==="talk"?npc.name:spot.label.split(" · ")[0];
        const label=tag("act"+spot.key,name,at,0,"person-target","<b>"+name+"</b>");
        label.style.pointerEvents="none";
        label.style.height=h*sy+"px";
        continue;
      }
      tag(
        "act" + spot.key,
        spot.label,
        at,
        offset,
        slot >= 0
          ? inRoom?.id === p.roomId + "-" + slot
            ? "station quest-target"
            : "station"
          : "door" +
              (hint === spot.key ? " quest-target" : "") +
              (npc && !indoor ? " contact-label" : ""),
        slot >= 0
          ? art(roomArt(room + "-" + (interior?.placed?.[slot]?.index ?? slot)))
          : undefined,
      );
    }
    if (
      interior &&
      !placing &&
      (interior.kind === "tent" || interior.kind === "house")
    ) {
      const host = w.players.find((a) => a.name === p.zone.split("/")[0])!;
      for (const spot of host.offline ? [] : restingPlaces(host, interior)) {
        const { resident: r, height } = spot;
        if(r.controlled || r.fallen)continue;
        const key = "resident-" + r.id;
        const sleeper = residentSprite(
          "sleeper-" + r.id,
          r.sprite,
          spot,
          height,
          host === p ? key : "",
          {
            frame: { view: "front", step: 0, action: "sleep", phase: 0 },
            left: false,
          },
          0,
          r,
          host,
        );
        // Cottage bed frames extend in front of the pillow.
        sleeper.zIndex = spot.bedY + 1;
        sleeper.rotation = camping ? 0.16 : 0;
        const badge = tag(
          (host === p ? "act" : "") + key,
          r.name + " · Resting",
          { x: spot.x + height * 0.37, y: spot.y },
          height * 0.72,
          "resident duty-icon",
          statusArt("Resting", r.job),
        );
        badge.dataset.resident = String(r.id);
      }
    }
    const enemies = enemiesFor(w, p);
    showRescueHud(p,w.t,a=>({x:root.x+a.x*sx,y:root.y+a.y*sy}));
    const showMoss = mossVisible(p);
    if (showMoss) {
      const { phase, shotAt, arrived, wave } = p.rescue;
      const waiting = phase === "waiting";
      const elapsed = shotAt < 0 ? Infinity : w.t - shotAt;
      const target = p.rescue.enemies.find((m) => m.hp > 1) ?? p;
      const sprite = residentSprite(
        "moss-outskirts",
        mossSprite,
        mossSpot,
        73,
        waiting ? "rescue" : "",
        {
          frame: {
            view: "side",
            step: 0,
            action: elapsed < 8 ? "bow" : "carry-bow",
            phase:
              elapsed < 8 && !fx.reduced.matches ? Math.max(0, elapsed) : 0,
          },
          left: target.x < mossSpot.x,
        },
      );
      if(!placing&&waiting&&hint==="rescue")expeditionMarker("actrescue",mossSpot,sprite,labelOffset(sprite,81,120),"Help");
    }
    const caches = treasures(p, w);
    const landscape: [string, number, number, number][] =
      zone === "Ridge"
        ? [
            ["ridge-mine", 20, -212, 195],
            ["ore", 162, -245, 70],
            ["rock", -107, -217, 62],
          ]
        : [];
    const heights:Record<PublicKind,number>={guard:145,camp:91,stall:108,lamp:91,bridge:46,workshop:70,storage:55};
    for(const site of w.publicWorks.sites){
      if(site.zone!==p.zone)continue;
      const key="public-"+site.id, h=heights[site.kind], asset=publicAsset[site.kind];
      const prop=draw(key,site.built?asset:site.rubble?"foundation":"frame",site,site.built?h:Math.min(h,72),key);
      if(site.kind==="bridge"&&site.built)prop.visible=false;
      if(hidesPlayer(prop,asset))prop.alpha=.42;
      if(!placing){
        const label=publicTitle[site.kind]+(site.built?" · "+site.hp+"/"+site.maxHP:" · "+Math.floor(100*publicProgress(site))+"%");
        tag("act"+key,label,site,prop.height+4,"field-marker",art(site.built?asset:"avatar-hammer"));
      }
    }
    const trader=travelerAt(w);
    if(trader?.zone===p.zone){
      draw("traveler","handcart",{x:trader.x-31,y:trader.y-5},55,"traveler");
      const seller=residentSprite("trader-npc","npc4",{x:trader.x+18,y:trader.y+4},69,"traveler",{left:p.x<trader.x,frame:{view:"front",step:0,action:"",phase:0}});
      if(!trader.hp){seller.rotation=1.25;seller.anchor.y=.62;seller.tint=0xe9b598;}
      if(!placing&&!trader.hp)tag("acttraveler","Needs help",trader,46,"resident duty-icon wounded-aid",art("status-heal"));
      else if(!placing){
        const label=tag("acttraveler",trader.name,seller,0,"person-target","<b>"+trader.name+"</b>");
        label.style.pointerEvents="none";label.style.height=69*sy+"px";
      }
    }
    for (const [i, [sprite, x, y, h]] of landscape.entries()) {
      const prop = draw("decor-region-" + i, sprite, { x, y }, h);
      if (hidesPlayer(prop, sprite)) prop.alpha = 0.35;
    }

    if (!indoor && !placing) {
      const z = region(p.zone);
      if (p.field.poison > w.t || p.field.slow > w.t)
        tag(
          "affliction",
          p.field.poison > w.t ? "Poisoned" : "Slowed",
          p,
          98,
          "enemy",
        );
      if (
        dens.some((d) => d.zone === p.zone) &&
        !w.habitats.posts[p.zone] &&
        dist(p, postSite) < 190 &&
        p.residents.some((r) => !r.escort)
      ) {
        draw("postmarker", "fieldbook", postSite, 28, "waystation");
        tag("actwaystation", "Waystation", postSite, 31, "field-marker waystation-marker", art("waystation"));
      }

      const colony = w.habitats.colonies[p.zone];
      const info = colony && hiveInfo(colony);
      if (colony) {
        let hover = -1, nearest = 23;
        colony.flowers.forEach((f,i) => {
          if (f.kind === "herb" || f.kind === "flax" || owner?.paths[pathId(f.x,f.y)]) return;
          const height = {seed:10,sprout:17,growing:25,flowering:32,pollinated:32,dispersing:27}[f.stage];
          const key = "flower-" + i;
          const plant = draw(key,height<27 ? "flower-sprout" : f.kind,f,height,key);
          if (f.stage === "dispersing") plant.tint = 0xd3af88;
          const gap = Math.hypot(mouse.x-f.x,mouse.y-f.y+height/2);
          if (gap < nearest) {
            nearest = gap;
            hover = i;
          }
        });
        if (!placing && hover >= 0) {
          const f = colony.flowers[hover];
          tag("actflower-" + hover,flowerInfo(f),f,labelOffset(f,40),"door");
        }
        let attackers = 0;
        colony.bees.forEach((bee,i) => {
          if (bee.mode === "home" && (sun.night || i >= 4)) return;
          const defending = bee.mode === "defending";
          if (defending && bee.target === p.id) attackers++;
          // Bees never steal a click from the plant or hive underneath.
          const id="forager-"+i, height=defending?21:16;
          const track=stride.sample(id,"bee",bee,w.t,height,true);
          const pose=creaturePose("bee",w.t,i,track.phase,track.moving,fx.reduced.matches);
          pose.lift+=defending?8:-8;
          const flying = draw(id,creatureTexture("bee",pose.frame),bee,height,"",true,false);
          poseBody(flying,undefined,pose,track.left);
          if (defending) flying.tint=0xff9b61;
          flying.zIndex += 100;
        });
        if (attackers && !placing)
          tag("bees-alert",attackers===1?"Bee attacking!":"Bees attacking! ×"+attackers,p,labelOffset(p,98),"enemy hive-alert");
      }
      animals.forEach((a, i) => {
        if (a.id === "bee" || a.zone !== z || !animalPresent(w, i, p.zone)) return;
        const at = animalPoint(i, w.t, w,p.zone),
          key = "wild-" + i;
        const track=gait(key,a.id,at,a.size,true);
        const pose=creaturePose(a.id,w.t,i,track.phase,track.moving,fx.reduced.matches);
        const animal=draw(key,creatureTexture(pose.texture,pose.frame),at,a.size,key,true);
        poseBody(animal,sprites.get("s"+key),pose,track.left);
        const flight = (w.habitats.game[p.zone+"-"+i]?.fleeUntil ?? 0) - w.t;
        if (flight > 0 && airborne(a.id) && !fx.reduced.matches)
          animal.y -= Math.sin(Math.PI * Math.min(1,flight/16))*18;
        const state=w.habitats.game[p.zone+"-"+i];
        const expiry=state?.visibleUntil?.[p.id]??0;
        if(!placing && huntable(a.id) && state?.hp && expiry>w.t){
          const label=tag("act"+key,a.name,at,labelOffset(animal,a.size+pose.lift+6,115),"enemy");
          healthBar(label,state.hp,quarry[a.id],expiry);
        }
      });
      patchKeys.forEach((k, i) => {
        const [zone, x, y, sprite] = patches[k]!;
        if (zone !== z || (k !== "honey" && w.habitats.due["g:" + p.zone + ":" + k])) return;
        const at = { x, y },
          key = "patch-" + i,
          h = k === "sap" || k === "bark" ? 105 : k === "honey" ? 45 + (info?.capacity ?? 8) * 2.25 : 45;
        if (k === "honey" && p.zone !== p.name) {
          draw(key, sprite, at, h);
          if (dist(mouse,at)<70) tag("guest-hive","Beehive · Host only",at,h+5);
          return;
        }
        draw(key, sprite, at, h, key);
        if (dist(p, at) < 140 || dist(mouse, at) < 70)
          tag("act" + key, k === "honey" ? (info?.guards ? "Beehive · Guarded" : "Beehive")
            : k === "flax" && colony?.flowers.some(f=>f.kind==="flax" && f.stage==="pollinated")
              ? "Flax · Pollinated" : goods[k], at, labelOffset(at, h + 5, 95), k === "honey" ? "door hive-label" : "door");
      });
      const post = w.habitats.posts[p.zone];
      if (post) {
        const building = draw("waystation", "waystation", postSite, 86, "waystation");
        if (hidesPlayer(building, "waystation")) building.alpha = 0.35;
        if (post.stage >= 2) {
          const x = postSite.x + 190 * Math.cos(w.t / 92),
            y = postSite.y + 68 * Math.sin(w.t / 92);
          const guard = draw("fieldwatch", "npc3", { x, y }, 64, "", true);
          if (Math.sin(w.t / 92) < 0) guard.scale.x *= -1;
        }
        tag("actwaystation", "Waystation · " + postLabels[post.stage], postSite, 89,
          "field-marker waystation-marker", art(post.stage===2 ? "status-guard" : post.stage===3 ? "settlement-hamlet" : "waystation"));
      }
    }
    const grove = dens.find((d) => d.zone === zone && d.rank === "guardian");
    const encounters: Point[] = [
      ...caches,
      ...(p.cart.built && p.cart.zone === p.zone
        ? [sprites.get("cart-" + p.id) ?? p.cart]
        : []),
      ...enemies,
      ...(showMoss ? [mossSpot] : []),
      ...(located ? [located] : []),
      ...w.drops.filter(
        (d) =>
          d.kind === "gear" &&
          d.gear &&
          d.zone === p.zone &&
          (d.owner === undefined || d.owner === p.id),
      ),
    ];
    for (const [node, prompt] of targets) {
      if (!("hits" in node)) continue;
      if (prompt===resinPrompt) {
        encounters.push(node);
        expeditionMarker("actresin-"+w.nodes.indexOf(node),node,node,(node.height??146)+8,prompt);
        continue;
      }
      if (!edgeGuide(node.kind)) continue;
      encounters.push(node);
      expeditionMarker(
        "act" + node.kind,
        node,
        node,
        node.kind === "tree"
          ? (node.height ?? 146) + 8
          : node.kind === "reed"
            ? 62
            : 46,
        prompt,
      );
    }
    const resourceSkin = (kind:string,i:number) => kind !== "tree" ? kind :
      winter?"bare-tree"+i%4:weather==="Autumn"||zone === "Outskirts" ? "autumn-maple" : zone === "Willowfen" ? "willow" : kind;
    const treeHeight = (n:Point & {height?:number}) =>
      grove && Math.abs(n.x-grove.x)<252 && Math.abs(n.y-grove.y)<115 ? 52 : n.height ?? 146;
    for (const [i, n] of w.nodes.entries()) {
      if (n.zone !== p.zone) continue;
      const X = n.x * sx + root.x,
        Y = n.y * sy + root.y;
      if (
        X < -120 * sx ||
        X > innerWidth + 120 * sx ||
        Y < 0 ||
        Y > innerHeight + 220 * sy
      )
        continue;
      const pine = resinPine(w,i);
      const reaction = harvest.reaction(i,w.t);
      const waiting = n.ready && harvest.waiting(i);
      if (n.ready && !waiting) {
        if (reaction && !fx.reduced.matches) {
          const {progress:t, direction:d} = reaction;
          const key = "fall" + i;
          if (n.kind === "tree") {
            const tree = draw(key, pine ? "resin-pine" : resourceSkin(n.kind,i), n, treeHeight(n), "", false, false);
            tree.zIndex = treeDepth(n.y);
            tree.rotation = d * (1.49 * Math.min(1, (t/.8)**2) - .06*Math.sin(t*Math.PI*3));
            tree.alpha = Math.min(1, (1-t)*4);
            if (zone === "Deepwood") tree.tint = 0x99cdad;
          } else if (n.kind === "rock" || n.kind === "ore" || isMineOre(n.kind)) {
            // Separate painted fragments follow short, staggered ballistic arcs.
            for (let j=0;j<5;j++) {
              const side = [-1, .45, -.7, .15, 1][j];
              const u = Math.min(1,t*(1+j*.04));
              const texture = n.kind+"-shard-"+j+(artwork.ready(n.kind) ? "" : "-preview");
              textures[texture] ??= Texture.from(rockFragment(artwork.get(n.kind).source.resource,j));
              const fragment = draw(key+"-"+j,texture,{
                x:n.x+side*u*45,
                y:n.y-4*u*(1-u)*(17+(j%3)*9)+12*u
              }, 54*(1-.42*u),"",false,false);
              fragment.rotation = side*u*1.3;
              fragment.alpha = Math.min(1, (1-u)*3);
            }
          } else {
            const sprig = draw(key,n.kind,{x:n.x+d*14*t,y:n.y-74*t*(1-t)},
              (n.kind==="reed"?52:handYield(n.kind)?30:39)*(1-.6*t),"",false,false);
            sprig.rotation = d*t*.7;
            sprig.alpha = 1-t;
          }
        }
        if (n.kind === "flintStone" || covered(w, n)) continue;
        const frame=depositFrame(n,w.t);
        if(n.kind==="reed"||n.kind==="fern"){
          if (!artwork.ready(n.kind)) frame.texture += "-preview";
          textures[frame.texture]??=Texture.from(regrowthArt(n.kind,artwork.get(n.kind).source.resource,frame.stage==="cut"));
        }
        const marker=draw("n"+i,frame.texture,n,frame.height);
        if(frame.stage==="depleted")marker.alpha=.44;
        continue;
      }
      if (handYield(n.kind) && covered(w, n)) continue;
      const skin = pine ? "resin-pine" : resourceSkin(n.kind,i);
      const nodeSprite = draw(
        "n" + i,
        skin,
        n,
        n.kind === "tree"
          ? treeHeight(n)
          : n.kind === "reed"
            ? 52
            : n.kind === "fern"
              ? 36
              : handYield(n.kind)
                ? n.kind === "grass"
                  ? 35
                  : 25
                : n.kind === "mushroom" || n.kind === "herb"
                  ? 39
                  : 54,
        waiting ? "" : n.kind,
      );
      // Keep depth anchored to the roots for the entire swing. Only opacity
      // changes when the player steps behind a resource, even before the click.
      if (n.kind === "tree" || n.kind === "rock" || n.kind === "ore" || isMineOre(n.kind)) {
        let opacity = hidesPlayer(nodeSprite, skin) ? 0.45 : 1;
        if (n.kind === "tree") {
          nodeSprite.zIndex = treeDepth(n.y);
          for (const target of encounters) {
            if (
              nodeSprite.zIndex > target.y &&
              n.y - nodeSprite.height < target.y - 18 &&
              Math.abs(n.x - target.x) < nodeSprite.width / 2 + 10
            ) {
              opacity = 0.28;
              // An encounter behind the canopy still wins overlapping clicks.
              pickDepth.set(
                nodeSprite,
                Math.min(pickDepth.get(nodeSprite) ?? Infinity, target.y - 2),
              );
            }
          }
        }
        const previous = fades.get(nodeSprite) ?? opacity;
        nodeSprite.alpha =
          fx.reduced.matches || Math.abs(previous - opacity) < 0.01
            ? opacity
            : previous + (opacity - previous) * blend;
        fades.set(nodeSprite, nodeSprite.alpha);
      }
      const pollinated = n.kind === "herb" && w.habitats.colonies[p.zone]?.flowers.some(
        f => f.kind === "herb" && f.x === n.x && f.y === n.y && f.stage === "pollinated"
      );
      const prompt = targets.get(n) ?? (pollinated && dist(mouse,n)<39 ? "Pollinated herbs · +1 food" : "");
      if (prompt && prompt!==resinPrompt && !edgeGuide(n.kind)) {
        // Keep the prompt above the player's head when mining from behind.
        const feet = poses.get(p.id) ?? p;
        let offset = nodeSprite.height + 10;
        const aboveFeet = feet.y - (n.y - offset);
        if (
          Math.abs(n.x - feet.x) < 23 + 52 / sx &&
          aboveFeet > -32 / sy &&
          aboveFeet < 86
        )
          offset = n.y - feet.y + 86;
        tag("act" + n.kind, prompt, n, offset, "quest-target");
      }
      if (n.kind === "tree" && !winter && zone === "Deepwood") nodeSprite.tint = 0x99cdad;
      else if (n.height)
        nodeSprite.tint = [0xf5e5af, 0xc5ecc6, 0xfff2c3, 0xe7f4cf][
          Math.abs(n.x) % 4
        ];
      if (reaction && !fx.reduced.matches) {
        const t = reaction.progress;
        nodeSprite.x += reaction.direction * 4 * (1-t) * Math.cos(t*3*Math.PI);
      }
      if (pine && !waiting && !mode && !placing && !p.dead && resinAvailable(w,i) &&
          (p.zone===p.name || !w.players.some(other=>other.name===p.zone))) {
        // Paint at the trunk's depth, including its shake and fade. Only the
        // inspection prompt belongs in the overlay above the canopy.
        const key = "resin-" + i;
        const lift = nodeSprite.height * 0.17;
        const beads = draw(key, "resin-beads", {
          x: nodeSprite.x, y: nodeSprite.y - lift,
        }, nodeSprite.height * 0.15, "", false, false);
        beads.anchor.set(0.5);
        beads.zIndex = nodeSprite.zIndex + 0.01;
        beads.alpha = nodeSprite.alpha;
        const depth = pickDepth.get(nodeSprite);
        if (depth !== undefined) pickDepth.set(beads, depth + 0.01);
        // Preserve a finger-sized target, sorted with the other world hits.
        hits.push({ a:n, k:key, sprite:beads, h:36/sy, width:36/sx });
        const marker = tag("actcollect:"+key, resinPrompt, n, lift, "pine-beads", resinPrompt);
        marker.style.pointerEvents = "none";
        marker.dataset.tip = "Inspect resin · Leave the pine standing";
      }
    }
    w.prey.forEach((a, i) => {
      if (a.zone !== p.zone || !a.hp) return;
      const key = "animal" + i;
      const rabbit = a.kind === "rabbit";
      const h=rabbit?35:60;
      const track=gait(key,a.kind,a,h,a.left);
      const pose=animalPose(a.kind,track.left,track.phase,fx.reduced.matches);
      const doe = !rabbit && !isBuck(a,i);
      const texture = doe ? pose.texture.replace("deer","doe") : pose.texture;
      const animal = draw(key, texture, a, h, key, true);
      const expiry=a.visibleUntil?.[p.id]??0;
      if(!placing&&expiry>w.t){
        const label=tag("act"+key,rabbit?"Rabbit":doe?"Doe":"Buck",a,labelOffset(animal,h+8,100),"enemy");
        healthBar(label,a.hp,preyHealth(a.kind),expiry);
      }
      animal.scale.x *= pose.scaleX;
      // The body lifts while its shadow and depth stay at ground level.
      animal.anchor.y = 1 + pose.lift / animal.height;
    });
    const journalBounds = document.querySelector("aside")?.getBoundingClientRect();
    doors(p,w).forEach((d, i) => {
      if (
        zone === "Crossroads" &&
        i >= 3 &&
        !w.players.some((a) => a.name === d.kind && a !== p)
      )
        return;
      const key = "d" + i;
      const name = place(d.kind)+(crossingBlocked(w,p.zone,d.kind)?" · Bridge needed":"");
      const guided = exploring && d.kind === hint;
      if (dist(p, d) < 240 && !crossingBlocked(w, p.zone, d.kind)) {
        const destination = d.kind === "Outside" ? p.zone.split("/")[0] : d.kind;
        artwork.warm("vale-" + region(destination));
      }
      if(indoor || !crossingBlocked(w,p.zone,d.kind)){
        const post=indoor || (zone==="town" && i===0 && owner?.wallHP)?d:signPosition(w,p.zone,d);
        padExtras.push({a:d,k:d.kind,post,h:indoor?26:72});
      }
      if (indoor) {
        if (guided) return expeditionMarker(key, d, d, 7, name);
        return tag(key, name + "  ›", d, 7, "door");
      }
      const gate = zone === "town" && i === 0 && owner?.wallHP;
      if (gate) draw(key, "gate", d, 120, d.kind);
      const marked = guided || (!mode && !placing &&
        (hint === d.kind || (hint === "rescue" && d.kind === "Outskirts")));
      // Place the post on the shoulder. Keep the original simulation target
      // so travel, waypoints and returning companions use the same crossing.
      const post=gate?d:signPosition(w,p.zone,d);
      const x=root.x+post.x*sx,y=root.y+post.y*sy;
      const size = Math.max(44, (gate ? 105 : 70) * sy);
      const near = dist(p, d) < 170 || p.focus === d.kind;
      const edge = x < 24 || x > innerWidth - 24 || y < 75 + size || y > innerHeight - 82;
      if (marked && edge) {
        expeditionMarker(key, d, d, 78, name);
        return;
      }
      if (marked) {
        const glow = fx.reduced.matches ? 0 : Math.sin(now * 4);
        const ring = draw("trail-ring-" + i, "halo", d, 70 + 4 * glow, "", false, false);
        ring.anchor.y = 0.5;
        ring.width = 135 + 9 * glow;
        ring.zIndex = d.y - 1;
      }
      const sign = tag(key + "-trail", name, d, 0,
        "door trail-sign " + (gate ? "walled" : zone) +
        (d.x < 0 ? " west" : "") + (marked ? " guided" : ""),
        (gate ? "" : art("trail-sign-" + zone)) + "<b>" + name + "</b>");
      // Keep the travel hit target at the exit, but follow the fractional camera on the verge.
      sign.style.transform = `translate(-50%,-100%) translate3d(${x}px,${y}px,0)`;
      liveSigns.add(sign);
      sign.style.setProperty("--post", Math.round(size) + "px");
      sign.style.setProperty("--light", String(1 - sun.darkness * 0.35));
      sign.classList.toggle("approaching", near);
      const top = y - size;
      const underJournal = journalBounds && x < journalBounds.right + 82 &&
        top > journalBounds.top && top - 40 < journalBounds.bottom;
      sign.classList.toggle("below", top < 115 || !!underJournal);
      const center = Math.max(84, Math.min(innerWidth - 84, x));
      sign.style.setProperty("--tip-shift", Math.round(center - x) + "px");
      sign.style.pointerEvents = mode || placing ? "none" : "auto";
      sign.tabIndex = mode || placing || x < 0 || x > innerWidth || y < 0 || y - size > innerHeight ? -1 : 0;
    });
    tagMap.forEach(t => {
      if (t.classList.contains("trail-sign") && !liveSigns.has(t)) t.hidden = true;
    });
    w.boars.forEach((b, i) => {
      if (b.zone !== p.zone || !b.hp) return;
      const key = "boar-" + i;
      const track=gait(key,"boar",b,49,b.left);
      const pose=animalPose("boar",track.moving?track.left:b.left,track.phase,fx.reduced.matches);
      const animal = draw(key, pose.texture, b, 49, key, true);
      animal.scale.x *= pose.scaleX;
      animal.anchor.y = 1;
      const stunned = (b.stunnedUntil ?? 0) > w.t;
      if (stunned) {
        animal.scale.y *= .8;
        for (const shift of [-12,0,12])
          warnings.circle(b.x+shift,b.y-49+Math.abs(shift)*.22,3)
            .fill(0xffe678).stroke({color:0x774319,width:1.5});
      }
      if (!fx.reduced.matches && b.threat) {
        const brace = Math.sin(Math.PI * warning(b.threat,w.t).progress);
        animal.scale.y *= 1 - .16 * brace;
        animal.skew.x = (b.left ? 1 : -1)*.12*brace;
        if (!b.moving && b.threat.move === "Charge") {
          const hoof = b.x+(b.left?-1:1)*(12+4*Math.sin(w.t*1.5));
          warnings.ellipse(hoof, b.y, 5, 2).fill({color:0xf5d899,alpha:.85});
        }
      } else animal.skew.x=0;
      fx.recoil(animal, b);
      if (b.threat) paintThreat(warnings,b.threat,animal,w.t,fx.reduced.matches,false);
      if (
        !fx.reduced.matches &&
        b.target >= 0 &&
        !stunned && !b.moving &&
        b.cd > w.t + 18
      ) {
        const lunge = Math.sin(((b.cd - w.t - 18) * Math.PI) / 7);
        animal.x += (b.left ? -1 : 1) * lunge * 10;
        animal.y -= lunge * 4;
      }
      if (placing) return;
      const engaged = showEnemyHealth(b, p, w.t);
      if(!engaged)return;
      const label=tag("act"+key,"Boar · Lv "+b.level+(stunned?" · Stunned":b.threat?" · "+b.threat.move:""),b,labelOffset(animal,56,145),"enemy");
      label.dataset.boar=key;
      label.dataset.level=String(b.level);
      healthBar(label,b.hp,boarHealth(b.zone),b.visibleUntil![p.id]);
    });
    if (owner) {
      const farm = farmSite(owner);
      const h = owner.herd;
      if (farm)
        for (let j = 0; j < h.adults + Number(!!h.growth); j++) {
          const phase = now * 0.42 + j * 2.4;
          const point = {
            x: farm.x + ((j % 3) - 1) * 43 + Math.sin(phase) * 11,
            y: farm.y + 29 + Math.floor(j / 3) * 24 + Math.cos(phase) * 6,
          };
          const baby = j === h.adults;
          const pose = animalPose(
            "boar",
            Math.cos(phase) <= 0,
            ((now * 4 + j) % 4) / 4,
            fx.reduced.matches,
          );
          const animal = draw(
            "farmPig" + j,
            pose.texture,
            point,
            baby ? 20 : 30,
          );
          animal.scale.x *= pose.scaleX;
          animal.tint = baby ? 0xffcfbf : 0xfff3d9;
        }
    }
    enemies.forEach((m, i) => {
      const enemyKey = "enemy-" + i;
      const den = m.den === undefined ? undefined : dens[m.den],
        boss = den?.rank === "guardian";
      const h = boss
        ? 126
        : den?.rank === "elite"
          ? 79
          : m.parentDen !== undefined
            ? 36
            : 57;
      const skin = m.species ? artFor(m.species) : m.kind;
      const id = "m" + i;
      const track = gait(id,skin,m,h,p.x<m.x);
      const pose = creaturePose(
        skin,
        w.t,
        i,
        track.phase,
        track.moving,
        fx.reduced.matches,
        m.threat,
      );
      const enemy = draw(
        id,
        creatureTexture(skin, pose.frame),
        m,
        h,
        enemyKey,
        true,
      );
      const left = m.threat
        ? m.threat.x < m.x
        : track.moving
          ? track.left
          : (m.facing ?? p.x - m.x) <= 0;
      poseBody(enemy, sprites.get("s" + id), pose, left);
      if (!fx.reduced.matches && (skin === "wisp" || skin === "gloomwisp")) {
        const color = skin === "wisp" ? 0xffe994 : 0xdcb7ff;
        for (let spark = 0; spark < 4; spark++) {
          const age = ((w.t + i * 11 + spark * 9) % 36) / 36;
          const offset =
            (left ? 1 : -1) * (0.21 + age * (track.moving ? 0.56 : 0.16));
          warnings
            .circle(
              enemy.x + offset * h,
              enemy.y -
                pose.lift -
                h * (0.3 + age * 0.34) +
                5 * Math.sin(age * 6 + spark),
              2.8 - age * 2,
            )
            .fill({ color, alpha: 0.85 * (1 - age) });
        }
      }
      if (boss && dist(m, p) < 88 && m.y >= p.y) enemy.alpha = 0.65;
      // Keep raiders and defenders visible behind the gate and tall walls.
      if (owner?.underAttack) enemy.zIndex += 180;
      if (m.role) enemy.tint = roleTint[m.role];
      fx.recoil(enemy, m);
      if (m.sporeCloud && m.sporeCloud.target===p.id && m.sporeCloud.until>w.t)
        showCloud(warnings,m.sporeCloud,sporeRadius());
      if (m.threat) paintThreat(warnings,m.threat,enemy,w.t,fx.reduced.matches,guardingRaider(m,w.t));
      const aiming = canShoot(p) && (dist(mouse,m)<38 || selected?.k===enemyKey);
      const visible = showEnemyHealth(m,p,w.t);
      // Roles need an answer before the first blow, so name them on sight.
      if (!visible && m.role) {
        const label = tag("act"+enemyKey, raiderNames[m.role] + (m.stolen ? " · Carrying goods" : ""), m,
          labelOffset(m, h + 10 + (enemy.anchor.y - 1) * enemy.height, 142), "enemy");
        label.dataset.enemy = enemyKey;
      }
      if (!visible) return;
      const name = m.species
        ? beasts[m.species][0]
        : m.role
          ? raiderNames[m.role]
          : m.kind === "npc3"
          ? "Guard"
          : m.kind === "cap"
            ? "Cap"
            : m.kind === "wolf"
              ? "Wolf"
              : "Slime";
      const label = tag(
        "act" + enemyKey,
        aiming ? huntLabel(name,m,false) : name + " · Lv " + monsterLevel(m,w.t) + (m.threat ? " · " + m.threat.move : ""),
        m,
        labelOffset(m, h + 10 + (enemy.anchor.y - 1) * enemy.height, 142),
        "enemy",
      );
      label.dataset.level = String(monsterLevel(m,w.t));
      label.dataset.enemy = enemyKey;
      if (visible) healthBar(label, m.hp, m.full ?? mobHealth(m.kind, m.level), m.visibleUntil![p.id]);
    });
    for (const [key, start] of hinges)
      if (now - start > 0.45) hinges.delete(key);
    for (const cache of caches) {
      if (cache.kind === "discovery" || cache.kind === "guard") {
        const viewing = w.players.some(
          (a) =>
            a.zone === p.zone &&
            a.openChest === cache.key &&
            a.interaction === "loot",
        );
        const frame = lid(cache, viewing);
        const sprite = draw(cache.key, "trail-" + frame, cache, 68, cache.key);
        if (placing) continue;
        // A transparent native button keeps the painted chest keyboard accessible.
        const button = tag(
          "act" + cache.key,
          cache.label + (cache.guarded ? " · Guarded" : ""),
          cache,
          0,
          "treasure-hit",
          "<i></i>",
        );
        button.dataset.cache = cache.key;
        button.dataset.lid = frame;
        button.dataset.guarded = String(cache.guarded);
        button.style.width = Math.max(36, sprite.width * sx * 0.91) + "px";
        button.style.height =
          Math.max(36, sy * (frame === "open" ? 63 : 49)) + "px";
        continue;
      }
      const height =
        cache.art === "tent" ? 95 : cache.art === "crate" ? 48 : 57;
      // Small finds reveal interaction controls on approach or aim.
      const sprite = draw(cache.key, cache.art, cache, height, cache.key);
      const aiming =
        Math.abs(mouse.x - cache.x) < sprite.width / 2 + 6 &&
        mouse.y <= cache.y &&
        mouse.y >= cache.y - height - 40 / sy;
      if (dist(p, cache) > 265 && !aiming) continue;
      if (cache.kind === "camp") {
        const offset = labelOffset(cache, height + 5, 154);
        const hits = w.camps[p.zone]?.hits ?? 0;
        const enter = tag(
          "act" + cache.key,
          "Enter abandoned tent",
          cache,
          offset,
          "camp-enter",
          art("tent") + icon(ArrowRight),
        );
        enter.dataset.cache = cache.key;
        const reason = dismantleReason(w, p);
        const dismantle = tag(
          "actdemolish-" + cache.key,
          reason || "Dismantle tent with axe · " + hits + "/" + axeHits,
          cache,
          offset,
          "camp-axe",
          art("avatar-axe") + "<b>" + hits + "/" + axeHits + "</b>",
        );
        dismantle.dataset.demolish = cache.key;
        if (dismantle instanceof HTMLButtonElement) {
          dismantle.disabled = !!reason;
          if (reason) {
            dismantle.onpointerdown = null;
            dismantle.onclick = null;
            dismantle.style.cursor = "var(--maple-disabled)";
          }
        }
        continue;
      }
      const guarded = cache.guarded && !/guarded/i.test(cache.label);
      const label = tag(
        "act" + cache.key,
        cache.label + (guarded ? " · Guarded" : ""),
        cache,
        labelOffset(cache, height + 5),
        cache.guarded ? "cache guarded" : "cache",
      );
      label.dataset.cache = cache.key;
    }
    // Do not interpolate from a rival's last visit after it left the region.
    for(const a of w.players)
      if(a.offline || a.zone!==p.zone || a.roomId!==p.roomId || a.dead) poses.delete(a.id);
    for (const a of w.players)
      if (!a.offline && a.zone === p.zone && a.roomId === p.roomId && !a.dead) {
        // A new leader has a different body. Pan the camera, never slide the
        // incoming avatar from the previous leader’s last position.
        if (poseMembers.get(a.id)!==a.controlledCharacterId) poses.delete(a.id);
        poseMembers.set(a.id,a.controlledCharacterId);
        const pose = poses.get(a.id) ?? {
          x: a.x,
          y: a.y,
          stride: 0,
          dir: "front",
          flip: false,
        };
        poses.set(a.id, pose);
        const dx = a.x - pose.x,
          dy = a.y - pose.y;
        const distance = dist(a, pose) * blend;
        pose.x += dx * blend;
        pose.y += dy * blend;
        const moving = dist(a, pose) > 0.95;
        if (moving) {
          pose.stride += distance / 20;
          if (Math.abs(dx) > Math.abs(dy) * 1.7) {
            pose.dir = "side";
            pose.flip = dx < 0;
          } else {
            pose.dir = dy > 0 ? "front" : "back";
            pose.flip = false;
          }
        }
        const m = a.motion;
        const rolling = m.rollUntil > w.t,
          jumping = m.jumpUntil > w.t;
        const dressing = a.activeCarcass ? nearbyCarcass(w,a) : undefined;
        const portion = dressing?.portions.find(part => part.key === dressing.processing);
        const weaving = a.craft ? undefined : a.buildings.find(b=>b.kind==="weaver" && b.industry?.manual && !b.industry.paused && b.industry.queue[0]?.key==="basket" && industryStatus(a,b)==="Working")?.industry?.queue[0];
        const working = !moving && (portion || weaving || (a.craft && !a.craft.paused));
        const action = rolling
          ? "roll"
          : jumping
            ? "jump"
            : a.resinStep ? "gather" : a.anim > w.t
              ? a.action
              : working
                ? "craft"
                : "";
        const step =
          moving && !action ? [1, 0, -1, 0][Math.floor(pose.stride) % 4] : 0;
        const phase = (!rolling && !jumping ? harvest.phase(a.id,a.anim,w.t) : undefined) ?? (
          action && a.anim > w.t && a.meleeUntil === a.anim && !rolling && !jumping
            ? fx.reduced.matches ? 4 : Math.max(0, Math.min(7, Math.floor((1-(a.anim-w.t)/meleeTicks(action))*8)))
            : action === "craft"
            ? fx.reduced.matches
              ? 3
              : Math.floor((((portion?.elapsed ?? weaving?.elapsed ?? a.craft!.elapsed) % craftBeat) * 8) / craftBeat)
            : action === "hammer"
              ? hammerPhase(w.t - a.cool + hammerTicks)
              : action === "axe" || action === "pickaxe"
                ? Math.max(0, Math.floor((1 - (a.anim - w.t) / swingTicks) * 8))
                : a.resinStep ? (fx.reduced.matches ? 3 : Math.floor(w.t/2)%8) : action
                  ? Math.min(7, Math.max(0, 8 - (a.anim - w.t)))
                  : 0);
        const frame: Frame = {
          action:
            action === "craft" && (portion || weaving || a.craft?.id === "basket") ? "weave" : action,
          step,
          phase,
          view: action && !jumping ? "side" : pose.dir,
        };
        const key = "avatar" + a.id;
        const { look, gear, actor } = playerAppearance(a);
        textures[key] = costume(a.id, look, gear, frame);
        const height = indoor ? 123 : 75;
        const sprite = draw("p" + a.id, key, pose, height);
        if (
          owner?.underAttack ||
          a.guardingGate ||
          action === "hammer" ||
          frame.action === "weave"
        )
          sprite.zIndex += 180;
        const left = rolling
          ? m.roll.x < 0
          : action && !jumping
            ? m.dir.x < 0
            : pose.flip;
        if (left) sprite.scale.x *= -1;
        if(action==="gather" && a.fields?.work==="till" && a.fields.progress>0) {
          const side=left?-1:1;
          const hoe=draw("hoe-"+a.id,"kit-hoe",{x:sprite.x+side*15,y:sprite.y-24},33,"",false,false);
          hoe.anchor.set(.18,.88);hoe.scale.x*=side;
          hoe.rotation=side*(fx.reduced.matches?1:.15+1.8*Math.sin(a.fields.progress*Math.PI));
          hoe.zIndex=sprite.zIndex+1;
        }
        sprite.rotation = 0;
        sprite.anchor.y = 1;
        if (rolling) {
          const progress = 1 - (m.rollUntil - w.t) / rollTicks;
          sprite.anchor.y = 0.53;
          sprite.y -= height * 0.37;
          sprite.scale.y *= 0.72;
          if (!fx.reduced.matches)
            sprite.rotation = (left ? -1 : 1) * progress * 2 * Math.PI;
        } else if (jumping) {
          const t = 1 - (m.jumpUntil - w.t) / jumpTicks;
          sprite.y -= (4 * t * (1 - t) * fitness(a).height * height) / 75;
        } else if (moving && !action)
          sprite.y -=
            Math.abs(Math.sin((pose.stride * Math.PI) / 2)) * height * 0.038;
        if (a.invulnerable > w.t) sprite.alpha = 0.8;
        if (a === p)
          followHero(
            sprite.x * root.scale.x + root.x,
            sprite.y * root.scale.y + root.y,
          );
        if(a!==p){
          const nick=namesOnline.get(a.id);
          tag("p"+a.id,(actor?actor.name+" · ":"")+(nick&&playerName.test(nick)?nick+" · "+a.name:a.name),sprite,height+6);
        }
        else {
          if (!inventoryKey.hidden)
            positionTag(inventoryKey, sprite, height + 7);
          if (handCraft)
            showCraft(
              handCraft,
              sprite,
              height + 8 + (inventoryKey.hidden ? 0 : 46 / sy),
            );
        }
      }
    let slot = 0;
    for (const d of w.throws) {
      if (d.zone!==p.zone || d.owner!==p.id || (d.kind!=="arrow" && d.resident!==p.controlledCharacterId)) continue;
      if(d.kind==="arrow"){
        if(w.t<d.at+6)continue;
        const embedded=!!(d.monster||d.quarry||d.carcassId);
        const key="throw-"+d.id;
        const at={x:d.x+(embedded?((d.id%5)-2)*2:0),y:d.y-(d.carcassId?10:embedded?17:0)};
        const arrow=draw(key,"landed-arrow",at,embedded?21:32,"",false,false);
        arrow.rotation=(d.from.x<=d.x?-1:1)*(embedded?1.04:.38);
        arrow.zIndex=d.y+2;
        if(!embedded)hits.push({a:d,k:key,h:36,width:36});
        continue;
      }
      const t = fx.reduced.matches ? 1 : Math.min(1, Math.max(0,(w.t-d.at)/6));
      const at = {x:d.from.x+(d.x-d.from.x)*t, y:d.from.y+(d.y-d.from.y)*t-65*Math.sin(t*Math.PI)};
      const key = "throw-"+d.id;
      const s = draw(key,d.kind,at,d.kind==="spear"?43:22,"",false,false);
      s.rotation = t===1 ? 0.42 : Math.atan2(d.y-d.from.y,d.x-d.from.x)+Math.PI/2;
      if (w.t>=d.at+6) {
        hits.push({a:d,k:key,h:36,width:34});
        const label=recoveryLabel(d);
        if (isPreferredThrow(p,d) && dist(p,d)<=540 && !placing && !mode)
          expeditionMarker("act"+key,d,d,labelOffset(d,47,135),label);
        else tag("act"+key,label,d,labelOffset(d,47,120),"quest-target");
      }
    }
    // Only move the pickup's hit priority. Lowering the whole tree would also
    // redirect clicks far from the drop, including clicks on its resin patch.
    const scenery = w.drops.length ? hits.filter(h => h.sprite && (
      Object.hasOwn(resources,h.k) || Object.hasOwn(plans,h.k) ||
      h.k.startsWith("public-") || h.k==="traveler" || h.k.startsWith("work-") || h.k.startsWith("placed-") || h.k === "waystation"
    )) : [];
    for (const d of w.drops) {
      if (d.zone !== p.zone || (d.roomId ?? 0) !== p.roomId || !canPickUp(w,p,d)) continue;
      const stage = harvest.dropStage(d.id);
      if (stage === "pending") continue;
      const gear = d.kind === "gear" ? d.gear : undefined;
      if (gear) {
        const offset = labelOffset(d, 45, 200);
        const label = tag("actloot-" + d.id, gear.name, d, offset, "gear-drop");
        label.dataset.rarity = gear.rarity;
        label.style.setProperty("--loot-color", rarityColor[gear.rarity]);
        label.title =
          "Pick up " + gear.name + " · " + gear.rarity + " · Lv " + gear.level;
      }
      const small = "loose" in d && d.loose;
      const carcass = isCarcass(d);
      if (carcass) {
        // Keep the animal's footprint planted as it settles. Only ordinary
        // loot gets a hovering icon and pulse.
        const width = gameBodies[d.species][1];
        const texture = carcassArt(d.species);
        const sprite = artwork.get(texture);
        const height = width * sprite.height / sprite.width;
        const remaining = fx.reduced.matches || d.fallenAt === undefined
          ? 0 : Math.max(0, 1 - (w.t - d.fallenAt) / 7);
        const shadow = draw("rest-shadow" + slot, "shadow",
          {x:d.x, y:d.y + height * .08}, width * .19, "", false, false);
        shadow.width = width * 1.03;
        shadow.zIndex = -2000;
        shadow.alpha = .7;
        const body = draw("rest-body" + slot, texture, d, height, "", false, false);
        body.zIndex = d.y + 1;
        body.scale.y *= 1 + remaining * remaining * .42;
        body.scale.x *= 1 - remaining * .12;
        body.rotation = -.12 * remaining;
        body.tint = d.species === "muskrat" ? 0xd5ced1 : d.species === "rabbit" ? 0xfff4ee : 0xffffff;
        hits.push({a:d, k:"loot-" + d.id, h:Math.max(42, height + 7), width:Math.max(50, width + 6)});
        tag("actloot-" + d.id, "Harvest " + d.species, d,
          harvestOffsets.get(d.id) ?? height + 4, "field-marker harvest-marker", art("flint-knife"));
        slot++;
        continue;
      }
      const prompt = targets.get(d);
      if (small && !prompt)
        tag("chip" + slot, "+" + d.amount + " " + d.kind, d, 31, "chip");
      if (prompt && (stage === "ready" || fx.reduced.matches)) tag("actloot-" + d.id, prompt, d, 49, "quest-target");
      const halo = draw(
        "halo" + slot,
        "halo",
        { x: d.x, y: d.y + 12 },
        31,
        "",
        false,
        false,
      );
      halo.width = small ? 42 : 68;
      if (gear) halo.tint = rarityColor[gear.rarity];
      halo.alpha = fx.reduced.matches ? 1 : 0.88 + Math.sin(now * 4) * 0.12;
      halo.zIndex = d.y - 1;
      const icon = draw(
        "loot" + slot,
        d.kind==="gear" && d.tool?.parts ? headTool[d.tool.parts.head.id]+"-"+d.tool.parts.cord.id : pickupSprite(d.source),
        {
          x: d.x,
          y: d.y - 4 + (fx.reduced.matches ? 0 : Math.sin(now * 3 + d.id) * 2),
        },
        small ? 23 : 32,
        "",
        false,
        false,
      );
      if (d.kind === "gem") {
        icon.tint = {
          ruby: 0xff766f,
          sapphire: 0x72baff,
          emerald: 0x68dc93,
          amber: 0xffc13f,
          diamond: 0xd8f8ff,
        }[d.gem];
      }
      icon.zIndex = d.y + (small ? 60 : 1);
      // Use the actual painted silhouette, not the rectangular corners of
      // the canopy. Fade every overlapping layer, including stacked trees.
      const center = {x: d.x, y: d.y - 4 - icon.height / 2};
      let pickupDepth = d.y;
      for (const cover of scenery) {
        const obstacle = cover.sprite!;
        if (obstacle.zIndex <= d.y || !containsPoint(center,cover)) continue;
        obstacle.alpha = Math.min(obstacle.alpha, 0.28);
        pickupDepth = Math.max(pickupDepth, obstacle.zIndex + 0.1);
      }
      hits.push({ a: d, k: "loot-" + d.id, h: 48, width: 56, pickupDepth });
      slot++;
    }
    for (const player of w.players) {
      const cart = player.cart;
      if (player.offline || !cart?.built || cart.zone !== p.zone) continue;
      const pose = poses.get(player.id);
      const hitched = cart.hitched && !!pose;
      const side =
        hitched && (pose.dir === "side" ? !pose.flip : pose.dir === "front")
          ? -1
          : 1;
      const at = hitched
        ? {
            x: pose.x + side * 66,
            y:
              pose.y +
              (pose.dir === "front" ? -16 : pose.dir === "back" ? 16 : 3),
          }
        : cart;
      const key = "cart-" + player.id;
      const parked = player === p && !hitched;
      const wagon = draw(
        key,
        "handcart",
        at,
        63,
        parked ? "handcart" : "",
        true,
      );
      wagon.scale.x *= side;
      if (player === p && placing === "hauled") wagon.alpha = 0.24;
      if (cart.cargo||cart.freight) {
        const cargo = draw(
          key + "-load",
          cart.cargo?"trail-closed":"crate",
          { x: wagon.x + side * 13, y: wagon.y - 31 },
          49,
          "",
          false,
          false,
        );
        cargo.zIndex = wagon.zIndex + 0.1;
        cargo.alpha = wagon.alpha;
      }
      if (parked && !placing) {
        expeditionMarker(
          "acthandcart",
          cart,
          cart,
          cart.cargo||cart.freight ? 82 : 65,
          "Handcart",
          "handcart",
        );
      }
    }
    drawLights(w,p,placing,mouse,draw);
    drawCoverage(w,p,placing,mouse,coverage);
    illuminate(w,p,indoor,fx.reduced.matches,placing.startsWith("light-"));
    if(placing==="paths"){
      const preview=pathTool.preview(w,p);
      if(preview){
        const blocked=new Set(preview.blocked);
        for(const id of preview.ids){
          const {x,y}=pathCenter(id);
          const bad=blocked.has(id)||!!preview.reason;
          const tint=bad ? 0xd84f33 : preview.brush==="erase"?0xffad39:preview.brush==="cobble"?0x8ee4ff:0xb5ed77;
          warnings.roundRect(x-pathWidth/2+1,y-pathHeight/2+1,pathWidth-2,pathHeight-2,5)
            .fill({color:tint,alpha:0.46}).stroke({color:bad?0xffb49e:0xfff5cc,width:1.7});
        }
      }
    } else if(placing.startsWith("public-")){
      const kind=placing.slice(7) as PublicKind;
      const ghost=draw("ghost",publicAsset[kind],kind==="bridge"?bridgeSite:mouse,heights[kind]);
      ghost.alpha=.8;
      ghost.tint=publicPlacement(w,p,kind,mouse)?0xff6358:0xccffb0;
      ghost.zIndex=1000;
    } else if (placing&&placing!=="fields"&&!placing.startsWith("light-")) {
      const [id, flip, move, free] = placing.split(":");
      const pt = indoor ? placement(mouse, free === "1") : mouse;
      const ghost = draw(
        "ghost",
        id === "hauled" ? "trail-closed" : id,
        pt,
        indoor
          ? furnitureHeight(id)
          : buildingHeight(id === "hauled" ? "crate" : (id as Kind)),
      );
      if (indoor ? flip === "1" : flipPlan) ghost.scale.x *= -1;
      ghost.alpha = 0.72;
      ghost.tint = (
        interior
          ? fits(interior, pt, Number(move))
          : id === "hauled"
            ? canPlaceChest(w, p, mouse)
            : isBuildable(w, p, mouse, id as Kind, flipPlan)
      )
        ? 0xccffb0
        : 0xff6358;
      ghost.zIndex = 1000;
      if (!indoor && id === "storehouse") {
        for (const [i, offset] of [48, 75].entries()) {
          const box = draw(
            "preview-crate" + i,
            "crate",
            { x: pt.x + (flipPlan ? -offset : offset), y: pt.y + 5 + i },
            37 - i * 7,
          );
          box.alpha = ghost.alpha;
          box.tint = ghost.tint;
          box.zIndex = 1001 + i;
        }
      }
    }
    sprites.forEach((s, k) => {
      if (!live.has(k)) s.visible = false;
    });
    const priority = (h: (typeof hits)[number]) =>
      h.sprite ? (pickDepth.get(h.sprite) ?? h.sprite.zIndex) : h.pickupDepth ?? h.a.y;
    hits.sort((a, b) => priority(a) - priority(b));
    const hover = hoveringEnemy && !placing && !mode ? hit(mouse) : undefined;
    if (hover?.sprite && hover.k.startsWith("resin-")) {
      hover.sprite.scale.set(hover.sprite.scale.x * 1.25);
      tag("pine-tip", resinPrompt, hover.a, hover.a.y - hover.sprite.y + 20/sy, "pine-tip");
    }
    if (hover?.sprite && /^(enemy|boar)-/.test(hover.k)) {
      const s = hover.sprite;
      warnings.ellipse(s.x, s.y, s.width * 0.52, s.width * 0.19)
        .stroke({ color: 0xffeda3, width: 2, alpha: 0.85 });
    }
    focusRing.clear();
    if(!padActive || mode || placing || p.dead || transferBlocked() || document.querySelector("dialog[open]")){
      if(selected || !prompt.hidden) resetTarget(padActive && !placing && !p.dead && !transferBlocked());
    }else{
      checkZone();
      const prior=selected;
      const state=padSelection(p,candidates(),prior,{
        pinned:locked || manual || targetPress?.id===-1, engaged:locked, used
      });
      selected=state.target;
      if(!selected || !prior || !samePick(prior,selected))locked=manual=used=false;
      prompt.hidden=!selected;
      outOfRange.hidden=true;
      if(selected){
        const at=selected.post??selected.a;
        const combat=combatPick(selected.k);
        const far=locked && combat && dist(p,at)>combatReach(p);
        const color=far?0xb5c6cc:locked?0xffb74a:combat?0xff9979:0xffed91;
        const warning = far ? "Out of range" : boarHint(p,selected);
        if (warning) {
          if (outOfRange.textContent !== warning) outOfRange.textContent = warning;
          outOfRange.hidden=false;
          const margin = far ? 55 : 100;
          outOfRange.style.left=Math.max(margin,Math.min(innerWidth-margin, root.x+at.x*root.scale.x))+"px";
          outOfRange.style.top=Math.max(8,Math.min(innerHeight-32,root.y+at.y*root.scale.y+10))+"px";
        }
        const sprite = "sprite" in selected ? selected.sprite as Sprite | undefined : undefined;
        focusRing.draw(sprite, at, color);
        // Keep the action available to assistive technology without covering the world.
        const label=(far?"Out of range · ":locked?"Locked · ":"")+padPrompt(w,p,selected);
        if(prompt.textContent!==label)prompt.textContent=label;
        prompt.dataset.target=selected.k;
        prompt.dataset.index=String(state.index+1);
        prompt.dataset.count=String(state.count);
        prompt.dataset.focus=locked?"locked":used?"preferred":manual?"manual":"auto";
      }
    }
    const feet = poses.get(p.id) ?? p;
    worksites.render(markers, p, box(
      { x: root.x + feet.x * sx, y: root.y + (feet.y - 35) * sy },
      42 * sx, 74 * sy,
    ));
  });
  const render = (
    state: World,
    hero: Player,
    tab: string,
    build: string,
    z: number,
    impacts: Impact[],
    quest: ReturnType<typeof objective>,
    flipped: boolean,
  ) => {
    if (p && (p.id !== hero.id || (w !== state && state.t < w.t)))
      finished = undefined;
    hint = quest.hint;
    activeReward = quest.reward ?? "";
    arrowSite = hint === "bench" && quest.picture === "kit-arrows" ? arrowBench(hero) : undefined;
    plankBench = hint === "bench" && (quest.picture === "plank" || quest.gather.includes("plank"))
      ? awaitingPickup(hero, "plank") ??
        (hero.craft?.id === "plank" ? craftSite(hero, "plank", hero.craft.station) : woodworkingBench(hero))
      : undefined;
    gatheringForLoom = quest.reward === "weaver";
    guidingRecipe = quest.action === "guideRecipe";
    exploring =
      (quest.reward === "explore" ||
        quest.hint === "Outskirts" ||
        [
          "Home",
          "Deepwood",
          "Crossroads",
          "Ridge",
          "Willowfen",
          "Outside",
        ].includes(quest.hint ?? "") ||
        quest.hint === "meetreed" ||
        quest.hint === "meetfarm") &&
      !tab &&
      !build &&
      !hero.dead;
    inventoryKey.hidden =
      !!hero.craft || hint !== "inventory" || !!tab || !!build || hero.dead;
    statuses.clear();
    const owner = state.players.find((a) => a.name === hero.zone);
    if (owner && !owner.offline)
      for (const b of owner.buildings) {
        const status = productionStatus(owner, b, state.t);
        if (status) statuses.set(b, status);
      }
    targets =
      build || tab || hero.dead
        ? new Map()
        : questTargets(state, hero, quest.gather, !!quest.tool || quest.picture==="branch");
    w = state;
    p = hero;
    mode = tab;
    placing = build;
    flipPlan = flipped;
    zoom = z;
    harvest.reset(hero.zone, state.t);
    for (const e of impacts)
      if (
        e.zone === hero.zone &&
        (e.owner === undefined || e.owner === hero.id) &&
        ((e.type !== "craft" && e.type !== "treasure") || e.player === hero.id)
      ) {
        if (e.type === "craft" && e.final && isTool(e.item))
          finished = {
            id: e.item,
            station: e.station,
            state: "done",
            progress: 1,
            until: performance.now() / 1000 + 1.6,
          };
        if (e.type === "latch")
          hinges.set(e.zone + "/" + e.x + "/" + e.y, performance.now() / 1000);
        if ((e.type === "harvest" || e.type === "pickup") && e.node !== undefined)
          harvest.add({...e,node:e.node},state.t);
        else fx.burst(e);
        if (e.type === "combat" || e.type === "hurt") showDamage(e);
      }
    const jobs = activeBadges(hero);
    if (jobs.length) finished = undefined;
    if (finished) jobs.push(finished);
    badges = jobs.map((job) => craftBadge(hero, job));
    for (const [i, b] of hero.buildings.entries()) {
      const order=b.industry?.queue[0];
      if(b.kind==="weaver" && order && !b.finished?.some(Boolean) && !badges.some(job=>job.site===b)){
        const status=industryStatus(hero,b);
        const badge=craftBadge(hero,{id:"basket",station:b.uid,progress:order.elapsed/industryRecipes.basket.ticks,
          state:status==="Working"||status.endsWith(" · Crafting")?"working":"paused"});
        badges.push({...badge,site:b,key:"weave-"+i});
      }
      const ready = b.finished?.find((s) => s);
      if (!ready || badges.some((job) => job.site === b)) continue;
      const id = ready.id === "handcart" ? "cart" : ready.id;
      const badge = craftBadge(hero, {
        id: id as CraftBadge["id"],
        state: "done",
        progress: 1,
        station: b.uid,
      });
      badges.push({ ...badge, site: b, key: "finished-" + i });
    }
  };
  return {
    render,
    highlightHome,
    gamepadAim, gamepadUse, chopPine, resetTarget, padDevice, releasePad,
    aim,
    cancelAim,
    repeatTarget,
    holdingTarget: () => !!targetPress,
    steeringHold: () => targetPress?.id===-1 && (combatPick(targetPress.key) || Object.hasOwn(resources,targetPress.key)),
    guardTarget: () => selected && combatPick(selected.k) ? selected.a : undefined,
  };
}
