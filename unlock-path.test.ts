import assert from "node:assert/strict";
import test from "node:test";
import { openContainer } from "./storage.ts";
import { activities, questSeen } from "./field-book.ts";
import { catalogGoal, guideGoal, nextCraft } from "./catalog-guide.ts";
import { recipeGoal, recipeTarget } from "./craft-guide.ts";
import { industryRecipes } from "./industry.ts";
import { isMaterial, type Material } from "./inventory.ts";
import { objective, questTargets } from "./journal.ts";
import { preset, scenarios, type Scenario } from "./playtest.ts";
import { freshWorld, walker } from "./progression-quantities.ts";
import { assembleTool } from "./axe-model.ts";
import { withTools } from "./tool-fixture.ts";
import { completeQuest, prize, type QuestId } from "./quest-rewards.ts";
import { inspectRecipe } from "./recipe-book.ts";
import { contacts, hostSpot } from "./rooms.ts";
import { mossCamp, rescueVictory } from "./tutorial.ts";
import { outline, passed, pathGuide, reached, recipeBook, resolvePath, targetName, targets, type Step } from "./unlock-path.ts";
import { contactRules } from "./unlock-rules.ts";
import { homeOptions } from "./residents.ts";
import { equippedMelee } from "./weapons.ts";
import { command, hostActive, type Kind, type World } from "./world.ts";

const panels = ["fields","town", "map", "questlog", "inventory", "build", "nature", "townPage:armory", "townPage:storage", "home"];
const lead = (w: World, id: string) => {
  const guide = pathGuide(w, w.players[0], id);
  const { goal, next } = guide;
  const marked = !!goal.hint || goal.gather.length > 0 || !!goal.plan;
  return { ...guide, marked, usable: marked || panels.includes(goal.action) || !!next?.entry || !!next?.open };
};

test("every goal leads to something to do now, and looking changes nothing", () => {
  const all = targets();
  assert.equal(new Set(all).size, all.length);
  assert.ok(all.length > 280, String(all.length));
  assert.equal(all.filter((id) => recipeBook().byId.has(id)).length, 180);
  for (const id of all) assert.ok(targetName(id), id);
  assert.equal(targetName("job-idle"), undefined);
  assert.equal(targetName("typo-axe"), undefined);

  for (const name of ["fresh", "forage", "rescue", "archery", "artisans", "town", "build"] as Scenario[]) {
    const w = preset(name).world, before = JSON.stringify(w);
    for (const id of all) {
      const { usable, next, goal, steps } = lead(w, id);
      if (!next) {
        assert.ok(reached(w.players[0], id) || passed(w.players[0], id.slice(6) as QuestId), `${name}: ${id} has no step and is not done`);
        continue;
      }
      assert.ok(goal.tip && next.label, `${name}: ${id}`);
      assert.ok(usable, `${name}: ${id} · ${goal.tip}`);
      assert.equal(new Set(steps.map((s) => s.id)).size, steps.length, `${name}: ${id} repeats a step`);
      if (name === "fresh") assert.notEqual(next.id, id, id + " cannot be the first thing on a fresh save");
    }
    assert.equal(JSON.stringify(w), before, name);
  }
});

