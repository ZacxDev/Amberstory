import { firstFree } from "./inventory.ts";
import assert from "node:assert/strict";
import test from "node:test";
import { fight } from "./combat.ts";
import { drain } from "./feedback.ts";
import { itemsList } from "./equipment.ts";
import {
  allowedStats,
  bonuses,
  compatibleGem,
  compatibleMod,
  gems,
  modCap,
  rarities,
  rollGear,
  uniqueBonus,
  validGear,
} from "./gear.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { withTools, continueHarvest } from "./tool-fixture.ts";
import {
  command,
  mob,
  restoreWorld,
  swingWeapon,
  tick,
  world,
} from "./world.ts";
import { wearTool } from "./tools.ts";

test("role pools cover every tier, including unique powers and modifier caps", () => {
  const p = world(42).players[0];
  for (const id of itemsList)
    for (const tier of rarities)
      for (let level = 1; level <= 24; level += 3) {
        const g = rollGear(p, level, tier, "Trial", { id, unique: true });
        assert.ok(validGear(g), g.name);
        assert.ok(allowedStats(id).includes(g.base.stat));
        assert.ok(compatibleMod(g, uniqueBonus(g)!.stat));
        for (const m of g.mods)
          assert.ok(compatibleMod(g, m.stat) && m.value <= modCap(g, m.stat));
      }
  const spear = rollGear(p, 12, "rare", "Trial", { id: "spear" });
  for (const stat of [
    "luck",
    "trade",
    "armor",
    "knockbackResist",
    "gold",
    "gathering",
  ] as const)
    assert.ok(!compatibleMod(spear, stat));
  assert.deepEqual(
    gems.filter((gem) => compatibleGem(spear, gem)),
    ["ruby", "diamond"],
  );
  assert.equal(validGear({ ...spear, unique: "Hearthguard" }), false);
  assert.equal(validGear({ ...spear, sockets: ["amber"] }), false);
  const old = {
    ...spear,
    mods: [{ stat: "armor", value: 1 }, ...spear.mods.slice(1)],
  };
  assert.equal(validGear(old), false);
  assert.equal(validGear({ ...old, poolVersion: undefined }), true);
});

test("passive spear parry requires a working weapon, frontal contact and melee", () => {
  for (const mode of [
    "front",
    "back",
    "side",
    "broken",
    "unarmed",
    "Spores",
    "Slam",
    "cart",
    "miss",
    "invulnerable",
  ]) {
    const w = world(12),
      p = w.players[0];
    w.t = 50;
    if (mode !== "unarmed") withTools(p, ["spear"]);
    if (mode === "broken") p.toolCondition.spear!.hp = 0;
    if (mode === "cart") p.cart.hitched = true;
    if (mode === "invulnerable") p.invulnerable = 60;
    p.motion.dir = { x: 1, y: 0 };
    p.x = p.y = 0;
    p.lootSeed = mode === "miss" ? 1 : 1972;
    assert.equal(
      bonuses(p).parry,
      ["unarmed", "broken"].includes(mode) ? 0 : 5,
    );
    const m = mob(
      p.zone,
      "wolf",
      mode === "side" ? 0 : mode === "back" ? -40 : 40,
      mode === "side" ? 25 : 0,
    );
    if (mode === "Spores" || mode === "Slam")
      m.threat = {
        move: mode,
        at: w.t,
        origin: { x: 40, y: 0 },
        x: 0,
        y: 0,
        target: p.id,
      };
    fight(w, m, p, 8);
    const fx = drain(w);
    if (mode === "front") {
      assert.deepEqual(fx, [
        { type: "parry", player: p.id, x: 0, y: 0, zone: p.zone, owner: 8 },
      ]);
      assert.equal(p.hp, 100);
      assert.equal(p.x, 0);
    } else if (mode === "invulnerable") {
      assert.equal(fx.length, 0);
      assert.equal(p.hp, 100);
    } else {
      assert.equal(fx[0]?.type, "hurt", mode);
      assert.ok(p.hp < 100, mode);
    }
  }
});

