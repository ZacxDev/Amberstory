import test from "node:test";
import assert from "node:assert/strict";
import { pathCenter, pathWidth, pathHeight, pathId } from "./paths.ts";
import { strokeSegment } from "./path-stroke.ts";
test("Path brush fills fast horizontal, vertical and diagonal strokes without gaps", () => {
  const a = pathId(-128, -48);
  for (const b of [
    a,
    pathId(128, -48),
    pathId(-128, 72),
    pathId(64, 96),
    pathId(-320, 48),
  ]) {
    const cells = strokeSegment(a, b);
    assert.deepEqual(cells, strokeSegment(b, a).reverse());
    assert.equal(cells[0], a);
    assert.equal(cells.at(-1), b);
    for (let i = 1; i < cells.length; i++) {
      const p = pathCenter(cells[i - 1]),
        q = pathCenter(cells[i]);
      assert.equal(
        Math.abs(p.x - q.x) / pathWidth + Math.abs(p.y - q.y) / pathHeight,
        1,
      );
    }
  }
  assert.deepEqual(strokeSegment(a, -1), []);
});