test("a new save is led to the first tool, never to a workshop that is not there", () => {
  const w = preset("fresh").world, p = w.players[0];
  const ids = (id: string) => resolvePath(p, id).steps.map((s) => s.id);
  for (const id of ["station-ironBar", "station-bronzeAxe", "station-arrow", "job-guard", "person-forge", "plan-jeweler"]) {
    const { goal, next } = lead(w, id);
    assert.equal(next!.id, "tool-axe", id);
    assert.equal(goal.reward, "gather_axe", id);
    assert.ok(goal.gather.length, id);
  }
  const iron = ids("station-ironBar"), at = (id: string) => {
    assert.ok(iron.includes(id), id);
    return iron.indexOf(id);
  };
  const order = ["tool-axe", "tool-hammer", "build-rack", "quest-fern", "quest-patrol", "quest-ember", "build-forge",
    "quest-smith", "build-furnace", "make-station-bronze", "tier-furnace-3", "make-station-ironBloom", "make-station-ironBar"];
  assert.deepEqual([...order].sort((a, b) => at(a) - at(b)), order);
  assert.ok(ids("station-bronzeAxe").includes("quest-patrol"));
  // The workshop recipes that never mentioned a missing workshop.
  const bronze = guideGoal(p, recipeTarget("bronzeAxe", p)!, w);
  assert.equal(bronze.reward, "gather_axe");
  assert.match(recipeGoal(p, recipeTarget("bronzeAxe", p)!, w).tip, /Mine tin/); // What it said before.
  for (const [k, r] of Object.entries(industryRecipes)) {
    const steps = ids("station-" + k);
    assert.ok(steps.includes("build-" + r.kind), k + " leaves out its workshop");
    if (r.level > 1) assert.ok(steps.includes(`tier-${r.kind}-${r.level}`), k + " leaves out its tier");
  }
});

test("hand-off: a quest step gives the journal's own directions", () => {
  let checked = 0;
  for (const name of Object.keys(scenarios) as Scenario[]) {
    const w = preset(name).world, p = w.players[0];
    if (!p.campaign || p.tutorial.legacy || p.zone !== p.name) continue;
    const own = objective(p, w.t, w.drops, w, "settlement");
    if (!own.reward || own.reward in p.questHistory) continue;
    const { goal, next } = pathGuide(w, p, "quest-" + own.reward);
    if (!next?.quest) continue; // A tool or building, which has its own directions.
    checked++;
    assert.equal(goal.title, own.title, name);
    assert.deepEqual(goal.steps, own.steps, name);
    assert.equal(goal.reward, own.reward, name);
  }
  assert.ok(checked > 10, String(checked));
});

test("undiscovered people, quests and places stay hidden, and the next step is always named", () => {
  for (const name of ["fresh", "forage", "rescue", "archery", "town"] as Scenario[]) {
    const w = preset(name).world, p = w.players[0];
    const items = activities(p, w.t, objective(p, w.t, w.drops, w), w);
    const seen = (id: QuestId) => questSeen(p, items, id);
    const names = contacts.filter((c) => !p.discoveries.includes(c.zone + ".meet" + c.kind) &&
      !p.recruits.includes(c.kind) && !p.specialists.includes(c.kind)).map((c) => c.name);
    for (const id of targets()) {
      const path = pathGuide(w, p, id), rows = outline(p, path, seen);
      if (!path.next) continue;
      assert.equal(rows[0].label, path.next.label, id);
      assert.equal(rows.reduce((n, r) => n + Math.max(1, r.hidden), 0), path.steps.length, id);
      const later = rows.slice(1).map((r) => r.label).join(" · ");
      for (const person of names.filter((n) => n !== "Reed" || !("explore" in p.questHistory)))
        assert.ok(!new RegExp("\\b" + person + "\\b(?!’s F)").test(later), `${name}: ${id} names ${person}`);
      for (const s of path.steps.slice(1))
        if (s.quest && !seen(s.quest)) assert.ok(!later.includes(prize(s.quest).title), `${name}: ${id} names ${s.quest}`);
    }
  }
  const w = preset("fresh").world, p = w.players[0];
  assert.ok(outline(p, pathGuide(w, p, "station-ironBar"), () => false).some((r) => r.label === "Not discovered yet" && r.hidden > 1));
});

