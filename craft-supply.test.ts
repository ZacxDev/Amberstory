import assert from "node:assert/strict";
import test from "node:test";
import { command, site, tick, type Kind, type World } from "./world.ts";
import { preset, encodeRun, decodeRun } from "./playtest.ts";
import { completeQuest } from "./quest-rewards.ts";
import { raidHit } from "./raids.ts";
import { ensureResidents, setPriorities } from "./residents.ts";
import { syncStorage } from "./storage.ts";
function fixture(start: "reeds" | "weaving" = "reeds") {
  const run = preset(start),
    w = run.world,
    p = w.players[0],
    r = p.residents[0],
    b = p.buildings.find((b) => b.kind === "weaver")!;
  const send = (op: string, x = 0, i = 0) =>
    command(w, p, { op, key: "basket", x, i, y: b.uid });
  const head = () => b.industry?.queue[0];
  send("industryQueue", 0, 1);
  return { run, w, p, b, r, head, send };
}
function step(w: World, n: number) {
  while (n-- > 0) tick(w);
}
test("a basket waits for a fresh hold after returning with materials, releasing or reloading", () => {
  const { run, w, p, b, head, send } = fixture();
  step(w, 25);
  p.x += 340;
  Object.assign(p, { reed: 3, fern: 2 });
  step(w, 10);
  p.x = 0;
  step(w, 90);
  assert.equal(head()?.elapsed, 0);
  send("industryWeave");
  step(w, 31);
  command(w, p, { op: "releaseLoom" });
  step(w, 70);
  assert.equal(head()?.elapsed, 31);
  send("industryWeave");
  step(w, 9);
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0],
    loom = q.buildings.find((a) => a.uid === b.uid)!;
  step(saved, 80);
  assert.equal(loom.industry!.queue[0].elapsed, 40);
  command(saved, q, { op: "industryWeave", key: "basket", y: loom.uid });
  step(saved, 40);
  assert.equal(loom.industry!.queue.length, 0);
  assert.equal(loom.finished?.[0]?.id, "basket");
  assert.equal(q.reed + q.fern, 0);
});
test("Crafting finds safe local plants, carries them to the loom and leaves the result in its tray", () => {
  const { w, p, b, r, head } = fixture();
  w.players = [p];
  const away = w.nodes.filter((n) => n.zone !== p.name).map((n) => n.ready);
  setPriorities(p, r.id, ["craft", "food"]);
  let carried = false;
  for (let i = 0; i < 1400 && head(); i++) {
    tick(w);
    const load = head()?.load;
    if (
      r.status === "Delivering materials" &&
      load?.items.reed === 3 &&
      load.items.fern === 2
    )
      carried = true;
  }
  assert.ok(carried);
  assert.equal(head(), undefined);
  assert.equal(b.finished?.[0]?.id, "basket");
  assert.equal(b.workXP, 4);
  assert.equal(p.reed + p.fern + p.storage.reed + p.storage.fern, 0);
  assert.equal(
    w.nodes.filter((n) => n.zone === p.name && n.kind === "reed" && n.ready)
      .length,
    3,
  );
  assert.equal(
    w.nodes.filter((n) => n.zone === p.name && n.kind === "fern" && n.ready)
      .length,
    2,
  );
  assert.deepEqual(
    w.nodes.filter((n) => n.zone !== p.name).map((n) => n.ready),
    away,
  );
  tick(w);
  assert.equal(r.job, "food");
});
test("blocked orders yield to the next priority without spending pack stock or crossing an exit", () => {
  const { w, p, r, head } = fixture("weaving");
  for (const n of w.nodes)
    if (n.zone === p.name && n.kind === "fern") n.ready = w.t + 5000;
  setPriorities(p, r.id, ["craft", "food"]);
  step(w, 60);
  assert.equal(r.job, "food");
  assert.equal(head()?.load, undefined);
  assert.equal(head()?.elapsed, 0);
  assert.deepEqual([p.reed, p.fern], [3, 2]);
  assert.ok(
    w.nodes.some(
      (n) => n.kind === "fern" && n.zone === "Outskirts" && !n.ready,
    ),
  );
  assert.ok(w.nodes.every((n) => n.kind !== "reed" || !n.ready));
});
test("town inputs travel once, survive checkpoints and return intact on pause or cancel", () => {
  const { run, w, p, r, head, send } = fixture();
  Object.assign(p.storage, { reed: 3, fern: 2 });
  syncStorage(p);
  setPriorities(p, r.id, ["craft", "food"]);
  for (let i = 0; i < 400 && head()?.load?.items.fern !== 2; i++) tick(w);
  assert.deepEqual(head()?.load?.items, { reed: 3, fern: 2 });
  assert.equal(head()?.elapsed, 0);
  assert.equal(p.storage.reed + p.storage.fern, 0);
  const saved = decodeRun(encodeRun(run)).world;
  step(saved, 400);
  assert.equal(
    saved.players[0].buildings.find((b) => b.kind === "weaver")!.finished?.[0]
      ?.id,
    "basket",
  );
  send("industryPause", 1);
  step(w, 40);
  assert.equal(head()?.elapsed, 0);
  assert.deepEqual([p.storage.reed, p.storage.fern], [3, 2]);
  send("industryPause", 0);
  for (let i = 0; i < 500 && !head()?.elapsed; i++) tick(w);
  assert.ok(head()?.elapsed);
  send("industryCancel");
  step(w, 2);
  assert.equal(head(), undefined);
  assert.deepEqual([p.storage.reed, p.storage.fern], [3, 2]);
});
test("a resident can finish a released order and cannot add a second tick to held work", () => {
  const { w, p, b, r, head, send } = fixture("weaving");
  Object.assign(p.storage, { reed: 3, fern: 2 });
  syncStorage(p);
  setPriorities(p, r.id, ["craft", "food"]);
  send("industryWeave");
  step(w, 30);
  assert.equal(head()?.elapsed, 30);
  assert.equal(head()?.load, undefined);
  command(w, p, { op: "releaseLoom" });
  step(w, 480);
  assert.equal(b.finished?.filter(Boolean).length, 1);
  assert.equal(b.workXP, 4);
  assert.deepEqual([p.reed, p.fern], [3, 2]);
  assert.equal(p.storage.reed + p.storage.fern, 0);
});

