import { queueCapacity } from "./industry.ts";
import { waitingWheels, cartReason } from "./cart.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  attackStructure,
  validRubble,
  repairCost,
  rebuildCost,
  salvageCost,
} from "./night-damage.ts";
import {
  command,
  restoreWorld,
  world,
  site,
  mob,
  isBuildable,
  type Player,
} from "./world.ts";
import { buildingMaxHP } from "./raids.ts";
import { dayTicks, daylightTicks } from "./clock.ts";
import { capacity } from "./inventory.ts";
import { withTools } from "./tool-fixture.ts";
import {
  assignWorker,
  ensureResidents,
  setPriorities,
  tickResidents,
} from "./residents.ts";
import { grantWorkerTool } from "./armory.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { stationSite } from "./stations.ts";

function visitor(p: Player, x: number, y: number) {
  const m = mob(p.name, "slime", x, y);
  m.species = "shadowslime";
  return m;
}
function setup() {
  const w = world(521),
    p = w.players[0];
  w.t = dayTicks * 3 + daylightTicks;
  p.customized = true;
  withTools(p);
  const near = {
    ...site("bench", 0, 0),
    uid: p.nextSite++,
    level: 2,
    workXP: 450,
    raidDamage: 0,
  };
  p.buildings.push(near, { ...site("house", 220, -40), uid: p.nextSite++ });
  const m = visitor(p, 10, 0);
  w.mobs.push(m);
  return { w, p, near, m };
}

test("Night blows have a cooldown, preserve town health and stop at dawn, defeat and disconnect", () => {
  const { w, p, near, m } = setup(),
    health = p.health;
  assert.ok(attackStructure(w, p, m));
  assert.equal(near.raidDamage, 5);
  attackStructure(w, p, m);
  assert.equal(near.raidDamage, 5);
  w.t = m.cd;
  p.offline = true;
  assert.equal(attackStructure(w, p, m), false);
  p.offline = false;
  m.hp = 0;
  assert.equal(attackStructure(w, p, m), false);
  m.hp = 20;
  w.t += dayTicks - daylightTicks;
  assert.equal(attackStructure(w, p, m), false);
  assert.equal(near.raidDamage, 5);
  assert.equal(p.health, health);
  assert.equal(p.assault.report, "");
});

test("A destroyed bench reserves its footprint and recovers its actual work item, XP and tray on rebuild", () => {
  const run = preset("gear"),
    w = run.world,
    p = w.players[0],
    b = stationSite(p)!;
  const key = p.bag[0]!.gear!.uid;
  command(w, p, { op: "putWork", key, i: 0, x: b.uid });
  w.t = dayTicks * 2 + daylightTicks;
  b.raidDamage = buildingMaxHP(b) - 5;
  b.workXP = 176;
  b.finished = [{ id: "binding", amount: 1 }, null, null, null, null, null];
  const m = visitor(p, b.x, b.y);
  attackStructure(w, p, m);
  assert.equal(p.rubble[0], b);
  assert.ok(validRubble(p));
  assert.equal(isBuildable(w, p, b, "bench"), false);
  assert.equal(p.watch?.destroyed.length, 1);
  for (const saved of [
    restoreWorld(JSON.parse(JSON.stringify(w))),
    decodeRun(encodeRun(run)).world,
  ]) {
    const q = saved.players[0],
      cost = rebuildCost(b);
    q.wood = cost.wood;
    q.stone = cost.stone;
    command(saved, q, { op: "rebuildSite", key: b.kind, i: 0 });
    const restored = q.buildings.find((s) => s.uid === b.uid)!;
    assert.equal(q.rubble.length, 0);
    assert.equal(restored.workItem?.gear?.uid, key);
    assert.equal(restored.workXP, 176);
    assert.equal(restored.finished?.[0]?.id, "binding");
    assert.ok(!restored.raidDamage);
  }
});

test("Clearing requires room and recovers gear, finished supplies and rubble once", () => {
  const { w, p, m, near } = setup();
  near.raidDamage = buildingMaxHP(near) - 2;
  near.workItem = {
    id: "hammer",
    amount: 1,
    tool: { hp: 3, reinforced: false },
  };
  near.finished = [{ id: "plank", amount: 2 }];
  attackStructure(w, p, m);
  p.bag = Array.from({ length: capacity(p) }, () => ({
    id: "fiber",
    amount: 20,
  }));
  const clear = { op: "clearRubble", i: 0, key: "bench" };
  command(w, p, clear);
  assert.equal(p.rubble.length, 1);
  p.bag = [];
  command(w, p, clear);
  command(w, p, clear);
  assert.equal(p.rubble.length, 0);
  assert.equal(p.wood, salvageCost(near).wood);
  assert.equal(p.storage.plank, 2);
  assert.equal(p.gearChest.filter((s) => s === near.workItem).length, 1);
});

test("Manual repair requires a working hammer and proximity and charges only for missing HP", () => {
  const { w, p, near } = setup();
  near.raidDamage = 42;
  const cmd = { op: "repairSite", i: 0, key: "bench" };
  p.x = 400;
  p.wood = 5;
  command(w, p, cmd);
  assert.equal(p.wood, 5);
  p.x = 0;
  p.toolCondition.hammer!.hp = 0;
  command(w, p, cmd);
  assert.equal(p.wood, 5);
  p.toolCondition.hammer!.hp = 10;
  command(w, p, cmd);
  assert.equal(near.raidDamage, 2);
  assert.equal(repairCost(near).wood, 1);
  w.t += 20;
  command(w, p, cmd);
  assert.equal(p.wood, 0);
  assert.equal(near.raidDamage, 0);
  assert.equal(p.toolCondition.hammer!.hp, 8);
});