test("work under way, finished trays and stock at home shorten the path", () => {
  const w = preset("archery").world, p = w.players[0];
  const ids = (id: string) => resolvePath(p, id).steps.map((s) => s.id);
  assert.ok(ids("station-arrow").includes("make-station-arrowShaft"));
  p.storage.arrowShaft = 1;
  assert.ok(!ids("station-arrow").includes("make-station-arrowShaft"));
  p.storage.arrowShaft = 0;
  p.buildings.find((b) => b.kind === "bench")!.finished = [{ id: "arrowShaft", amount: 1 }];
  assert.equal(ids("station-arrow")[0], "collect-arrowShaft");
  assert.equal(nextCraft(p, recipeBook().byId.get("station-arrow")!).step.key, "arrowShaft");
  // One batch of bronze serves both the upgrades and the axe.
  const bronze = resolvePath(p, "station-bronzeAxe").steps.filter((s) => s.id === "make-station-bronze");
  assert.deepEqual(bronze.map((s) => s.amount), [1]);
  // Away from home the way back comes first.
  p.zone = "Outskirts";
  assert.equal(catalogGoal(p, w, recipeBook().byId.get("station-arrow")!).hint, "Home");
});

test("quick enough to work out on every frame", () => {
  const w = preset("fresh").world, p = w.players[0], all = targets();
  for (const id of all) pathGuide(w, p, id);
  const start = performance.now();
  for (const id of all) pathGuide(w, p, id);
  const each = (performance.now() - start) / all.length;
  console.log(each.toFixed(2) + " ms for each goal");
  assert.ok(each < 5, String(each));
});

