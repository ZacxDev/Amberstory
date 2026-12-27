import { doors } from "../world.ts";
import { command, tick, collect } from "./route-input.ts";
import { handoff } from "./delegator.ts";
import { lots } from "../market.ts";
import { invitation } from "../recruitment.ts";
import { bronze } from "./bronze.ts";
import { addSoloNeighbor } from "../world.ts";
import { exerciseDiplomacy } from "./diplomacy.ts";
import { pioneer } from "./pioneer.ts";
import { animals, dens, provinces } from "../field-data.ts";
import { unattended } from "./town-study.ts";
import { preset } from "../playtest.ts";
import { plans, type World, type Kind } from "../world.ts";
import { objective } from "../journal.ts";
import { regions, region, trails } from "../geography.ts";
import { questIds } from "../quest-rewards.ts";
import { opening, gatherResin } from "./journeys.ts";
import { mossSpot } from "../rescue.ts";
import { tanTicks } from "../tanning.ts";

export type CampaignCheck = {
  id: string;
  title: string;
  status: "pass" | "fail" | "review" | "unknown";
  detail: string;
};

export type Policy = {
  tour: boolean;
  diplomacy: "rivalry" | "trade" | "neutral";
  challenge: boolean;
  rescue?: "beforeTower" | "afterTower";
  budget?: boolean;
  delegate?: boolean;
};
export const traditional: Policy = {
  rescue:"afterTower",
  tour: true,
  diplomacy: "rivalry",
  challenge: true,
};
export function route(
  w: World,
  built: Set<Kind>,
  policy: Policy = traditional,
) {
  beforeBronze(w, built, policy);
  if (policy.delegate) {
    const test = handoff(w);
    if (test.status !== "pass") throw Error(test.detail);
  }
  bronze(w, built);
  if (!policy.challenge) return;
  const p = w.players[0],
    { wait } = pioneer(w, built);
  const before = p.defenses;
  wait(1500, () => w.t >= p.shield);
  command(w, p, { op: "raid" });
  wait(3500, () => p.defenses > before);
  if (p.defenses === before)
    throw Error("Repel another raid after making a bronze axe");
}

