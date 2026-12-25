import test from "node:test";
import assert from "node:assert/strict";
import { isCarcass, leaveCarcass, nearbyCarcass } from "./carcass.ts";
import { command, tick, type World } from "./world.ts";
import { encodeRun, decodeRun, preset } from "./playtest.ts";
import { setPresence } from "./multiplayer.ts";
import { viewFor } from "./world-wire.ts";
function advance(w: World, n: number) {
  while (n-- > 0) tick(w);
}
test("a held step resumes only by hand and pays its private owner once", () => {
  const run = preset("fresh"),
    w = run.world,
    [p, q] = w.players;
  leaveCarcass(w, p, p, "boar");
  const id = w.drops[0].id;
  assert.equal(viewFor(w, q.id).drops.length, 0);
  const open = { op: "pickup", i: id },
    start = { op: "processCarcass", i: id, key: "rawMeat" };
  command(w, q, open);
  assert.equal(nearbyCarcass(w, q), undefined);
  command(w, p, open);
  const cut = nearbyCarcass(w, p)!.portions[2];
  command(w, p, start);
  advance(w, 12);
  command(w, p, { op: "stopCarcass" });
  advance(w, 20);
  assert.equal(cut.elapsed, 12);
  command(w, p, start);
  advance(w, 3);
  const saved = decodeRun(encodeRun(run)).world,
    a = saved.players[0];
  advance(saved, 20);
  command(saved, a, open);
  const d = nearbyCarcass(saved, a)!;
  assert.equal(d.processing, undefined);
  assert.equal(d.portions[2].elapsed, 15);
  a.huntingKnife = 3;
  command(saved, a, start);
  advance(saved, 22);
  assert.equal(a.rawMeat, 0);
  advance(saved, 1);
  assert.equal(a.rawMeat, cut.amount);
  assert.equal(a.huntingKnife, 2);
  command(saved, a, start);
  advance(saved, 60);
  assert.equal(a.rawMeat, cut.amount);
  assert.equal(a.huntingKnife, 2);
});
test("walking away or disconnecting drops the hold and manual effort pauses crafting", () => {
  const run = preset("bench-practice"),
    w = run.world,
    p = w.players[0];
  command(w, p, { op: "craftPart", key: "binding" });
  leaveCarcass(w, p, p, "goat");
  const id = w.drops.at(-1)!.id;
  command(w, p, { op: "pickup", i: id });
  const step = nearbyCarcass(w, p)!.portions[0];
  const start = { op: "processCarcass", key: "wool", i: id };
  command(w, p, start);
  advance(w, 8);
  assert.equal(step.elapsed, 8);
  assert.equal(p.craft?.elapsed, 0);
  p.x += 135;
  advance(w, 2);
  p.x -= 135;
  advance(w, 6);
  assert.equal(step.elapsed, 8);
  command(w, p, start);
  advance(w, 2);
  setPresence(w, new Set());
  setPresence(w, new Set([p.id]));
  advance(w, 15);
  assert.equal(step.elapsed, 10);
  assert.ok(p.craft!.elapsed > 0);
});
test("legacy boar drops keep old portions and corrupted checkpoint steps are rejected", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  w.drops.push({
    owner: p.id,
    id: w.nextDrop++,
    kind: "hide",
    source: "hide",
    x: p.x,
    y: p.y,
    zone: p.zone,
    amount: 2,
    carcass: true,
  });
  const saved = decodeRun(encodeRun(run));
  const a = saved.world.players[0];
  command(saved.world, a, { op: "pickup" });
  const d = nearbyCarcass(saved.world, a)!;
  assert.deepEqual(
    d.portions.map((s) => s.key),
    ["hide", "rawSinew", "rawMeat", "bone"],
  );
  d.portions[0].amount = 99;
  assert.throws(() => decodeRun(encodeRun(saved)), /carcass/);
});
test("pre-bone saves keep claims, elapsed work and the meat roll across repeated loads", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  leaveCarcass(w, p, p, "fox");
  const old = w.drops.filter(isCarcass)[0].portions;
  old.pop();
  old[0].done = true;
  old[0].elapsed = old[0].ticks;
  old[1].elapsed = 7;
  const loaded = decodeRun(encodeRun(decodeRun(encodeRun(run))));
  const updated = loaded.world.drops.filter(isCarcass)[0].portions;
  assert.deepEqual(updated.slice(0, 2), old);
  assert.deepEqual(
    updated.slice(2).map(({ key, amount }) => [key, amount]),
    [["bone", 1]],
  );
});

test("only bucks have antler, birds have feathers, and bone counts reflect animal size", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  for (const id of [
    "buck",
    "deer",
    "rabbit",
    "duck",
    "frog",
    "turtle",
    "goat",
  ] as const)
    leaveCarcass(w, p, p, id);
  const saved = decodeRun(encodeRun(run)).world;
  const a = saved.players[0];
  for (const [key, counts] of [
    ["antler", [1, 0, 0, 0, 0, 0, 0]],
    ["flightFeather", [0, 0, 0, 2, 0, 0, 0]],
    ["bone", [2, 2, 1, 1, 1, 1, 2]],
    ["rawSinew", [1, 1, 0, 0, 0, 0, 0]],
  ] as const)
    assert.deepEqual(
      saved.drops
        .filter(isCarcass)
        .map((d) => d.portions!.find((part) => part.key === key)?.amount ?? 0),
      counts,
    );
  for (const [index, key] of [
    [0, "antler"],
    [1, "bone"],
    [3, "flightFeather"],
  ] as const) {
    const i = saved.drops[index].id;
    command(saved, a, { op: "pickup", i });
    command(saved, a, { op: "processCarcass", key, i });
    advance(saved, 60);
    assert.equal(a[key], key === "antler" ? 1 : 2);
  }
});
