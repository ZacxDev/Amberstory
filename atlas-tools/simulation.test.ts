import { test } from "node:test";
import assert from "node:assert/strict";
import { simulate } from "./simulation.ts";

test("atlas studies reproduce byte for byte without wall time or ambient randomness", async (t) => {
  const forbid = () => {
    throw Error("Non-deterministic simulation input");
  };
  t.mock.method(Math, "random", forbid);
  t.mock.method(Date, "now", forbid);
  const first = await simulate();
  const second = await simulate();
  assert.equal(JSON.stringify(first), JSON.stringify(second));
  const entries = [...first.curves, ...first.simulations];
  assert.equal(new Set(entries.map((e) => e.id)).size, entries.length);
  for (const entry of entries) {
    assert.match(entry.source, /^[\w-]+\.ts:\d+$/);
    assert.ok(entry.description.length > 0);
    assert.match(entry.system, /^system:/);
  }
  for (const study of first.simulations) {
    assert.ok(
      study.assumptions.length && study.seeds.length && study.rows.length,
    );
    for (const row of study.rows) {
      assert.deepEqual(Object.keys(row), Object.keys(study.rows[0]));
      for (const value of Object.values(row))
        assert.ok(typeof value === "string" || Number.isFinite(value));
    }
  }
  const curve = (id: string) =>
    first.curves.find((c) => c.id === "curve:" + id)!.series[0].points;
  const food=first.simulations.find(s=>s.id==="sim:food-sources")!;
  assert.deepEqual(food.rows.map(r=>r["Knife wear"]),[0,0,0.25,0.5,1,1.5,2]);
  assert.ok(food.rows.every(r=>Number(r["Food/min"])>0));
  assert.equal(curve("leadership").find(([x]) => x === 8)?.[1], 3);
  assert.equal(curve("night").find(([x]) => x === 45)?.[1], 3);
  const rows = (id: string) =>
    first.simulations.find((s) => s.id === "sim:" + id)!.rows;
  assert.ok(
    rows("flint").every(
      (row) => row.Collected === 1 && row.Remaining === Number(row.Before) - 1,
    ),
  );
  assert.ok(
    rows("gathering").every(
      (row) => row.Completed === "Yes" && Number(row["Units dropped"]) > 0,
    ),
  );
  assert.equal(
    rows("night").find((row) => row.Preset === "last-stand")?.Destroyed,
    1,
  );
  assert.equal(
    rows("assembly").find((row) => row.Tool === "Flint axe")?.["Total (s)"],
    11,
  );
  assert.equal(
    rows("smelting").find((row) => row.Recipe === "bronze")?.Ingots,
    10,
  );
  assert.equal(
    rows("settlement").find((row) => row.Residents === 20)?.Threat,
    60,
  );
});