// Plays a goal from a fresh save by doing only what the guide names next, with
// the game's own commands. Fights are assumed won and birds come plucked.
function follow(w: World, goals: string[]) {
  const g = walker(w), { p } = g, done: string[] = [];
  const reedAt = contacts.find((c) => c.kind === "reed")!;
  const near = (kind: string) => w.nodes.find((n) => n.zone === p.name && n.kind === kind && !n.ready)!;
  const quest: Partial<Record<QuestId, () => void>> = {
    tree: () => g.harvest(near("tree")),
    rock: () => g.harvest(near("rock")),
    bedroll: () => g.furnish("tent", 0),
    fern: () => void g.invite("settler"),
    job: () => g.assign("food", p.residents[0].id),
    basketCraft: () => g.make("basket"),
    basketGift: () => {
      g.live(3000, () => !p.residents[0].escort, "Fern to settle in");
      g.at(p.name, p.residents[0]); g.act({ op: "giveBasket", i: p.residents[0].id });
    },
    forage: () => g.live(6000, () => "forage" in p.questHistory, "food"),
    explore: () => {
      g.at(reedAt.zone, reedAt);
      g.act({ op: "go", key: "meetreed", x: reedAt.x, y: reedAt.y });
      g.live(5, () => "explore" in p.questHistory, "meet Reed");
    },
    reed: () => void g.invite("reed"),
    patrol: () => {
      g.assign("guard", p.tutorial.guardId);
      g.live(6000, () => "patrol" in p.questHistory, "patrol");
    },
    firstGear: () => g.make(p.buildings.some((b) => b.kind === "haft") ? "stoneSpear" : "wildwoodHat"),
    rescue: () => { p.rescue.phase = "saved"; rescueVictory(w, p); },
    equip_bow: () => completeQuest(w, p, "equip_bow"),
    volley: () => completeQuest(w, p, "volley"),
    moss: () => {
      g.at(p.name, mossCamp);
      g.act({ op: "go", key: "moss", ...mossCamp });
      g.live(5, () => p.interaction === "moss", "meet Moss");
      g.act({ op: "inviteMoss" });
    },
    arrowCraft: () => g.make("arrow"),
    arrowDelivery: () => {
      const tent = p.buildings.find((b) => b.kind === "tent")!, pouch = tent.placed!.findIndex((f) => f.index === 1);
      g.at(p.name + "/tent", tent.placed![pouch], tent.uid);
      openContainer(w, p, tent.uid!, pouch);
      g.act({ op: "store", key: "arrow", i: p.bag.findIndex((s) => s?.id === "arrow"), x: -1, y: 10 });
    },
    fletcher: () => {
      g.assign("fletcher", p.tutorial.fletcherId);
      g.live(5, () => "fletcher" in p.questHistory, "fletcher");
    },
    pip: () => void g.invite("farm"),
    farm: () => g.plant(),
    produce: () => g.confirmPlot(),
    farmer: () => { g.at(p.name, { x: 0, y: 65 }); g.act({ op: "assign", key: "farm" }); },
    harvest: () => g.live(12000, () => "harvest" in p.questHistory, "harvest"),
    ember: () => void g.invite("forge"),
    smith: () => { g.at(p.name, { x: 0, y: 65 }); g.act({ op: "assign", key: "forge" }); },
    visit: () => talk(),
    ore: () => g.want({ ore: 4 }),
    blade: () => talk(),
  };
  function talk() {
    const b = p.buildings.find((s) => s.kind === "forge")!;
    g.at(p.name + "/forge", hostSpot, b.uid);
    g.live(6000, () => hostActive(p, "forge"), "Ember at the forge");
    g.act({ op: "quest" });
  }
  const total = (k: string) => p[k as Material] + p.storage[k as Material];
  function play(step: Step) {
    const [kind, ...rest] = step.id.split("-"), key = rest.join("-");
    const entry = step.entry;
    if (entry && (kind === "make" || kind === "build")) {
      // Whatever is still missing must be on the step's own shopping list.
      const s = inspectRecipe(p, entry);
      assert.notEqual(s.status, "locked", step.id + " · " + s.reason);
      for (const k of Object.keys(s.inputs))
        if (total(k) < s.inputs[k]) assert.ok(step.gather.includes(k as Material), `${step.id} never mentioned ${k}`);
    }
    if (kind === "tool") return g.assemble(key as "axe");
    if (kind === "build") return g.build(key as Kind);
    if (kind === "tier") return g.build(rest[0] as Kind, true);
    if (kind === "furnish") return g.furnish(rest[0] as Kind, Number(rest[1]));
    if (kind === "find") {
      if (key === "flightFeather") return void (p.flightFeather += step.amount);
      return g.want({ [key]: p[key as Material] + step.amount });
    }
    if (kind === "make") {
      if (entry!.site === "forge") g.live(6000, () => hostActive(p, "forge"), "Ember at the forge");
      if (entry!.family === "station") return g.make(entry!.key);
      assert.ok(isMaterial(entry!.output));
      return g.want({ [entry!.output]: p[entry!.output] + 1 });
    }
    if (kind === "person" && key === "fletcher") return void g.invite("settler");
    if (kind === "job") return g.assign(key, p.residents.find((r) => !r.specialty && r.job !== "guard" && r.job !== "archer")!.id);
    const act = quest[step.quest!];
    assert.ok(act, "No way to play " + step.id);
    act();
    assert.ok(step.quest! in p.questHistory, `${step.id} was not earned · ${p.notice}`);
  }
  for (const id of goals) {
    const last = resolvePath(p, id).steps.at(-1)!.id;
    let before = "";
    for (let i = 0; ; i++) {
      assert.ok(i < 160, `${id} goes round in circles: ${done.slice(-6).join(", ")}`);
      const { next, steps, goal } = pathGuide(w, p, id);
      if (!next) break;
      const state = steps.map((s) => s.id + s.amount).join();
      assert.notEqual(state, before, `${id} stands still at ${next.id} · ${p.notice}`);
      before = state;
      assert.ok(goal.tip);
      g.run(next.id, [], () => play(next));
      done.push(next.id);
      if (steps.length === 1 && next.id === last) break;
    }
  }
  return { w, p, done };
}

