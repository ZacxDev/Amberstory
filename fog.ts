import { region, regions, type Region } from "./geography.ts";
import type { Player } from "./world.ts";

export function explored(p: Player, z: Region) {
  return z === "town" || region(p.zone) === z || p.discoveries.includes(z);
}
export const visibleRegions = (p: Player) =>
  regions.filter((z) => explored(p, z));

// The valleys on the painting meet at the river and the two east-west roads.
// Feather on the visited side of each divide. Zooming never exposes a hidden cell.
const tile: Region[][] = [
  ["Deepwood", "Ridge"],
  ["Outskirts", "Crossroads"],
  ["town", "Willowfen"],
];
const width = 768,
  height = 512;
let cached: HTMLCanvasElement | undefined;
let key = "";
export function paintFog(target: HTMLCanvasElement, visible: Region[]) {
  const next = visible.join("-");
  if (!cached || next !== key) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    const image = ctx.createImageData(width, height);
    let seed = 519;
    const lattice = Float32Array.from(
      { length: 65536 },
      () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296,
    );
    const smooth = (t: number) => t * t * (3 - 2 * t);
    function noise(x: number, y: number, n: number) {
      const i = Math.floor(x / n),
        j = Math.floor(y / n),
        u = smooth(x / n - i),
        v = smooth(y / n - j);
      const sample = (a: number, b: number) => lattice[(a + 256 * b) & 65535];
      return (
        (sample(i, j) * (1 - u) + sample(i + 1, j) * u) * (1 - v) +
        (sample(i, j + 1) * (1 - u) + sample(i + 1, j + 1) * u) * v
      );
    }
    const hidden = tile.flatMap((row, j) =>
      row.flatMap((id, i) =>
        visible.includes(id)
          ? []
          : [
              {
                left: i ? 352 : 0,
                right: i ? width : 352,
                top: [0, 163, 298][j],
                bottom: [163, 298, height][j],
              },
            ],
      ),
    );
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const mist =
          0.51 * noise(x, y, 91) +
          0.27 * noise(x, y, 42) +
          0.14 * noise(x, y, 19) +
          0.08 * noise(x, y, 7);
        let distance = width;
        for (const h of hidden) {
          const dx = Math.max(h.left - x, x - h.right, 0),
            dy = Math.max(h.top - y, y - h.bottom, 0);
          distance = Math.min(distance, Math.sqrt(dx * dx + dy * dy));
        }
        const at = 4 * (y * width + x),
          light = 94 + mist * 152 + 8 * noise(x, y, 2);
        image.data[at] = light;
        image.data[at + 1] = light + 10;
        image.data[at + 2] = light + 13;
        // Extend wisps into revealed ground, never cut holes over an unknown region.
        const fringe = mist * mist * 90 + noise(x, y, 26) * 14;
        image.data[at + 3] =
          255 *
          (1 -
            smooth(
              Math.max(
                0,
                Math.min(1, (distance - fringe * 0.55) / (18 + fringe * 0.5)),
              ),
            ));
      }
    ctx.putImageData(image, 0, 0);
    cached = canvas;
    key = next;
  }
  target.getContext("2d")!.drawImage(cached, 0, 0);
}
