import assert from "node:assert/strict";
import test from "node:test";
import {
  gatherWithCompanion,
  unloadCompanion,
  removeGathered,
  resourceBlocker,
} from "./companion-gather.ts";
import { type Resident, ensureResidents } from "./residents.ts";
import { world, site, mob } from "./world.ts";
import { dayTicks } from "./clock.ts";

function equip(r: Resident, hp = 50) {
  const tool = { hp, reinforced: false };
  r.kit.tool = { id: "pickaxe", amount: 1, tool };
  return tool;
}
function setup() {
  const w = world(372),
    p = w.players[0];
  p.workers = 2;
  ensureResidents(p);
  w.mobs = [];
  w.boars = [];
  const ore = w.nodes.find((n) => n.kind === "copperOre" && n.level === 1)!;
  w.nodes = [ore];
  const here = { x: ore.x, y: ore.y };
  Object.assign(p, { ...here, zone: "Willowfen", customized: true });
  for (const r of p.residents) {
    Object.assign(r, {
      ...here,
      escort: { zone: p.zone, protectedUntil: 0 },
      companion: { mode: "follow" },
      fieldJobs: ["copperOre"],
    });
  }
  const [r, b] = p.residents;
  const tool = equip(r);
  equip(b);
  function run(n: number) {
    for (let i = 0; i < n; i++) {
      w.t++;
      gatherWithCompanion(w, p, r);
    }
  }
  return { w, p, r, b, tool, ore, run };
}
test("Companions reserve one shared vein, respect player swings and use their own training and picks", () => {
  const { w, p, r, b, tool, ore, run } = setup();
  p.harvest = 0;
  run(1);
  assert.equal(ore.hits, 0);
  p.harvest = -1;
  run(1);
  assert.equal(ore.hits, 1);
  assert.equal(gatherWithCompanion(w, p, b), false);
  assert.equal(ore.hits, 1);
  assert.equal(tool.hp, 49);
  assert.equal(p.skills.leadership, 0);
  run(100);
  assert.equal(ore.hits, 6);
  assert.equal(tool.hp, 44);
  assert.equal(r.personal?.[0]?.id, "copperOre");
  assert.equal(r.personal?.[0]?.amount, 3);
  assert.ok(ore.ready - w.t > 90 * dayTicks - 100);
  assert.equal(p.skills.leadership, 2);
  assert.equal(p.skills.mining, 0);
  assert.ok(r.skills.stone > 0);
  assert.equal(w.drops.length, 0);
});
test("A broken pick, distant player, hostile patrol, or full pack interrupts work without resetting a partial vein", () => {
  const { w, p, r, tool, ore, run } = setup();
  tool.hp = 1;
  run(30);
  assert.equal(ore.hits, 1);
  assert.match(resourceBlocker(p, r, "copperOre"), /Repair/);
  equip(r);
  p.x += 410;
  run(30);
  p.x -= 410;
  w.mobs.push(mob(p.zone, "wolf", p.x + 50, p.y, 1));
  run(30);
  w.mobs = [];
  r.personal = Array.from({ length: 6 }, () => ({ id: "wood", amount: 20 }));
  run(30);
  assert.equal(ore.hits, 1);
  r.personal[1] = { id: "copperOre", amount: 19 };
  run(30);
  assert.equal(ore.hits, 1);
  r.personal[1]!.amount = 17;
  run(100);
  assert.equal(ore.hits, 6);
  assert.equal(r.personal[1]?.amount, 20);
});
test("Gatherers respect priority, skip unavailable tools, and never grab player valuables or another owner's drops", () => {
  const { w, p, r, run } = setup();
  r.fieldJobs = ["copperOre", "fiber", "collect"];
  delete r.kit.tool;
  w.nodes.push({ ...w.nodes[0], kind: "reed" });
  const base = { zone: p.zone, x: p.x, y: p.y, amount: 2 };
  w.drops.push(
    { ...base, id: 1, kind: "food", source: "herb", owner: 1 },
    { ...base, id: 2, kind: "gold", source: "gold" },
    { ...base, id: 3, kind: "wood", source: "tree", returned: true },
    { ...base, id: 4, kind: "hide", source: "hide", owner: p.id },
  );
  run(1);
  assert.equal(r.personal?.[0]?.id, "reed");
  assert.equal(w.drops.length, 4);
  run(20);
  assert.equal(r.personal?.[1]?.id, "hide");
  assert.deepEqual(
    w.drops.map((d) => d.id),
    [1, 2, 3],
  );
  assert.equal(p.skills.leadership, 2);
});
test("Delivery keeps existing provisions, counts withdrawals once, and respects physical storage space", () => {
  const { p, r, run } = setup();
  r.personal = Array(6).fill(null);
  r.personal![0] = { id: "copperOre", amount: 5 };
  run(100);
  assert.equal(r.personal![0]?.amount, 8);
  removeGathered(r, "copperOre", 1);
  r.personal![0]!.amount--;
  r.escort!.zone = p.zone = p.name;
  p.campaign = true;
  unloadCompanion(p, r);
  assert.equal(r.personal![0]?.amount, 7);
  p.buildings.push({ ...site("crate", 0, 0), uid: 1 });
  unloadCompanion(p, r);
  unloadCompanion(p, r);
  assert.equal(p.storage.copperOre, 2);
  assert.equal(r.personal![0]?.amount, 5);
});

test("collectors leave the player's unfinished carcass in place",()=>{
  const {w,p,r,run}=setup();
  r.fieldJobs=["collect"];
  w.drops.push({owner:p.id, zone:p.zone, x:p.x, y:p.y, id:w.nextDrop++, source:"hide",kind:"hide",amount:2,carcass:true});
  run(10);
  assert.equal(w.drops.length,1);
  assert.equal(w.drops[0].amount,2);
});