test("following the guide from a fresh save makes arrows, hires a fletcher, casts a bronze axe, recruits Ember and forges iron", () => {
  const { p, done } = follow(freshWorld(), ["station-arrow", "job-fletcher", "station-bronzeAxe", "person-forge", "station-ironBar", "plan-jeweler"]);
  assert.ok(p.residents.some((r) => r.job === "fletcher"));
  assert.ok(p.bag.some((s) => s?.id === "axe" && s.gear?.material === "bronze") || p.wornGear.axe?.material === "bronze");
  assert.ok(p.specialists.includes("forge"));
  assert.ok(p.buildings.some((b) => b.kind === "jeweler"));
  assert.ok(done.includes("make-station-ironBar"));
  assert.ok(done.length > 50, String(done.length));
});

test("each of those can also be the first and only goal", () => {
  const bronze = follow(freshWorld(), ["station-bronzeAxe"]).p;
  assert.ok(!("rescue" in bronze.questHistory), "bronze needs no archer");
  const forge = follow(freshWorld(), ["station-ironBar"]).p;
  assert.ok(forge.ironBar + forge.storage.ironBar > 0);
  assert.ok(contactRules.forge.quest! in forge.questHistory);
});

// The next three were found by atlas-tools/autoplay.ts, which plays by these
// directions with no shortcuts.
test("fighting with the axe does not hide the spear lessons", () => {
  const { w, p } = follow(freshWorld(), ["quest-rack"]);
  command(w, p, { op: "selectMelee", key: "axe" });
  assert.equal(equippedMelee(p), "axe");
  assert.ok(!("craft_spear" in p.questHistory));
  for (const id of ["quest-gather_spear", "quest-craft_spear", "quest-equip_spear"])
    assert.equal(resolvePath(p, id).steps.at(-1)?.id, "tool-spear", id);
});

test("fetching grass from the next region does not send the player straight back", () => {
  const { w, p } = walker(freshWorld());
  withTools(p, ["axe", "pickaxe"]);
  const mow = (zone: string) => { for (const n of w.nodes) if (n.zone === zone && n.kind === "grass") n.ready = 1e6; };
  mow(p.name);
  Object.assign(p, { wood: 1, stone: 1 });
  const guide = () => pathGuide(w, p, "hand-hammer").goal;
  assert.equal(guide().hint, "Outskirts");
  p.zone = "Outskirts";
  assert.deepEqual([guide().hint, guide().gather], [undefined, ["fiber"]]);
  p.fiber = 2; // Cord is twisted by hand, wherever the player stands.
  assert.equal(guide().hint, "inventory");
});

test("a worn-out pickaxe is mended before the guide asks for stone", () => {
  const { w, p } = walker(freshWorld());
  withTools(p, ["axe", "pickaxe", "hammer"]);
  p.toolCondition.pickaxe = assembleTool("pickaxe", "plantCord");
  p.toolCondition.pickaxe.hp = p.toolCondition.pickaxe.parts!.cord.hp = 0;
  for (const n of w.nodes) if (n.zone === p.name && n.kind === "pebble") n.ready = 1e6;
  assert.ok(w.nodes.some((n) => n.zone === p.name && n.kind === "rock" && !n.ready));
  p.wood = 20;
  p.cleared.tree = 2;
  const { goal, next } = pathGuide(w, p, "plan-rack");
  assert.equal(next!.id, "build-rack");
  assert.deepEqual([goal.title, goal.tool, goal.gather], ["Repair your pickaxe", "pickaxe", ["fiber"]]);
  // Stone has run out locally but the grass for a new cord is still here.
  for (const n of w.nodes) if (n.zone === p.name && n.kind === "rock") n.ready = 1e6;
  const remote = pathGuide(w, p, "plan-rack").goal;
  assert.deepEqual([remote.tool,remote.gather], ["pickaxe", ["fiber"]]);
});