// Approach by trail, fight using the ordinary interaction and claim the actual
// rescue gift. Leave no artificial HP, ammo or quest flags in a checkpoint.
function rescueMoss(w:World,built:Set<Kind>){
  const p=w.players[0], {travel,go,wait}=pioneer(w,built);
  travel("Outskirts");
  go("",mossSpot);
  for(let i=0;i<1600 && p.rescue.phase!=="saved";i++){
    if(p.dead || p.controlledCharacterId!==undefined)throw Error("Fell while protecting Moss");
    if(p.rescue.phase==="fighting")command(w,p,{op:"use"});
    tick(w);
  }
  if (p.rescue.phase!=="saved")throw Error("Complete both Moss waves");
  if(p.tutorial.bowPending || p.tutorial.arrowsPending)command(w,p,{op:"claimGift"});
  const bow=p.bag.findIndex(s=>s?.id==="bow");
  if(bow<0 || p.arrow<20)throw Error("Claim Moss’s bow and arrows");
  command(w,p,{op:"equip",key:"bow",i:bow});
  if(!p.equipped.ranged || !("equip_bow" in p.questHistory))throw Error("Equip Moss’s bow");
  wait(60,()=>p.cool<=w.t);
  travel("town");
}
export function beforeBronze(
  w: World,
  built: Set<Kind>,
  policy: Policy = traditional,
) {
  addSoloNeighbor(w, true);
  const p = w.players[0];
  function wait(n: number, done = () => false) {
    for (let i = 0; i < n && !done(); i++) tick(w);
  }
  function go(key: string, { x, y }: { x: number; y: number }) {
    command(w, p, { op: "go", key, x, y });
    wait(450, () => !p.target);
  }
  function build(key: Kind, x: number, y: number) {
    command(w, p, { op: "build", key, x, y });
    const j = p.projects.find((a) => a.kind === key);
    if (!j) throw Error("Place " + key);
    for (let i = 0; i < 900 && p.projects.includes(j); i++) {
      if (!p.target) command(w, p, { op: "go", key: "work-" + j.uid, x, y });
      tick(w);
    }
    if (p.projects.includes(j)) throw Error("Build " + key);
    if (p.buildings.some((b) => b.kind === key)) built.add(key);
    wait(40, () => w.t >= p.cool);
  }
  const { harvest, gather, assemble } = opening(w);
  harvest("tree", "wood");
  wait(30, () => !!p.questHistory.clear);
  build("rack", 0, -80);
  for (const k of ["flintStone", "grass", "grass"]) gather(k);
  gatherResin(w);
  assemble("spear", ["flake", "spearPoint", "plantCord"]);
  const boar = w.boars[0];
  go("boar-0", boar);
  for (let i = 0; i < 200 && boar.hp; i++) {
    command(w, p, { op: "use" });
    tick(w);
  }
  command(w, p, { op: "pickup" });
  command(w,p,{op:"processCarcass",key:"hide",i:p.activeCarcass});
  wait(160, () => !w.drops.some(d => d.id === p.activeCarcass && "processing" in d && d.processing === "hide"));
  if (p.hide < 2) throw Error("Collect hides");
  go("rack", { x: 0, y: -80 });
  for (let i = 0; i < 2; i++) {
    command(w, p, {
      op: "tan",
      key: "load",
      i: p.activeRack,
      x: p.bag.findIndex((a) => a?.id === "hide"),
    });
    wait(tanTicks);
    command(w, p, { op: "tan", key: "collect", i: p.activeRack });
  }
  if (p.leather < 2) throw Error("Collect leather");
  harvest("tree", "wood");
  build("tent", 0, 130);
  gather("grass");
  gather("grass");
  go("tent", { x: 0, y: 130 });
  command(w, p, { op: "furnish", key: "0-0", x: 0, y: 96 });
  go("Outside", doors(p, w).find(d => d.kind === "Outside")!);
  wait(150);
  go("herb", { x: 186, y: 196 });
  command(w, p, { op: "pickup" });
  wait(30);
  go("settler", { x: 344, y: 180 });
  command(w, p, { op: "welcome" });
  command(w, p, { op: "job", key: "food" });
  wait(1300, () => !!p.questHistory.forage);
  gather("grass");
  gather("grass");
  build("weaver", 210, 8);
  for (const kind of ["reed", "reed", "reed", "fern", "fern"]) gather(kind);
  go("weaver", { x: 210, y: 8 });
  command(w, p, { op: "craftBasket" });
  wait(150, () => !p.craft);
  collect(w, "basket");
  const fern = p.residents[0];
  for (let i = 0; i < 10 && !p.questHistory.basketGift; i++) {
    go("", fern);
    command(w, p, {
      op: "givePersonal",
      i: p.bag.findIndex((s) => s?.id === "basket"),
      x: -1,
      y: fern.id,
      key: "basket",
    });
  }
  if (policy.tour)
    for (const key of [
      "Outskirts",
      "Deepwood",
      "Ridge",
      "Crossroads",
      "Outskirts",
      "Home",
      "Willowfen",
      "Home",
    ]) {
      const exit = trails[region(p.zone)].find((t) => t.kind === key);
      if (!exit) throw Error("Missing trail to " + key);
      go(key, exit);
      if (key === "Outskirts") go("meetreed", { x: -170, y: -80 });
      if (region(p.zone) !== region(key)) throw Error("Travel to " + key);
    }
  develop(w, built, policy);
}

