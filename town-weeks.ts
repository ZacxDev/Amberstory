// A town left alone for a week takes hundreds of thousands of ticks. Each week
// is its own test file, so the runner can play them at the same time.
import { test } from "node:test";
import assert from "node:assert/strict";
import { preset } from "./playtest.ts";
import { prepareTown, startLater, unattended } from "./atlas-tools/town-study.ts";

export const preparedWeek = (start: number) =>
  test(`a prepared town left on day ${1 + start} lasts seven days`, () => {
    const w = preset("town").world;
    startLater(w, start);
    assert.deepEqual(prepareTown(w), {
      militia: 3, spears: 6, wall: 90, lights: 6, coverage: 44, tender: true, farmer: true,
    });
    const week = unattended(w);
    assert.equal(week.daily.length, 7);
    for (const d of week.daily) {
      assert.ok(d.able >= 1, `nobody standing after day ${d.day}`);
      assert.ok(d.food > 0, `no food after day ${d.day}`);
      assert.ok(d.buildings > week.standing / 2, `${d.buildings} buildings after day ${d.day}`);
    }
  });

export const unpreparedWeek = () =>
  test("the same town without preparation still falls", () => {
    const w = preset("town").world;
    const week = unattended(w);
    assert.equal(week.daily.at(-1)!.able, 0);
  });
