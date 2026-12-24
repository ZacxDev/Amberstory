import { collect } from "./exchange-fixture.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { command, player, site, world, tick } from "./world.ts";
import { createChests, trailRarity } from "./treasure.ts";
import { preset } from "./playtest.ts";
import { objective } from "./journal.ts";
import { completeQuest } from "./quest-rewards.ts";
import { gearStation } from "./stations.ts";
import { unlock } from "./construction.ts";
test("Trail chest has exactly 50 Epic results per 10,000 probability intervals and nothing higher", () => {
  const tiers = Array.from({ length: 10000 }, (_, i) => trailRarity(i / 10000));
  assert.equal(tiers.filter((t) => t === "epic").length, 50);
  assert.equal(tiers.includes("legendary") || tiers.includes("mythic"), false);
  assert.equal(trailRarity(0.005), "rare");
  let epic = 0;
  for (let i = 0; i < 2000; i++) {
    const chest = createChests([player(0, false, i)])[0];
    const stack = chest.slots[2]!;
    assert.ok(chest.key === "cache-trail" && "gear" in stack && stack.gear);
    assert.ok(!["legendary", "mythic"].includes(stack.gear.rarity));
    if (stack.gear.rarity === "epic") epic++;
  }
  assert.ok(epic > 0 && epic < 25);
});
test("the workbench teaches the complete repair loop, then points to Moss", () => {
  const w = preset("repair-lesson").world,
    p = w.players[0];
  const goal = () => objective(p, w.t, w.drops, w);
  assert.equal(goal().reward, "practice");
  const bench = p.buildings.find((b) => b.kind === "bench")!;
  command(w, p, { op: "go", key: "bench", x: bench.x, y: bench.y });
  assert.equal(p.interaction, "workshop");
  command(w, p, { op: "practice" });
  const key = p.bag[0]!.gear!.uid;
  assert.equal(goal().reward, "repair");
  command(w, p, { op: "craftPart", key: "binding" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 80; i++) tick(w);
  collect(w, "binding");
  command(w,p,{op:"putWork",key,i:0,x:bench.uid});
  command(w, p, { op: "repairGear", i: -2, key });
  assert.equal(goal().reward, "salvage");
  command(w, p, { op: "salvageGear", i: -2, key, x: 1 });
  assert.equal(goal().reward, "rescue");
});
test("the blade story teaches forge upgrades and guides the first gem without a random drop", () => {
  const w = world(100, true),
    p = w.players[0];
  p.quest = 2;
  p.specialists.push("forge");
  p.buildings.push(site("forge", 100, 32));
  assert.ok(unlock(p, "jeweler"));
  completeQuest(w, p, "blade");
  const goal = () => objective(p, w.t, w.drops, w);
  assert.equal(goal().reward, "enhance");
  assert.equal(unlock(p, "jeweler"), "");
  completeQuest(w, p, "enhance");
  assert.equal(goal().reward, "jeweler");
  p.buildings.push(site("jeweler", p.x + 15, p.y));
  completeQuest(w, p, "jeweler");
  assert.equal(p.gems.amber, 1);
  assert.equal(gearStation(p), "jeweler");
  assert.equal(goal().reward, "inlay");
  completeQuest(w, p, "inlay");
  assert.equal(goal().reward, "defense");
});
