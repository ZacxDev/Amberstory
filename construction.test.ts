import { collect } from "./exchange-fixture.ts";
import { fits } from "./construction.ts";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { testBuilder,withTools } from "./tool-fixture.ts";
import { strict as assert } from "node:assert";
import test from "node:test";
import {
  command,
  world,
  restoreWorld,
  tick,
  site,
  interactions,
  nearestDrop,
} from "./world.ts";
import { containers, syncStorage } from "./storage.ts";
import { drain } from "./feedback.ts";
import {
  duration,constructionWork,
  artisanWork,
  setupRoom,
  upgradeReason,
  furnishReason,
  stationAction,
  structureUid,
  hammerPhase,
  housing,
  roomSite,
} from "./construction.ts";

test("partial deliveries and hammer work survive reload without opening the building early", () => {
  const original = world(),
    owner = original.players[0];
  withTools(owner, ["hammer"]);
  owner.wood = 3;
  command(original, owner, {
    op: "build",
    key: "rack",
    flip: true,
    x: 0,
    y: 130,
  });
  for (let i = 0; i < 110; i++) tick(original);
  assert.equal(owner.projects[0].progress, 0);
  assert.equal(owner.wood, 3);
  assert.deepEqual(owner.projects[0].paid, {});
  command(original, owner, {
    op: "go",
    key: "work-" + owner.projects[0].uid,
    x: 0,
    y: 130,
  });
  assert.equal(owner.wood, 0);
  assert.equal(owner.projects[0].paid.wood, 3);
  const w = restoreWorld(JSON.parse(JSON.stringify(original))),
    p = w.players[0];
  p.wood = 3;
  p.stone = 2;
  const work = p.projects[0];
  command(w, p, { op: "supply", i: work.uid });
  command(w, p, { op: "go", key: "work-" + work.uid, x: 0, y: 130 });
  assert.equal(work.progress, 10);
  assert.equal(p.action, "hammer");
  assert.equal(p.buildings.length, 0);
  for (let i = 0; i < 200; i++) tick(w);
  assert.equal(work.progress, 10);
  for (let n = 0; n < 90; n++) {
    command(w, p, { op: "use" });
    tick(w);
  }
  assert.equal(p.buildings[0].flip, true);
  assert.equal(p.buildings[0].kind, "rack");
  assert.equal(p.projects.length, 0);
  assert.equal(p.stone + p.wood, 0);
});
test("cancelling an unfinished plan refunds only the current stage once", () => {
  const w = world(),
    p = w.players[0];
  p.buildings.push(site("rack", 0, -80));
  withTools(p, ["hammer"]);
  p.wood = 6;
  p.leather = 1;
  command(w, p, { op: "build", key: "tent", x: 0, y: 130 });
  const i = p.projects[0].uid;
  command(w, p, { op: "supply", i });
  for (let j = 0; j < 160; j++) {
    command(w, p, { op: "use" });
    tick(w);
  }
  command(w, p, { op: "supply", i });
  command(w, p, { op: "abandon", i });
  command(w, p, { op: "abandon", i });
  assert.equal(p.storage.wood + p.wood, 0);
  assert.equal(p.storage.leather + p.leather, 1);
  assert.equal(p.projects.length, 0);
});
test("same-type rooms isolate placed furniture and loot, with no double charge for moving", () => {
  const w = world(),
    p = w.players[0];
  for (const uid of [1, 2])
    p.buildings.push({ ...site("house", uid * 170, 0), uid, placed: [] });
  p.nextSite = 3;
  p.roomId = 1;
  p.zone = p.name + "/house";
  Object.assign(p.storage, { leather: 2, plank: 4 });
  const place = { op: "furnish", key: "0-0", x: -300, y: 48 };
  command(w, p, place);
  command(w, p, place);
  command(w, p, { ...place, x: 0, y: 280 });
  assert.equal(housing(p), 1);
  assert.equal(p.storage.plank, 2);
  command(w, p, { ...place, key: "0-1", x: -100, i: 0 });
  assert.equal(roomSite(w, p)?.placed?.[0].flip, true);
  assert.equal(p.storage.leather, 1);
  p.wood = 2;
  command(w, p, { op: "dropStack", key: "wood", i: 0, y: 2 });
  assert.ok(nearestDrop(w, p));
  p.roomId = 2;
  assert.equal(nearestDrop(w, p), undefined);
  assert.equal(interactions(w, p).length, 0);
  command(w, p, { op: "pickup", i: w.drops[0].id });
  assert.equal(p.wood, 0);
  p.roomId = 1;
  const v = restoreWorld(JSON.parse(JSON.stringify(w)));
  assert.equal(interactions(v, v.players[0])[0].x, -100);
});

