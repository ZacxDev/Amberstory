import { capacity } from "./inventory.ts";
import { processingSpeedBonus, processingYieldChance } from "./progression.ts";
import { ensureResidents } from "./residents.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {
  isCarcass,
  leaveCarcass,
  nearbyCarcass,
  portionChance,
  portionYield,
  processingRate,
} from "./carcass.ts";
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
  advance(saved, 34);
  assert.equal(a.rawMeat, 0);
  advance(saved, 1);
  assert.equal(a.rawMeat, cut.amount);
  assert.equal(a.huntingKnife, 1.5);
  command(saved, a, start);
  advance(saved, 60);
  assert.equal(a.rawMeat, cut.amount);
  assert.equal(a.huntingKnife, 1.5);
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
  w.drops[0].amount = old[1].amount = 1;
  delete w.drops.filter(isCarcass)[0].fallenAt;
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
    ["bone", [3, 3, 1, 1, 1, 1, 2]],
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
    advance(saved, 108);
    assert.equal(a[key], key === "antler" ? 1 : key === "bone" ? 3 : 2);
  }
});

test("Processing speeds stack with the knife and apply size XP only on the last tick", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  assert.equal(processingRate(p), 1);
  leaveCarcass(w, p, p, "buck");
  const i = w.drops[0].id;
  command(w, p, { op: "pickup", i });
  const part = nearbyCarcass(w, p)!.portions.find((s) => s.key === "antler")!;
  p.skills.processing = 500;
  assert.ok(processingRate(p) > 1);
  p.huntingKnife = 3;
  assert.equal(processingRate(p), 2 * (1 + processingSpeedBonus(500)));
  assert.equal(portionChance(p, part), 0);
  const duration = Math.ceil(108 / processingRate(p) - 1e-9);
  command(w, p, { op: "processCarcass", i, key: "antler" });
  advance(w, duration - 1);
  assert.equal(p.antler, 0);
  assert.equal(p.skills.processing, 500);
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  command(saved, q, { op: "pickup", i });
  command(saved, q, { op: "processCarcass", i, key: "antler" });
  tick(saved);
  assert.equal(q.skills.processing, 506);
  assert.equal(q.huntingKnife, 1);
  assert.equal(q.antler, 1);
  assert.equal(q.notice.includes("bonus"), false);
  command(saved, q, { op: "processCarcass", i, key: "antler" });
  advance(saved, 40);
  assert.equal(q.skills.processing, 506);
});

test("bonus yield is independent per portion and stays fixed through a full pack, reload and switch", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  p.workers = 1;
  ensureResidents(p);
  const resident = p.residents[0];
  Object.assign(resident, { x: p.x, y: p.y });
  p.skills.processing = 500;
  assert.ok(processingYieldChance(500) > 0);
  for (let n = 0; n < 100; n++) leaveCarcass(w, p, p, "boar");
  const drops = w.drops.filter(isCarcass);
  const drop = drops.find(
    (d) =>
      portionYield(w, p, d, d.portions[3]) === 3 &&
      portionYield(w, p, d, d.portions[0]) === 2,
  )!;
  assert.ok(drop);
  w.drops = [drop];
  const i = drop.id,
    open = { op: "pickup", i },
    start = { op: "processCarcass", key: "bone", i };
  command(w, p, open);
  command(w, p, start);
  advance(w, 4);
  const elapsed = drop.portions[3].elapsed;
  assert.ok(elapsed > 4);
  p.bag = Array.from({ length: capacity(p) }, () => ({
    id: "wood",
    amount: 20,
  }));
  p.bag[0] = { id: "bone", amount: 18 };
  advance(w, 40);
  assert.equal(drop.portions[3].elapsed, elapsed);
  assert.equal(p.bone, 18);
  assert.equal(p.skills.processing, 500);
  p.bag = [];
  Object.assign(resident, { x: drop.x, y: drop.y });
  command(w, p, { op: "switchCharacter", i: resident.id });
  assert.equal(p.controlledCharacterId, resident.id);
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  assert.equal(q.skills.processing, 0);
  command(saved, q, open);
  const resumed = nearbyCarcass(saved, q)!;
  assert.equal(
    portionChance(q, resumed.portions[3]),
    processingYieldChance(500),
  );
  command(saved, q, start);
  advance(saved, 56);
  assert.equal(q.skills.processing, 5);
  assert.equal(q.bone, 3);
  assert.match(q.notice, /\+1 Processing bonus/);
  assert.equal(portionChance(q, resumed.portions[0]), 0);
});

test("old portions accept first Processing attempt, reject malformed saved work", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  leaveCarcass(w, p, p, "fox");
  const part = w.drops.filter(isCarcass)[0].portions[0];
  part.elapsed = 11;
  const next = decodeRun(encodeRun(run)).world,
    q = next.players[0];
  const i = next.drops[0].id;
  command(next, q, { op: "pickup", i });
  command(next, q, { op: "processCarcass", key: "fur", i });
  advance(next, 29);
  assert.equal(q.skills.processing, 4);
  assert.equal(q.field.pouch.fur, 1);
  part.processingXP = -1;
  assert.throws(() => decodeRun(encodeRun(run)), /carcass/);
  delete part.processingXP;
  part.elapsed = 0.00001;
  assert.throws(() => decodeRun(encodeRun(run)), /carcass/);
});

