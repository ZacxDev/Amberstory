import test from "node:test";
import assert from "node:assert/strict";
import { preset, decodeRun, encodeRun } from "./playtest.ts";
import { fieldAction } from "./regional.ts";
import { patchKeys, patches, goods } from "./field-data.ts";
import { drain } from "./feedback.ts";
import { tick, command, restoreWorld } from "./world.ts";
import { hive, hiveInfo } from "./colonies.ts";
import { joinTown } from "./multiplayer.ts";
import { paintedName } from "./material-art.ts";
import { dayTicks } from "./clock.ts";

const key = "patch-" + patchKeys.indexOf("honey");

test("inspection is harmless and surplus leaves food, grants Beekeeping and counts for Home Vale", () => {
  const run = preset("hive"),
    w = run.world,
    p = w.players[0],
    c = w.habitats.colonies[p.name];
  assert.equal(goods.honey, "Honeycomb");
  assert.equal(patches.honey![3], "beehive");
  assert.equal(paintedName("honey"), "honeycomb");
  command(w, p, { op: "go", key, ...hive });
  for (let i = 0; i < 7; i++) tick(w);
  assert.equal(p.interaction, "hive");
  assert.equal(p.field.pouch.honey, undefined);
  assert.ok(!c.bees.some((b) => b.mode === "defending"));
  assert.equal(p.skills.beekeeping, 0);
  command(w, p, { op: "use", key: "comb-0" });
  assert.equal(p.field.pouch.honey, 2);
  assert.ok(p.field.seen.includes("gather-honey"));
  assert.ok(
    drain(w).some((e) => e.type === "pickup" && e.source === "honeycomb"),
  );
  assert.equal(c.ready, hiveInfo(c).reserve);
  assert.equal(p.skills.beekeeping, 20);
  assert.equal(w.habitats.due["g:" + p.zone + ":honey"], undefined);
  assert.equal(c.bees.filter((b) => b.mode === "defending").length, 3);
  const loaded = decodeRun(encodeRun(run)).world;
  for (let i = 0; i < 75; i++) tick(loaded);
  const q = loaded.players[0];
  assert.equal(q.hp, 93); // Two stings and one poison tick.
  assert.ok(q.poisonTicks > 0);
  assert.equal(loaded.habitats.colonies[q.name].bees.length, 10);
  for (let i = 0; i < 130; i++) tick(loaded);
  assert.equal(loaded.habitats.colonies[q.name].bees.length, 7);
  assert.equal(q.hp, 81);
  for (let i = 0; i < 200; i++) tick(loaded);
  assert.equal(q.hp, 76);
  assert.equal(q.poisonTicks, 0);
  assert.ok(
    !loaded.habitats.colonies[q.name].bees.some((b) => b.mode === "defending"),
  );
  // Five lost workers can lower the colony reserve. Test taking the last reserve separately.
  const colony = loaded.habitats.colonies[q.name];
  colony.ready = hiveInfo(colony).reserve;
  command(loaded, q, { op: "use", key: "comb-0" });
  assert.equal(q.field.pouch.honey, 2);
  assert.equal(q.skills.beekeeping, 20);
  command(loaded, q, { op: "use", key: "comb-1" });
  assert.equal(q.skills.beekeeping, 25);
  assert.equal(q.field.pouch.honey, 3);
});

test("distance, cooldown and the visitor boundary protect each town's stores", () => {
  const { world: w } = preset("hive"),
    p = w.players[0],
    visitor = joinTown(w, 2);
  Object.assign(visitor, { zone: p.name, ...hive });
  command(w, visitor, { op: "use", key: "comb-0" });
  assert.equal(visitor.field.pouch.honey, undefined);
  assert.equal(w.habitats.colonies[visitor.name].ready, 5);
  p.x += 300;
  command(w, p, { op: "use", key: "comb-1" });
  assert.equal(p.field.pouch.honey, undefined);
  p.x -= 300;
  for (const key of ["comb-2", "comb--1", "comb-0-more", "comb-1", "comb-1"])
    command(w, p, { op: "use", key });
  assert.equal(p.field.pouch.honey, 1);
  command(w, p, { op: "go", x: 204, y: -30 });
  for (let i = 0; i < 80; i++) tick(w);
  assert.equal(p.hp, 100);
  assert.equal(visitor.hp, 100);
  assert.equal(w.habitats.colonies[p.name].bees.length, 12);
});

test("legacy checkpoints preserve honeycomb and convert old cooldowns to depleted hives", () => {
  const run = preset("hive"),
    w = run.world,
    p = w.players[0];
  p.field.pouch.honey = 7;
  w.habitats.due["g:" + p.name + ":honey"] = w.t + dayTicks;
  Reflect.deleteProperty(w.habitats, "colonies");
  Reflect.deleteProperty(p.skills, "beekeeping");
  for (const saved of [
    decodeRun(encodeRun(run)).world,
    restoreWorld(structuredClone(w)),
  ]) {
    assert.equal(saved.players[0].field.pouch.honey, 7);
    assert.equal(saved.players[0].skills.beekeeping, 0);
    assert.equal(saved.habitats.colonies[p.name].ready, 0);
    assert.equal(saved.habitats.due["g:" + p.name + ":honey"], undefined);
  }
});

test("invalid colonies are rejected, and restoring a pollinated flax patch awards its bonus once", () => {
  const run = preset("hive"),
    w = run.world,
    p = w.players[0],
    c = w.habitats.colonies[p.name];
  c.ready = 999;
  assert.throws(() => decodeRun(encodeRun(run)));
  c.ready = 5;
  const f = c.flowers.find((f) => f.kind === "flax")!;
  f.stage = "pollinated";
  Object.assign(p, { x: f.x, y: f.y });
  const saved = decodeRun(encodeRun(run)).world,
    q = saved.players[0];
  fieldAction(saved, q, "patch-" + patchKeys.indexOf("flax"));
  assert.equal(q.field.pouch.flax, 3);
  assert.equal(
    saved.habitats.colonies[q.name].flowers.find((f) => f.kind === "flax")!
      .stage,
    "seed",
  );
});
