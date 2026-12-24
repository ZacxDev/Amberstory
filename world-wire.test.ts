import { deflateRawSync } from "node:zlib";
import test from "node:test";
import assert from "node:assert/strict";
import { preset } from "./playtest.ts";
import { applyWorldPatch, viewFor, worldPatch } from "./world-wire.ts";
import { tick, type World } from "./world.ts";
import { joinTown, setPresence } from "./multiplayer.ts";
const json = <T>(state: T): T => JSON.parse(JSON.stringify(state));
test("delta snapshots reconstruct exact visible worlds across joins, item moves and removals", () => {
  const w = preset("artisans").world,
    viewer = 0;
  const before = json(viewFor(w, viewer)),
    copy = json(before);
  joinTown(w, 2);
  setPresence(w, new Set([0, 2]));
  const guest = w.players[2];
  guest.gold = 88;
  guest.notice = "private";
  w.drops.push({
    kind: "wood",
    source: "tree",
    id: 42,
    amount: 2,
    x: 44,
    y: 54,
    zone: guest.name,
    owner: 2,
  });
  w.players[0].buildings.pop();
  for (let i = 0; i < 10; i++) tick(w, new Set([0, 2]));
  const after = json(viewFor(w, viewer));
  assert.equal(after.players[2].notice, "");
  assert.deepEqual(after.players[2].bag, []);
  assert.ok(!after.drops.some((d) => d.id === 42));
  const patch = json(worldPatch(before, after));
  assert.deepEqual(applyWorldPatch(before as World, patch), after);
  assert.deepEqual(before, copy);
  assert.throws(() =>
    applyWorldPatch(before as World, [[["__proto__", "x"], 1]]),
  );
});

test("compressed large-settlement patches cost less than a quarter of the original raw frames", () => {
  const w = preset("large").world;
  const sample = () => {
    const { nodes, ...state } = viewFor(w, 0);
    return json(state);
  };
  let last = sample(),
    full = 0,
    delta = 0,
    compressed = 0;
  for (let i = 0; i < 10; i++) {
    tick(w);
    tick(w);
    const next = sample(),
      patch = worldPatch(last, next);
    full += Buffer.byteLength(JSON.stringify(next));
    delta += Buffer.byteLength(JSON.stringify(patch));
    compressed += deflateRawSync(JSON.stringify(patch), { level: 3 }).length;
    last = next;
  }
  console.log("One second of busy town state, bytes:", {
    full,
    delta,
    compressed,
  });
  assert.ok(delta < full);
  assert.ok(compressed < full / 4);
});
