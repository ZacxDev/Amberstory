import test from "node:test";
import assert from "node:assert/strict";
import { command, doors, tick, site, type World } from "./world.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";

function walk(w: World, key: string, x: number, y: number) {
  const p = w.players[0];
  command(w, p, { op: "go", key, x, y });
  for (let i = 0; i < 120 && p.target; i++) tick(w);
  tick(w);
}
test("a click on the far path crosses a nearer exit without switching destinations", () => {
  const { world: w } = preset("crossing-exits"),
    p = w.players[0];
  const exit = doors(p).find((d) => d.kind === "Willowfen")!;
  walk(w, exit.kind, exit.x, exit.y);
  assert.equal(p.zone, "Willowfen");
});
test("crossing and stopping on an exit don't travel until explicit use", () => {
  const { world: w } = preset("crossing-exits"),
    p = w.players[0];
  const gate = doors(p)[0];
  walk(w, "", gate.x, gate.y);
  for (let n = 0; n < 20; n++) tick(w);
  assert.equal(p.zone, p.name);
  command(w, p, { op: "use" });
  assert.equal(p.zone, "Outskirts");
});
test("exact pickup behind a trail doesn't yield a nearer drop or auto-travel", () => {
  const { world: w } = preset("crossing-exits"),
    p = w.players[0];
  const a = doors(p)[0];
  for (const [x, y] of [
    [a.x, a.y],
    [575, 234],
  ])
    w.drops.push({
      x,
      y,
      kind: "wood",
      amount: 1,
      source: "tree",
      zone: p.name,
      id: w.nextDrop++,
    });
  const drop = w.drops.at(-1)!;
  walk(w, "loot-" + drop.id, drop.x, drop.y);
  assert.equal(p.zone, p.name);
  assert.equal(w.drops.length, 1);
  assert.notEqual(w.drops[0].id, drop.id);
});
test("a specific bench remains selected past an exit and cannot be substituted on reload", () => {
  for (const remove of [true, false]) {
    const run = preset("crossing-exits"),
      p = run.world.players[0];
    const near = { ...site("bench", 523, 194), uid: p.nextSite++ };
    const chosen = { ...site("bench", 575, 234), uid: p.nextSite++ };
    p.buildings.push(near, chosen);
    command(run.world, p, { op: "go", key: "bench", x: chosen.x, y: chosen.y });
    if (remove) p.buildings.pop();
    const w = decodeRun(encodeRun(run)).world;
    for (let i = 0; i < 50; i++) tick(w);
    const after = w.players[0];
    assert.equal(after.zone, p.name);
    assert.equal(after.activeWorkshop, remove ? 0 : chosen.uid);
  }
});
