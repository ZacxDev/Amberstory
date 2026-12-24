import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  dist,
  hostActive,
  restoreWorld,
  tick,
  travel,
} from "./world.ts";
import { companionSlots, fieldBlocker, leadership, party } from "./party.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { grantKit, grantWorkerTool, issueKits, toolType } from "./armory.ts";
import { tickResidentNeeds } from "./needs.ts";
import { nearResident } from "./exchanges.ts";
import { joinTown } from "./multiplayer.ts";
import { viewFor } from "./world-wire.ts";
import { ensureResidents } from "./residents.ts";

test("Only settled residents can depart. Levels 3 and 8 unlock slots, never a fourth", () => {
  const run = preset("companions"),
    w = run.world,
    p = w.players[0];
  const join = (i: number) => command(w, p, { op: "partyJoin", i });
  p.skills.leadership = 0;
  const fern = p.residents[0];
  const old = fern.job;
  command(w, p, { op: "partyJobs", key: "copperOre,defend", i: 0 });
  assert.equal(fieldBlocker(p, fern, "copperOre"), "");
  assert.equal(fern.kit.tool, undefined);
  join(0);
  join(0);
  join(1);
  assert.equal(party(p).length, 1);
  assert.equal(toolType(fern), "pickaxe");
  command(w, p, { op: "job", key: "wood", i: 0 });
  assert.equal(fern.job, old);
  for (const key of ["defend,defend", "unknown", "ore,"]) {
    command(w, p, { op: "partyJobs", key, i: 0 });
    assert.deepEqual(fern.fieldJobs, ["copperOre", "defend"]);
  }
  for (const [xp, n] of [
    [99, 1],
    [100, 2],
    [349, 2],
    [350, 3],
    [3000, 3],
  ]) {
    leadership(p, xp - p.skills.leadership);
    for (let i = 0; i < 5; i++) join(i);
    assert.equal(companionSlots(p), n);
    assert.equal(party(p).length, n);
  }
  const q = decodeRun(encodeRun(run)).world.players[0];
  assert.equal(party(q).length, 3);
  assert.equal(q.skills.leadership, 3000);
  const r = preset("escort"),
    owner = r.world.players[0],
    newcomer = owner.residents.find((a) => a.escort)!;
  command(r.world, owner, { op: "partyJoin", i: newcomer.id });
  assert.ok(!newcomer.companion);
});

test("A specialist leaves their post, retains their role during hold and regroup, and resumes on arrival", () => {
  const { world: w } = preset("companions"),
    p = w.players[0],
    r = p.residents.find((a) => a.specialty === "farm")!;
  assert.ok(hostActive(p, "farm"));
  command(w, p, { op: "partyJoin", i: r.id });
  assert.ok(!hostActive(p, "farm"));
  command(w, p, { op: "partyOrder", i: r.id, key: "hold" });
  const start = { x: r.x, y: r.y };
  travel(p, "Willowfen", -570, -120);
  tick(w);
  assert.equal(dist(r, start), 0);
  assert.equal(r.escort?.zone, p.name);
  command(w, p, { op: "partyOrder", i: -1, key: "regroup" });
  tick(w);
  assert.equal(r.escort?.zone, "Willowfen");
  assert.ok(nearResident(p, r));
  command(w, p, { op: "partyOrder", i: -1, key: "home" });
  for (let i = 0; i < 560 && r.companion; i++) tick(w);
  assert.ok(!r.companion);
  assert.ok(!r.escort);
  assert.ok(hostActive(p, "farm"));
  assert.equal(r.specialty, "farm");
  assert.equal(p.zone, "Willowfen");
});

