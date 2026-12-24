import { preset, decodeRun, encodeRun } from "./playtest.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  command,
  interactions,
  restoreWorld,
  site,
  tick,
  world,
} from "./world.ts";
import {
  gate,
  invitation,
  pendingInvitations,
  visitor,
} from "./recruitment.ts";
import { ensureResidents, homeOptions, rescueMoss } from "./residents.ts";
import { specialists } from "./rooms.ts";
import {
  setupRoom,
  playerHome,
  housing,
  homeCapacity,
} from "./construction.ts";
import { withTools } from "./tool-fixture.ts";

function clearing() {
  const w = world(),
    p = w.players[0];
  p.tutorial.legacy = true;
  w.players = [p];
  w.t = 100;
  Object.assign(p, { ...gate, customized: true, arrival: 100 });
  p.buildings.push({ ...site("tent", -90, 20), uid: 1 });
  p.nextSite = 2;
  return { w, p };
}

test("Fern waits and joins in person for a free home and three food exactly once", () => {
  const { w, p } = clearing();
  const welcome = () => command(w, p, { op: "welcome" });
  w.t += 30000;
  tick(w);
  assert.equal(visitor(p, w.t)?.name, "Fern");
  assert.equal(visitor(p, w.t)?.until, 0);
  p.storage.food = 2;
  welcome();
  assert.equal(p.workers, 0);
  p.food = 1;
  p.x = 0;
  welcome();
  assert.equal(p.food, 1);
  Object.assign(p, gate);
  assert.equal(invitation(p, w.t, "settler").reason, "");
  welcome();
  welcome();
  assert.equal(p.storage.food + p.food, 5);
  assert.equal(p.workers, 1);
  assert.equal(p.residents[0].home, 1);
  assert.equal(p.residents[0].name, "Fern");
  assert.equal(
    interactions(w, p).some((n) => n.key === "settler"),
    false,
  );
});

test("later visitors leave and return, require housing, and cannot be hired remotely", () => {
  const { w, p } = clearing();
  p.food = 3;
  command(w, p, { op: "welcome" });
  p.storage.food = 10;
  p.gold = 15;
  w.t += 599;
  assert.equal(visitor(p, w.t), undefined);
  tick(w);
  assert.equal(visitor(p, w.t)?.name, "Reed");
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 1);
  p.buildings.push({ ...site("tent", 170, -135), uid: 2 });
  w.t += 2399;
  assert.ok(visitor(p, w.t));
  tick(w);
  command(w, p, { op: "welcome" });
  assert.equal(visitor(p, w.t), undefined);
  w.t += 1199;
  tick(w);
  assert.equal(visitor(p, w.t)?.name, "Reed");
  p.zone = "Deepwood";
  command(w, p, { op: "hire" });
  command(w, p, { op: "welcome" });
  assert.equal(p.gold, 15);
  assert.equal(p.storage.food, 10);
  p.zone = p.name;
  command(w, p, { op: "welcome" });
  assert.equal(p.gold + p.storage.food, 0);
  assert.equal(p.residents[1].home, 2);
  assert.equal(p.residents[1].name, "Reed");
});

test("specialists need suitable housing and distinct town milestones before payment", () => {
  for (const npc of specialists) {
    const { w, p } = clearing();
    p.buildings.push({
      ...site("house", 200, 100),
      uid: 2,
      placed: [{ index: 0, x: -210, y: 79, flip: false }],
    });
    p.nextSite = 3;
    Object.assign(p, { x: npc.x, y: npc.y, zone: npc.zone, food: 6 });
    p.storage.food = 50;
    const recruit = () => command(w, p, { op: "recruit", key: npc.kind });
    // Flint has no town milestone. Verify an absent host cannot pay remotely.
    if (npc.kind === "flint") p.zone = p.name;
    recruit();
    assert.equal(p.food, 6);
    assert.equal(p.recruits.length, 0);
    p.zone = npc.zone;
    if (npc.kind === "farm") p.buildings.push(site("farm", 0, 0));
    if (npc.kind === "forge") {
      p.recruits.push("farm");
      ensureResidents(p);
      recruit();
      assert.equal(p.food, 6);
      p.buildings.push({
        ...site("house", -295, -95),
        uid: 3,
        placed: [{ index: 1, x: 150, y: 79, flip: false }],
      });
      recruit();
      assert.equal(p.food, 6, "a hearth in a different cottage does not count");
      p.buildings[1].placed!.push({ index: 1, x: 0, y: 79, flip: false });
    }
    if (npc.kind === "tower") p.wallHP = 1;
    if (npc.kind === "market") {
      p.buildings.push(
        { ...site("tent", 0, 200), uid: 3 },
        { ...site("tent", 0, -200), uid: 4 },
      );
      p.workers = 3;
      ensureResidents(p);
    }
    p.food = 5;
    recruit();
    assert.equal(p.food, 5);
    p.food = 6;
    assert.equal(invitation(p, w.t, npc.kind).reason, "");
    recruit();
    assert.equal(p.food, 0);
    assert.equal(p.storage.food, 50);
    const r = p.residents.find((r) => r.specialty === npc.kind)!;
    assert.ok(r.home);
    if (["forge", "market"].includes(npc.kind)) assert.equal(r.home, 2);
    p.food = 6;
    recruit();
    assert.equal(p.food, 6);
    assert.equal(p.residents.filter((r) => r.specialty === npc.kind).length, 1);
  }
});

