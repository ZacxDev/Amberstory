import test from "node:test";
import assert from "node:assert/strict";
import {
  command,
  tick,
  world,
  mob,
  restoreWorld,
  type World,
} from "./world.ts";
import { pinTarget } from "./held-target.ts";
import { withTools } from "./tool-fixture.ts";

function clearing() {
  const w = world(410),
    p = w.players[0];
  w.players = [p];
  w.mobs = [];
  p.customized = true;
  withTools(p);
  return { w, p };
}

function advance(w: World, ticks: number) {
  for (let i = 0; i < ticks; i++) tick(w);
}

test("one resource click walks and swings exactly once, including across reload", () => {
  const { w, p } = clearing();
  const n = w.nodes.find((n) => n.kind === "tree" && n.zone === p.zone)!;
  const index = w.nodes.indexOf(n);
  const go = { op: "go", key: n.kind, x: n.x, y: n.y };
  command(w, p, go);
  assert.ok(p.target);
  advance(w, 8);
  assert.equal(n.hits, 0);
  for (let i = 0; i < 150 && !n.hits; i++) tick(w);
  assert.equal(n.hits, 1);
  const saved = restoreWorld(JSON.parse(JSON.stringify(w)));
  advance(saved, 60);
  assert.equal(saved.nodes[index].hits, 1);
  assert.equal(saved.players[0].harvest, -1);
  assert.equal(saved.players[0].toolCondition.axe!.hp, 99);
  command(saved, saved.players[0], go);
  advance(saved, 60);
  assert.equal(saved.nodes[index].hits, 2);
});

test("stopping an approach or a second queued swing prevents further hits", () => {
  const { w, p } = clearing();
  const n = w.nodes.find((n) => n.kind === "rock" && n.zone === p.zone)!;
  const go = { op: "go", key: n.kind, x: n.x, y: n.y };
  command(w, p, go);
  advance(w, 5);
  command(w, p, { op: "stop" });
  advance(w, 80);
  assert.equal(n.hits, 0);
  Object.assign(p, { x: n.x, y: n.y });
  command(w, p, go);
  tick(w);
  command(w, p, go);
  command(w, p, { op: "stop" });
  advance(w, 40);
  assert.equal(n.hits, 1);
  assert.equal(p.toolCondition.pickaxe!.hp, 99);
});

test("enemy pursuit and held actions never hit a replacement occupying the old index", () => {
  const { w, p } = clearing();
  const first = mob(p.zone, "slime", 370, 65),
    second = mob(p.zone, "slime", 375, 65);
  w.mobs = [first, second];
  const held = pinTarget(w, p, "enemy-0", first)!;
  command(w, p, { op: "go", key: "enemy-0", x: first.x, y: first.y });
  advance(w, 3);
  assert.ok(p.target);
  w.mobs.shift();
  tick(w);
  assert.equal(p.target, null);
  assert.equal(p.focus, "");
  assert.equal(held(w, p), undefined);
  assert.equal(second.hp, 35);
});

test("network snapshots preserve a pin when an unrelated enemy disappears and reject stale indices", () => {
  const { w, p } = clearing();
  const first = { ...mob(p.zone, "slime", 52, 65), networkId: 1 };
  const second = { ...mob(p.zone, "slime", 60, 65), networkId: 2 };
  w.mobs = [first, second];
  const held = pinTarget(w, p, "enemy-1", second)!;
  const snapshot = JSON.parse(JSON.stringify(w)) as World;
  snapshot.mobs.shift();
  const next = held(snapshot, snapshot.players[0])!;
  assert.equal(next.key, "enemy-0");
  assert.equal(next.networkId, 2);
  command(snapshot, snapshot.players[0], {
    op: "go",
    key: next.key,
    x: 60,
    y: 65,
    i: 1,
  });
  assert.equal(snapshot.mobs[0].hp, second.hp);
  command(snapshot, snapshot.players[0], {
    op: "go",
    key: next.key,
    x: 60,
    y: 65,
    i: 2,
  });
  assert.ok(snapshot.mobs[0].hp < second.hp);
});

test("one bow click spends one arrow and a new attack must be requested", () => {
  const { w, p } = clearing();
  p.equipped.ranged = "bow";
  p.arrow = 5;
  const foe = mob(p.zone, "slime", 300, 65);
  w.mobs = [foe];
  const go = { op: "go", key: "enemy-0", x: foe.x, y: foe.y };
  command(w, p, go);
  advance(w, 45);
  assert.equal(p.arrow, 4);
  assert.equal(p.skills.archery, 1);
  assert.equal(p.focus, "");
});

test("one-shot targets never repeat and a held plan cannot cross a stage", () => {
  const { w, p } = clearing();
  for (const key of [
    "meetreed",
    "cache-trail",
    "loot-11",
    "tent",
    "revive-0",
    "grass",
    "handcart",
    "Home",
  ]) {
    assert.equal(pinTarget(w, p, key, p), undefined, key);
  }
  const j = {
    kind: "tent" as const,
    uid: 11,
    stage: 0,
    paid: { wood: 6 },
    x: 0,
    y: 65,
    progress: 0,
  };
  p.projects = [j];
  const held = pinTarget(w, p, "work-11", j)!;
  assert.ok(held(w, p));
  j.stage = 1;
  assert.equal(held(w, p), undefined);
});