test("a few pebbles at home do not hide the rocks of the next region", () => {
  const { w, p } = walker(freshWorld());
  withTools(p);
  Object.assign(p, { wood: 20 });
  p.cleared.tree = 2;
  for (const n of w.nodes) if (n.zone === p.name && n.kind === "rock") n.ready = 1e9;
  assert.ok(w.nodes.some((n) => n.zone === p.name && n.kind === "pebble" && !n.ready));
  assert.equal(questTargets(w, p, ["stone"]).size, 0); // A working pickaxe passes pebbles by.
  assert.equal(pathGuide(w, p, "plan-rack").goal.hint, "Outskirts");
});

test("supplies for a building are gathered where they are, not marched past", () => {
  const { w, p } = walker(freshWorld());
  withTools(p);
  p.wood = 20;
  p.cleared.tree = 2;
  for (const n of w.nodes) if (n.zone === p.name && n.kind === "rock") n.ready = 1e9;
  const guide = () => pathGuide(w, p, "plan-rack").goal;
  assert.equal(guide().hint, "Outskirts");
  p.zone = "Outskirts";
  assert.deepEqual([guide().hint, guide().gather], [undefined, ["stone"]]);
  p.stone = 2;
  assert.equal(guide().hint, "Home");
  // The same for a tool.
  Object.assign(p, { stone: 0, fiber: 2, zone: p.name });
  delete p.equipped.hammer;
  for (const n of w.nodes) if (n.zone === p.name && n.kind === "pebble") n.ready = 1e9;
  assert.equal(pathGuide(w, p, "hand-hammer").goal.hint, "Outskirts");
  p.zone = "Outskirts";
  assert.ok(pathGuide(w, p, "hand-hammer").goal.gather.includes("stone"));
});

test("a quest that needs grass leads to where it still grows", () => {
  const { w, p } = follow(freshWorld(), ["quest-firstGear"]);
  completeQuest(w, p, "practice");
  p.zone = p.name;
  p.fiber = p.storage.fiber = p.binding = p.storage.binding = 0;
  for (const n of w.nodes) if (n.zone === p.name && n.kind === "grass") n.ready = 1e9;
  assert.ok(w.nodes.some((n) => n.zone === "Outskirts" && n.kind === "grass" && !n.ready));
  const { goal, next } = pathGuide(w, p, "quest-repair");
  assert.deepEqual([next!.id, goal.reward, goal.hint], ["quest-repair", "repair", "Outskirts"]);
});

test("a cottage bed and hearth do not wait for the watch to be complete", () => {
  const { w, p } = follow(freshWorld(), ["quest-patrol", "quest-house"]);
  assert.ok(!("fletcher" in p.questHistory));
  assert.equal(resolvePath(p, "quest-bed").steps.at(-1)?.id, "furnish-house-0");
  assert.equal(resolvePath(p, "quest-hearth").steps.at(-1)?.id, "furnish-house-1");
  p.storage.plank += 9; p.storage.leather += 3; p.storage.stone += 9; p.storage.wood += 9;
  assert.match(pathGuide(w, p, "quest-bed").goal.tip, /Enter the cottage/);
  follow(w, ["quest-bed", "quest-hearth"]);
  assert.ok("bed" in p.questHistory && "hearth" in p.questHistory);
});

test("the way to a specialist does not turn back halfway", () => {
  const { w, p } = follow(freshWorld(), ["quest-volley", "quest-farm"]);
  p.food = 20;
  const spare = p.buildings.find((b) => b.kind === "tent")!;
  while (resolvePath(p, "quest-pip").steps.length > 1) p.buildings.push({ ...spare, uid: p.nextSite++, x: p.nextSite * 40 - 400, placed: spare.placed!.map((f) => ({ ...f })) });
  for (const [zone, hint] of [[p.name, "Outskirts"], ["Outskirts", "Crossroads"], ["Crossroads", "meetfarm"]]) {
    p.zone = zone;
    assert.equal(pathGuide(w, p, "quest-pip").goal.hint, hint, zone);
  }
});

