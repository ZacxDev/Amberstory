import assert from "node:assert/strict";
import test from "node:test";
import { decodeRun, encodeRun, preset } from "./playtest.ts";
import { command, tick, restoreWorld, type World } from "./world.ts";
import {
  cropFor,
  fieldReason,
  fieldTask,
  forecastYield,
  growFields,
  workDue,
} from "./fields.ts";
import { starterPlot } from "./atlas-tools/starter-plot.ts";
import { dayTicks } from "./clock.ts";
import { invitation } from "./recruitment.ts";
import { sample } from "./playtest-history.ts";
import { viewFor } from "./world-wire.ts";

function farm() {
  const run = preset("artisans"),
    w = run.world,
    p = w.players[0];
  p.storage.flake = 4;
  p.storage.plantCord = 4;
  p.storage.wood = 20;
  p.storage.fiber = 4;
  w.mobs = [];
  const cells = starterPlot(w, p);
  const order = (key: string, ids = cells) =>
    command(w, p, { op: "field", key, cells: ids });
  return { run, w, p, cells, order };
}
function finish(w: World) {
  const f = w.players[0].fields;
  for (let i = 0; i < 1800 && f.queue.length; i++) tick(w);
  assert.equal(f.queue.length, 0);
}
test("four physical plantings earn the farm once, using the hand hoe and no shed", () => {
  const { run, w, p, cells, order } = farm();
  const f = p.fields;
  assert.equal(
    p.buildings.some((b) => b.kind === "farm"),
    false,
  );
  order("plan:barley,peas,fallow");
  order("work");
  tick(w);
  assert.equal(f.established, false);
  assert.equal(f.seeds.barley, 6);
  order("hoe");
  order("hoe");
  assert.equal(f.hoe, 120);
  assert.equal(p.storage.flake, 2);
  order("work");
  for (let i = 0; i < 6; i++) tick(w);
  assert.ok(f.queue.length && f.queue.length <= 4);
  const copy = decodeRun(encodeRun(run)).world;
  finish(copy);
  finish(w);
  assert.deepEqual(copy.players[0].fields, f);
  assert.ok(f.established);
  assert.equal(f.seeds.barley, 2);
  assert.equal(f.hoe, 116);
  assert.ok(
    !invitation(p, w.t, "farm").checks.some(
      (c) => c.label.includes("Farm") && c.current < c.needed,
    ),
  );
  assert.equal(p.questHistory.farm !== undefined, true);
  const first = p.questHistory.farm;
  order("plan:peas");
  order("work");
  finish(w);
  assert.ok(cells.every((id) => f.tiles[id].crop === "barley"));
  assert.equal(p.questHistory.farm, first);
  assert.equal(sample(w, 0, 0).barley, 4);
  assert.equal(viewFor(w, 1).players[0].fields.seeds.barley, 0);
});
test("soil history survives removal, compost spends once and harvest cannot be duplicated", () => {
  const { w, p, cells, order } = farm(),
    one = [cells[0]];
  order("hoe");
  order("plan:peas", one);
  order("work", one);
  finish(w);
  const f = p.fields,
    t = f.tiles[one[0]],
    base = t.fertility;
  order("mix");
  order("compost", one);
  finish(w);
  assert.equal(f.compost, 0);
  assert.equal(t.fertility, Math.min(100, base + 18));
  assert.equal(t.history.length, 0);
  assert.equal(f.seeds.peas, 5);
  w.t = t.ripe!;
  const expected = forecastYield(t);
  order("work", one);
  finish(w);
  assert.equal(f.harvested.peas, expected);
  assert.equal(f.seeds.peas, 6);
  assert.ok(
    p.pantry.pack.some((b) => b.food === "peas" && b.count === expected),
  );
  order("remove", one);
  order("plan:barley", one);
  assert.deepEqual(f.tiles[one[0]].history, ["peas"]);
  assert.equal(f.tiles[one[0]].fertility, t.fertility);
  assert.equal(f.harvested.peas, expected);
});
test("repeating plans follow the calendar, fallow restores fertility and winter clears unfinished plants", () => {
  const { w, p, cells, order } = farm();
  order("plan:barley,fallow,flax");
  const tile = p.fields.tiles[cells[0]];
  const next = () => {
    w.t = (Math.floor(w.t / (7 * dayTicks)) + 1) * 7 * dayTicks;
    growFields(w, p, 0);
  };
  assert.equal(cropFor(w, tile), "barley");
  next();
  assert.equal(cropFor(w, tile), "fallow");
  assert.equal(workDue(w, p, tile), undefined);
  const base = tile.fertility;
  next();
  assert.equal(tile.fertility, Math.min(100, base + 12));
  assert.equal(cropFor(w, tile), "flax");
  order("hoe");
  order("work");
  finish(w);
  assert.equal(tile.crop, "flax");
  next();
  assert.ok(!tile.crop && tile.debris);
  assert.equal(workDue(w, p, tile), undefined);
  next();
  assert.equal(cropFor(w, tile), "barley");
  assert.equal(workDue(w, p, tile), "clear");
});
test("a legacy farm keeps buildings and supplies and gets physical land on both loaders only once", () => {
  const run = preset("town"),
    raw = JSON.parse(encodeRun(run));
  for (const p of raw.world.players) {
    delete p.fields;
    delete p.paths;
    delete p.fences;
  }
  for (const w of [
    restoreWorld(structuredClone(raw.world)),
    decodeRun(JSON.stringify(raw)).world,
  ]) {
    const p = w.players[0];
    assert.equal(p.storage.food, raw.world.players[0].storage.food);
    assert.deepEqual(
      p.buildings.map((b) => b.uid),
      run.world.players[0].buildings.map((b) => b.uid),
    );
    assert.ok(Object.keys(p.fields.tiles).length >= 4);
    assert.deepEqual(
      restoreWorld(JSON.parse(JSON.stringify(w))).players[0].fields,
      p.fields,
    );
    const workers = p.residents.filter(
      (r) => r.job === "farm" || r.specialty === "farm",
    );
    w.t += 20000;
    const jobs = workers.map((r) => fieldTask(w, p, r, true)?.id);
    assert.ok(jobs.every(Boolean));
    assert.equal(new Set(jobs).size, jobs.length);
  }
});
test("invalid cells, names and fabricated fertility cannot enter a checkpoint", () => {
  const { run, w, p, cells, order } = farm();
  assert.ok(fieldReason(w, p, -1));
  order("plan:barley", [-1]);
  assert.equal(Object.keys(p.fields.tiles).length, 0);
  order("plan:barley");
  order("name:<script>");
  assert.equal(p.fields.tiles[cells[0]].name, "");
  p.fields.tiles[cells[0]].fertility = 101;
  assert.throws(() => decodeRun(encodeRun(run)), /field tile/);
});