test("a plan takes only carried materials, on delivery within reach, including partial stacks", () => {
  const w = world(),
    p = w.players[0];
  p.buildings.push(site("crate", -300, -30));
  p.storage.wood = 10;
  p.wood = 2;
  p.stone = 3;
  command(w, p, { op: "build", key: "rack", x: 0, y: -80 });
  const j = p.projects[0];
  command(w, p, { op: "supply", i: j.uid });
  assert.deepEqual(j.paid, {});
  assert.equal(p.wood, 2);
  command(w, p, { op: "go", key: "work-" + j.uid, x: j.x, y: j.y });
  for (let i = 0; i < 40; i++) tick(w);
  assert.deepEqual(j.paid, { wood: 2, stone: 2 });
  assert.equal(p.stone, 1);
  assert.equal(p.storage.wood, 10);
  command(w, p, { op: "take", key: "wood", x: -1, y: 5 });
  command(w, p, { op: "supply", i: j.uid });
  assert.deepEqual(j.paid, { wood: 6, stone: 2 });
  assert.equal(p.wood, 1);
  assert.equal(p.storage.wood, 5);
  for (let i = 0; i < 200; i++) tick(w);
  assert.equal(j.progress, 0);
});

test("continuous hammering gives one impact per strike and only one completion", () => {
  const w = world(),
    p = w.players[0];
  w.players = [p];
  withTools(p, ["hammer"]);
  const j = {
    uid: 7,
    kind: "tent" as const,
    x: 65,
    y: p.y,
    stage: 0,
    paid: {},
    progress: 0,
  };
  p.projects.push(j);
  p.wood = 6;
  p.leather = 2;
  const hit = () => command(w, p, { op: "go", key: "work-7", x: j.x, y: j.y });
  for (let stage = 0; stage < 2; stage++) {
    hit();
    assert.deepEqual(drain(w), []);
    for (let i = 0; i < 16; i++) {
      const phases = new Set<number>();
      for (let frame = 0; frame < 10; frame++) {
        if (frame === 0 || i < 15) hit();
        tick(w);
        assert.equal(p.action, "hammer");
        assert.ok(p.anim > w.t);
        phases.add(hammerPhase(w.t - p.cool + 10));
        const events = drain(w).filter((e) => e.type === "build");
        assert.equal(events.length, frame === 0 ? 1 : 0);
        if (events.length)
          assert.equal(events[0].final, stage === 1 && i === 15);
      }
      assert.equal(phases.size, 8);
    }
    tick(w);
    assert.ok(p.anim <= w.t);
  }
  assert.equal(p.buildings.length, 1);
  assert.equal(p.toolCondition.hammer!.hp, 118);
  assert.deepEqual(drain(restoreWorld(JSON.parse(JSON.stringify(w)))), []);
});