test("Ember needs a bed nobody sleeps in", () => {
  const { p } = follow(freshWorld(), ["quest-fletcher", "quest-harvest", "quest-bed", "quest-hearth"]);
  const house = p.buildings.find((b) => b.kind === "house")!;
  const beds = () => homeOptions(p).find((h) => h.cottage)!.free;
  for (const r of p.residents) if (beds()) r.home = house.uid!;
  assert.equal(beds(), 0);
  const ids = () => resolvePath(p, "quest-ember").steps.map((s) => s.id);
  assert.deepEqual(ids().slice(-2), ["furnish-house-0", "quest-ember"]);
  house.placed!.push({ x: 0, y: 200, index: 0, flip: false });
  assert.deepEqual(ids(), ["quest-ember"]);
  // A free cottage bed still wants its own hearth.
  house.placed = house.placed!.filter((f) => f.index !== 1);
  p.buildings.push({ ...house, uid: p.nextSite++, placed: [{ x: 0, y: 200, index: 1, flip: false }] });
  assert.deepEqual(ids().slice(-2), ["furnish-house-1", "quest-ember"]);
});

test("ironstone is looked for in the next region once Whisperwood is mined out", () => {
  const { w, p } = follow(freshWorld(), ["quest-visit"]);
  for (const n of w.nodes) if (n.zone === "Deepwood" && n.kind === "ore") n.ready = 1e9;
  const way = [p.name, "Outskirts", "Deepwood", "Ridge"].map((zone) => {
    p.zone = zone;
    const { next, goal } = pathGuide(w, p, "quest-ore");
    assert.deepEqual([next!.id, goal.reward], ["quest-ore", "ore"]);
    return goal.hint ?? goal.gather.join();
  });
  assert.equal(way.at(-2), "Ridge");
  assert.equal(way.at(-1), "ore");
  assert.ok(!way.includes(""));
});

test("pebbles on a shelf count as stone, for the journal and the guide alike", () => {
  const { w, p } = follow(freshWorld(), ["quest-fern"]);
  for (const n of w.nodes) if (n.zone === p.name && ["rock", "pebble"].includes(n.kind)) n.ready = 1e9;
  Object.assign(p, { wood: 20, stone: 0, zone: p.name });
  Object.assign(p.storage, { stone: 0, pebble: 2, wood: 0 });
  delete p.equipped.pickaxe;
  const guide = () => pathGuide(w, p, "plan-rack");
  assert.deepEqual([guide().next!.id, guide().next!.gather], ["build-rack", []]);
  assert.deepEqual([guide().goal.plan, guide().goal.gather, guide().goal.hint], ["rack", [], undefined]);
});

test("a site is only left to a builder when there is one", () => {
  const { p } = follow(freshWorld(), ["quest-fern"]);
  const { hammer } = p.toolCondition;
  for (const part of Object.values(hammer!.parts!)) part.hp = 0;
  hammer!.hp = 0;
  const mending = () => resolvePath(p, "plan-weaver").steps.some((s) => s.id === "tool-hammer");
  assert.ok(mending(), "nobody else can build");
  p.residents[0].job = "build";
  assert.ok(!mending(), "the builder can");
});

test("another Produce shelf can still be a goal after the farm lesson", () => {
  const p = preset("forge").world.players[0];
  assert.ok("produce" in p.questHistory);
  assert.equal(resolvePath(p, "room-farm-2").steps.at(-1)?.id, "furnish-farm-2");
});

test("the first field asks for the wood its hoe still needs before planting", () => {
  const w = freshWorld(5174), p = w.players[0];
  p.questHistory.patrol = 1;
  p.buildings.push({ kind: "bench", x: 0, y: 0, level: 1, uid: 1 });
  Object.assign(p, { flake: 2, plantCord: 1, wood: 1 });
  const last = () => pathGuide(w, p, "quest-farm").steps.at(-1)!;
  assert.equal(last().id, "quest-farm");
  assert.deepEqual(last().guide(w).gather, ["wood"]);
  p.wood = 2;
  assert.deepEqual(last().guide(w).gather, []);
});
