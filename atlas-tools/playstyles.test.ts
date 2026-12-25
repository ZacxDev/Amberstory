import { test } from "node:test";
import assert from "node:assert/strict";
import { playstyles, profiles, proposals } from "./playstyles.ts";
import { compare } from "./history.mjs";
import { readFileSync } from "node:fs";

test("independent profile runs keep the same opening and expose the trade-off at recruitment", (t) => {
  t.mock.method(Math, "random", () => {
    throw Error("Unseeded route");
  });
  const [probe] = playstyles(undefined, "spend-first");
  assert.equal(probe.scope, "probe");
  assert.ok(probe.relations.every((value) => value > 0));
  assert.ok(probe.milestones.some((m) => m.id === "basketGift"));
  if (probe.status === "stalled")
    assert.match(probe.stop, /Recruit Reed · Gold/);
  const [trader] = playstyles(undefined, "trader");
  assert.equal(trader.status, "reached", trader.stop);
  assert.ok(trader.goals.every((g) => g.met));
  assert.equal(trader.seed, probe.seed);
  assert.deepEqual(
    trader.milestones.filter(
      (m) =>
        m.ticks <= probe.milestones.find((q) => q.id === "basketGift")!.ticks,
    ),
    probe.milestones.filter(
      (m) =>
        m.ticks <= probe.milestones.find((q) => q.id === "basketGift")!.ticks,
    ),
  );
  assert.deepEqual(playstyles(undefined, "spend-first"), [probe]);
  const ids = [...profiles, ...proposals].map((p) => p.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.throws(() => playstyles(undefined, "farmer"), /Unknown playstyle/);
});
test("history compares style results by ID without requiring them in older snapshots", () => {
  const old = JSON.parse(
    readFileSync(
      new URL("../atlas-history/health-v1.json", import.meta.url),
      "utf8",
    ),
  );
  const row = {
    id: "traditional",
    scope: "baseline",
    seed: old.health.seed,
    milestones: [],
    status: "reached",
    elapsed: 20,
  };
  const a = { ...old, playstyles: [row] },
    b = { ...old, playstyles: [{ ...row, elapsed: 21 }] };
  assert.deepEqual(compare(old, a).changedPlaystyles, ["traditional"]);
  assert.deepEqual(compare(a, a).changedPlaystyles, []);
  assert.deepEqual(compare(a, b).changedPlaystyles, ["traditional"]);
});

test("Explorer resolves the ambush before the quarry trip and still reaches bronze", () => {
  const [result] = playstyles(undefined, "explorer");
  assert.equal(result.status, "reached", result.stop);
  const earned = result.milestones.map(m=>m.id);
  assert.ok(earned.includes("rescue") && earned.includes("equip_bow"));
  assert.ok(earned.indexOf("equip_bow") < earned.indexOf("bronzeGear"));
});
