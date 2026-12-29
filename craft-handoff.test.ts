import assert from "node:assert/strict";
import test from "node:test";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { command, tick, dist } from "./world.ts";
import { handoffOffer } from "./craft-supply.ts";
import { setPriorities } from "./residents.ts";
import { syncStorage } from "./storage.ts";
import { viewFor } from "./world-wire.ts";

function fixture(count = 3) {
  const run = preset("weaving"),
    w = run.world,
    p = w.players[0],
    r = p.residents[0];
  const station = p.buildings.find((b) => b.kind === "weaver")!;
  for (const n of w.nodes)
    if (n.zone === p.name && ["reed", "fern"].includes(n.kind))
      n.ready = w.t + 5000;
  p.reed = 12;
  p.fern = 12;
  const step = (n = 1) => {
    while (n--) tick(w);
  };
  command(w, p, {
    op: "industryQueue",
    key: "basket",
    y: station.uid,
    i: count,
  });
  assert.ok(setPriorities(p, r.id, ["craft"]));
  const offer = () => handoffOffer(w, p);
  const approach = () => {
    for (let i = 0; i < 220 && !offer(); i++) step();
    const a = offer();
    assert.ok(a);
    return { op: "industryGive", i: r.id, y: a.station, key: a.token, x: 0 };
  };
  const head = () => station.industry!.queue[0];
  return { run, w, p, r, station, step, approach, offer, head };
}
test("a resident walks up with a preview and takes one recipe on explicit confirmation", () => {
  const { w, p, r, step, offer, approach, head, station } = fixture();
  const before = dist(p, r);
  step(5);
  assert.ok(dist(p, r) < before);
  assert.equal(offer(), undefined);
  const give = approach();
  assert.ok(dist(p, r) <= 85);
  assert.deepEqual(offer()?.one, { reed: 3, fern: 2 });
  assert.deepEqual(offer()?.all, { reed: 9, fern: 6 });
  assert.deepEqual([p.reed, p.fern], [12, 12]);
  assert.ok(!/[<>"&]/.test(give.key));
  const view = viewFor(w, 1).players[0].buildings.find(
    (b) => b.uid === station.uid,
  );
  assert.equal(view?.industry?.queue[0].load?.ask, undefined);
  assert.ok(head().load?.ask);
  command(w, p, give);
  command(w, p, give);
  assert.equal(offer(), undefined);
  assert.deepEqual(head().load?.items, { reed: 3, fern: 2 });
  assert.deepEqual([p.reed, p.fern], [9, 10]);
  step(150);
  assert.equal(station.finished?.filter(Boolean).length, 1);
  assert.equal(head().count, 2);
});
test("Give All discounts reachable storage and loose materials, caps by pack, survives reload, and charges once per craft", () => {
  const { run, w, p, approach, offer, head, station } = fixture();
  p.reed = 6;
  p.storage.reed = 1;
  syncStorage(p);
  w.drops.push({
    id: w.nextDrop++,
    kind: "fern",
    source: "fern",
    zone: p.name,
    amount: 1,
    x: 0,
    y: 100,
  });
  const give = approach();
  assert.deepEqual(offer()?.one, { reed: 2, fern: 1 });
  assert.deepEqual(offer()?.all, { reed: 6, fern: 5 });
  command(w, p, { ...give, x: 1 });
  assert.deepEqual(head().load?.items, { reed: 6, fern: 5 });
  assert.equal(p.reed, 0);
  assert.equal(p.fern, 7);
  const saved = decodeRun(encodeRun(run)).world,
    owner = saved.players[0],
    loom = owner.buildings.find((b) => b.uid === station.uid)!;
  for (let i = 0; i < 520; i++) tick(saved);
  assert.equal(loom.finished?.filter(Boolean).length, 2);
  assert.equal(loom.industry!.queue[0].count, 1);
  // Remaining ingredients still belong to this order until it is cancelled.
  command(saved, owner, {
    op: "industryCancel",
    key: "basket",
    y: loom.uid,
    i: 0,
  });
  assert.equal(loom.industry!.queue.length, 0);
  assert.equal(
    owner.storage.fern +
      owner.pending.fern +
      saved.drops
        .filter((d) => d.kind === "fern")
        .reduce((n, d) => n + d.amount, 0),
    2,
  );
  assert.equal(owner.storage.reed + owner.pending.reed, 1);
});
test("a stale, remote, interrupted or dangerous request never rewards the station", () => {
  for (const event of [
    "away",
    "attack",
    "depleted",
    "stocked",
    "other",
    "pause",
    "queue",
    "left",
    "lost-job",
    "expired",
  ]) {
    const { w, p, step, approach, r, station } = fixture();
    const give = approach();
    if (event === "away") p.x += 250;
    if (event === "attack") p.underAttack = true;
    if (event === "depleted") p.reed = 1;
    if (event === "stocked") {
      p.storage.fern = 12;
      syncStorage(p);
    }
    if (event === "other") give.i++;
    if (event === "pause")
      command(w, p, { op: "industryPause", x: 1, y: station.uid });
    if (event === "queue")
      command(w, p, {
        op: "industryAdjust",
        key: "basket",
        i: 0,
        y: station.uid,
        x: 1,
      });
    if (event === "left") p.zone = "Outskirts";
    if (event === "lost-job") setPriorities(p, r.id, ["food"]);
    if (event === "expired") step(201);
    const before = [p.fern, p.reed];
    command(w, p, { ...give, x: 1 });
    assert.deepEqual([p.fern, p.reed], before, event);
  }
});
test("reassignment returns a prepaid order and a repeated packet cannot retrieve it again", () => {
  const { w, p, approach, r, step, head } = fixture();
  const give = { ...approach(), x: 1 };
  command(w, p, give);
  setPriorities(p, r.id, ["food"]);
  step();
  command(w, p, give);
  assert.equal(head().load, undefined);
  assert.equal(p.fern + p.storage.fern + p.pending.fern, 12);
  assert.equal(p.reed + p.storage.reed + p.pending.reed, 12);
});