test("builder beats are grouped and an upgrade celebrates on the existing structure", () => {
  const w = world(),
    p = w.players[0];
  const b = { ...site("crate", 65, p.y), uid: 9 };
  p.buildings.push(b);
  p.projects.push({
    uid: 10,
    upgrade: b.uid,
    kind: "crate",
    x: b.x,
    y: b.y,
    stage: 0,
    paid: { wood: 6 },
    progress: 0,
  });
  const worker=testBuilder(p,b);for (let i = 0; i < 50; i++) constructionWork(w,p,worker,p.projects[0]);
  const impacts = drain(w).filter((e) => e.type === "build");
  assert.deepEqual(
    impacts.map((e) => e.final),
    [false, false, false, false, true],
  );
  assert.ok(impacts.every((e) => e.uid === 9));
  assert.equal(b.level, 2);
});

test("tent furnishings stay at their own addresses through moves and save restoration", () => {
  const w = world(),
    p = w.players[0];
  p.campaign = true;
  const first = site("tent", 0, 0),
    other = site("tent", 195, 0);
  p.buildings.push(first, other);
  for (const b of [first, other]) {
    setupRoom(p, b);
    setupRoom(p, b);
  }
  assert.notEqual(first.uid, other.uid);
  assert.equal(structureUid(first), first.uid);
  assert.deepEqual(
    first.placed?.map((f) => f.index),
    [0, 1],
  );
  assert.equal(containers(p).length, 2);
  assert.ok(furnishReason(p, first, 1));
  assert.ok(furnishReason(p, first, 2));
  assert.ok(upgradeReason(p, first));
  Object.assign(p, { zone: p.name + "/tent", roomId: first.uid });
  p.storage.food = 4;
  syncStorage(p);
  const before = structuredClone(p.bins);
  command(w, p, { op: "furnish", key: "1-1", x: -24, y: 48, i: 1 });
  assert.deepEqual(first.placed?.[1], { x: -24, y: 48, index: 1, flip: true });
  assert.equal(other.placed?.[1].x, 144);
  assert.deepEqual(p.bins, before);
  assert.equal(p.townXP, 0);
  const copy = restoreWorld(JSON.parse(JSON.stringify(w))),
    hero = copy.players[0];
  assert.equal(roomSite(copy, hero)?.uid, first.uid);
  assert.deepEqual(hero.bins, before);
  assert.equal(interactions(copy, hero)[1].label, "Pouch");
});

test("storehouse upgrades keep placed furniture and increase the same containers", () => {
  const w = world(),
    p = w.players[0];
  p.campaign = true;
  const b = site("storehouse", 0, 0);
  p.buildings.push(b, site("bench", 180, -120));
  setupRoom(p, b);
  assert.equal(containers(p)[0].capacity, 16);
  Object.assign(p, {
    zone: p.name + "/storehouse",
    roomId: b.uid,
    plank: 8,
    wood: 6,
    ore: 2,
  });
  command(w, p, { op: "furnish", key: "0-0", x: 0, y: 72 });
  assert.deepEqual([p.wood, p.plank, p.ore], [4, 5, 2]);
  assert.equal(p.townXP, 15);
  const rack = { op: "furnish", key: "1-0", x: 336, y: 96 };
  p.townXP = 499;
  command(w, p, rack);
  assert.equal(b.placed?.length, 2);
  p.townXP = 500;
  command(w, p, rack);
  assert.equal(p.townXP, 515);
  assert.equal(b.placed?.length, 3);
  assert.deepEqual(
    containers(p).map((c) => c.capacity),
    [16, 16, 32],
  );
  const ids = containers(p).map((c) => c.id);
  p.townXP = 1399;
  assert.match(upgradeReason(p, b), /4/);
  command(w, p, { op: "upgrade", i: 0 });
  assert.equal(p.projects.length, 0);
  p.townXP = 1400;
  command(w, p, { op: "upgrade", i: 0 });
  assert.equal(p.projects[0].upgrade, b.uid);
  Object.assign(p.projects[0], { stage: 2, progress: duration(p.projects[0])-2, paid: { plank: 6 } });
  constructionWork(w,p,testBuilder(p,b),p.projects[0]);
  assert.equal(b.level, 2);
  assert.equal(p.townXP, 1480);
  assert.deepEqual(
    containers(p).map((c) => c.id),
    ids,
  );
  assert.deepEqual(
    containers(p).map((c) => c.capacity),
    [24, 24, 48],
  );
  p.townXP = 5499;
  assert.match(upgradeReason(p, b), /6/);
  p.townXP = 5500;
  assert.equal(upgradeReason(p, b), "");
});