test("a populated legacy save keeps jobs, rooms and residents without a second welcome gift", () => {
  const { w, p } = clearing();
  p.workers = 1;
  p.job = "stone";
  p.storage.food = 12;
  ensureResidents(p);
  const raw = JSON.parse(JSON.stringify(w)),
    old = raw.players[0];
  delete old.policy;
  delete old.buildings[0].uid;
  delete old.residents[0].home;
  delete old.residents[0].skills;
  const loaded = restoreWorld(raw);
  const a = loaded.players[0];
  assert.equal(a.residents[0].job, "stone");
  assert.equal(a.storage.food, 12);
  assert.equal(a.policy, "manual");
  assert.equal(a.buildings[0].uid, undefined);
  assert.equal(a.residents[0].home, homeOptions(a)[0].uid);
  assert.equal(a.arrival, w.t + 600);
  assert.deepEqual(
    restoreWorld(JSON.parse(JSON.stringify(loaded))).players[0].residents,
    a.residents,
  );
});

test("manual headcounts and home allocation support two hundred residents with no double booking", () => {
  const { w, p } = clearing();
  withTools(p);
  p.buildings = [];
  for (let i = 0; i < 12; i++)
    p.buildings.push({
      ...site("house", -420 + (i % 4) * 200, -200 + Math.floor(i / 4) * 180),
      uid: i + 1,
      level: 3,
      placed: [-408, -184, 408].map((x) => ({
        index: 0,
        x,
        y: 72,
        flip: false,
      })),
    });
  p.nextSite = 13;
  p.workers = 200;
  ensureResidents(p);
  command(w, p, { op: "target", key: "food", i: 130 });
  assert.equal(p.residents.filter((r) => r.job === "food").length, 130);
  assert.equal(new Set(p.residents.map((r) => r.name)).size, 200);
  assert.equal(p.residents.filter((r) => !r.home).length, 0);
  assert.equal(
    homeOptions(p).reduce((sum, h) => sum + h.free, 0),
    16,
  );
  command(w, p, { op: "policy", key: "food" });
  assert.equal(p.policy, "manual");
  assert.equal(p.residents.filter((r) => r.job === "food").length, 130);
});

test("a returning settler keeps their identity when a specialist joins between visits", () => {
  const { w, p } = clearing();
  p.food = 3;
  command(w, p, { op: "welcome" });
  w.t = p.arrival;
  const guest = visitor(p, w.t)!;
  assert.equal(guest.name, "Reed");
  command(w, p, { op: "use" });
  assert.equal(pendingInvitations(p, w.t)[0]?.name, guest.name);
  p.buildings.push({ ...site("house", -200, 0), uid: 2 }, site("farm", 0, 100));
  const pip = specialists.find((n) => n.kind === "farm")!;
  Object.assign(p, { x: pip.x, y: pip.y, zone: pip.zone, food: 6 });
  command(w, p, { op: "recruit", key: "farm" });
  assert.ok(p.recruits.includes("farm"));
  assert.deepEqual(visitor(p, w.t), guest);
  assert.equal(pendingInvitations(p, w.t)[0]?.name, guest.name);
  Object.assign(p, gate, { zone: p.name, gold: 15, food: 10 });
  command(w, p, { op: "welcome" });
  const reed = p.residents.find((r) => r.name === guest.name)!;
  assert.equal(reed.sprite, guest.sprite);
  assert.equal(reed.preferred, guest.preferred);
  assert.equal(reed.trait, guest.trait);
});

