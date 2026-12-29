import { maximumTreeWear } from "../tree-work.ts";
import assert from "node:assert/strict";
import { pioneer } from "./pioneer.ts";
import { route, traditional } from "./campaign.ts";
import { record, replay, type Step } from "./route-input.ts";
import { preset, encodeRun, decodeRun, type Run } from "../playtest.ts";
import {
  command,
  tick,
  addSoloNeighbor,
  dist,
  covered,
  resources,
  type World,
} from "../world.ts";
import { continueHarvest } from "../tool-fixture.ts";
import { objective } from "../journal.ts";
import { prize, questIds, type QuestId } from "../quest-rewards.ts";
import { serviceTicks } from "../tools.ts";

export type Checkpoint = {
  id: string;
  title: string;
  quest?: QuestId;
  earned?: QuestId[];
  phase: "before" | "after" | "preventive" | "exhausted";
  tick: number;
  objective: string;
  file: string;
};
function progress(w: World) {
  const p = w.players[0];
  return {
    tick: w.t,
    objective: objective(p, w.t, w.drops, w).title,
    earned: { ...p.questHistory },
    xp: p.xp,
    skills: { ...p.skills },
    gold: p.gold,
    zone: p.zone,
    bag: JSON.stringify(p.bag),
    equipped: JSON.stringify(p.equipped),
    tools: JSON.stringify(p.toolCondition),
    defenses: p.defenses,
    residents: p.residents.map((r) => r.id),
    buildings: p.buildings.map((b) => [b.uid, b.kind, b.level]),
  };
}
function snapshot(run: Run, offset: number) {
  return {
    state: progress(run.world),
    raw: encodeRun({ ...run, paused: true }),
    offset,
  };
}
type Point = ReturnType<typeof snapshot>;
export function traceTraditional() {
  const run = preset("fresh");
  const w = run.world,
    p = w.players[0];
  addSoloNeighbor(w, true);
  assert.deepEqual(p.questHistory, {});
  const events: Step[] = [];
  const origin = snapshot(run, 0);
  const milestones: { awards: QuestId[]; point: Point }[] = [];
  const seen = new Set<QuestId>();
  let preventive: Point | undefined;
  record(
    w,
    (action, after) => {
      if (!after) {
        if (
          !preventive &&
          typeof action === "object" &&
          "op" in action &&
          action.op === "serviceTool" &&
          action.key === "axe:plantCord"
        )
          preventive = snapshot(run, events.length);
        return;
      }
      events.push(action);
      if (Object.keys(p.questHistory).length === seen.size) return;
      const awards = questIds.filter(
        (k) => !seen.has(k) && Object.hasOwn(p.questHistory, k),
      );
      for (const k of awards) {
        assert.equal(p.questHistory[k], w.t, "Unexpected inferred reward " + k);
        seen.add(k);
      }
      assert.equal(seen.size, Object.keys(p.questHistory).length);
      milestones.push({ awards, point: snapshot(run, events.length) });
    },
    () => route(w, new Set(), traditional),
  );
  assert.ok(
    seen.has("bronzeGear") && seen.has("rescue") && seen.has("equip_bow") && p.defenses >= 2,
    "Incomplete Traditional route",
  );
  if (!preventive) throw Error("No preventive axe binding change was observed");
  return {
    events,
    origin,
    milestones,
    preventive,
    finish: snapshot(run, events.length),
  };
}

function load(point: Point) {
  const run = decodeRun(point.raw);
  assert.equal(run.paused, true);
  assert.deepEqual(
    progress(run.world),
    point.state,
    "Changed on reload at tick " + point.state.tick,
  );
  return run;
}

// Check every edge of the route from a clean decode. The last quest still
// has a real continuation through the final raid, not just a load smoke test.
export function verifyContinuation(from: Point, to: Point, steps: Step[]) {
  const run = load(from),
    w = run.world;
  for (let n = from.offset; n < to.offset; n++) replay(w, steps[n]);
  assert.deepEqual(
    progress(w),
    to.state,
    "Resuming " + from.state.tick + " → " + to.state.tick,
  );
}

