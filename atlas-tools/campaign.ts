import { bronze } from "./bronze.ts";
import { addSoloNeighbor } from "../world.ts";
import { exerciseDiplomacy } from "./diplomacy.ts";
import { pioneer } from "./pioneer.ts";
import { animals, dens, provinces } from "../field-data.ts";
import { unattended } from "./town-study.ts";
import { collect } from "../exchange-fixture.ts";
import { preset } from "../playtest.ts";
import { command, tick, plans, type World, type Kind } from "../world.ts";
import { objective } from "../journal.ts";
import { regions, region, trails } from "../geography.ts";
import { questIds } from "../quest-rewards.ts";
import { opening } from "./journeys.ts";
import { tanTicks } from "../tanning.ts";

export type CampaignCheck = {
  id: string;
  title: string;
  status: "pass" | "fail" | "review" | "unknown";
  detail: string;
};

export function route(w: World, built: Set<Kind>) {
  beforeBronze(w, built);
  bronze(w, built);
  const p = w.players[0],
    { wait } = pioneer(w, built);
  const before = p.defenses;
  wait(1500, () => w.t >= p.shield);
  command(w, p, { op: "raid" });
  wait(3500, () => p.defenses > before);
  if (p.defenses === before)
    throw Error("Repel another raid after making a bronze axe");
}
export function beforeBronze(w: World, built: Set<Kind>) {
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
  assemble("spear", ["flake", "spearPoint", "plantCord"]);
  const boar = w.boars[0];
  go("boar-0", boar);
  for (let i = 0; i < 200 && boar.hp; i++) {
    command(w, p, { op: "use" });
    tick(w);
  }
  command(w, p, { op: "pickup" });
  wait(50, () => p.hide >= 2);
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
  command(w, p, { op: "home" });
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
  for (const key of [
    "Outskirts",
    "Deepwood",
    "Ridge",
    "Crossroads",
    "Willowfen",
    "Home",
  ]) {
    const exit = trails[region(p.zone)].find((t) => t.kind === key);
    if (!exit) throw Error("Missing trail to " + key);
    go(key, exit);
    if (key === "Outskirts") go("meetreed", { x: -170, y: -80 });
    if (region(p.zone) !== region(key)) throw Error("Travel to " + key);
  }
  develop(w, built);
}

// One continuous solo run. Do not merge earned quests from prepared scenarios.
export function campaign() {
  const w = preset("fresh").world,
    p = w.players[0],
    start = w.t;
  const seed = w.terrain.seed;
  const initial = new Set(Object.keys(p.questHistory));
  const checks: CampaignCheck[] = [];
  function check(
    id: string,
    title: string,
    status: CampaignCheck["status"],
    detail: string,
  ) {
    checks.push({ id: "campaign-" + id, title, status, detail });
  }
  let stop = "";
  const built = new Set<Kind>();
  try {
    route(w, built);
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
        : "Route visits all six regions, builds a wall, crate and tower, then repels another raid after collecting a bronze axe.") +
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
  return { seed, checks, earned, milestones, next, elapsed, town };
}

function develop(w: World, built: Set<Kind>) {
  const { build, ensure, go, wait, travel, store } = pioneer(w, built),
    p = w.players[0];
  ensure("wood", 12);
  ensure("stone", 6);
  command(w, p, { op: "wall" });
  build("bench");
  build("crate");
  store("rawSinew");
  exerciseDiplomacy(w);
  const i = w.boars.findIndex((a) => a.zone === p.name && a.hp > 0);
  const boar = w.boars[i];
  go("boar-" + i, boar);
  for (let j = 0; j < 250 && boar.hp; j++) {
    command(w, p, { op: "use" });
    tick(w);
  }
  command(w, p, { op: "pickup" });
  wait(30);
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
  ensure("wood", 20);
  travel("Crossroads");
  for (let j = 0; j < 2; j++) command(w, p, { op: "fieldSell", key: "wood" });
  travel("town");
  ensure("food", 10);
  travel("Outskirts");
  go("meetreed", { x: -170, y: -80 });
  command(w, p, { op: "recruit", key: "reed" });
  if (!p.questHistory.reed) throw Error("Recruit Reed");
  travel("town");
  command(w, p, { op: "job", key: "guard", i: p.residents[1].id });
  wait(700, () => !!p.questHistory.patrol);
  build("tower");
  if (!p.wallHP || !built.has("crate") || !built.has("tower"))
    throw Error("Prepare wall, crate and tower before metallurgy");
  command(w, p, { op: "raid" });
  wait(3000, () => p.defenses > 0);
  if (!p.defenses) throw Error("Repel raid");
  store("rawSinew");
}
