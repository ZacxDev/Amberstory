import test from "node:test";
import assert from "node:assert/strict";
import { world, command, tick, travel } from "./world.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import {
  stagePoints,
  duration,
  constructionWork,
  hammerPoints,
  projectAction,
} from "./construction.ts";
import { grantKit, grantWorkerTool, toolType } from "./armory.ts";
import { syncStorage } from "./storage.ts";
import {
  buildBlocker,
  residentHelp,
  residentAlerts,
  visibleStatus,
} from "./resident-help.ts";
import { rollGear } from "./gear.ts";
import { testBuilder, withTools } from "./tool-fixture.ts";
import { explored, visibleRegions } from "./fog.ts";
import { route } from "./geography.ts";

test("Only visited terrain can appear on a map or serve as a route shortcut", () => {
  const run = preset("explore"),
    p = run.world.players[0];
  assert.deepEqual(visibleRegions(p), ["town"]);
  p.discoveries.push("Crossroads.meetfarm");
  assert.equal(explored(p, "Crossroads"), false);
  travel(p, "Willowfen");
  travel(p, "Crossroads");
  travel(p, p.name);
  const visible = visibleRegions(decodeRun(encodeRun(run)).world.players[0]);
  assert.deepEqual(route("town", "Crossroads", visible), [
    "town",
    "Willowfen",
    "Crossroads",
  ]);
  assert.deepEqual(route("town", "Deepwood", visible), []);
  assert.equal(explored(run.world.players[1], "Willowfen"), false);
});
test("Each new late stage is longer, legacy jobs and first tent timing stay unchanged", () => {
  assert.deepEqual(
    ["tent", "rack", "weaver", "storehouse", "forge", "hall"].map((k) =>
      stagePoints(k as Parameters<typeof stagePoints>[0]),
    ),
    [160, 100, 100, 480, 640, 800],
  );
  const w = world(),
    p = w.players[0];
  const j = {
    kind: "hall" as const,
    uid: 5,
    stage: 0,
    progress: 150,
    x: p.x,
    y: p.y,
    paid: { stone: 30 },
  };
  p.projects.push(j);
  assert.equal(duration(j), 160);
  projectAction(w, p, j.uid, true);
  assert.equal(j.progress, 150);
  withTools(p, ["hammer"]);
  assert.equal(hammerPoints(p), 10);
  projectAction(w, p, j.uid, true);
  assert.equal(j.stage, 1);
  p.wornGear.hammer = rollGear(p, 10, "common", "Find", { id: "hammer" });
  assert.ok(hammerPoints(p) >= 30);
  p.toolCondition.hammer!.hp = 0;
  w.t += 20;
  j.paid = { stone: 0, wood: 45 } as typeof j.paid;
  projectAction(w, p, j.uid, true);
  assert.equal(j.progress, 0);
});
test("Fern keeps a locked basket, takes a spare only nearby and builds with it after reload", () => {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  p.questHistory.forage = 4;
  p.autoIssue = true;
  r.job = "food";
  grantKit(p, "basket");
  r.kitLocks.tool = true;
  const job = {
    uid: p.nextSite++,
    kind: "tent" as const,
    x: 220,
    y: -60,
    paid: { wood: 6 },
    progress: 0,
    stage: 0,
  };
  p.projects.push(job);
  command(w, p, { op: "priorities", key: "build,food", i: r.id });
  for (let i = 0; i < 20; i++) tick(w);
  assert.equal(job.progress, 0);
  assert.match(visibleStatus(p, r), /Needs hammer/);
  assert.equal(residentHelp(p, r)?.guide?.action, "craftTool:hammer");
  p.autoIssue = false;
  const i =
    p.bag.push({
      id: "hammer",
      amount: 1,
      tool: { hp: 150, reinforced: false },
    }) - 1;
  const give = { op: "givePersonal", key: "hammer", y: r.id, i };
  p.x = -820;
  p.y = -400;
  command(w, p, give);
  assert.ok(p.bag[i]);
  p.x = r.x;
  p.y = r.y;
  assert.ok(residentHelp(p, r)?.handoff);
  command(w, p, give);
  assert.equal(p.bag[i], null);
  const saved = decodeRun(encodeRun(run)).world,
    hero = saved.players[0],
    fern = hero.residents[0];
  for (let i = 0; i < 550 && hero.projects[0].stage === 0; i++) tick(saved);
  assert.equal(hero.projects[0].stage, 1);
  tick(saved);
  assert.ok(fern.personal!.some((s) => s?.id === "hammer" && s.tool!.hp < 150));
  assert.equal(fern.kit.tool?.id, "basket");
  assert.equal(toolType(fern), "basket");
  assert.equal(buildBlocker(hero, fern), "Needs supplies");
});
test("Builder power uses the working hammer, excludes broken tools, and resumes on a fresh loan", () => {
  const w = world(7),
    p = w.players[0];
  const r = testBuilder(p, { x: 120, y: 65 });
  const job = {
    uid: p.nextSite++,
    kind: "crate" as const,
    x: 120,
    y: 65,
    paid: { wood: 6 },
    progress: 0,
    stage: 0,
  };
  p.projects.push(job);
  constructionWork(w, p, r, job);
  assert.equal(job.progress, 2);
  r.kit.tool = undefined;
  constructionWork(w, p, r, job);
  assert.equal(job.progress, 2);
  const gear = rollGear(p, 10, "common", "Trial", { id: "hammer" });
  Object.assign(r.skills, { build: 2400, food: 2400, wood: 1200 });
  r.personal = [
    { id: "hammer", amount: 1, gear, tool: { hp: 1, reinforced: false } },
  ];
  constructionWork(w, p, r, job);
  assert.equal(job.progress, 8);
  r.personal[0]!.tool!.hp = 0;
  constructionWork(w, p, r, job);
  assert.equal(job.progress, 8);
  assert.equal(buildBlocker(p, r), "Needs hammer");
  grantWorkerTool(p, "hammer");
  assert.equal(toolType(r), "hammer");
});