test("tutorial visitors wait for real milestones, keep a full stay and grant a single spear", () => {
  const { w, p } = clearing();
  p.tutorial.legacy = false;
  p.food = 3;
  const invite = () => command(w, p, { op: "welcome" });
  invite();
  p.gold = 40;
  p.storage.food = 30;
  p.buildings.push(
    { ...site("house", 180, 40), uid: 2 },
    { ...site("tent", -220, -140), uid: 3 },
  );
  p.nextSite = 4;
  w.t = p.arrival + 3000;
  tick(w);
  assert.equal(visitor(p, w.t), undefined);
  invite();
  assert.equal(p.workers, 1);
  assert.equal(p.gold, 40);
  p.questHistory.forage = w.t;
  tick(w);
  assert.equal(visitor(p, w.t), undefined);
  p.zone = "Outskirts";
  p.x = -170;
  p.y = -80;
  command(w, p, { op: "use" });
  assert.equal(p.questHistory.explore, w.t);
  command(w, p, { op: "recruit", key: "reed" });
  assert.equal(p.workers, 1, "town stock cannot pay a field invitation");
  p.food = 10;
  command(w, p, { op: "recruit", key: "reed" });
  assert.equal(p.food, 0);
  assert.equal(p.gold, 35);
  const guard = p.residents.find((r) => r.id === p.tutorial.guardId)!;
  assert.equal(guard.name, "Reed");
  assert.equal(guard.preferred, "guard");
  assert.equal(guard.kit.weapon?.id, "woodenSpear");
  assert.equal(guard.kitLocks.weapon, true);
  assert.equal(p.questHistory.reed, w.t);
  const serial = p.armorySerial;
  command(w, p, { op: "recruit", key: "reed" });
  Object.assign(p, gate, { zone: p.name });
  invite();
  assert.equal(p.armorySerial, serial);
  assert.equal(p.workers, 2);
  w.t = p.arrival;
  tick(w);
  assert.equal(visitor(p, w.t), undefined);
  p.questHistory.patrol = w.t;
  p.questHistory.rescue = w.t;
  const moss = rescueMoss(p)!;
  assert.equal(moss.name, "Moss");
  tick(w);
  assert.equal(visitor(p, w.t), undefined);
  p.questHistory.arrowDelivery = w.t;
  tick(w);
  assert.equal(visitor(p, w.t)?.preferred, "fletcher");
  invite();
  assert.equal(p.workers, 4);
  assert.equal(
    p.residents.find((r) => r.id === p.tutorial.fletcherId)?.preferred,
    "fletcher",
  );
  assert.equal(p.questHistory.fletcher, undefined);
  assert.equal(
    p.residents.find((r) => r.id === p.tutorial.fletcherId)?.name,
    "Ivy",
  );
  // Workforce headcounts only assign workers who have reached their home.
  for (
    let n = 0;
    n < 300 &&
    p.residents.some((r) => r.id === p.tutorial.fletcherId && r.escort);
    n++
  )
    tick(w);
  command(w, p, { op: "target", key: "fletcher", i: 1 });
  tick(w);
  assert.equal(p.questHistory.fletcher, w.t);
  const xp = p.xp;
  tick(w);
  assert.equal(p.xp, xp);
});

test("Pip appears at the Crossroads after patrol and requires a farm, not a fletcher", () => {
  const { w, p } = clearing();
  p.tutorial.legacy = false;
  const pip = specialists.find((n) => n.kind === "farm")!;
  p.buildings.push(site("bench", 0, 80));
  Object.assign(p, { x: pip.x, y: pip.y, zone: pip.zone, food: 6 });
  assert.equal(p.zone, "Crossroads");
  assert.ok(!interactions(w, p).some((n) => n.key === "meetfarm"));
  p.questHistory.patrol = w.t;
  assert.ok(interactions(w, p).some((n) => n.key === "meetfarm"));
  assert.match(invitation(p, w.t, "farm").reason, /farm/i);
  command(w, p, { op: "recruit", key: "farm" });
  assert.equal(p.food, 6);
  assert.equal(p.residents.length, 0);
  p.buildings.push(site("farm", 210, 120));
  command(w, p, { op: "recruit", key: "farm" });
  assert.equal(p.food, 0);
  assert.deepEqual(p.recruits, ["farm"]);
});

