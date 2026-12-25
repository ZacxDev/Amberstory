import test from "node:test";
import assert from "node:assert/strict";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { command } from "./world.ts";
import { tickRegionalStaff } from "./regional-staff.ts";
import { merchantAt } from "./commerce.ts";
import { census, audit } from "./sequence-census.ts";
import { tickResidentNeeds } from "./needs.ts";

test("a worker brings food, walks to the stall and returns with their actual kit", () => {
  const run = preset("crossing-trade"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0],
    site = w.publicWorks.sites[0];
  const before = census(w),
    kit = r.kit.weapon;
  const order = { op: "assignRegional", key: "merchant", i: r.id, x: site.id };
  p.x += 400;
  command(w, p, order);
  assert.equal(r.assignment, undefined);
  p.x -= 400;
  command(w, p, order);
  assert.deepEqual(census(w), before);
  assert.equal(merchantAt(w, site), undefined);
  command(w, p, { ...order, i: p.residents[1].id });
  assert.ok(!p.residents[1].assignment);
  const visited = new Set();
  for (let i = 0; i < 2000 && !merchantAt(w, site); i++) {
    visited.add(r.escort?.zone);
    tickRegionalStaff(w, p, r);
  }
  assert.ok(visited.has("Outskirts"));
  assert.equal(merchantAt(w, site)?.id, r.id);
  const restored = decodeRun(encodeRun(run));
  assert.equal(merchantAt(restored.world, site)?.id, r.id);
  command(w, p, { op: "regionalRecall", i: r.id });
  assert.ok(!merchantAt(w, site));
  for (let i = 0; i < 2000 && r.assignment; i++) tickRegionalStaff(w, p, r);
  assert.equal(r.escort, undefined);
  assert.equal(r.kit.weapon, kit);
  assert.deepEqual(census(w), before);
  audit(w);
});
test("a guard needs a working weapon and cannot eat from a distant town", () => {
  const run = preset("crossing-trade"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  const weapon = r.kit.weapon!;
  delete r.kit.weapon;
  const order = { op: "assignRegional", key: "guard", i: r.id, x: 1 };
  command(w, p, order);
  assert.ok(!r.assignment);
  r.kit.weapon = weapon;
  command(w, p, order);
  assert.ok(r.escort);
  r.escort.zone = "Crossroads";
  r.x = 0;
  r.hunger = 20;
  r.personal = Array(6).fill(null);
  p.storage.food = 20;
  p.x = 430;
  tickResidentNeeds(p, r, w.t);
  assert.equal(p.storage.food, 20);
  assert.ok(r.hunger <= 20);
  w.mobs = [];
  tickRegionalStaff(w, p, r);
  assert.equal(p.residents[0].assignment?.returning, true);
});
test("public stock stays in the census and dangling duties fail checkpoint validation", () => {
  const run = preset("crossing-trade"),
    w = run.world,
    p = w.players[0];
  const before = census(w);
  command(w, p, {
    op: "stallList",
    i: 1,
    x: p.bag.findIndex((v) => v?.id === "wood"),
    key: "wood",
    y: 12,
    cells: [3],
  });
  assert.equal(w.commerce.stalls[0].listings.length, 1);
  audit(w);
  assert.deepEqual(census(w), before);
  const duty = preset("crossing-night");
  duty.world.players[0].residents[0].assignment!.site = 999;
  assert.throws(() => decodeRun(encodeRun(duty)), /regional assignment/);
});
