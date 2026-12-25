// Shortest sequences found by sequences.test.ts for defects since corrected.
import assert from "node:assert/strict";
import test from "node:test";
import { founderId } from "./character-control.ts";
import { dayTicks } from "./clock.ts";
import { attackStructure } from "./night-damage.ts";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { raidHit } from "./raids.ts";
import { command, mob, tick } from "./world.ts";

test("a checkpoint still loads after raiders destroy the bench where planks are being split", () => {
  for (const led of [false, true]) {
    const run = preset("splitting"),
      w = run.world,
      p = w.players[0],
      bench = p.buildings.find((b) => b.kind === "bench")!;
    const wood = p.wood + p.storage.wood;
    command(w, p, { op: "saw" });
    assert.equal(p.craft?.id, "plank");
    // The same job can also wait with a member who is not in control.
    if (led) command(w, p, { op: "switchCharacter", i: p.residents[0].id });
    p.health = 1000;
    while (p.buildings.includes(bench)) raidHit(w, p, bench);
    if (led) command(w, p, { op: "switchCharacter", i: founderId });
    const q = decodeRun(encodeRun(run)).world.players[0];
    assert.equal(q.craft, null);
    assert.equal(q.wood + q.storage.wood, wood);
  }
});

test("materials on their way to a ruined station return to town, so the carrier can leave", () => {
  const run = preset("batch-handoff"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0],
    bench = p.buildings.find((b) => b.kind === "bench")!;
  command(w, p, { op: "industryQueue", key: "binding", i: 1, x: 1, y: bench.uid });
  const order = bench.industry!.queue[0];
  for (let i = 0; i < 400 && !order.load?.items.fiber; i++) tick(w);
  assert.deepEqual(order.load, { worker: r.id, items: { fiber: 2 } });
  const stored = p.storage.fiber;
  w.t = dayTicks - 100;
  const visitor = { ...mob(p.name, "slime", bench.x, bench.y), species: "shadowslime" as const };
  while (p.buildings.includes(bench) && attackStructure(w, p, visitor)) visitor.cd = 0;
  assert.ok(p.rubble.includes(bench));
  p.residents.splice(p.residents.indexOf(r), 1);
  p.workers--;
  const q = decodeRun(encodeRun(run)).world.players[0];
  assert.equal(q.storage.fiber, stored + 2);
  assert.equal(q.rubble[0].industry!.queue[0].key, "binding");
  assert.equal(q.rubble[0].industry!.queue[0].load, undefined);
});

test("a departing member returns the whole pack and outfit from when they were led", () => {
  const w = preset("town").world,
    p = w.players[0],
    r = p.residents[0];
  command(w, p, { op: "switchCharacter", i: r.id });
  const kinds = ["wood", "stone", "fiber", "hide", "reed", "fern", "plank", "binding"] as const;
  kinds.forEach((id, i) => (p.bag[i] = { id, amount: 5 }));
  p.bag[8] = { id: "axe", amount: 1, tool: { hp: 61, reinforced: false } };
  command(w, p, { op: "equip", key: "axe", i: 8 });
  command(w, p, { op: "switchCharacter", i: founderId });
  assert.equal(r.body?.gear.axe?.tool?.hp, 61);
  // Gold, gems and worn parts too. The better of two worn heads is kept.
  r.body!.gold = 7;
  r.body!.gems.ruby = 2;
  r.body!.recoveredAxe = { head: { id: "axeHead", hp: 90, max: 160 }, handle: { id: "wood", hp: 40, max: 200 } };
  r.body!.recoveredTools = { hammer: { head: { id: "hammerHead", hp: 30, max: 200 } } };
  p.recoveredAxe = { head: { id: "axeHead", hp: 20, max: 160 } };
  const { gold } = p,
    ruby = p.gems.ruby;
  const before = kinds.map((k) => p.storage[k] + p.pending[k]);
  // The last of several unsafe days.
  r.stress = 80;
  p.exposed = true;
  p.nextMeal = w.t + 1;
  tick(w);
  assert.ok(!p.residents.includes(r));
  assert.deepEqual(
    kinds.map((k, i) => p.storage[k] + p.pending[k] - before[i]),
    kinds.map(() => 5),
  );
  assert.equal(p.gearChest.filter((s) => s.id === "axe" && s.tool?.hp === 61).length, 1);
  assert.deepEqual([p.gold, p.gems.ruby], [gold + 7, ruby + 2]);
  assert.deepEqual([p.recoveredAxe?.head?.hp, p.recoveredAxe?.handle?.hp], [90, 40]);
  assert.equal(p.recoveredTools?.hammer?.head?.hp, 30);
  assert.ok(p.nextMeal > w.t && p.nextMeal <= w.t + dayTicks);
});