test("Interrupted mining persists, a nearby transfer and automatic delivery account for the ore once", () => {
  const run = preset("party-copper"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  for (let i = 0; i < 25; i++) tick(w);
  const vein = w.nodes[r.companion!.node!];
  assert.ok(vein.hits > 0);
  const partial = vein.hits;
  command(w, p, { op: "partyOrder", i: -1, key: "regroup" });
  for (let i = 0; i < 60; i++) tick(w);
  assert.equal(vein.hits, partial);
  assert.equal(p.skills.leadership, 100);
  command(w, p, { op: "partyOrder", i: -1, key: "resume" });
  for (let i = 0; i < 210; i++) tick(w);
  assert.equal(p.skills.leadership, 104);
  const saved = decodeRun(encodeRun(run)).world,
    leader = saved.players[0],
    miner = leader.residents[0];
  assert.equal(miner.personal![0]?.amount, 6);
  const before = leader.storage.copperOre;
  leader.x = miner.x + 220;
  const take = {
    op: "takePersonal",
    key: "copperOre",
    i: 0,
    x: -1,
    y: miner.id,
  };
  command(saved, leader, take);
  assert.equal(leader.copperOre, 0);
  leader.x = miner.x;
  leader.y = miner.y;
  command(saved, leader, take);
  assert.equal(leader.copperOre, 6);
  assert.ok("copperFind" in leader.questHistory);
  travel(leader, leader.name);
  tick(saved);
  assert.equal(leader.storage.copperOre, before);
  command(w, p, { op: "partyOrder", i: -1, key: "home" });
  for (let i = 0; i < 500; i++) tick(w);
  assert.equal(p.storage.copperOre, 6);
  assert.equal(p.copperOre, 0);
  assert.ok(!r.companion);
  assert.equal(r.job, "food");
  assert.deepEqual(r.fieldJobs, ["copperOre"]);
});

test("Field meals use personal supplies then a nearby pack, never remote storage", () => {
  const run = preset("party-copper"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  const pantry = p.storage.food;
  r.personal = Array(6).fill(null);
  r.personal[0] = { id: "food", amount: 1 };
  r.companion!.gathered = { food: 1 };
  const meal = () => {
    r.hunger = 25;
    tickResidentNeeds(p, r, w.t);
  };
  meal();
  assert.equal(r.hunger, 100);
  assert.equal(r.personal[0], null);
  assert.deepEqual(r.companion!.gathered, {});
  p.food = 1;
  meal();
  assert.equal(p.food, 0);
  assert.equal(r.hunger, 100);
  meal();
  assert.equal(r.hunger, 25);
  assert.equal(p.storage.food, pantry);
  decodeRun(encodeRun(run));
});

test("A locked town basket stays in place under a temporary field pick and returns untouched", () => {
  const run = preset("companions"),
    w = run.world,
    p = w.players[0],
    fern = p.residents[0];
  grantKit(p, "basket");
  assert.equal(fern.kit.tool?.id, "basket");
  fern.kitLocks.tool = true;
  command(w, p, { op: "partyJobs", key: "copperOre", i: 0 });
  command(w, p, { op: "partyJoin", i: 0 });
  issueKits(p);
  assert.equal(toolType(fern), "pickaxe");
  const restored = decodeRun(encodeRun(run)).world,
    r = restored.players[0].residents[0];
  command(restored, restored.players[0], {
    op: "partyOrder",
    key: "home",
    i: 0,
  });
  for (let i = 0; i < 300 && r.companion; i++) tick(restored);
  assert.equal(r.kit.tool?.id, "basket");
  assert.equal(r.priorityTool, undefined);
  assert.equal(
    restored.players[0].gearChest.filter((s) => s.id === "pickaxe").length,
    1,
  );
});

test("A guest owns a distinct travelling party and offline companions pause", () => {
  const run = preset("party-copper"),
    w = run.world,
    p = w.players[0],
    guest = joinTown(w, 2);
  guest.workers = 1;
  ensureResidents(guest);
  grantWorkerTool(guest, "pickaxe");
  command(w, guest, { op: "partyJobs", key: "copperOre", i: 0 });
  command(w, guest, { op: "partyJoin", i: 0 });
  travel(guest, p.zone, p.x, p.y);
  tick(w, new Set([0, 2]));
  assert.notEqual(
    p.residents[0].companion!.node,
    guest.residents[0].companion!.node,
  );
  const saved = restoreWorld(JSON.parse(JSON.stringify(w))),
    miner = saved.players[0].residents[0];
  const position = { x: miner.x, y: miner.y },
    energy = miner.rest;
  for (let i = 0; i < 100; i++) tick(saved, new Set([2]));
  assert.equal(dist(miner, position), 0);
  assert.equal(miner.rest, energy);
  const remote = viewFor(saved, 0).players[2].residents[0];
  assert.deepEqual(remote.personal, []);
  assert.deepEqual(remote.companion, { mode: "follow" });
  assert.ok(saved.players[2].skills.leadership > 0);
});

test("Older saves start at Leadership 1 and malformed companion orders cannot load", () => {
  const run = preset("companions"),
    p = run.world.players[0];
  Reflect.deleteProperty(p.skills, "leadership");
  assert.equal(companionSlots(decodeRun(encodeRun(run)).world.players[0]), 1);
  assert.equal(
    restoreWorld(structuredClone(run.world)).players[0].skills.leadership,
    0,
  );
  const invalid = preset("party-copper");
  invalid.world.players[0].residents[0].companion!.gathered = { tinOre: 100 };
  assert.throws(() => decodeRun(encodeRun(invalid)));
});
