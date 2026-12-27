import assert from "node:assert/strict";
import test from "node:test";
import { fieldStudy, enclosureStudy } from "./farm-study.ts";

test("identical starter plots diverge with harvest history, compost and fallow time", () => {
  const plots = fieldStudy();
  assert.equal(plots.length, 4);
  const [barley, treated, rotation, rested] = plots;
  for (const { start, rows } of plots) {
    assert.equal(start, barley.start);
    assert.equal(rows.length, 8);
    assert.equal(rows[0].Food, barley.rows[0].Food);
    for (const [i, r] of rows.entries()) {
      assert.equal(
        r["Starting fertility"],
        i ? rows[i - 1]["Ending fertility"] : start,
      );
      assert.ok(r["Ending fertility"] >= 0 && r["Ending fertility"] <= 100);
      if (r.Crop === "Rest" || r.Crop === "fallow") {
        assert.equal(r["Work (s)"] + r.Food + r.Fiber + r["Hoe wear"], 0);
        continue;
      }
      assert.ok(r["Work (s)"] > 0 && r["Hoe wear"] > 0);
      assert.ok(
        r.Crop === "flax" ? r.Fiber > 0 && !r.Food : r.Food > 0 && !r.Fiber,
      );
    }
  }
  assert.ok(barley.rows[6].Food < barley.rows[0].Food);
  assert.ok(treated.rows[0]["Compost used"] > 0);
  assert.equal(rotation.rows[2].Crop, "flax");
  assert.equal(rested.rows[2].Crop, "fallow");
  for (const better of [treated, rotation, rested])
    assert.ok(
      better.rows[7]["Ending fertility"] > barley.rows[7]["Ending fertility"],
    );
});

test("an open gate admits grazing, while a closed gate delays the raider and prevents grazing", () => {
  const rows = enclosureStudy();
  assert.equal(rows.length, 9);
  for (const r of rows) {
    const losses = r.Eaten + r.Stolen + r.Trampled;
    assert.equal(losses, r["Plant intact"] === "Yes" ? 0 : 1);
    assert.equal(r["Needs clearing"], losses ? "Yes" : "No");
    if (r.Visitor === "Rabbit") {
      assert.equal(r.Eaten, r.Barrier === "Closed gate" ? 0 : 1);
      assert.equal(r["Gate breached"], "No");
    } else {
      assert.equal(r.Visitor === "Raider · ripe" ? r.Stolen : r.Trampled, 1);
      assert.equal(
        r["Gate breached"],
        r.Barrier === "Closed gate" ? "Yes" : "No",
      );
      if (r.Barrier === "Closed gate") {
        const open = rows.find(
          (other) =>
            other.Barrier === "Open gate" && other.Visitor === r.Visitor,
        )!;
        assert.equal(open.Wood, r.Wood);
        assert.ok(+r["Time to loss (s)"] > +open["Time to loss (s)"]);
      }
    }
  }
});
