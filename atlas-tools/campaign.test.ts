import test from "node:test";
import assert from "node:assert/strict";
import { campaign } from "./campaign.ts";
import { questIds } from "../quest-rewards.ts";

test("a continuous fresh solo route earns milestones, visits all regions and exposes unmet goals", () => {
  const result = campaign();
  const status = (id: string) =>
    result.checks.find((c) => c.id === "campaign-" + id)?.status;
  assert.equal(status("route"), "pass", result.checks[0].detail);
  for (const id of [
    "equip_axe",
    "equip_hammer",
    "equip_spear",
    "hunt",
    "leather",
    "tent",
    "fern",
    "forage",
    "basketGift",
    "explore",
    "patrol",
    "bronzeGear", "rescue","equip_bow",
  ] as const)
    assert.ok(result.earned.includes(id), id);
  assert.equal(result.milestones.length, new Set(result.earned).size);
  assert.ok(
    result.milestones.every(
      (m, i, list) =>
        m.ticks >= (list[i - 1]?.ticks ?? 0) && m.ticks <= result.elapsed,
    ),
  );
  for (const id of ["travel", "metal", "raid"])
    assert.equal(status(id), "pass");
  assert.ok(result.earned.length < questIds.length);
  for (const id of [
    "quests",
    "buildings",
    "areas",
    "regional",
    "sets",
    "species",
    "victories",
    "materials",
  ])
    assert.equal(status(id), "unknown");
  assert.equal(status("diplomacy"), "pass");
  assert.equal(result.town?.daily.length, 7);
  assert.equal(status("town"), result.town?.sustained ? "pass" : "review");
});
