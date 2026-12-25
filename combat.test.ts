import assert from "node:assert/strict";
import test from "node:test";
import {
  command,
  dist,
  mob,
  player,
  resources,
  restoreWorld,
  swingTicks,
  tick,
  world,
} from "./world.ts";
import { withTools, continueHarvest } from "./tool-fixture.ts";
import { pushAway } from "./combat.ts";
import { onLand } from "./terrain.ts";

for (const [kind, item, tool] of [
  ["tree", "wood", "axe"],
  ["rock", "stone", "pickaxe"],
] as const)
  for (const take of [true, false])
    test(
      kind +
        (take
          ? " shares a two-piece early pickup across reload"
          : " keeps a loose piece separate from the final stack"),
      (t) => {
        const initial = world(),
          hero = initial.players[0];
        initial.players = [hero, player(2)];
        const node = initial.nodes.find(
          (n) => n.kind === kind && n.zone === hero.zone,
        )!;
        withTools(hero, [tool]);
        Object.assign(hero, { x: node.x, y: node.y });
        t.mock.method(Math, "random", () => (take ? 0.01 : 0.17));
        command(initial, hero, { op: "go", key: kind, x: node.x, y: node.y });
        tick(initial);
        assert.equal(hero.action, hero.equipped[tool]);
        assert.equal(hero.anim - initial.t, swingTicks);
        assert.equal(initial.drops.length, 0);
        for (let i = 0; i < swingTicks; i++) {
          continueHarvest(initial, hero);
          tick(initial);
        }
        const w = restoreWorld(JSON.parse(JSON.stringify(initial)));
        const [p, q] = w.players;
        const first = w.drops[0];
        assert.equal(first.amount, take ? 2 : 1);
        const pickup = { op: "pickup", i: first.id };
        command(w, q, pickup);
        assert.equal(q[item], 0);
        if (take) {
          Object.assign(q, { zone: p.zone, x: p.x, y: p.y });
          command(w, q, pickup);
          command(w, p, pickup);
          assert.equal(p[item], 0);
          assert.equal(q[item], 2);
        }
        for (let i = 0; i < 160 && p.harvest >= 0; i++) {
          continueHarvest(w, p);
          tick(w);
        }
        assert.equal(w.drops.length, take ? 1 : 2);
        if (!take) {
          assert.equal(w.drops[0], first);
          assert.ok(dist(first,w.drops[1]) >= 60);
          assert.notEqual(first.id,w.drops[1].id);
          command(w,p,pickup);
          assert.equal(p[item],1);
          assert.equal(w.drops.length,1);
        }
        assert.equal(w.drops[0].amount, take ? 4 : 5);
        command(w, p, { op: "pickup" });
        assert.equal(p[item] + q[item], 6);
        assert.equal(p.xp, resources[kind].hits + 4 + 10);
        assert.equal(w.drops.length, 0);
      },
    );

test("a harvest can finish without any loose stack", t => {
  const w = world(), p = w.players[0];
  withTools(p, ["axe"]);
  const tree = w.nodes.find(n => n.kind === "tree" && n.zone === p.zone)!;
  Object.assign(p, { x:tree.x, y:tree.y });
  t.mock.method(Math,"random",()=>0.95);
  command(w,p,{op:"go",key:"tree",x:tree.x,y:tree.y});
  for (let i=0; i<120 && !tree.ready; i++) {
    continueHarvest(w,p);
    tick(w);
  }
  assert.ok(tree.ready);
  assert.equal(tree.loose,undefined);
  assert.deepEqual(w.drops.map(d=>d.amount),[6]);
});

function duel(kind: string, x = 100) {
  const w = world(),
    p = w.players[0];
  w.players = [p];
  const m = mob("Deepwood", kind, x, 0);
  w.mobs = [m];
  Object.assign(p, { zone: m.zone, x: 0, y: 0, customized: true });
  return { w, p, m };
}
test("weapon choice changes displacement, spends spear durability and falls back to the blade", () => {
  for (const [weapon, force] of [
    ["sword", 18],
    ["ember", 31],
    ["spear", 42],
    ["broken", 18],
  ] as const) {
    const { w, p, m } = duel("wolf", 45);
    if (weapon === "ember") p.quest = 2;
    if (weapon === "spear" || weapon === "broken") {
      withTools(p, ["spear"]);
      if (weapon === "broken") p.toolCondition.spear!.hp = 0;
    }
    command(w, p, { op: "use" });
    assert.equal(m.x, 45 + force);
    assert.equal(p.action, weapon === "spear" ? "spear" : "sword");
    if (weapon === "spear") assert.equal(p.toolCondition.spear!.hp, 79);
  }
  const bank = { x: 0, y: 300 };
  pushAway({ x: 0, y: 0 }, bank, 600);
  assert.deepEqual(bank, onLand(bank.x, bank.y));
});
for (const [kind, move, force] of [
  ["slime", "Slam", 57],
  ["wolf", "Pounce", 28],
  ["cap", "Spores", 13],
  ["npc3", "Bash", 36],
] as const)
  test(
    kind + " telegraphs " + move + ", can miss, and has distinct knockback",
    () => {
      for (const dodge of [false, true]) {
        const { w, p, m } = duel(kind, kind === "npc3" ? 70 : 100);
        tick(w);
        assert.equal(m.threat?.move, move);
        const at = m.threat!.at;
        if (dodge) command(w, p, { op: "go", x: 0, y: -115 });
        while (w.t < at - 1) tick(w);
        assert.equal(p.hp, 100);
        tick(w);
        assert.equal(m.threat, undefined);
        if (dodge) assert.equal(p.hp, 100);
        else {
          assert.ok(p.hp < 100);
          assert.equal(dist(p, { x: 0, y: 0 }), force);
          const before = { x: m.x, y: m.y };
          tick(w);
          if (kind === "wolf" || kind === "npc3")
            assert.notEqual(m.y, before.y);
          if (kind === "cap") assert.ok(m.x > before.x);
          if (kind === "slime") assert.equal(dist(m, before), 0);
        }
      }
    },
  );
test("a roll across the marked impact avoids damage and a saved wind-up keeps its aim", () => {
  const { w, m } = duel("slime");
  tick(w);
  const loaded = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.deepEqual(loaded.mobs[0].threat, m.threat);
  const p = loaded.players[0];
  while (loaded.t < m.threat!.at - 1) tick(loaded);
  command(loaded, p, { op: "roll", x: 1 });
  tick(loaded);
  assert.equal(p.hp, 100);
  assert.equal(loaded.mobs[0].threat, undefined);
});

test("boars commit to a charge and miss a sidestep without hitting bystanders", () => {
  for (const dodge of [false, true]) {
    const w = world(),
      p = w.players[0],
      boar = w.boars[0];
    withTools(p, ["spear"]);
    p.lootSeed = 1; // This test exercises unblocked charges.
    p.customized = true;
    Object.assign(p, { x: boar.x - 75, y: boar.y });
    const guest = player(2);
    Object.assign(guest, { x: p.x, y: p.y, zone: p.zone });
    w.players.push(guest);
    command(w, p, { op: "go", key: "boar-0" });
    tick(w);
    tick(w);
    assert.equal(boar.threat?.move, "Charge");
    const aim = boar.threat!;
    if (dodge) command(w, p, { op: "go", x: p.x, y: p.y - 100 });
    while (w.t < aim.at) tick(w);
    assert.equal(guest.hp, 100);
    assert.equal(p.hp, dodge ? 100 : 94);
    if (!dodge) assert.ok(Math.abs(dist(aim, p) - 46) < 0.01);
  }
});