test("a campaign reserves one bed for the player and unlocks Fern's invitation with a second bedroll", () => {
  const { w, p } = clearing();
  p.campaign = true;
  p.tutorial.legacy = false;
  const tent = p.buildings[0];
  setupRoom(p, tent);
  p.food = 3;
  assert.equal(playerHome(p), tent);
  assert.equal(homeCapacity(tent), 1);
  assert.equal(housing(p), 0);
  assert.equal(homeOptions(p)[0].free, 0);
  assert.equal(homeOptions(p)[0].player, true);
  assert.match(invitation(p, w.t, "settler").reason, /second bedroll/);
  // Even a second shelter cannot skip the first furnishing lesson.
  p.buildings.push(site("tent", 260, 100));
  assert.equal(housing(p), 1);
  command(w, p, { op: "welcome" });
  assert.equal(p.food, 3);
  assert.equal(p.workers, 0);
  p.buildings.pop();
  Object.assign(p, {
    zone: p.name + "/tent",
    roomId: tent.uid,
    wood: 2,
    fiber: 4,
  });
  command(w, p, { op: "furnish", key: "0-0", x: 0, y: 96 });
  command(w, p, { op: "furnish", key: "0-0", x: -288, y: 264 });
  assert.deepEqual([p.wood, p.fiber], [1, 2]);
  assert.equal(homeCapacity(tent), 2);
  assert.equal(housing(p), 1);
  assert.equal(p.townXP, 15);
  assert.equal(p.questHistory.bedroll, w.t);
  Object.assign(p, gate, { zone: p.name, roomId: 0 });
  command(w, p, { op: "welcome" });
  assert.equal(p.workers, 1);
  assert.equal(p.residents[0].home, tent.uid);
  assert.equal(p.food, 0);
  assert.equal(p.townXP, 60);
  const restored = restoreWorld(JSON.parse(JSON.stringify(w))).players[0];
  assert.equal(playerHome(restored)?.uid, tent.uid);
  assert.equal(restored.residents[0].home, tent.uid);
  assert.equal(homeOptions(restored)[0].free, 0);
  assert.equal(restored.townXP, 60);
  restored.campaign = false;
  assert.equal(playerHome(restored), undefined);
  assert.equal(housing(restored), 2);
});

test("Pip accepts six food and a bed with a farm and no workbench or storehouse", () => {
  const { w, p } = clearing();
  p.campaign = true;
  p.tutorial.legacy = false;
  p.questHistory.patrol = 0;
  const pip = specialists.find((n) => n.kind === "farm")!;
  Object.assign(p, { zone: pip.zone, x: pip.x, y: pip.y, food: 6 });
  p.buildings.push({ ...site("tent", 150, -30), uid: 2 });
  assert.match(invitation(p, w.t, "farm").reason, /farm/i);
  command(w, p, { op: "recruit", key: "farm" });
  assert.equal(p.food, 6);
  p.buildings.push({ ...site("farm", 250, 160), uid: 3 });
  command(w, p, { op: "recruit", key: "farm" });
  assert.equal(p.food, 0);
  assert.equal(p.residents.find((r) => r.name === "Pip")?.home, 2);
  assert.equal(p.townXP, 45);
});

