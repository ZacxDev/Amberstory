import test from "node:test";
import assert from "node:assert/strict";
import { gearCondition, gearReason } from "./gear.ts";
import { capacity, firstFree, space } from "./inventory.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { stationSite } from "./stations.ts";
import { raidHit } from "./raids.ts";
import { command, restoreWorld, site, type Player } from "./world.ts";
import { validWorkItem, workSlotReason } from "./work-slot.ts";

function fullPack(p: Player) {
  while (space(p)) p.bag[firstFree(p)] = { id: "wood", amount: 20 };
  assert.equal(p.bag.filter(Boolean).length, capacity(p));
}

test("A physical work slot holds the actual find across travel, saves and a return to the same station", () => {
  const run = preset("gear"),
    w = run.world,
    p = w.players[0],
    b = stationSite(p)!;
  const original = p.bag[0]!,
    key = original.gear!.uid;
  const put = { op: "putWork", key, i: 0, x: b.uid };
  const repair = { op: "repairGear", key, i: -2 };
  const before = original.tool!.hp;
  command(w, p, { ...repair, i: 0 });
  assert.equal(original.tool!.hp, before);
  command(w, p, { ...put, x: b.uid! + 1 });
  command(w, p, { ...put, key: "g-0-999999" });
  assert.equal(p.bag[0], original);
  command(w, p, put);
  assert.equal(b.workItem, original);
  assert.equal(p.bag[0], null);
  assert.equal(gearCondition(p, original.gear!), original.tool);
  assert.match(workSlotReason(p, put), /Take/);
  const second = { ...site("bench", p.x + 15, p.y), uid: p.nextSite++ };
  p.buildings.push(second);
  p.activeWorkshop = second.uid;
  command(w, p, repair);
  command(w, p, { op: "takeWork", key, x: b.uid });
  assert.equal(b.workItem, original);
  assert.equal(original.tool!.hp, before);
  p.zone = "Outskirts";
  command(w, p, { op: "takeWork", key, x: b.uid });
  assert.equal(b.workItem, original);
  const solo = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.equal(
    solo.players[0].buildings.find((a) => a.uid === b.uid)?.workItem?.gear?.uid,
    key,
  );
  const loaded = decodeRun(encodeRun(run)).world,
    q = loaded.players[0];
  q.zone = q.name;
  q.activeWorkshop = b.uid!;
  const bench = stationSite(q)!;
  assert.equal(bench.workItem?.gear?.uid, key);
  command(loaded, q, repair);
  assert.equal(bench.workItem?.tool?.hp, 80);
  command(loaded, q, { op: "takeWork", key, x: b.uid });
  command(loaded, q, { op: "takeWork", key, x: b.uid });
  assert.equal(q.bag.filter((a) => a?.gear?.uid === key).length, 1);
  assert.equal(bench.workItem, undefined);
});

test("Staging a worn tool works with a full bag, and re-equipping never overwrites a replacement", () => {
  const { world: w } = preset("repair-lesson"),
    p = w.players[0],
    b = stationSite(p)!;
  const key = "axe",
    x = b.uid,
    tool = p.toolCondition.axe!;
  fullPack(p);
  command(w, p, { op: "putWork", key, x, i: -1 });
  assert.equal(p.equipped.axe, undefined);
  assert.equal(p.toolCondition.axe, undefined);
  assert.equal(b.workOrigin, "axe");
  assert.equal(b.workItem?.tool, tool);
  command(w, p, { op: "takeWork", key, x });
  assert.equal(b.workItem?.tool, tool);
  command(w, p, { op: "equipWork", key, x });
  assert.equal(p.toolCondition.axe, tool);
  assert.equal(b.workOrigin, undefined);
  command(w, p, { op: "putWork", key, x, i: -1 });
  const replacement = { hp: 44, reinforced: false };
  p.bag[0] = { id: "axe", amount: 1, tool: replacement };
  command(w, p, { op: "equip", i: 0, key });
  fullPack(p);
  command(w, p, { op: "equipWork", key, x });
  assert.equal(b.workItem?.tool, tool);
  p.bag[0] = null;
  command(w, p, { op: "equipWork", key, x });
  assert.equal(p.toolCondition.axe, replacement);
  assert.equal(p.bag.find((s) => s?.tool === tool)?.id, "axe");
  assert.equal(b.workItem, undefined);
});

test("Salvage reserves space before consuming gear and gives its output exactly once", () => {
  const { world: w } = preset("gear"),
    p = w.players[0],
    b = stationSite(p)!;
  const stack = p.bag[0]!,
    key = stack.gear!.uid;
  command(w, p, { op: "putWork", key, i: 0, x: b.uid });
  fullPack(p);
  const salvage = { op: "salvageGear", key, i: -2, x: 1 };
  assert.match(gearReason(p, salvage), /pack slot/);
  command(w, p, salvage);
  assert.equal(b.workItem, stack);
  const before = p.spearhead;
  p.bag[0] = null;
  command(w, p, salvage);
  assert.equal(b.workItem, undefined);
  assert.ok(p.spearhead > before);
  const after = p.spearhead;
  command(w, p, salvage);
  assert.equal(p.spearhead, after);
});

test("Wrong stations, inadequate tiers, forged origins and duplicate identities are rejected", () => {
  const run = preset("forge"),
    w = run.world,
    p = w.players[0],
    b = stationSite(p)!;
  const key = p.bag[0]!.gear!.uid;
  assert.match(
    workSlotReason(p, { op: "putWork", key: "axe", i: -1, x: b.uid }),
    /Trestle Bench/,
  );
  b.level = 1;
  const put = { op: "putWork", key, i: 0, x: b.uid };
  assert.match(workSlotReason(p, put), /Ember.*Tier 2/);
  command(w, p, put);
  assert.equal(b.workItem, undefined);
  b.level = 2;
  command(w, p, put);
  assert.ok(validWorkItem(b));
  assert.equal(validWorkItem({ ...b, workOrigin: "boots" }), false);
  assert.equal(validWorkItem({ ...b, kind: "farm" }), false);
  assert.equal(validWorkItem({ ...b, level: 1 }), false);
  p.bag[0] = b.workItem!;
  assert.throws(() => decodeRun(encodeRun(run)));
});

test("Raid destruction recovers the same staged gear in town stock", () => {
  const { world: w } = preset("gear"),
    p = w.players[0],
    b = stationSite(p)!;
  const stack = p.bag[0]!;
  command(w, p, { op: "putWork", key: stack.gear!.uid, i: 0, x: b.uid });
  b.raidDamage = 999;
  raidHit(w, p, b);
  assert.equal(p.buildings.includes(b), false);
  assert.equal(p.gearChest.filter((s) => s === stack).length, 1);
});