export function exhaustBinding(point: Point) {
  const run = load(point);
  run.scenario = "worn-binding";
  const w = run.world,
    p = w.players[0],
    axe = p.toolCondition.axe!;
  const remaining = axe.parts!.cord.hp;
  assert.ok(
    remaining > 0 && remaining < maximumTreeWear,
    "Expected preventive replacement before the next full tree",
  );
  assert.ok(
    p.plantCord > 0,
    "The route must already have made its replacement",
  );
  // A preventive replacement may now start with enough life for an
  // ordinary tree. Stop one stroke before felling, then continue on another
  // trunk so the tutorial never completes a quest or creates extra drops.
  const trees = w.nodes.filter(n =>
    n.kind === "tree" && n.zone === p.zone && !n.ready && !n.hits && !covered(w,n)
  ).sort((a,b)=>dist(p,a)-dist(p,b));
  for (const tree of trees) {
    if (!axe.hp) break;
    command(w,p,{op:"go",key:"tree",x:tree.x,y:tree.y});
    for (let i=0; i<650 && axe.hp && tree.hits < resources.tree.hits-1; i++) {
      continueHarvest(w,p);
      tick(w);
    }
    command(w,p,{op:"stop"});
    assert.ok(!tree.ready, "The tutorial must stop before felling the tree");
  }
  assert.equal(axe.parts!.cord.hp, 0, p.notice);
  // Finish the final swing before the player takes over. Do not spend any
  // of the first repair hold waiting for the strike cooldown.
  const ready = Math.max(p.cool, p.anim);
  while (w.t < ready) tick(w);
  const exhausted = snapshot(run, 0);
  const restored = load(exhausted).world,
    q = restored.players[0];
  const before = q.plantCord + q.storage.plantCord;
  command(restored, q, { op: "serviceTool", key: "axe:plantCord" });
  for (let i = 1; i < serviceTicks; i++) tick(restored);
  assert.equal(q.toolCondition.axe!.hp, 0);
  assert.equal(q.toolCondition.axe!.service?.elapsed, serviceTicks - 1);
  tick(restored);
  const after = q.toolCondition.axe!;
  assert.ok(after.hp > 0, q.notice);
  assert.equal(after.parts!.cord.hp, after.parts!.cord.max);
  assert.equal(q.plantCord + q.storage.plantCord, before - 1);
  assert.deepEqual(after.parts!.head, axe.parts!.head);
  assert.deepEqual(after.parts!.handle, axe.parts!.handle);
  const goal = objective(q, restored.t, restored.drops, restored);
  assert.equal(goal.reward, "firstShop");
  assert.equal(goal.action, "build");
  pioneer(restored, new Set()).build("haft");
  assert.ok(q.questHistory.firstShop);
  assert.equal(
    objective(q, restored.t, restored.drops, restored).reward,
    "firstGear",
  );
  return exhausted;
}

export function campaignCheckpoints(trace = traceTraditional()) {
  const { origin, events, milestones, finish, preventive } = trace;
  const files = new Map<string, string>();
  const checkpoints: Checkpoint[] = [];
  function entry(
    id: string,
    title: string,
    phase: Checkpoint["phase"],
    point: Point,
    file: string,
    quest?: QuestId,
  ) {
    checkpoints.push({
      id,
      title,
      phase,
      quest,
      ...(phase === "after" && { earned: questIds.filter(id=>Object.hasOwn(point.state.earned,id)) }),
      tick: point.state.tick,
      objective: point.state.objective,
      file,
    });
    files.set(file, point.raw);
  }
  let before = origin,
    file = "start.json";
  for (const { awards, point } of milestones) {
    verifyContinuation(before, point, events);
    const next = "after-" + awards[0] + ".json";
    for (const id of awards) {
      const title = prize(id).title;
      assert.ok(!Object.hasOwn(before.state.earned, id));
      assert.equal(point.state.earned[id], point.state.tick);
      entry("before-" + id, title, "before", before, file, id);
      entry("after-" + id, title, "after", point, next, id);
    }
    before = point;
    file = next;
  }
  verifyContinuation(before, finish, events);
  const next = milestones.find(
    ({ point }) => point.offset > preventive.offset,
  )?.point;
  assert.ok(next, "Expected more campaign progress after repair");
  verifyContinuation(preventive, next, events);
  entry(
    "preventive-binding",
    "Replace a weakening axe binding",
    "preventive",
    preventive,
    "preventive-binding.json",
  );
  const exhausted = exhaustBinding(preventive);
  entry(
    "worn-binding",
    "Replace a worn axe binding",
    "exhausted",
    exhausted,
    "worn-binding.json",
  );
  return {
    seed: JSON.parse(origin.raw).world.terrain.seed as number,
    checkpoints,
    files,
    finish: finish.state,
  };
}
