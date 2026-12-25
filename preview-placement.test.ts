import assert from "node:assert/strict";
import test from "node:test";
import { previewPosition } from "./preview-placement.ts";

test("pack and worn comparisons leave every slot exposed, including the middle of narrow viewports", () => {
  for (const [width, height] of [
    [1360, 820],
    [960, 820],
    [740, 820],
    [390, 740],
    [660, 350],
  ]) {
    for (const [w, h] of [
      [508, 180],
      [508, 550],
      [300, 275],
    ]) {
      for (const left of [10, width / 2 - 34, width - 78])
        for (const top of [10, height / 2 - 34, height - 78]) {
          const right = left + 68,
            bottom = top + 68;
          const { x, y, scale } = previewPosition(
            { top, left, right, bottom },
            w,
            h,
            width,
            height,
          );
          assert.ok(scale > 0 && scale <= 1);
          assert.ok(
            x >= 6 &&
              y >= 6 &&
              x + w * scale <= width - 6 &&
              y + h * scale <= height - 6,
          );
          assert.ok(
            x + w * scale <= left - 9 ||
              y + h * scale <= top - 9 ||
              x >= right + 9 ||
              y >= bottom + 9,
          );
        }
    }
  }
});
