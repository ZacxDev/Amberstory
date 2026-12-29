import test from "node:test";
import assert from "node:assert/strict";
import { shortage } from "./rival-study.ts";
test("the shortage replay shows both leaders on the trail and each cut down to the reserve", () => {
  const r = shortage();
  for (const id of [1, 2]) {
    const events = r.events.filter((e) => e[1] === id);
    assert.ok(
      events.some((e) => e[2] === "decision" && e[3].includes("Below reserve")),
    );
    // Visits to the town's own market are not trips to another region.
    assert.equal(
      events.filter((e) => e[2] === "crossing" && !e[3].includes("/")).length,
      4,
    );
    assert.ok(r.paths[id].some((p) => p[1] === "Deepwood"));
  }
  const cuts = r.events.filter(
    (e) => e[2] === "harvest" && e[3] === "Deepwood → tree",
  );
  const { floor } = r.frames[0].forest;
  assert.deepEqual(
    cuts.map((e) => r.frames.find((f) => f.tick === e[0])?.forest.standing),
    [floor + 2, floor + 1, floor],
  );
  assert.ok(r.frames.every((f) => f.forest.standing >= floor));
});
