import test from "node:test";
import assert from "node:assert/strict";
import { command, world, site } from "./world.ts";
import {
  gearReason,
  rollGear,
  gearCommand,
  compatibleGem,
  gems,
} from "./gear.ts";
import { serviceCap, serviceFor, stationSite } from "./stations.ts";
import { projectAction, duration } from "./construction.ts";
import { withTools } from "./tool-fixture.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";

test("Service uses type and level, independent of rarity, and fitted gems require the jeweler", () => {
  const p = world(51).players[0];
  assert.equal(
    serviceFor(rollGear(p, 6, "epic", "Camp", { id: "spear" })),
    "bench",
  );
  assert.equal(
    serviceFor(rollGear(p, 7, "common", "Camp", { id: "spear" })),
    "forge",
  );
  assert.equal(
    serviceFor(rollGear(p, 17, "common", "Camp", { id: "axe" })),
    "bench",
  );
  const armor = rollGear(p, 12, "rare", "Camp", { id: "mail" });
  assert.equal(serviceFor(armor), "forge");
  armor.sockets[0] = "ruby";
  assert.equal(serviceFor(armor), "jeweler");
  assert.equal(
    serviceFor(rollGear(p, 3, "rare", "Camp", { id: "hammer", unique: true })),
    "jeweler",
  );
  assert.deepEqual(
    [1, 2, 3].map((n) => serviceCap("bench", n)),
    [6, 12, 100],
  );
  for (const type of ["forge", "jeweler"] as const)
    assert.deepEqual(
      [1, 2, 3].map((n) => serviceCap(type, n)),
      [10, 16, 100],
    );
});
test("Workbench upgrades use real sites. A remote upgraded bench cannot service the local tool", () => {
  const w = world(412, true),
    p = w.players[0];
  p.customized = true;
  withTools(p);
  p.questHistory.patrol = 1;
  const local = { ...site("bench", 25, 65), uid: p.nextSite++ },
    remote = { ...site("bench", 410, 110), uid: p.nextSite++, level: 3 };
  p.buildings.push(local, remote);
  const g = rollGear(p, 8, "rare", "Expedition", { id: "axe" });
  p.bag.push({
    id: "axe",
    amount: 1,
    tool: { hp: 55, reinforced: false },
    gear: g,
  });
  p.binding = 3;
  const c = { op: "repairGear", key: g.uid, i: 0 };
  local.workXP = 127;
  assert.equal(stationSite(p), local);
  assert.match(gearReason(p, c), /Upgrade Carpenter’s Bench to Tier 2/);
  command(w, p, c);
  assert.equal(p.binding, 3);
  command(w, p, { op: "upgrade", i: 0 });
  const j = p.projects[0];
  assert.equal(j.upgrade, local.uid);
  p.wood = 8;
  p.stone = 4;
  projectAction(w, p, j.uid);
  j.progress = duration(j) - 10;
  projectAction(w, p, j.uid, true);
  assert.equal(local.level, 2);
  assert.equal(local.workXP, 127);
  assert.equal(gearReason(p, c), "");
  command(w,p,{op:"putWork",key:g.uid,i:0,x:local.uid});
  command(w,p,{...c,i:-2});
  command(w,p,{op:"takeWork",key:g.uid,x:local.uid});
  assert.equal(p.binding, 1);
  assert.equal(local.workXP, 128);
  assert.equal(remote.workXP, undefined);
  assert.equal(p.bag[0]!.tool!.hp, 100);
});
test("Forge cap blocks repairs and upgrades before spending, and the upgraded building survives reload", () => {
  const run = preset("forge"),
    p = run.world.players[0],
    forge = stationSite(p)!;
  const g = p.bag[0]!.gear!;
  p.bag[0]!.tool!.hp = 61;
  forge.level = 1;
  const inventory = p.storage.binding;
  for (const op of ["repairGear", "upgradeGear"]) {
    const c = { op, key: g.uid, i: 0 };
    assert.match(gearReason(p, c), /Upgrade Ember/);
    gearCommand(run.world, p, c);
  }
  assert.equal(p.storage.binding, inventory);
  assert.equal(g.upgrade, 0);
  assert.equal(p.bag[0]!.tool!.hp, 61);
  forge.level = 2;
  const w = decodeRun(encodeRun(run)).world,
    q = w.players[0];
  command(w,q,{op:"putWork",key:g.uid,i:0,x:forge.uid});
  command(w, q, { op: "repairGear", key: g.uid, i: -2 });
  assert.equal(stationSite(q)!.workItem!.tool!.hp, 80);
  command(w, q, { op: "upgradeGear", key: g.uid, i: -2 });
  command(w,q,{op:"takeWork",key:g.uid,x:forge.uid});
  assert.equal(q.bag[0]!.gear!.upgrade, 1);
});
test("Gem setting and later enchanted repairs check the selected jeweler level", () => {
  const run = preset("jeweler"),
    w = run.world,
    p = w.players[0],
    j = stationSite(p)!;
  const g = p.bag[0]!.gear!,
    gem = gems.find((k) => compatibleGem(g, k))!;
  const op = { op: "socketGear", key: g.uid, i: 0, x: gems.indexOf(gem) };
  j.level = 1;
  const before = p.gems[gem];
  command(w, p, op);
  assert.equal(p.gems[gem], before);
  j.level = 2;
  command(w,p,{op:"putWork",key:g.uid,i:0,x:j.uid});
  command(w,p,{...op,i:-2});
  assert.equal(p.gems[gem], before - 1);
  g.durability!--;
  j.level = 1;
  const c = { op: "repairGear", i: -2, key: g.uid };
  assert.match(gearReason(p, c), /Upgrade Jeweler/);
  j.level = 2;
  command(w, p, c);
  assert.equal(g.durability, g.maxDurability);
  command(w, p, { op: "upgrade", i: p.buildings.indexOf(j) });
  assert.equal(p.projects[0]?.upgrade, j.uid);
});
