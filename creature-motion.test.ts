import test from "node:test";
import assert from "node:assert/strict";
import { creaturePose, locomotion, strideArt } from "./creature-motion.ts";
import { animals, artFor, beasts, type Species } from "./field-data.ts";

test("Distance controls stride, including duplicate renders, pauses and zone changes", () => {
  const track = locomotion();
  const walk = (x: number, t: number) =>
    track.sample("m0", "wolf", { x, y: 0 }, t, 50, true);
  assert.equal(walk(100, 1).moving, false);
  const phase = walk(108.5,2).phase;
  assert.ok(Math.abs(phase - 8.5/(50*.28*1.16)) < .0001);
  assert.equal(walk(108.5,2).phase,phase);
  assert.equal(walk(108.5, 2).left, false);
  assert.equal(walk(108.5, 3).phase, 0);
  assert.equal(walk(104, 4).left, true);
  track.reset();
  assert.equal(walk(108, 5).phase, 0);
});

test("Flying birds alternate painted wings and grounded animals plant their feet", () => {
  const sprites = new Set(strideArt);
  for (const skin of ["bluebird", "eagle", "owl"]) {
    const views = new Set(
      Array.from(
        { length: 20 },
        (_, t) => creaturePose(skin, t, 0, 0, true, false).texture,
      ),
    );
    assert.equal(views.size, 2);
    for (const texture of views) assert.ok(sprites.has(texture));
  }
  for (const skin of [
    "hen",
    "bear",
    "cap",
    "nightcrawler",
    "golem",
    "wolf",
    "titan",
    "duskrat",
    "crawler",
  ]) {
    assert.equal(creaturePose(skin, 10, 1, 0.25, true, false).frame, 2);
    assert.equal(creaturePose(skin, 10, 1, 0.75, true, false).frame, 6);
    assert.equal(creaturePose(skin, 10, 1, 0, false, false).lift, 0);
  }
  assert.ok(creaturePose("slime", 0, 0, 0, true, false).scale < 1);
  assert.ok(creaturePose("slime", 0, 0, 0.5, true, false).lift > 0);
});

test("Each wild creature has a stationary reduced-motion pose, including attack windup", () => {
  const skins = [
    ...animals.map((a) => a.id),
    ...Object.keys(beasts).map((k) => artFor(k as Species)),
    "wolf",
    "slime",
    "cap",
    "npc3",
  ];
  for (const skin of skins) {
    const still = creaturePose(skin, 0, 0, 0, false, true);
    assert.deepEqual(
      creaturePose(skin, 13, 1, 0.42, true, true, {
        origin: { x: 0, y: 0 },
        x: 1,
        y: 0,
        target: 0,
        at: 20,
        move: "Slam",
      }),
      still,
    );
    const action = creaturePose(skin, 13, 1, 0.42, true, false, {
      origin: { x: 0, y: 0 },
      x: 1,
      y: 0,
      target: 0,
      at: 20,
      move: "Slam",
    });
    assert.ok(action.scale > 0 && action.scale < 1);
  }
});