// One continuous solo run. Do not merge earned quests from prepared scenarios.
export function activeRun(policy: Policy) {
  const w = preset("fresh").world,
    p = w.players[0],
    start = w.t;
  const seed = w.terrain.seed;
  const initial = new Set(Object.keys(p.questHistory));
  let stop = "";
  const built = new Set<Kind>();
  try {
    route(w, built, policy);
  } catch (error) {
    stop = error instanceof Error ? error.message : "Unknown route failure";
  }
  const earned = questIds
    .filter((id) => !initial.has(id) && (p.questHistory[id] ?? -1) >= start)
    .sort((a, b) => p.questHistory[a]! - p.questHistory[b]!);
  const milestones = earned.map((id) => ({
    id,
    ticks: p.questHistory[id]! - start,
  }));
  return { w, p, start, seed, stop, built, earned, milestones };
}
export function campaign() {
  const { w, p, start, seed, stop, built, earned, milestones } =
    activeRun(traditional);
  const active = observe(w, built, stop, milestones);
  const checks: CampaignCheck[] = [];
  function check(
    id: string,
    title: string,
    status: CampaignCheck["status"],
    detail: string,
  ) {
    checks.push({ id: "campaign-" + id, title, status, detail });
  }
  const next = objective(p, w.t, w.drops, w).title;
  check(
    "route",
    "Fresh solo route",
    stop ? "fail" : "pass",
    "Seed " +
      seed +
      " · " +
      (w.t - start) +
      " ticks. " +
      (stop
        ? "Script stopped at " + stop + ". " + p.notice
        : "Route visits all six regions, builds a wall, crate and tower, then repels another raid after collecting a bronze axe. Rescue Moss and equip the bow.") +
      " Next objective: " +
      next +
      ".",
  );
  const axe = p.bag.some(
    (s) => s?.id === "axe" && s.gear?.material === "bronze",
  );
  check(
    "metal",
    "Bronze axe from a fresh start",
    axe && earned.includes("bronzeGear") ? "pass" : "unknown",
    "Bronze axe in pack: " +
      (axe ? "yes" : "no") +
      ". Bronze equipment quest earned: " +
      (earned.includes("bronzeGear") ? "yes" : "no") +
      ".",
  );
  check(
    "raid",
    "Repel raids before and after metallurgy",
    !stop && p.defenses >= 2 ? "pass" : "unknown",
    p.defenses +
      " raids repelled. The Ember Blade story defense is a separate quest. Story defense earned: " +
      (earned.includes("defense") ? "yes" : "no") +
      ".",
  );
  function coverage(
    id: string,
    title: string,
    all: string[],
    found: string[],
    unit: string,
  ) {
    const missing = all.filter((k) => !found.includes(k));
    check(
      id,
      title,
      missing.length ? "unknown" : "pass",
      all.length -
        missing.length +
        " of " +
        all.length +
        " " +
        unit +
        "." +
        (missing.length ? " Outstanding: " + missing.join(", ") + "." : ""),
    );
  }
  coverage(
    "quests",
    "All quests from one fresh start",
    questIds,
    earned,
    "earned",
  );
  coverage(
    "buildings",
    "Build every plan at least once",
    Object.keys(plans),
    [...built],
    "plans witnessed complete in this run",
  );
  coverage(
    "travel",
    "Visit every region",
    regions,
    p.discoveries.map(region),
    "areas visited",
  );
  coverage(
    "regional",
    "Complete every regional recognition objective",
    regions,
    p.field.claimed,
    "rewards claimed for home gathering, market delivery and guardian victories",
  );
  const species = [
    ...new Set([
      "rabbit",
      "deer",
      "boar",
      ...animals.map((a) => a.id),
      ...dens.map((d) => d.id),
    ]),
  ];
  coverage(
    "species",
    "Field guide sightings",
    species,
    p.field.seen,
    "species recorded",
  );
  coverage(
    "materials",
    "Regional materials",
    regions.flatMap((z) => provinces[z].goods),
    p.field.seen,
    "materials discovered",
  );
  coverage(
    "sets",
    "Regional gear collections",
    regions.flatMap((z) =>
      provinces[z].pieces.map((id) => provinces[z].set + "." + id),
    ),
    p.field.seen,
    "pieces recorded",
  );
  coverage(
    "victories",
    "Regional first victories",
    [...new Set(dens.map((d) => "won-" + d.id))],
    p.field.seen,
    "first victories",
  );
  const posts = Object.values(w.habitats.posts).filter(
    (post) => post.owner === p.id && post.stage === 3,
  );
  check(
    "areas",
    "Settle beyond Home Vale",
    posts.length ? "pass" : "unknown",
    "Home Vale plus " +
      posts.length +
      " fully settled outposts. At least one settled outpost is required.",
  );
  const rivals = w.players.filter((r) => r.id !== p.id);
  const pos = rivals.filter((r) => p.relations[r.id] > 0).length,
    neg = rivals.filter((r) => p.relations[r.id] < 0).length;
  check(
    "diplomacy",
    "Simultaneous positive and negative relationships",
    rivals.length < 2 ? "fail" : pos && neg ? "pass" : "unknown",
    rivals.length +
      (rivals.length === 1
        ? " other town in this solo world. "
        : " other towns in this solo world. ") +
      pos +
      " positive and " +
      neg +
      " negative. Two distinct neighbors are required. Empty relation slots do not represent towns.",
  );
  const elapsed = w.t - start;
  const town = p.residents.length ? unattended(w) : null;
  check(
    "town",
    "Independent town in this campaign",
    town ? (town.sustained ? "pass" : "review") : "unknown",
    town
      ? "Seven days without player actions after the route. " +
          town.roster.length +
          (town.roster.length === 1
            ? " starting resident. Food "
            : " starting residents. Food ") +
          town.start +
          " → " +
          p.storage.food +
          ". Ticks with hunger: " +
          town.shortage +
          ", shelter or safety issues: " +
          town.unsafe +
          ", roster changes: " +
          town.lost +
          ". Requires food delivery and meals, no destroyed buildings and no net food loss."
      : "No residents available for a seven-day trial.",
  );
  return { seed, checks, earned, milestones, next, elapsed, town, active };
}

