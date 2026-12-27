import test from "node:test";
import assert from "node:assert/strict";
import {
  campaignCheckpoints,
  traceTraditional,
  verifyContinuation,
} from "./checkpoints.ts";
import { decodeRun } from "../playtest.ts";
import { objective } from "../journal.ts";
import { campaignCoverage } from "../campaign-checkpoints.ts";
import { questIds } from "../quest-rewards.ts";
import { questEdges } from "../quest-graph.ts";

test("Traditional saves bracket every earned reward and replay the next actions independently", () => {
  const trace = traceTraditional();
  const { checkpoints, files, finish, seed } = campaignCheckpoints(trace);
  assert.equal(seed, 5174);
  assert.equal(finish.objective, "First volley");
  assert.ok(finish.earned.rescue && finish.earned.equip_bow);
  const earned = Object.keys(finish.earned);
  assert.ok(earned.length >= 46);
  const expected = new Set(
    earned.flatMap((id) => ["before-" + id, "after-" + id]),
  );
  expected.add("preventive-binding");
  expected.add("worn-binding");
  assert.equal(checkpoints.length, expected.size);
  assert.deepEqual(new Set(checkpoints.map((c) => c.id)), expected);
  const runs = new Map(Array.from(files, ([k, raw]) => [k, decodeRun(raw)]));
  for (const c of checkpoints) {
    const run = runs.get(c.file)!;
    assert.ok(run.paused);
    const w = run.world,
      p = w.players[0];
    assert.equal(w.terrain.seed, seed);
    assert.equal(w.players.length, 3);
    assert.equal(w.t, c.tick);
    assert.equal(p.target, null, c.id);
    assert.equal(p.focus, "", c.id);
    assert.equal(p.harvest, -1, c.id);
    assert.ok(!p.craft && !p.dead && !p.offline, c.id);
    assert.equal(objective(p, w.t, w.drops, w).title, c.objective);
    if (c.phase === "after") assert.deepEqual(new Set(c.earned),new Set(Object.keys(p.questHistory)));
    if (c.quest) {
      assert.equal(run.scenario, "fresh");
      assert.equal(
        p.questHistory[c.quest],
        c.phase === "before" ? undefined : c.tick,
        c.id,
      );
    }
  }
  const { coverage, nearest, after: saves } = campaignCoverage(checkpoints, questEdges(), questIds);
  assert.equal(Object.keys(coverage).length, earned.length);
  // The route ends immediately before First volley. Its prerequisite must
  // lead to a real recorded world with a bow and no credit for the volley.
  assert.equal(nearest.volley, "equip_bow");
  for (const target of questIds) {
    const earlier = nearest[target];
    if (!earlier) continue;
    const p = runs.get(saves.get(earlier)!.file)!.world.players[0];
    assert.equal(p.questHistory[target], undefined);
    assert.ok(Object.hasOwn(p.questHistory, earlier));
  }
  const before = runs.get("preventive-binding.json")!.world.players[0];
  const worn = runs.get("worn-binding.json")!;
  assert.equal(worn.scenario, "worn-binding");
  const after = worn.world.players[0];
  assert.ok(after.cool <= worn.world.t && after.anim <= worn.world.t);
  assert.ok(before.plantCord > 0);
  assert.equal(before.plantCord, after.plantCord);
  const a = before.toolCondition.axe!.parts!,
    b = after.toolCondition.axe!.parts!;
  assert.ok(a.cord.hp > 0);
  assert.equal(b.cord.hp, 0);
  assert.equal(a.head.hp - b.head.hp, a.cord.hp);
  assert.equal(a.handle.hp - b.handle.hp, a.cord.hp);
  assert.deepEqual(before.questHistory, after.questHistory);
  // A replay with an omitted command must fail even if the original
  // checkpoint and its advertised target still decode.
  const { point } = trace.milestones[0];
  assert.throws(
    () =>
      verifyContinuation(
        trace.origin,
        point,
        trace.events.map((step) =>
          typeof step === "object" && "op" in step ? { op: "stop" } : step,
        ),
      ),
    /Resuming/,
  );
});