test("journal tracks only met specialists and recomputes the invitation after travel and reload", () => {
  const { w, p } = clearing();
  p.campaign = true;
  p.tutorial.legacy = false;
  p.questHistory.patrol = 1;
  assert.deepEqual(pendingInvitations(p, w.t), []);
  const pip = specialists.find((n) => n.kind === "farm")!;
  Object.assign(p, { zone: pip.zone, x: pip.x, y: pip.y });
  command(w, p, { op: "go", key: "meetfarm", x: p.x, y: p.y });
  for (let n = 0; n < 2; n++) tick(w);
  const known = pendingInvitations(p, w.t);
  assert.deepEqual(
    known.map((n) => n.name),
    ["Pip"],
  );
  assert.deepEqual(known[0].checks, invitation(p, w.t, "farm").checks);
  p.zone = p.name;
  const saved = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = saved.players[0];
  assert.equal(pendingInvitations(q, saved.t).length, 1);
  q.food = 6;
  q.buildings.push(site("farm", 0, 80));
  q.buildings.push(
    site("bench", 0, 80),
    site("storehouse", 100, 80),
    site("house", -190, 150),
  );
  const updated = pendingInvitations(q, saved.t)[0];
  assert.equal(updated.checks.length, 3);
  assert.ok(updated.checks.every((c) => c.met));
  command(saved, q, { op: "recruit", key: "farm" });
  assert.equal(q.food, 6);
  Object.assign(q, { zone: pip.zone, x: pip.x, y: pip.y });
  command(saved, q, { op: "recruit", key: "farm" });
  assert.ok(q.recruits.includes("farm"));
  assert.deepEqual(pendingInvitations(q, saved.t), []);
});

test("a returning player keeps Pip’s old lead, can meet Reed and resolves each invitation separately", () => {
  const run = preset("reed");
  const original = run.world.players[0];
  original.discoveries = [
    original.name,
    original.name + ".settler",
    "Outskirts",
    "Outskirts.meetfarm",
  ];
  const { world: w } = decodeRun(encodeRun(run)),
    p = w.players[0];
  const names = () => pendingInvitations(p, w.t).map((n) => n.name);
  assert.deepEqual(names(), ["Reed", "Pip"]);
  assert.equal(pendingInvitations(p, w.t)[1].zone, "Crossroads");
  const gold = p.gold;
  command(w, p, { op: "use" });
  assert.equal(p.interaction, "meetreed");
  assert.equal(p.gold, gold);
  assert.deepEqual(names(), ["Reed", "Pip"]);
  command(w, p, { op: "recruit", key: "reed" });
  assert.equal(p.gold, gold - 15);
  assert.equal(p.food, 0);
  assert.deepEqual(names(), ["Pip"]);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w))).players[0];
  assert.deepEqual(
    pendingInvitations(saved, w.t).map((n) => n.name),
    ["Pip"],
  );
  assert.equal(saved.residents.filter((r) => r.name === "Reed").length, 1);
});

test("a concurrent specialist invitation survives a new gate conversation", () => {
  const { w, p } = clearing();
  p.discoveries.push("Crossroads.meetfarm");
  command(w, p, { op: "use" });
  assert.deepEqual(
    pendingInvitations(p, w.t).map((c) => c.name),
    ["Pip", "Fern"],
  );
  p.food = 3;
  command(w, p, { op: "welcome" });
  assert.deepEqual(
    pendingInvitations(p, w.t).map((c) => c.name),
    ["Pip"],
  );
});

test("invite quantities count real vacancies and distinguish carried gifts from storage", () => {
  const p = preset("reed").world.players[0];
  p.food = 4;
  p.gold = 23;
  assert.ok(p.storage.food >= 6);
  const read = () => invitation(p, 80, "reed").checks;
  assert.deepEqual(
    read().map((c) => [c.picture, c.current, c.needed, c.met]),
    [
      ["bedroll", 1, 1, true],
      ["mushroom", 4, 10, false],
      ["gold", 23, 15, true],
    ],
  );
  p.buildings.push({ ...site("house", 200, -90), uid: p.nextSite++ });
  assert.equal(read()[0].current, 3);
  p.buildings.pop();
  p.buildings.pop();
  assert.equal(read()[0].current, 0);
  assert.deepEqual(
    read()
      .filter((c) => !c.met)
      .map((c) => c.picture),
    ["bedroll", "mushroom"],
  );
});
test("special housing counts only beds alongside a hearth for Ember", () => {
  const { p } = clearing();
  p.buildings.push({
    ...site("house", 180, 90),
    uid: 2,
    placed: [{ index: 0, x: 0, y: 0, flip: false }],
  });
  const bed = () =>
    invitation(p, 0, "forge").checks.find((c) => c.picture === "house-0")!;
  assert.equal(bed().current, 0);
  p.buildings[1].placed!.push({ index: 1, x: 100, y: 0, flip: false });
  assert.equal(bed().current, 1);
  assert.equal(bed().detail, "house-1");
});