test("a full pouch blocks worker plank output before wood is spent", () => {
  const w = world(),
    p = w.players[0];
  p.campaign = true;
  const tent = site("tent", 130, 40),
    bench = site("bench", 0, 0);
  p.buildings.push(tent, bench);
  setupRoom(p, tent);
  p.storage.wood = 120;
  for (let i = 0; i < 500; i++) artisanWork(w, p, bench, "plank");
  assert.equal(p.storage.wood, 120);
  assert.equal(p.storage.plank, 0);
  assert.equal(p.townXP, 0);
  p.storage.wood = 100;
  for (let i = 0; i < 500 && !p.storage.plank; i++)
    artisanWork(w, p, bench, "plank");
  assert.equal(p.storage.wood, 96);
  assert.equal(p.storage.plank, 2);
  assert.equal(p.townXP, 8);
  withTools(p, ["axe"]);
  stationAction(w, p, bench);
  command(w, p, { op: "saw" });
  command(w, p, { op: "craftHeld", i: 1 });
  for (let i = 0; i < 90; i++) tick(w);
  collect(w, "plank");
  assert.equal(p.townXP, 16);
  assert.equal(p.plank, 2);
});

test("a small tent limits walking and furniture without changing the cottage", () => {
  const w = world(4, true),
    p = w.players[0];
  const b = site("tent", 0, 0);
  p.buildings.push(b);
  setupRoom(p, b);
  command(w, p, { op: "go", key: "tent", x: 0, y: 0 });
  assert.equal(p.y, 132);
  command(w, p, { op: "go", x: 410, y: 40 });
  assert.deepEqual(p.target, { x: 182, y: 40 });
  assert.ok(fits(b, { x: -48, y: 72 }, -1));
  for (const point of [
    { x: 0, y: 144 },
    { x: 312, y: 96 },
    { x: -144, y: 72 },
    { x: 0, y: 30 },
  ]) {
    assert.ok(!fits(b, point, -1));
  }
  assert.ok(
    fits({ ...site("house", 0, 0), placed: [] }, { x: 312, y: 96 }, -1),
  );
  command(w, p, { op: "go", key: "Outside", x: 0, y: 168 });
  for (let i = 0; i < 10; i++) tick(w);
  assert.equal(p.zone, p.name);
});

test("older furnished tent snapshots move inside the new walls with their storage intact", () => {
  const run = preset("bedroll"),
    p = run.world.players[0];
  const b = p.buildings.find((s) => s.kind === "tent")!;
  b.placed = [
    { index: 0, x: -288, y: 96, flip: false },
    { index: 1, x: 312, y: 96, flip: true },
    { index: 0, x: -72, y: 72, flip: true },
  ];
  p.storage.wood = 18;
  syncStorage(p);
  Object.assign(p, {
    zone: p.name + "/tent",
    roomId: b.uid,
    x: 310,
    y: 202,
    target: { x: 368, y: 110 },
  });
  const restored = restoreWorld(JSON.parse(JSON.stringify(run.world)));
  for (const w of [restored, decodeRun(encodeRun(run)).world]) {
    const hero = w.players[0],
      tent = roomSite(w, hero)!;
    assert.ok(tent.placed!.every((pt, i) => fits(tent, pt, i)));
    assert.deepEqual(
      tent.placed!.map((f) => f.flip),
      [false, true, true],
    );
    assert.deepEqual(hero.bins, p.bins);
    assert.equal(hero.storage.wood, 18);
    assert.equal(hero.target, null);
    assert.equal(hero.y, 132);
  }
});
