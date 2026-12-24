import assert from "node:assert/strict";
import test from "node:test";
import { command, tick, world, site, restoreWorld } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { founderOrders, makeFounder } from "./founder.ts";
import {
  ensureResidents,
  tickResidents,
  workCrew,
  availableWorker,
  assignWorker,
} from "./residents.ts";

function fixture() {
  const w = world(372),
    p = w.players[0];
  p.workers = 1;
  p.tutorial.legacy = true;
  p.buildings.push(site("tent", 0, -90));
  ensureResidents(p);
  const r = p.residents[0];
  p.controlledCharacterId = r.id;
  r.controlled = true;
  const founder = (p.founder = makeFounder(p));
  function run(n: number) {
    for (let i = 0; i < n; i++) {
      w.t++;
      tickResidents(w, p);
    }
  }
  return { w, p, r, founder, run };
}
test("founder works in town without simulating or staffing a controlled resident twice", () => {
  const { w, p, r, founder, run } = fixture();
  const start = [r.x, r.y, r.walk, r.hungerTicks];
  assert.deepEqual(workCrew(p), [founder]);
  assert.equal(availableWorker(r), false);
  assert.equal(assignWorker(p, "food", r.id), undefined);
  assert.equal(founderOrders(p, false, "wood,food"), true);
  assert.equal(founderOrders(p, false, "wood,wood"), false);
  assert.equal(founderOrders(p, false, "__proto__"), false);
  assert.deepEqual(founder.priorities, ["wood", "food"]);
  assert.equal(founderOrders(p, true, "defend,food"), true);
  assert.equal(founderOrders(p, true, "invalid"), false);
  assert.deepEqual(founder.fieldJobs, ["defend", "food"]);
  const tool = { hp: 100, reinforced: false };
  founder.kit.tool = { id: "axe", amount: 1, tool };
  run(620);
  assert.ok(tool.hp < 100);
  assert.ok(p.storage.wood > 0);
  assert.ok(founder.skills.wood > 0);
  assert.deepEqual([r.x, r.y, r.walk, r.hungerTicks], start);
  assert.equal(p.residents.length, 1);
  assert.equal(p.workers, 1);
  assert.equal(p.nextResident, 1);
  const prior = founder.walk;
  delete r.controlled;
  delete p.controlledCharacterId;
  run(10);
  assert.equal(founder.walk, prior);
});
test("field orders keep the founder in their own zone, train them and return home on foot", () => {
  const { w, p, founder, run } = fixture();
  w.mobs = [];
  w.boars = [];
  const vein = w.nodes.find((n) => n.kind === "copperOre" && n.level === 1)!;
  w.nodes = [vein];
  Object.assign(founder, {
    x: vein.x,
    y: vein.y,
    escort: { zone: vein.zone, protectedUntil: 0 },
  });
  founder.kit.tool = {
    id: "pickaxe",
    amount: 1,
    tool: { hp: 50, reinforced: false },
  };
  founderOrders(p, true, "copperOre");
  run(1);
  assert.equal(vein.hits, 1);
  assert.equal(founder.escort?.zone, vein.zone);
  run(100);
  assert.ok(vein.ready);
  assert.ok(founder.skills.stone > 0);
  assert.equal(p.skills.leadership, 0);
  assert.equal(founder.skills.leadership, 2);
  founderOrders(p, true, "");
  run(700);
  assert.equal(founder.escort, undefined);
  assert.equal(p.storage.copperOre, 3);
  assert.equal(founder.companion, undefined);
});

test("switching to Fern lets the founder use their own axe and keeps wear across reload and return", () => {
  const w = world(5174),
    p = w.players[0];
  p.tutorial.legacy = true;
  p.customized = true;
  p.workers = 1;
  p.buildings.push(site("tent", 0, -90));
  ensureResidents(p);
  withTools(p);
  const fern = p.residents[0];
  const before = p.toolCondition.axe!.hp;
  command(w, p, { op: "switchCharacter", i: fern.id });
  assert.equal(p.controlledCharacterId, fern.id);
  command(w, p, { op: "founderTown", key: "wood,food" });
  for (let i = 0; i < 650 && !p.storage.wood; i++) tick(w);
  assert.ok(p.storage.wood > 0, p.founder!.status);
  const after = p.founder!.body!.gear.axe!.tool!.hp;
  assert.ok(after < before);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = saved.players[0];
  assert.equal(q.controlledCharacterId, fern.id);
  command(saved, q, { op: "switchCharacter", i: q.founder!.id });
  assert.equal(q.controlledCharacterId, undefined);
  assert.equal(q.toolCondition.axe!.hp, after);
  assert.equal(q.gearChest.length, 0);
});
