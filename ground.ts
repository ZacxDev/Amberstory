import { roadCurves } from "./paths";
import { perimeter } from "./perimeter";
import { type Region } from "./geography";
import { riverStart, riverBends, bankWidth } from "./terrain";
export function riverPath() {
  const river = new Path2D();
  river.moveTo(-1310, 80);
  river.lineTo(...riverStart);
  for (const [a, b, c1, d, x, y] of riverBends)
    river.bezierCurveTo(a, b, c1, d, x, y);
  return river;
}

export async function ground(zone: Region) {
  const canvas = document.createElement("canvas");
  canvas.width = 2340;
  canvas.height = 1520;
  const c = canvas.getContext("2d", { willReadFrequently: true })!;
  c.translate(1170, 760);
  let seed = 72;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const ellipse = (x: number, y: number, w: number, h: number, col: string) => {
    c.fillStyle = col;
    c.beginPath();
    c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    c.fill();
  };
  const forest = zone === "Deepwood";
  const grass =
    zone === "Ridge"
      ? ["#aea59c", "#c8b79e", "#a7a694", "#9fa799"]
      : zone === "Willowfen"
        ? ["#76b48b", "#93bc75", "#72aa75", "#acd075"]
        : zone === "Crossroads"
          ? ["#c9b77e", "#cfc992", "#d9bc81", "#a9bb65"]
          : zone === "Outskirts"
            ? ["#d4b858", "#e2c870", "#afbd56", "#c7ba48"]
            : forest
              ? ["#6b9e57", "#759f52", "#51865c", "#598c50"]
              : ["#9cc451", "#b3d365", "#96bf4f", "#a5cc53", "#a5c449"];
  c.fillStyle = grass[0];
  c.fillRect(-1170, -760, 2340, 1520);
  for (let i = 0; i < 24000; i++) {
    const x = rand() * 2340 - 1170,
      y = rand() * 1520 - 760;
    c.globalAlpha = 0.23;
    ellipse(x, y, rand() * 68, rand() * 31, grass[i % grass.length]);
  }
  // Paths are composited at runtime. Reserve clearance in the perimeter
  // foliage without leaving any dirt behind when the player removes a road.
  const path = new Path2D();
  for (const curve of roadCurves(zone)) {
    path.moveTo(curve[0].x, curve[0].y);
    for (const point of curve.slice(1)) path.lineTo(point.x, point.y);
  }
  c.lineCap = "round";
  for (let i = 0; i < 89000; i++) {
    const x = rand() * 2340 - 1170,
      y = rand() * 1520 - 760;
    c.globalAlpha = 0.15 + rand() * 0.52;
    ellipse(x, y, rand() * 5, rand() * 2.6, i % 3 ? "#e4ea83" : "#638f36");
    if (i % 9 === 0) {
      c.lineWidth = 1.4;
      c.strokeStyle = "#568531";
      c.beginPath();
      c.moveTo(x - 4, y - 4);
      c.lineTo(x, y);
      c.lineTo(x + 2, y - 6);
      c.stroke();
    }
  }
  c.globalAlpha = 1;
  for (let i = 0; i < 800; i++) {
    const x = rand() * 1900 - 950,
      y = rand() * 1200 - 600;

    for (let j = 0; j < 6; j++) {
      const a = x + rand() * 33,
        b = y + rand() * 20;
      ellipse(a, b, 3, 2, "#669336");
      ellipse(
        a,
        b - 3,
        2.6,
        2.2,
        ["#fff8d3", "#ffd340", "#fffef3", "#fa8661"][i % 4],
      );
    }
  }
  const river = riverPath();
  for (const [width, col] of [
    [bankWidth, "#648732"],
    [151, "#887034"],
    [133, "#dbbd76"],
    [124, "#a3e8cf"],
    [110, "#5cbdb9"],
    [80, "#43abc0"],
  ] as const) {
    c.strokeStyle = col;
    c.lineWidth = width;
    c.stroke(river);
  }
  for (let i = 0; i < 900; i++) {
    const x = rand() * 2130 - 1170,
      y = rand() * 740;
    if (c.isPointInStroke(river, x + 1170, y + 760))
      ellipse(x, y, rand() * 19, 1, "#aff6eb99");
  }
  if (zone === "Willowfen") {
    // A timber causeway across shallow water. Keep the deep river bank intact.
    for (let j = 0; j < 12; j++) {
      const x = -470 + rand() * 1000,
        y = rand() * 475 - 240;
      for (let i = 0; i < 60; i++) {
        const a = x + rand() * 112 - 56,
          b = y + rand() * 38 - 19;

        ellipse(
          a,
          b,
          rand() * 37 + 7,
          rand() * 7 + 2,
          ["#84cec1aa", "#477c6380", "#b2d88477"][i % 3],
        );
      }
    }
    c.save();
    c.translate(-240, -28);
    c.rotate(0.34);
    ellipse(0, 0, 141, 65, "#65b5ad");
    c.restore();
  }
  if (zone === "Ridge")
    for (let i = 0; i < 4600; i++) {
      const x = rand() * 2340 - 1170,
        y = -rand() * 650;

      ellipse(x, y, rand() * 13, rand() * 5, i % 2 ? "#60597444" : "#ffebd766");
    }
  await perimeter(c, zone, path, river, rand);
  return canvas;
}
