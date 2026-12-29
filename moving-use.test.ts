import assert from "node:assert/strict";
import test from "node:test";
import { preset } from "./playtest.ts";
import {
  command,
  doors,
  tick,
  travel,
  type Player,
  type World,
} from "./world.ts";
function setup() {
  const w = preset("explore").world,
    p = w.players[0];
  Object.assign(p, { x: 0, y: 0 });
  const steer = () => command(w, p, { op: "go", key: "", x: p.x + 95, y: p.y });
  const press = (key: string, at: { x: number; y: number }) =>
    command(w, p, { op: "go", key, x: at.x, y: at.y, movingUse: true });
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) {
      steer();
      tick(w);
    }
  };
  return { w, p, steer, press, advance };
}
function drop(w: World, p: Player, x: number, owner?: number) {
  const d = {
    id: w.nextDrop++,
    kind: "stone" as const,
    source: "rock" as const,
    zone: p.zone,
    x,
    y: p.y,
    amount: 1,
    owner,
  };
  w.drops.push(d);
  return d;
}
test("a moving tap collects exactly the highlighted stack at pickup reach and keeps walking", () => {
  const { w, p, press, steer, advance } = setup(),
    near = drop(w, p, 15),
    picked = drop(w, p, 130),
    before = p.stone;
  steer();
  press("loot-" + picked.id, picked);
  assert.equal(p.stone, before + 1);
  assert.deepEqual(
    w.drops.map((d) => d.id),
    [near.id],
  );
  advance(4);
  assert.ok(p.x > 20);
  assert.equal(p.stone, before + 1);
});
test("a short moving tap in the outer ring waits until in reach without homing or redirecting", () => {
  const { w, p, press, advance } = setup(),
    d = drop(w, p, 166),
    before = p.stone;
  press("loot-" + d.id, d);
  assert.equal(p.stone, before);
  assert.equal(p.target, null);
  advance(9);
  assert.equal(p.stone, before + 1);
  assert.ok(p.x > 45);
});
test("steering doesn't erase the chosen hand pickup even during a brief cooldown", () => {
  const { w, p, press, advance } = setup(),
    node = w.nodes.find(
      (n) => n.zone === p.zone && n.kind === "pebble" && n.x === 60,
    )!;
  const before = p.pebble;
  p.cool = w.t + 3;
  press("pebble", node);
  advance(2);
  assert.equal(p.pebble, before);
  advance(6);
  assert.equal(p.pebble, before + 1);
  assert.ok(p.x > 40);
});
test("movement cannot claim a private drop or replay a stopped, expired or cross-zone tap", () => {
  for (const reason of ["private", "stop", "expired", "travel", "other"]) {
    const { w, p, press, advance } = setup(),
      d = drop(w, p, 160, reason === "private" ? 1 : undefined),
      before = p.stone;
    press("loot-" + d.id, d);
    if (reason === "stop") command(w, p, { op: "stop" });
    if (reason === "expired") for (let i = 0; i < 14; i++) tick(w);
    if (reason === "travel") {
      travel(p, "Outskirts");
      tick(w);
      travel(p, p.name, 0, 0);
    }
    if (reason === "other") press("loot-9999", d);
    advance(10);
    assert.equal(p.stone, before, reason);
    assert.ok(
      w.drops.some((a) => a.id === d.id),
      reason,
    );
  }
});
test("a running interaction uses the selected door once", () => {
  const { w, p, press, steer } = setup(),
    d = doors(p, w)[0];
  p.x = d.x - 80;
  p.y = d.y;
  steer();
  press(d.kind, d);
  assert.equal(p.zone, "Outskirts");
  assert.equal(p.target, null);
});
