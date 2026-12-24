import { pathCenter, pathHeight, pathId, pathWidth } from "./paths.ts";

// Walk the grid crossings between sample centers. At a corner cross one
// edge first so even a fast diagonal drag leaves a connected, walkable path.
export function strokeSegment(start: number, end: number) {
  if (start < 0 || end < 0) return [];
  const a = pathCenter(start),
    b = pathCenter(end);
  const nx = Math.round(Math.abs(b.x - a.x) / pathWidth),
    ny = Math.round(Math.abs(b.y - a.y) / pathHeight);
  const sx = Math.sign(b.x - a.x) * pathWidth,
    sy = Math.sign(b.y - a.y) * pathHeight;
  const ids = [start];
  let x = 0,
    y = 0;
  while (x < nx || y < ny) {
    const dx = (2 * x + 1) * ny,
      dy = (2 * y + 1) * nx;
    if (dx < dy || (dx === dy && sx > 0)) x++;
    else y++;
    ids.push(pathId(a.x + x * sx, a.y + y * sy));
  }
  return ids;
}
