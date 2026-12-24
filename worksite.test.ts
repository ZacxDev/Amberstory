import assert from "node:assert/strict";
import test from "node:test";
import type { Project } from "./construction.ts";
import { siteStatus, placeSite, placeDetails, box } from "./worksite.ts";

test("worksite rings distinguish unpaid, supplied and hammer progress for each stage", () => {
  const j: Project = {
    uid: 1,
    kind: "tent",
    x: 0,
    y: 0,
    paid: {},
    stage: 0,
    progress: 0,
    scaled: true,
  };
  assert.equal(siteStatus(j).ring, 0);
  j.paid.wood = 3;
  assert.equal(siteStatus(j).ring, 50);
  assert.match(
    siteStatus(j).label,
    /Deliver · Poles · 1\/2 · Hide tent · Wood 3\/6/i,
  );
  j.paid.wood = 6;
  assert.ok(siteStatus(j).ready);
  assert.equal(siteStatus(j).ring, 0);
  j.progress = 80;
  assert.equal(siteStatus(j).ring, 50);
  j.progress = 0;
  j.stage = 1;
  j.paid = { leather: 1 };
  const cover = siteStatus(j);
  assert.equal(cover.ready, false);
  assert.equal(cover.ring, 50);
  assert.deepEqual(
    cover.items.map((i) => i.key),
    ["leather"],
  );
  assert.match(cover.label, /Cover · 2\/2/);
});
test("two neighbouring building sites clear each other and the tracker without pinning offscreen work", () => {
  const view = { x: 390, y: 844 };
  const tracker = { left: 0, right: 180, top: 120, bottom: 362 };
  const one = placeSite({ x: 133, y: 430 }, 56, 44, [tracker], view)!;
  assert.ok(one.y - 22 >= tracker.bottom || one.x - 22 >= tracker.right);
  const two = placeSite(
    { x: 146, y: 430 },
    56,
    44,
    [tracker, box(one, 44)],
    view,
  )!;
  assert.ok(Math.abs(two.x - one.x) >= 44 || Math.abs(two.y - one.y) >= 44);
  assert.equal(placeSite({ x: -300, y: 180 }, 56, 44, [], view), undefined);
});
test("site hover card stays in the viewport away from the pointer and HUD", () => {
  const view = { x: 390, y: 844 };
  for (const x of [25, 195, 365])
    for (const y of [30, 420, 810]) {
      const at = { x, y };
      const pos = placeDetails(
        at,
        232,
        104,
        [box(at, 44), box({ x: 195, y: 105 }, 160, 40)],
        view,
      );
      const r = box(pos, 232, 104);
      assert.ok(r.left >= 8 && r.right <= 382 && r.top >= 8 && r.bottom <= 836);
      assert.ok(Math.abs(x - pos.x) > 116 || Math.abs(y - pos.y) > 52);
    }
});