function eveningHandoff() {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  p.questHistory.forage = 4;
  r.job = "food";
  grantKit(p, "basket");
  r.kitLocks.tool = true;
  w.t = 24018;
  p.projects.push({
    uid: p.nextSite++,
    kind: "tent",
    x: 275,
    y: -104,
    stage: 0,
    progress: 0,
    paid: { wood: 6 },
    scaled: true,
  });
  command(w, p, { op: "priorities", key: "build,food", i: r.id });
  p.x = r.x;
  p.y = r.y;
  const i =
    p.bag.push({
      id: "hammer",
      amount: 1,
      tool: { hp: 150, reinforced: false },
    }) - 1;
  const give = () =>
    command(w, p, { op: "givePersonal", key: "hammer", i, y: r.id });
  return { run, w, p, r, give };
}
test("A resting builder keeps the basket and does not work on an empty plan or with a broken gift", () => {
  const a = eveningHandoff();
  a.p.projects[0].paid = {};
  a.give();
  for (let i = 0; i < 220; i++) tick(a.w);
  assert.equal(a.p.projects[0].progress, 0);
  assert.equal(buildBlocker(a.p, a.r), "Needs supplies");
  assert.equal(a.r.kit.tool?.id, "basket");
  const b = eveningHandoff();
  b.p.bag.find((s) => s?.id === "hammer")!.tool!.hp = 0;
  b.give();
  for (let i = 0; i < 220; i++) tick(b.w);
  assert.equal(b.p.projects[0].progress, 0);
  assert.equal(buildBlocker(b.p, b.r), "Needs hammer");
});
test("A hammer at tick 24018 starts the first-priority tent before dawn, survives a checkpoint and ends at the supply gap", () => {
  const { run, give, p } = eveningHandoff();
  p.projects.push({
    uid: p.nextSite++,
    kind: "crate",
    x: -300,
    y: 130,
    stage: 0,
    progress: 0,
    paid: { wood: 6 },
  });
  give();
  const w = decodeRun(encodeRun(run)).world,
    hero = w.players[0],
    fern = hero.residents[0];
  tick(w);
  assert.equal(fern.job, "build");
  for (let i = 0; i < 290; i++) tick(w);
  assert.equal(hero.projects[0].stage, 1);
  assert.equal(hero.projects[1].progress, 0);
  assert.equal(fern.handoffSite, undefined);
  assert.equal(fern.kit.tool?.id, "basket");
  assert.ok(w.t < 36000);
  assert.match(fern.status, /Going home|Resting/);
});
test("A hammer in personal inventory alone does not override rest", () => {
  const { w, p, r } = eveningHandoff();
  r.personal = [
    { id: "hammer", amount: 1, tool: { hp: 150, reinforced: false } },
  ];
  for (let i = 0; i < 190; i++) tick(w);
  assert.equal(p.projects[0].progress, 0);
  assert.equal(r.status, "Resting");
});

for (const assignment of ["build", "build,food"]) {
  test(
    "Fern preserves a full-storage haul while building at rest and delivers exactly once · " +
      assignment,
    () => {
      const { w, p, r, give, run } = eveningHandoff();
      command(w, p, { op: "priorities", key: assignment, i: r.id });
      p.storage.food = 200;
      syncStorage(p);
      r.cargo = { kind: "food", amount: 2, foraged: true };
      tick(w);
      assert.match(visibleStatus(p, r), /Going home|Resting/);
      assert.match(visibleStatus(p, r), /Needs storage space/);
      assert.ok(residentAlerts(p, r).some((a) => a.title === "Needs hammer"));
      p.x = r.x;
      p.y = r.y;
      give();
      assert.match(p.notice, /Keeping the load/);
      tick(w);
      assert.equal(r.job, "build");
      assert.match(visibleStatus(p, r), /To work|Building/);
      assert.match(residentHelp(p, r)!.message, /keep building/);
      const copy = decodeRun(encodeRun(run)).world,
        hero = copy.players[0],
        fern = hero.residents[0];
      for (let i = 0; i < 300; i++) tick(copy);
      assert.equal(hero.projects[0].stage, 1);
      assert.deepEqual(fern.cargo, { kind: "food", amount: 2, foraged: true });
      assert.ok(fern.deliveryBlocked);
      assert.match(fern.status, /Going home|Resting/);
      hero.pending.food = 0;
      hero.storage.food = 1;
      syncStorage(hero);
      for (let i = 0; i < 250; i++) tick(copy);
      assert.equal(hero.storage.food, 3);
      assert.equal(fern.cargo, undefined);
      assert.equal(fern.deliveryBlocked, undefined);
    },
  );
}
