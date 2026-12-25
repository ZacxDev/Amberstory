import assert from "node:assert/strict";
import test from "node:test";
import { audit, census } from "./sequence-census.ts";
import { tickConstruction } from "./construction.ts";
import { newIndustry } from "./industry.ts";
import { raidHit } from "./raids.ts";
import { explore, report, type Stats, type Suite } from "./sequence-runner.ts";
import { rescue, rescueTown, shared, workshop, workshopTown } from "./sequence-menus.ts";
import { command, type World } from "./world.ts";

// Seeds are fixed so a failure is repeatable. To search further, set
// SEQUENCE_SEED and SEQUENCE_RUNS (a multiple of the usual number of runs).
// A failure prints the shortest sequence found, as the commands really sent.
const more = Number(process.env.SEQUENCE_RUNS ?? 1);
const seedOr = (seed: number) => Number(process.env.SEQUENCE_SEED ?? seed);
async function play(name: string, suite: Suite, seed: number, runs: number) {
  const stats = await explore(suite, { seed: seedOr(seed), runs: runs * more, length: 60 });
  const r = report(name, stats);
  console.log(
    `${name}: ${r.runs} sequences, ${r.ticks} ticks, ${r.worked} of ${r.tried} commands took effect (${Math.round(100 * r.rate)}%), ` +
      `${r.spoiled.worked} of ${r.spoiled.tried} deliberately broken ones did`,
  );
  return { stats, rate: r.rate };
}
// A run in which nothing happens proves nothing. The floors below were set for
// the fixed seeds, so they are skipped when searching with another one.
const searching = process.env.SEQUENCE_SEED !== undefined;
function reached(stats: Stats, wanted: Record<string, number>) {
  for (const [cause, n] of Object.entries(wanted))
    assert.ok((stats.causes[cause] ?? 0) >= n, `${cause}: ${stats.causes[cause] ?? 0} of ${n}`);
}

test("the count notices duplicates, stray shelves and containers it has not been told about", () => {
  const spoil = (change: (w: World) => void) => {
    const { world } = workshopTown();
    change(world);
    return () => {
      audit(world);
      census(world);
    };
  };
  const town = (w: World) => w.players[0] as World["players"][0] & Record<string, unknown>;
  assert.doesNotThrow(spoil(() => {}));
  assert.throws(spoil((w) => (town(w).vault = [{ id: "plank", amount: 3 }])), /unclassified item container at player\.vault/);
  assert.throws(spoil((w) => (town(w).cellar = { stone: 3 })), /unclassified item container at player\.cellar/);
  assert.throws(spoil((w) => Object.assign(w.players[0].buildings[0], { hopper: { wood: 1 } })), /unclassified item container at player\.site\.hopper/);
  assert.throws(spoil((w) => Object.assign(w, { barrels: [{ kind: "food", amount: 2 }] })), /unclassified item container at world\.barrels/);
  assert.throws(spoil((w) => w.players[0].armory.push(w.players[0].armory[0])), /two copies|shelf label/);
  assert.throws(spoil((w) => w.players[0].storage.wood++), /shelves show/);
  assert.throws(spoil((w) => (w.players[0].storage.wood = -1)), /shelves show|countable/);
  const misplaced = (paused: boolean, place: number) => spoil((w) => {
    const bench = w.players[0].buildings.find((b) => b.kind === "bench")!;
    const order = () => ({ key: "binding", mode: "quantity" as const, count: 1, delegate: true, elapsed: 0 });
    bench.industry = { ...newIndustry(), paused, queue: [order(), order()] };
    Object.assign(bench.industry.queue[place], { load: { worker: 1, items: {} } });
  });
  assert.doesNotThrow(misplaced(false, 0));
  assert.throws(misplaced(true, 0), /kept its delivery at place 0, paused/);
  assert.throws(misplaced(false, 1), /kept its delivery at place 1/);
});

test("random workshop sequences account for every item that appears or disappears", async () => {
  const { stats, rate } = await play("workshop", workshop, 74, 14);
  if (searching) return;
  assert.ok(rate > 0.6, String(rate));
  // Deliveries have to be under way for cancelling them to mean anything.
  assert.ok(stats.loads > 1000 && stats.savedLoads >= 3, `${stats.loads}, ${stats.savedLoads}`);
  reached(stats, { "made copper": 3, "made charcoal": 3, "made arrow": 5, "made basket": 1, "cut tree": 5, "tanned at": 3 });
});

test("random falls charge one loss each and never leave the settlement without a leader", async () => {
  const { stats, rate } = await play("rescue", rescue, 8, 28);
  if (searching) return;
  assert.ok(rate > 0.55, String(rate));
  reached(stats, { "fall of": 40, "rescue of": 30 });
});

test("a meal is counted when the member it revives takes control in the same tick", async () => {
  // Found with seed 9002: the ledger once took this for the free recovery.
  const stats = await explore(rescue, { seed: 9002, runs: 1, length: 60, path: "23" });
  assert.equal(stats.runs, 1);
  reached(stats, { "rescue of": 1 });
});

test("random visits, trades and departures conserve supplies and leave absent towns alone", async () => {
  const { stats, rate } = await play("shared", shared, 7, 28);
  if (searching) return;
  assert.ok(rate > 0.55, String(rate));
  assert.ok(stats.actions.accept.worked >= 10, JSON.stringify(stats.actions.accept));
  assert.ok(stats.actions.presence.worked >= 50 && stats.actions.menace.worked >= 10);
});

// A raid costs the building, never the materials it held.
const razed = (kind: string, prepare: (w: World, uid: number) => void) => {
  const w = workshopTown().world,
    p = w.players[0],
    b = p.buildings.find((s) => s.kind === kind)!;
  Object.assign(p, { x: b.x, y: b.y + 45 });
  const before = census(w);
  prepare(w, b.uid!);
  assert.deepEqual(census(w), before);
  while (p.buildings.includes(b)) raidHit(w, p, b);
  tickConstruction(w, p);
  return { before, after: () => census(w) };
};
test("a raid that destroys a tanning rack returns the hide on it", () => {
  const { before, after } = razed("rack", (w, uid) => {
    const p = w.players[0];
    command(w, p, { op: "go", key: "rack", x: p.x, y: p.y - 45 });
    command(w, p, { op: "tan", key: "load", i: uid, x: p.bag.findIndex((s) => s?.id === "hide") });
    assert.ok(p.buildings.find((b) => b.uid === uid)!.batch);
  });
  assert.deepEqual(after(), before);
});
test("a raid that destroys a station returns the supplies delivered for its upgrade", () => {
  const { before, after } = razed("bench", (w, uid) => {
    const p = w.players[0];
    command(w, p, { op: "upgrade", i: p.buildings.findIndex((b) => b.uid === uid) });
    command(w, p, { op: "supply", i: p.projects[0].uid });
    assert.deepEqual(p.projects[0].paid, { wood: 8, stone: 4 });
  });
  assert.deepEqual(after(), before);
});

test("the starting towns are sound", () => {
  for (const run of [workshopTown(), rescueTown()]) {
    audit(run.world);
    assert.ok(Object.keys(census(run.world)).length > 20);
  }
});
