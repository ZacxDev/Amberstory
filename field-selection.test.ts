import test from "node:test";
import assert from "node:assert/strict";
import { pathId } from "./paths.ts";
import { fieldRectangle } from "./field-selection.ts";
test("field selection includes both ends, turns back along each row and never wraps at zero", () => {
  const a = pathId(-32, -24),
    b = pathId(32, 0);
  assert.deepEqual(fieldRectangle(a, a), [a]);
  assert.deepEqual(fieldRectangle(a, b), [a, a + 1, a + 2, b, b - 1, b - 2]);
  assert.deepEqual(fieldRectangle(b, a), [b, b - 1, b - 2, a, a + 1, a + 2]);
  assert.deepEqual(fieldRectangle(a, a + 128), [a, a + 128]);
  assert.equal(
    fieldRectangle(pathId(-640, -360), pathId(640, 360)).length,
    101,
  );
  assert.deepEqual(fieldRectangle(-1, b), []);
});