// Capture before unattended time advances or changes the resident roster.
export function observe(
  w: World,
  built: Set<Kind>,
  stop: string,
  milestones: { id: string; ticks: number }[],
) {
  const p = w.players[0];
  return {
    seed: w.terrain.seed,
    elapsed: w.t,
    stop,
    milestones,
    plans: [...built],
    regions: regions.filter((z) => p.discoveries.map(region).includes(z)),
    residents: p.residents.length,
    raids: p.defenses,
    relations: p.relations.slice(1, 3),
    gold: p.gold,
    food: p.storage.food,
    hp: p.hp,
    skills: { ...p.skills },
    axe: p.bag.some((s) => s?.id === "axe" && s.gear?.material === "bronze"),
  };
}

function develop(w: World, built: Set<Kind>, policy: Policy) {
  const { build, ensure, go, wait, travel, store } = pioneer(w, built),
    p = w.players[0];
  ensure("wood", 12);
  ensure("stone", 6);
  command(w, p, { op: "wall" });
  build("bench");
  build("crate");
  store("rawSinew");
  if (policy.diplomacy === "rivalry") exerciseDiplomacy(w);
  if (policy.diplomacy === "trade") {
    const recruitCost =
      invitation(p, w.t, "reed").checks.find((c) => c.picture === "gold")
        ?.needed ?? 0;
    for (const i of [1, 2]) {
      // Reserve the invitation cost after the two planned timber sales.
      if (policy.budget && p.gold - 10 + 2 * lots.wood.sell < recruitCost)
        break;
      const before = p.relations[i];
      command(w, p, { op: "trade", i });
      if (p.relations[i] <= before)
        throw Error("Trade with " + w.players[i].name + " · " + p.notice);
    }
  }
  const i = w.boars.findIndex((a) => a.zone === p.name && a.hp > 0);
  const boar = w.boars[i];
  go("boar-" + i, boar);
  for (let j = 0; j < 250 && boar.hp; j++) {
    command(w, p, { op: "use" });
    tick(w);
  }
  command(w, p, { op: "pickup" });
  command(w,p,{op:"processCarcass",key:"hide",i:p.activeCarcass});
  wait(160, () => !w.drops.some(d => d.id === p.activeCarcass && "processing" in d && d.processing === "hide"));
  go(
    "rack",
    p.buildings.find((b) => b.kind === "rack")!,
  );
  for (let j = 0; j < 2; j++) {
    command(w, p, {
      op: "tan",
      key: "load",
      i: p.activeRack,
      x: p.bag.findIndex((a) => a?.id === "hide"),
    });
    wait(tanTicks);
    command(w, p, { op: "tan", key: "collect", i: p.activeRack });
  }
  build("tent");
  const required =
    invitation(p, w.t, "reed").checks.find((c) => c.picture === "gold")
      ?.needed ?? 0;
  const batches = policy.budget
    ? Math.max(2, Math.ceil((required - p.gold) / lots.wood.sell))
    : 2;
  ensure("wood", lots.wood.amount * batches);
  travel("Crossroads");
  for (let j = 0; j < batches; j++)
    command(w, p, { op: "fieldSell", key: "wood" });
  travel("town");
  ensure("food", 10);
  travel("Outskirts");
  go("meetreed", { x: -170, y: -80 });
  command(w, p, { op: "recruit", key: "reed" });
  if (!p.questHistory.reed) {
    const missing = invitation(p, w.t, "reed")
      .checks.filter((c) => !c.met)
      .map((c) => c.label + " " + c.current + " / " + c.needed);
    throw Error("Recruit Reed · " + (missing.join(", ") || p.notice));
  }
  travel("town");
  command(w, p, { op: "job", key: "guard", i: p.residents[1].id });
  wait(700, () => !!p.questHistory.patrol);
  if (policy.rescue === "beforeTower") rescueMoss(w,built);
  build("tower");
  if (policy.rescue === "afterTower") {
    // Refill from town food after the quarry trip, before the rescue.
    while(p.hp<100 && p.food+p.storage.food>=4){
      const prior=p.hp;
      command(w,p,{op:"eat"});
      if(p.hp===prior)break;
    }
    rescueMoss(w,built);
  }
  if (!p.wallHP || !built.has("crate") || !built.has("tower"))
    throw Error("Prepare wall, crate and tower before metallurgy");
  if (policy.challenge) {
    command(w, p, { op: "raid" });
    wait(3000, () => p.defenses > 0);
    if (!p.defenses) throw Error("Repel raid");
  }
  store("rawSinew");
}

// The builder route, played as far as handing the settlement over to Fern.
export function delegator(): CampaignCheck {
  const w = preset("fresh").world;
  try {
    beforeBronze(w, new Set(), {
      tour: false,
      diplomacy: "neutral",
      challenge: false,
    });
    return handoff(w);
  } catch (error) {
    return {
      id: "delegator",
      title: "Delegator",
      status: "review",
      detail: "Builder route stalled · " + String(error),
    };
  }
}