test("each size sets meat, elapsed work, knife wear and Processing XP independently", () => {
  for (const [id, min, max, work, wear, xp] of [
    ["squirrel", 1, 1, 24, 0.25, 2],
    ["rabbit", 1, 2, 39, 0.5, 3],
    ["fox", 2, 3, 60, 1, 4],
    ["boar", 3, 5, 84, 1.5, 5],
    ["buck", 5, 8, 108, 2, 6],
  ] as const) {
    const run = preset("fresh"),
      w = run.world,
      p = w.players[0];
    p.huntingKnife = 20;
    for (let i = 0; i < 40; i++) leaveCarcass(w, p, p, id);
    const bodies = w.drops.filter(isCarcass);
    const rolls = bodies.map(
      (d) => d.portions.find((s) => s.key === "rawMeat")!.amount,
    );
    assert.equal(Math.min(...rolls), min);
    assert.equal(Math.max(...rolls), max);
    const i = bodies[0].id;
    command(w, p, { op: "pickup", i });
    command(w, p, { op: "processCarcass", i, key: "rawMeat" });
    advance(w, Math.ceil(work / 2) - 1);
    assert.equal(p.rawMeat, 0);
    assert.equal(p.huntingKnife, 20);
    tick(w);
    assert.equal(p.rawMeat, rolls[0]);
    assert.equal(p.huntingKnife, 20 - wear);
    assert.equal(p.skills.processing, xp);
    const loaded = decodeRun(encodeRun(run)).world.players[0];
    assert.equal(loaded.huntingKnife, p.huntingKnife);
  }
});

test("legacy boar keeps its old two-meat roll and half-finished 60-tick hide", () => {
  const run = preset("fresh"),
    w = run.world,
    p = w.players[0];
  leaveCarcass(w, p, p, "boar");
  const d = w.drops.filter(isCarcass)[0];
  delete d.fallenAt;
  for (const s of d.portions) {
    if (s.key === "rawMeat") s.amount = 2;
    s.ticks = s.key === "hide" || s.key === "rawMeat" ? 60 : 40;
  }
  d.portions[0].elapsed = 30;
  const old = decodeRun(encodeRun(run)).world;
  const saved = old.drops.filter(isCarcass)[0];
  assert.deepEqual(saved.portions, d.portions);
  command(old, old.players[0], { op: "pickup", i: d.id });
  command(old, old.players[0], { op: "processCarcass", key: "hide", i: d.id });
  advance(old, 30);
  assert.equal(old.players[0].hide, 2);
});

test("quarter-point durability survives dropping and recovery without fractional ordinary stock", () => {
  const run = preset("dressing-small"),
    w = run.world,
    p = w.players[0];
  const i = w.drops[0].id;
  command(w, p, { op: "pickup", i });
  command(w, p, { op: "processCarcass", key: "bone", i });
  advance(w, 8);
  assert.equal(p.huntingKnife, 19.75);
  const index = p.bag.findIndex((s) => s?.id === "huntingKnife");
  command(w, p, { op: "dropStack", key: "huntingKnife", i: index, y: 19.75 });
  const drop = w.drops.find((d) => d.kind === "huntingKnife")!;
  assert.equal(drop.amount, 19.75);
  const saved = decodeRun(encodeRun(run)),
    q = saved.world.players[0];
  command(saved.world, q, { op: "pickup", i: drop.id });
  assert.equal(q.huntingKnife, 19.75);
  const stack = q.bag.find((s) => s?.id === "huntingKnife")!;
  stack.amount = 19.7;
  assert.throws(() => decodeRun(encodeRun(saved)));
  stack.amount = 19.75;
  q.bag.push({ id: "wood", amount: 1.25 });
  assert.throws(() => decodeRun(encodeRun(saved)));
});

test("field dressing and roasting convert the actual meat roll into two food each in four seconds", () => {
  for (const id of ["squirrel", "rabbit", "fox", "boar", "buck"] as const) {
    const run = preset("build"),
      w = run.world,
      p = w.players[0];
    command(w, p, { op: "placeLight", key: "campfire", x: 0, y: 65 });
    leaveCarcass(w, p, p, id);
    const d = w.drops.filter(isCarcass).at(-1)!;
    const part = d.portions.find((s) => s.key === "rawMeat")!;
    const before = p.food;
    command(w, p, { op: "pickup", i: d.id });
    command(w, p, { op: "processCarcass", key: "rawMeat", i: d.id });
    advance(w, part.ticks);
    assert.equal(p.rawMeat, part.amount);
    for (let n = 0; n < part.amount; n++) {
      command(w, p, { op: "campCraft", key: "food" });
      advance(w, 80);
    }
    assert.equal(p.rawMeat, 0);
    assert.equal(p.food, before + part.amount * 2);
  }
});

test("a shelf preserves fractional knife durability through saves and retrieval", () => {
  const run = preset("storage"),
    w = run.world,
    p = w.players[0];
  p.huntingKnife = 18.25;
  const i = p.bag.findIndex((s) => s?.id === "huntingKnife");
  command(w, p, { op: "store", i, x: 5, key: "huntingKnife", y: 18.25 });
  assert.equal(p.huntingKnife, 0);
  assert.equal(p.storage.huntingKnife, 18.25);
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  command(saved, q, { op: "take", i: 5, x: -1, key: "huntingKnife", y: 18.25 });
  assert.equal(q.huntingKnife, 18.25);
  assert.equal(q.storage.huntingKnife, 0);
});
