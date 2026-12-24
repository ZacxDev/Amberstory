import test from "node:test";
import assert from "node:assert/strict";
import { crossing, travelFrame } from "./travel-timing.ts";

test("Trail changes under black, releases input before the title disappears", () => {
  const plan = crossing("Amberfall", "Outskirts", false);
  assert.equal(travelFrame(plan, 249).hold, true);
  assert.deepEqual(travelFrame(plan, 250), {
    hold: false,
    blocked: true,
    done: false,
  });
  assert.equal(travelFrame(plan, 599).blocked, true);
  assert.deepEqual(travelFrame(plan, 600), {
    hold: false,
    blocked: false,
    done: false,
  });
  assert.equal(travelFrame(plan, 2000).done, true);
});
test("Entry and exit use a short fade without a regional title", () => {
  for (const path of [
    ["Amberfall", "Amberfall/tent"],
    ["Amberfall/house", "Amberfall"],
  ]) {
    const plan = crossing(path[0], path[1], false);
    assert.equal(plan.title, 0);
    assert.equal(travelFrame(plan, 109).hold, true);
    assert.equal(travelFrame(plan, 110).hold, false);
    assert.equal(travelFrame(plan, 270).done, true);
  }
});
test("Reduced motion changes immediately and gives a static title only outdoors", () => {
  const plan = crossing("Deepwood", "Ridge", true);
  assert.deepEqual(travelFrame(plan, 0), {
    hold: false,
    blocked: false,
    done: false,
  });
  assert.equal(travelFrame(plan, 1300).done, true);
  assert.equal(
    travelFrame(crossing("Amberfall/tent", "Amberfall", true), 0).done,
    true,
  );
});
