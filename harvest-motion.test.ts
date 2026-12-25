import test from "node:test";
import assert from "node:assert/strict";
import { harvestMotion, swingPhase, type Strike } from "./harvest-motion.ts";

test("gathering speed and fatigue move the impact and final reaction with the blade", () => {
  for (const duration of [7, 8, 11, 12, 18, 23]) {
    const hits: number[] = [];
    let tick = 100;
    const fx = harvestMotion(() => hits.push(tick));
    const strike: Strike = {
      type: "harvest",
      node: 5,
      source: "tree",
      final: true,
      x: 1,
      y: 1,
      zone: "home",
      swing: { player: 0, start: 100, end: 100 + duration, direction: -1 },
    };
    fx.reset("home", tick);
    fx.add(strike, tick);
    while (swingPhase(100, 100 + duration, tick) < 4) {
      fx.frame(tick++);
      assert.equal(fx.waiting(5), true);
      assert.equal(fx.reaction(5, tick), undefined);
    }
    fx.frame(tick);
    fx.frame(tick);
    assert.equal(fx.phase(0, 100 + duration, tick), 4);
    assert.deepEqual(hits, [tick]);
    assert.equal(fx.waiting(5), false);
    assert.deepEqual(fx.reaction(5, tick), { progress: 0, direction: -1 });
    fx.frame(tick + 16);
    assert.equal(fx.reaction(5, tick + 16), undefined);
    fx.add(strike, tick);
    fx.reset("away", tick);
    fx.frame(tick + 40);
    assert.deepEqual(hits, [tick]);
  }
});
