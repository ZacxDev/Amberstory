import assert from "node:assert/strict";
import test from "node:test";
import { activities, book, fieldBook, questSeen } from "./field-book.ts";
import { journalMapActions, journalMapState } from "./journal-map.ts";
import { objective } from "./journal.ts";
import { preset, encodeRun } from "./playtest.ts";
import { questIds } from "./quest-rewards.ts";

test("the journal projects only seen nodes and never awards credit for inspection", () => {
  for (const scenario of [
    "fresh",
    "artisans",
    "town",
    "bronzework",
    "recruitment",
  ] as const) {
    const run = preset(scenario),
      w = run.world,
      p = w.players[0],
      before = encodeRun(run);
    const items = activities(p, w.t, objective(p, w.t, w.drops, w), w);
    const state = journalMapState(p, items, "");
    for (const id of questIds) {
      const seen = questSeen(p, items, id);
      assert.equal(state.visible.includes(id), seen);
      const actions = journalMapActions(p, items, "", id);
      if (!seen) assert.equal(actions, "");
      else if (Object.hasOwn(p.questHistory, id)) {
        assert.equal(state.active.includes(id), false);
        assert.match(actions, new RegExp("record:" + id));
      } else {
        assert.ok(state.active.includes(id));
        assert.match(actions, /data-op="track:/);
        assert.match(actions, /data-op="locate:/);
      }
    }
    assert.equal(encodeRun(run), before);
  }
});

test("a pinned branch keeps its controls and a change in requirements refreshes the journal", () => {
  const w = preset("artisans").world,
    p = w.players[0];
  const items = activities(p, w.t, objective(p, w.t, w.drops, w), w);
  const before = journalMapState(p, items, "watch-rescue");
  assert.equal(before.tracked, "rescue");
  assert.ok(before.active.includes("firstShop"));
  assert.ok(before.active.includes("firstPlanks"));
  assert.match(
    journalMapActions(p, items, "watch-rescue", "rescue"),
    /Unpin quest/,
  );
  assert.match(
    journalMapActions(p, items, "watch-rescue", "firstPlanks"),
    /track:woodworking/,
  );
  assert.equal(
    journalMapState(p, items, "watch-rescue").revision,
    before.revision,
  );
  p.buildings = p.buildings.filter((b) => b.kind !== "bench");
  assert.notEqual(
    journalMapState(p, items, "watch-rescue").revision,
    before.revision,
  );
});

test("Quest lines opens a map with a list alternative, keeping inferred completions separate", () => {
  const w = preset("fresh").world,
    p = w.players[0];
  p.questHistory.tree = -1;
  const items = activities(p, w.t, objective(p, w.t, w.drops, w), w);
  const initial = { ...book };
  try {
    book.page = 1;
    assert.match(fieldBook(p, items, "", ""), /class="journal-quest-map"/);
    book.graph = false;
    const list = fieldBook(p, items, "", "");
    assert.match(list, /data-op="record:tree"/);
    assert.match(list, /undiscovered/);
    book.page = 2;
    book.id = "tree";
    const record = fieldBook(p, items, "", "");
    assert.match(record, /Historical record/);
    assert.match(record, /data-op="journalGraph:tree"/);
    assert.equal(p.questHistory.tree, -1);
  } finally {
    Object.assign(book, initial);
  }
});
