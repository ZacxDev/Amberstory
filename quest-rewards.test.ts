import { travel as moveFixture } from "./world.ts";
import test from "node:test";
import assert from "node:assert/strict";
import { completeQuest, questIds, prize } from "./quest-rewards.ts";
import { objective } from "./journal.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { world, command, tick, restoreWorld, site } from "./world.ts";
import { capacity, space } from "./inventory.ts";
import { armor } from "./equipment.ts";
import { withTools } from "./tool-fixture.ts";
import { hostSpot } from "./rooms.ts";
import { raidTick } from "./raids.ts";

test("tutorial rewards wait for completed quests, survive reload, and never pay for cancelled crafts or re-equipping", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  for (const [index, kind] of ["branch", "flintStone", "grass", "grass"].entries()) {
    const n = w.nodes.find((n) => n.kind === kind && n.zone === p.name && !n.ready)!;
    Object.assign(p, { x: n.x, y: n.y });
    command(w, p, { op: "go", key: kind, x: n.x, y: n.y });
    for (let i = 0; i < 10; i++) tick(w);
    assert.equal(p.xp, index === 3 ? 9 : index + 1);
  }
  assert.deepEqual(Object.keys(p.questHistory), ["gather_axe"]);
  for (const key of ["flake", "axeHead", "plantCord"]) {
    command(w, p, { op: "makeComponent", key });
    for (let i = 0; i < 60; i++) tick(w);
  }
  assert.equal(objective(p, w.t).reward, "craft_axe");
  command(w, p, { op: "craftTool", key: "axe" });
  tick(w);
  command(w, p, { op: "cancelCraft" });
  assert.equal(p.xp, 9);
  command(w, p, { op: "craftTool", key: "axe" });
  for (let i = 0; i < 80; i++) tick(w);
  assert.equal(p.xp, 14);
  assert.equal(objective(p, w.t).reward, "equip_axe");
  command(w, p, { op: "equip", key: "axe", i: 0 });
  assert.equal(p.xp, 19);
  const copy = restoreWorld(JSON.parse(JSON.stringify(w))),
    q = copy.players[0];
  command(copy, q, { op: "unequip", key: "axe", x: 0 });
  command(copy, q, { op: "equip", key: "axe", i: 0 });
  assert.equal(q.xp, 19);
  assert.equal(q.equipped.axe, "axe");
  assert.equal(objective(q, copy.t).reward, "tree");
});

test("every catalog entry pays fixed XP once per player, including tick zero", () => {
  const w = world(),
    p = w.players[0],
    bot = w.players[1];
  for (const id of questIds) {
    const start = p.xp;
    completeQuest(w, p, id);
    assert.equal(p.xp - start, prize(id).xp);
    assert.ok(prize(id).xp > 0);
    const paid = JSON.stringify(p);
    completeQuest(w, p, id);
    assert.equal(JSON.stringify(p), paid);
    completeQuest(w, bot, id);
  }
  assert.deepEqual(bot.questHistory, {});
  assert.equal(p.gold, 65 + 8 + 20);
  assert.equal(p.storage.food, 7);
  assert.equal(p.storage.wood, 12);
  assert.equal(p.skills.logging, 3);
  assert.equal(p.skills.mining, 8 + 5);
  assert.equal(p.skills.combat, 5);
});

test("an old campaign keeps progression without retroactive XP, items or gold", () => {
  const raw = JSON.parse(JSON.stringify(preset("raid").world));
  const old = raw.players[0];
  delete old.questHistory;
  delete old.storedPin;
  old.quest = 3;
  const w = restoreWorld(raw),
    p = w.players[0];
  assert.equal(p.questHistory.defense, -1);
  assert.equal(p.questHistory.ember, -1);
  assert.equal(p.questHistory.fern, -1);
  const before = JSON.stringify(p);
  for (const id of [
    "defense",
    "blade",
    "fern",
    "tent",
    "farm",
    "craft_axe",
  ] as const)
    completeQuest(w, p, id);
  assert.equal(JSON.stringify(p), before);
  assert.equal(p.xp, 0);
  assert.equal(p.gold, 100);
  assert.equal(p.storedPin, false);
});

test("the finale stores a full-pack prize, grants it once and keeps it out of the shop", () => {
  const run = preset("raid"),
    w = run.world,
    p = w.players[0];
  p.wood = 20 * capacity(p);
  assert.equal(space(p), 0);
  p.underAttack = true;
  raidTick(w, p);
  assert.equal(p.quest, 3);
  assert.equal(p.xp, 165);
  assert.equal(p.storedPin, true);
  assert.equal(p.gold, 120);
  assert.equal(p.bag.length, capacity(p));
  const copy = decodeRun(encodeRun(run)).world,
    q = copy.players[0];
  command(copy, q, { op: "takePin" });
  assert.equal(q.storedPin, true);
  q.wood -= 20;
  command(copy, q, { op: "takePin" });
  command(copy, q, { op: "takePin" });
  assert.equal(q.storedPin, false);
  assert.equal(q.bag.filter((s) => s?.id === "wardenPin").length, 1);
  command(copy, q, {
    op: "equip",
    key: "wardenPin",
    i: q.bag.findIndex((s) => s?.id === "wardenPin"),
  });
  assert.equal(armor(q.equipped), 1);
  q.wood -= 20;
  q.buildings.push(site("forge", 220, -120));
  command(copy, q, { op: "outfit", key: "wardenPin" });
  assert.ok(!q.bag.some((s) => s?.id === "wardenPin"));
  q.underAttack = true;
  raidTick(copy, q);
  assert.equal(q.xp, 180);
  assert.equal(q.storedPin, false);
});

test("Ember teaches ore repair, and the blade pays its gold exactly once", () => {
  const w = world(),
    p = w.players[0];
  withTools(p);
  Object.assign(p, {
    customized: true,
    ore: 4,
    food: 6,
    zone: "Outskirts",
    x: 210,
    y: 106,
  });
  p.questHistory.fletcher = 1;
  p.toolCondition.axe!.hp = 2;
  command(w, p, { op: "oreRepair", key: "axe" });
  assert.equal(p.ore, 4);
  p.buildings.push(site("house", 0, -124), site("forge", 230, 20));
  p.recruits.push("farm");
  command(w, p, { op: "recruit", key: "forge" });
  assert.equal(p.xp, 60);
  command(w, p, { op: "oreRepair", key: "axe" });
  assert.equal(p.toolCondition.axe!.hp, 100);
  assert.equal(p.ore, 3);
  moveFixture(p, p.name);
  command(w, p, { op: "assign", key: "forge" });
  for (let i = 0; i < 800 && p.residents.some(r=>r.escort); i++) tick(w);
  Object.assign(p, { zone: p.name + "/forge", ...hostSpot });
  command(w, p, { op: "quest" });
  const start = p.xp;
  // Raw ore is no use to Ember. She works bars.
  command(w, p, { op: "quest" });
  assert.equal(p.quest, 1);
  assert.equal(p.ore, 3);
  p.ironBar = 3;
  command(w, p, { op: "quest" });
  command(w, p, { op: "quest" });
  assert.equal(p.gold, 30);
  assert.equal(p.ironBar, 1);
  assert.equal(p.xp - start, 100);
  assert.equal(p.quest, 2);
});
