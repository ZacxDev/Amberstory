import test from "node:test";
import assert from "node:assert/strict";
import {
  campaignCoverage,
  type CampaignCheckpoint,
} from "./campaign-checkpoints.ts";
import type { QuestId } from "./quest-rewards.ts";

const entry = (
  quest: QuestId,
  phase: "before" | "after" = "after",
  file = phase + "-" + quest + ".json",
): CampaignCheckpoint => ({
  quest,
  phase,
  id: phase + "-" + quest,
  file,
  title: quest,
  objective: "",
  tick: 20,
});
const link = (from: QuestId, to: QuestId, alternative = false) => ({
  from,
  to,
  alternative,
});

test("campaign uses the closest saved prerequisite, never an unrelated save or a Before entry", () => {
  const plan = campaignCoverage(
    [
      entry("patrol"),
      entry("hunt"),
      entry("volley", "before"),
      entry("rescue"),
      entry("rescue", "before"),
    ],
    [
      link("patrol", "rescue"),
      link("rescue", "equip_bow"),
      link("equip_bow", "volley"),
      link("volley", "moss"),
    ],
    ["patrol", "rescue", "volley", "equip_bow", "moss", "defense"],
  );
  assert.deepEqual(plan.coverage, {
    patrol: "after",
    rescue: "both",
    volley: "before",
  });
  assert.deepEqual(plan.nearest, { equip_bow: "rescue", moss: "rescue" });
  assert.equal(plan.after.get(plan.nearest.moss!)?.id, "after-rescue");
});
test("ambiguous saves, alternative paths and cycles never select a random checkpoint", () => {
  const entries = [entry("basketGift"), entry("forage")];
  const edges = [
    link("basketGift", "explore"),
    link("forage", "explore"),
    link("forage", "rescue", true),
    link("moss", "rescue"),
    link("rescue", "moss"),
  ];
  assert.deepEqual(
    campaignCoverage(entries, edges, ["explore", "rescue", "moss"]).nearest,
    {},
  );
  entries[1].file = entries[0].file;
  assert.equal(
    campaignCoverage(entries, edges, ["explore"]).nearest.explore,
    "basketGift",
  );
});
test("at a join a verified earlier save must cover the nearest prerequisite of each branch", () => {
  const entries = [entry("bench"), entry("rescue")];
  const edges = [
    link("bench", "practice"),
    link("equip_bow", "practice"),
    link("rescue", "equip_bow"),
  ];
  const plan = () => campaignCoverage(entries, edges, ["practice"]).nearest;
  assert.deepEqual(plan(), {});
  entries[1].earned = ["bench", "rescue"];
  assert.equal(plan().practice, "rescue");
  entries[1].earned.push("practice");
  assert.deepEqual(plan(), {});
});