test("a returning player takes over a delivery without restarting, spending twice or granting extra XP", () => {
  const { run, w, p, b, head, r, send } = fixture("weaving");
  Object.assign(p.storage, { reed: 3, fern: 2 });
  syncStorage(p);
  setPriorities(p, r.id, ["craft", "food"]);
  for (let i = 0; i < 400 && (head()?.elapsed ?? 0) < 20; i++) tick(w);
  const before = head()!.elapsed;
  assert.ok(before >= 20);
  const bad = JSON.parse(encodeRun(run));
  const order = bad.world.players[0].buildings.find(
    (a: { kind: string }) => a.kind === "weaver",
  ).industry.queue[0];
  order.load.items.fern = 100;
  assert.throws(() => decodeRun(JSON.stringify(bad)));
  send("industryWeave");
  tick(w);
  assert.equal(head()?.elapsed, before + 1);
  step(w, 90);
  assert.equal(b.finished?.filter(Boolean).length, 1);
  assert.deepEqual(
    [p.reed, p.fern, p.storage.reed, p.storage.fern],
    [3, 2, 0, 0],
  );
  assert.equal(b.workXP, 4);
});

test("a crafter picks only the required amount of nearby loose supplies and ignores private drops", () => {
  const { w, p, r, head, b } = fixture();
  w.players = [p];
  for (const n of w.nodes)
    if (n.zone === p.name && ["reed", "fern"].includes(n.kind))
      n.ready = w.t + 5000;
  for (const kind of ["reed", "fern"] as const) {
    for (const owner of [p.id, undefined])
      w.drops.push({
        kind,
        source: kind,
        amount: 5,
        owner,
        id: w.nextDrop++,
        x: 5,
        y: 100,
        zone: p.name,
      });
  }
  setPriorities(p, r.id, ["craft", "food"]);
  step(w, 600);
  assert.equal(head(), undefined);
  assert.equal(b.finished?.[0]?.id, "basket");
  assert.deepEqual(
    w.drops.map((d) => d.amount),
    [5, 2, 5, 3],
  );
});

test("ore already fetched for a fitting returns to storage when the price changes to copper", () => {
  // The first gear ends Ember's cheaper lesson. So does losing the forge.
  for (const cause of ["first gear", "forge lost"]) {
    const run = preset("batch-handoff"),
      w = run.world,
      p = w.players[0];
    const add = (kind: Kind, x: number, level: number) => {
      const b = { ...site(kind, x, 120), level, uid: p.nextSite++ };
      p.buildings.push(b);
      return b;
    };
    const forge = add("forge", 345, 1);
    add("haft", -150, 2);
    p.specialists.push("forge");
    p.recruits.push("forge");
    ensureResidents(p);
    delete p.questHistory.firstGear;
    Object.assign(p.storage, { ore: 3, copper: 3, wood: 9 });
    syncStorage(p);
    const bench = p.buildings.find((b) => b.kind === "bench")!;
    Object.assign(p, { x: bench.x, y: bench.y + 45 });
    setPriorities(p, p.residents[0].id, ["craft", "food"]);
    command(w, p, { op: "industryQueue", key: "fitting", i: 1, x: 1, y: bench.uid });
    const order = () => bench.industry!.queue[0];
    for (let i = 0; i < 400 && !order().load?.items.ore; i++) tick(w);
    assert.equal(order().load?.items.ore, 1, cause);
    assert.equal(p.storage.ore, 2);
    if (cause === "first gear") completeQuest(w, p, "firstGear");
    else while (p.buildings.includes(forge)) {
      p.health = 100;
      raidHit(w, p, forge);
    }
    // A save from the very moment of the change still loads and recovers too.
    const saved = decodeRun(encodeRun(run)).world;
    tick(saved);
    assert.equal(saved.players[0].storage.ore, 3, cause);
    tick(w);
    assert.doesNotThrow(() => decodeRun(encodeRun(run)), cause);
    step(w, 600);
    assert.equal(order(), undefined, cause);
    assert.deepEqual([p.storage.ore, p.storage.copper, p.storage.fitting], [3, 2, 1], cause);
  }
});