test("Repair priority and idle builders use a real hammer and stored wood, without charging the pack", () => {
  for (const job of ["build", "repair"]) {
    const { w, p, near } = setup();
    w.t = 100;
    w.mobs = [];
    p.tutorial.legacy = true;
    p.workers = 1;
    ensureResidents(p);
    const r = p.residents[0];
    r.x = 0;
    r.y = 32;
    near.raidDamage = 18;
    p.storage.wood = 2;
    p.wood = 5;
    const hammer = grantWorkerTool(p, "hammer");
    const hp = hammer.tool!.hp;
    if (job === "build") assignWorker(p, "build", r.id);
    else assert.ok(setPriorities(p, r.id, ["repair", "food"]));
    for (let n = 0; n < 99 && near.raidDamage; n++) {
      w.t++;
      tickResidents(w, p);
    }
    assert.equal(near.raidDamage, 0, r.status);
    assert.equal(p.storage.wood, 0);
    assert.equal(p.wood, 5);
    assert.equal(hammer.tool!.hp, hp - 1);
  }
});

test("Losing a furnished home ejects sleepers safely, keeps displaced residents and restores beds when rebuilt", () => {
  const run = preset("town"),
    w = run.world,
    p = w.players[0],
    home = p.buildings.find((b) => b.kind === "house")!;
  w.t = dayTicks * 2 + daylightTicks;
  const count = p.residents.length;
  const beds = structuredClone(home.placed);
  Object.assign(p, {
    zone: p.name + "/house",
    roomId: home.uid,
    sleepVote: "dawn",
    sleepUntil: dayTicks * 3,
    sleepStarted: w.t,
  });
  home.raidDamage = buildingMaxHP(home) - 1;
  attackStructure(w, p, visitor(p, home.x, home.y));
  assert.equal(p.zone, p.name);
  assert.equal(p.sleepUntil, 0);
  assert.equal(p.residents.length, count);
  assert.ok(p.residents.some((r) => !r.bed));
  for (let i = 0; i < 6; i++) {
    w.t++;
    p.nextMeal = w.t;
    tickResidents(w, p);
  }
  assert.equal(p.residents.length, count);
  const restored = decodeRun(encodeRun(run)).world,
    q = restored.players[0];
  q.wood = 15;
  q.stone = 8;
  command(restored, q, { op: "rebuildSite", i: 0, key: "house" });
  assert.deepEqual(q.buildings.find((b) => b.uid === home.uid)?.placed, beds);
  assert.ok(q.residents.every((r) => r.bed));
});

test("A destroyed storehouse preserves overflow and equipment across checkpoints and rebuild", () => {
  const run = preset("gear"),
    w = run.world,
    p = w.players[0],
    store = p.buildings.find((b) => b.kind === "storehouse")!;
  w.t = dayTicks * 2 + daylightTicks;
  store.raidDamage = buildingMaxHP(store) - 1;
  p.storage.food = 280;
  const equipment = structuredClone(p.gearChest);
  attackStructure(w, p, visitor(p, store.x, store.y));
  assert.ok(p.pending.food > 0);
  const loaded = decodeRun(encodeRun(run)).world,
    q = loaded.players[0];
  assert.equal(q.storage.food + q.pending.food, 280);
  assert.deepEqual(q.gearChest, equipment);
  q.x = store.x;
  q.y = store.y;
  q.wood = 15;
  q.stone = 10;
  command(loaded, q, { op: "rebuildSite", i: 0, key: "storehouse" });
  assert.equal(q.rubble.length, 0);
  assert.equal(q.storage.food + q.pending.food, 280);
  assert.deepEqual(q.gearChest, equipment);
});

test("A ruined wagon shop's completed cart or wheels still count against all workshop limits", () => {
  for (const id of ["handcart", "wheel"] as const) {
    const { w, p, m, near } = setup();
    near.kind = "wagonshop";
    const other = { ...site("wagonshop", 122, 0), uid: p.nextSite++ };
    p.buildings.push(other);
    const output = { id, amount: 1 };
    near.finished = [
      output,
      id === "wheel" ? { ...output } : null,
      null,
      null,
      null,
      null,
    ];
    near.raidDamage = buildingMaxHP(near) - 1;
    attackStructure(w, p, m);
    p.x = other.x;
    p.y = other.y;
    assert.equal(queueCapacity(p, other, id), 0);
    assert.equal(queueCapacity(p, other, "wheel"), 0);
    if (id === "wheel") assert.equal(waitingWheels(p), 2);
    else assert.match(cartReason(w, p, "craftCart"), /handcart/);
    p.x = near.x;
    p.y = near.y;
    p.wood = 20;
    p.stone = 20;
    command(w, p, { op: "rebuildSite", key: "wagonshop", i: 0 });
    assert.equal(p.rubble.length, 0);
    assert.equal(queueCapacity(p, other, id), 0);
    assert.equal(near.finished[0], output);
  }
});
