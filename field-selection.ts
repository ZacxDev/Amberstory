import { pathCenter, pathId, pathWidth, pathHeight } from "./paths.ts";

// Travel in alternating directions to avoid walking back across the row.
// Bound large drags before allocating any cells or sending a network order.
export function fieldRectangle(first: number, last: number) {
  if (first < 0 || last < 0) return [];
  const start = pathCenter(first),
    end = pathCenter(last);
  const dx = start.x > end.x ? -pathWidth : pathWidth,
    dy = start.y > end.y ? -pathHeight : pathHeight;
  const ids: number[] = [];
  let forward = true;
  for (let y = start.y; y !== end.y + dy; y += dy) {
    const step = forward ? dx : -dx;
    const stop = forward ? end.x : start.x;
    for (let x = forward ? start.x : end.x; x !== stop + step; x += step) {
      ids.push(pathId(x, y));
      if (ids.length > 100) return ids;
    }
    forward = !forward;
  }
  return ids;
}
