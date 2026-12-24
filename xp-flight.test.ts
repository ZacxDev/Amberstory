import assert from "node:assert/strict";
import test from "node:test";
import { xpFlight } from "./xp-flight.ts";
import { playerProgress, skillProgress } from "./progression.ts";
import { townProgress } from "./town.ts";

for (const [name, measure] of [
  ["player", playerProgress],
  ["skill", skillProgress],
  ["town", (xp: number) => townProgress({ townXP: xp })],
] as const) {
  test(
    name +
      " XP begins with the first arrival, wraps at full and settles exactly with the last",
    () => {
      const { required } = measure(0);
      const from = required - 1,
        to = required + measure(required).required + 2;
      const { sample, travel, fill } = xpFlight(from, to, measure, true);
      assert.deepEqual(sample(travel - 1), { ...measure(from), total: from });
      let last = sample(0);
      const full = new Set<number>();
      for (let elapsed = travel; elapsed <= travel + fill; elapsed++) {
        const value = sample(elapsed);
        assert.ok(value.total >= last.total && value.total <= to);
        assert.ok(value.percent >= 0 && value.percent <= 100);
        if (value.percent === 100) full.add(value.level);
        if (value.level === last.level)
          assert.ok(value.percent >= last.percent);
        last = value;
      }
      assert.deepEqual([...full], [1, 2]);
      assert.deepEqual(last, { ...measure(to), total: to });
    },
  );
}
test("A single point moves continuously and rolls over at an exact threshold", () => {
  const { travel, fill, sample } = xpFlight(49, 50, skillProgress, false);
  const mid = sample(travel + fill / 2);
  assert.ok(mid.percent > 98 && mid.percent < 100);
  assert.equal(sample(travel + fill - 1).percent, 100);
  assert.equal(sample(travel + fill).level, 2);
  assert.equal(sample(travel + fill).percent, 0);
});

test("Ordinary gains start immediately with a short fill and no particles", () => {
  const { travel, fill, count, sample } = xpFlight(2, 4, playerProgress, false);
  assert.equal(travel, 0);
  assert.equal(count, 0);
  assert.ok(fill < 300);
  assert.equal(sample(fill / 2).total, 3);
});
