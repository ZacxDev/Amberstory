import assert from "node:assert/strict";
import test from "node:test";
import { toolSlots } from "../equipment.ts";
import { recovery } from "./recovery.ts";

test("ordinary setbacks reproduce from isolated worlds without ambient randomness", (t) => {
  const forbid = () => {
    throw Error("Non-deterministic recovery input");
  };
  t.mock.method(Math, "random", forbid);
  t.mock.method(Date, "now", forbid);
  const a = recovery();
  assert.deepEqual(recovery(), a);
  const expected = [
    ...toolSlots.flatMap((tool) => [
      "recovery-" + tool + "-5174",
      "recovery-" + tool + "-head-5174",
    ]),
    ...[1, 2, 5174].map((seed) => "recovery-flint-" + seed),
  ];
  assert.deepEqual(
    a.checks.map((c) => c.id),
    expected,
  );
  for (const check of a.checks)
    assert.equal(check.status, "pass", check.detail);
  assert.deepEqual(
    a.milestones.map((m) => m.id),
    expected,
  );
  for (const { ticks } of a.milestones)
    assert.ok(Number.isSafeInteger(ticks) && ticks > 0);
});