test("working spear bonuses cap parry, speed up strikes, and preserve uses", () => {
  const w = world(7),
    p = w.players[0];
  withTools(p, ["spear"]);
  const g = rollGear(p, 24, "epic", "Trial", { id: "spear" });
  p.wornGear.spear = g;
  g.mods = [
    { stat: "attackSpeed", value: 13 },
    { stat: "preserve", value: 13 },
    { stat: "parry", value: 4 },
  ];
  g.unique = "Briar Guard";
  assert.ok(validGear(g));
  assert.equal(bonuses(p).parry, 12);
  p.lootSeed = 1972;
  const before = p.toolCondition.spear!.hp;
  wearTool(w, p, "spear");
  assert.equal(p.toolCondition.spear!.hp, before);
  swingWeapon(w, p, { kind: "wolf", x: p.x + 35, y: p.y });
  assert.equal(p.cool - w.t, 13);
  p.toolCondition.spear!.hp = 0;
  assert.equal(bonuses(p).parry, 0);
  assert.equal(bonuses(p).attackSpeed, 0);
});

test("set discoveries require activation, persist after removal, and migrate from worn gear", () => {
  const run = preset("sets"),
    w = run.world,
    p = w.players[0],
    set = "Deepwood Hunter";
  assert.deepEqual(p.knownSets, {});
  const parts = p.bag.filter((s) => s?.gear?.set === set);
  assert.equal(parts.length, 4);
  for (const [index, s] of parts.entries()) {
    command(w, p, { op: "equip", key: s!.id, i: p.bag.indexOf(s) });
    assert.equal(p.knownSets[set], [undefined, 2, 2, 4][index]);
  }
  assert.equal(bonuses(p).critDamage - bonuses(p, {}).critDamage, 20);
  assert.deepEqual(bonuses(p, p.knownSets), bonuses(p));
  const raw = JSON.parse(encodeRun(run));
  delete raw.world.players[0].knownSets;
  assert.deepEqual(decodeRun(JSON.stringify(raw)).world.players[0].knownSets, {
    [set]: 4,
  });
  assert.deepEqual(restoreWorld(raw.world).players[0].knownSets, { [set]: 4 });
  for (const invalid of [{ [set]: 3 }, { none: 4 }, [], null]) {
    const checkpoint = JSON.parse(encodeRun(run));
    checkpoint.world.players[0].knownSets = invalid;
    assert.throws(
      () => decodeRun(JSON.stringify(checkpoint)),
      /Invalid set discoveries/,
    );
  }
  for (const piece of parts) {
    const open = firstFree(p);
    command(w, p, { op: "unequip", key: piece!.id, x: open });
  }
  assert.deepEqual(bonuses(p), bonuses(p, {}));
  assert.deepEqual(decodeRun(encodeRun(run)).world.players[0].knownSets, {
    [set]: 4,
  });
});

test("field equipment improves hammer work and trains the matching skills on harvest and collection", () => {
  const w = world(3),
    p = w.players[0];
  w.players = [p];
  withTools(p, ["hammer", "axe"]);
  p.wood = 6;
  p.stone = 2;
  command(w, p, { op: "build", key: "rack", x: 0, y: 130 });
  const project = p.projects[0];
  p.wornGear.hammer = rollGear(p, 9, "common", "Forge", { id: "hammer" });
  p.wornGear.hammer.mods = [];
  p.x = 0;
  p.y = 90;
  command(w, p, { op: "supply", i: project.uid });
  command(w, p, { op: "go", key: "work-" + project.uid, x: 0, y: 130 });
  assert.equal(project.progress, 29.2);
  p.cool = 0;
  const tree = w.nodes.find((n) => n.kind === "tree" && n.zone === p.zone)!;
  p.x = tree.x;
  p.y = tree.y;
  const axe = rollGear(p, 9, "rare", "Forge", { id: "axe" });
  axe.mods = [
    { stat: "gatherXP", value: 5 },
    { stat: "carryXP", value: 5 },
  ];
  p.wornGear.axe = axe;
  p.lootSeed = 1972;
  command(w, p, { op: "go", key: "tree", x: tree.x, y: tree.y });
  tick(w);
  assert.equal(p.skills.logging, 2);
  for (let i = 0; i < 180 && p.harvest >= 0; i++) {
    continueHarvest(w, p);
    tick(w);
  }
  const stack = w.drops.find((d) => d.kind === "wood" && !d.loose)!;
  const before = p.skills.carrying,
    amount = stack.amount;
  p.lootSeed = 1972;
  command(w, p, { op: "pickup", i: stack.id });
  assert.equal(p.skills.carrying, before + amount + 1);
});
