import { Sprite, Texture } from "pixi.js";
import { region, type Region } from "./geography";
import {
  pathsFor,
  roadCurves,
  defaultPaths,
  pathCenter,
  pathId,
  pathWidth,
  pathHeight,
  type PathMap,
} from "./paths";
import type { World } from "./world";

const width = 2340,
  height = 1520;
const pitch = width / 2;
const earth: Record<Region, number[]> = {
  town: [0xb89a54, 0xd2ac69, 0xeac687, 0xf0d598],
  Outskirts: [0xb18741, 0xc79453, 0xe6b671, 0xeec988],
  Crossroads: [0x91824c, 0xb19463, 0xc4a875, 0xd3bb8a],
  Deepwood: [0x698246, 0x9d8a51, 0xbb975e, 0xc9ab77],
  Willowfen: [0x727d4f, 0x90845d, 0xb69061, 0xc69f72],
  Ridge: [0x847968, 0xa18b74, 0xb99e81, 0xd5bb95],
};

// Each cell contributes to a soft field over adjacent cells. Shared coverage
// rounds turns and blends forks without drawing circles on top of one another.
const footprint = (() => {
  const samples = [];
  for (let y = -pathHeight * 1.5; y <= pathHeight * 1.5; y += 2)
    for (let x = -pathWidth * 1.5; x <= pathWidth * 1.5; x += 2) {
      const weight = Math.round(
        140 * Math.exp(-1.75 * ((x / pathWidth) ** 2 + (y / pathHeight) ** 2)),
      );
      if (weight) samples.push({ x: x / 2, y: y / 2, weight });
    }
  return samples;
})();

// Paint the authored trails from the original splines. The field is the
// maximum of the radial falloff around every sampled centre, so a bend or
// fork cannot accumulate extra opacity. Leave gaps for the timber crossings.
let base: { zone: Region; layout: PathMap; coverage: Uint16Array } | undefined;
function authored(zone: Region, w?: World) {
  const layout = defaultPaths(zone, w);
  if (base?.zone === zone && base.layout === layout) return base.coverage;
  const coverage = new Uint16Array((pitch * height) / 2);
  for (const curve of roadCurves(zone, w))
    for (const p of curve) {
      if (layout[pathId(p.x, p.y)] === "boardwalk") continue;
      const x = (p.x + width / 2) / 2,
        y = (p.y + height / 2) / 2;
      const x0 = Math.max(0, Math.floor(x) - 26),
        x1 = Math.min(pitch, x + 27);
      for (
        let j = Math.max(0, Math.floor(y) - 26);
        j < Math.min(height / 2, y + 27);
        j++
      ) {
        const level = 253 - 0.35 * (j - y) ** 2;
        for (let k = x0; k < x1; k++) {
          const n = level - 0.35 * (k - x) ** 2;
          const i = j * pitch + k;
          if (n > coverage[i]) coverage[i] = n;
        }
      }
    }
  base = { zone, layout, coverage };
  return coverage;
}

function coverage(map: PathMap, zone: Region, w?: World) {
  const original = defaultPaths(zone, w),
    terrain = authored(zone, w);
  const changed = [
    ...new Set([...Object.keys(original), ...Object.keys(map)]),
  ].filter((key) => map[+key] !== original[+key]);
  if (!changed.length)
    return {
      soil: terrain,
      paving: new Uint16Array(terrain.length),
    };
  const soil = new Uint16Array((pitch * height) / 2);
  const paving = new Uint16Array(soil.length);
  for (const [key, type] of Object.entries(map)) {
    if (type === "boardwalk") continue;
    const { x, y } = pathCenter(+key);
    const cx = (x + width / 2) / 2,
      cy = (y + height / 2) / 2;
    for (const sample of footprint) {
      const xx = cx + sample.x,
        yy = cy + sample.y;
      if (xx < 0 || yy < 0 || xx >= pitch || yy >= height / 2) continue;
      const i = xx + yy * pitch;
      soil[i] += sample.weight;
      if (type === "cobble") paving[i] += sample.weight;
    }
  }
  // Feathering from all sides can fill a single cell erased inside a plaza.
  // Keep its centre visibly open without breaking diagonal connections.
  for (let y = -720; y <= 720; y += pathHeight) {
    for (let x = -1120; x <= 1120; x += pathWidth) {
      const i = (x + width / 2) / 2 + ((y + height / 2) / 2) * pitch;
      const tile = map[pathId(x, y)];
      if (tile === "cobble" || soil[i] < 70) continue;
      for (let dy = -6; dy <= 6; dy++)
        for (let dx = -8; dx <= 8; dx++) {
          const k = i + dy * pitch + dx;
          const falloff = Math.min(1, (dx / 8) ** 2 + (dy / 6) ** 2);
          if (!tile) soil[k] *= falloff;
          paving[k] *= falloff;
        }
    }
  }
  // A brush stroke takes precedence locally. Fade its edges into the
  // spline instead of snapping the entire trail back onto the grid.
  const edits = new Uint8Array(soil.length);
  for (const key of changed) {
    const point = pathCenter(+key);
    const x = (point.x + width / 2) / 2,
      y = (point.y + height / 2) / 2;
    for (let j = Math.max(0, y - 32); j < Math.min(height / 2, y + 33); j++)
      for (let k = Math.max(0, x - 32); k < Math.min(pitch, x + 33); k++) {
        const i = j * pitch + k;
        const weight = Math.min(
          255,
          (1024 - (j - y) ** 2 - (k - x) ** 2) * 0.38,
        );
        if (weight > edits[i]) edits[i] = weight;
      }
  }
  for (let i = 0; i < soil.length; i++)
    soil[i] = terrain[i] + ((soil[i] - terrain[i]) * edits[i]) / 255;
  return { soil, paving };
}

// Grain, stones and leaves are anchored in world space. Replacing one cell
// must never reseed the entire road.
function speck(x: number, y: number) {
  let h = Math.imul(1811 + x, 374761393) + Math.imul(y + 812, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function stone(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  seed: number,
  w: number,
) {
  const h = 4.7 + speck(x, y) * 1.1;
  const tint = [
    "#baab97",
    "#b09b88",
    "#c8b9a2",
    "#b9a690",
    "#ab9f90",
    "#c5ac92",
  ][Math.floor(seed * 6)];
  c.save();
  c.translate(x, y);
  c.rotate((seed - 0.5) * 0.25);
  const top = new Path2D();
  const chip = 1 + seed * 2;
  top.moveTo(-w + chip, -h);
  top.lineTo(w - 4, -h + seed * 0.9);
  top.quadraticCurveTo(w, -h, w, -h + chip);
  top.lineTo(w - 0.5, h - chip);
  top.quadraticCurveTo(w - 1, h, w - chip - 1, h);
  top.lineTo(-w + chip + 1, h - seed);
  top.quadraticCurveTo(-w, h, -w, h - 3);
  top.lineTo(-w + 0.5, -h + chip);
  top.closePath();
  c.fillStyle = "#786555";
  c.fill(top);
  c.translate(-0.3, -1.3);
  c.fillStyle = tint;
  c.fill(top);
  c.fillStyle = "#fff0c476";
  c.fillRect(-w + chip, -h + 0.5, w * (0.65 + seed * 0.72), 1.3);
  c.fillStyle = "#705f503b";
  if (seed < 0.6) c.fillRect(w * 0.2, h * 0.22, 2 + seed * 2, 1.3);
  else c.fillRect(-w * 0.3, -h * 0.36, 1.8, 1.5);
  c.restore();
}

function boardwalk(c: CanvasRenderingContext2D, map: PathMap, zone: Region) {
  const posts = Object.keys(map)
    .filter((key) => map[+key] === "boardwalk")
    .map((k) => pathCenter(+k));
  if (!posts.length) return;
  // The river crossing runs south. The marsh crossing follows the west trail.
  const angle = zone === "Willowfen" ? 0.33 : Math.PI / 2;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  const project = (x: number, y: number) => x * cos + y * sin;
  const start = Math.min(...posts.map((p) => project(p.x, p.y))) - 12;
  const end = Math.max(...posts.map((p) => project(p.x, p.y))) + 12;
  const center =
    posts.reduce((sum, p) => sum + project(p.y, -p.x), 0) / posts.length;
  const span = zone === "Willowfen" ? 43 : 54;
  c.save();
  c.rotate(angle);
  c.translate(start, center);
  const count = Math.round((end - start) / 14),
    w = (end - start) / count;
  c.fillStyle = "#573b28";
  c.fillRect(0, -span, w * count, 2 * span + 3);
  for (let i = 0; i < count; i++) {
    const x = w * i,
      overhang = speck(i, 1) * 3;
    c.fillStyle = ["#bd8950", "#c79358", "#d19e63", "#c59054"][
      Math.floor(speck(i, 0) * 4)
    ];
    c.fillRect(x, -span - overhang, w - 1, 2 * span + 2 * overhang);
    c.fillStyle = "#ffdb91";
    c.fillRect(x, -span - overhang, 1.6, 2 * span + 2 * overhang);
    c.fillStyle = "#78482e77";
    for (let n = 0; n < 4; n++)
      c.fillRect(
        x + 3 + speck(n, i) * 7,
        -span + speck(i, n + 2) * 1.6 * span,
        1,
        4 + speck(i, n) * 15,
      );
    for (const y of [-span + 6, span - 6]) {
      c.fillStyle = "#63442a";
      c.beginPath();
      c.arc(x + w / 2, y, 2, 0, Math.PI * 2);
      c.fill();
      c.fillStyle = "#f6cd8e";
      c.fillRect(x + w / 2 - 1, y - 1, 1.5, 1);
    }
  }
  c.restore();
}

export function paintPaths(
  canvas: HTMLCanvasElement,
  zone: Region,
  map: PathMap,
  w?: World,
) {
  const c = canvas.getContext("2d")!;
  c.clearRect(0, 0, width, height);
  const { soil, paving } = coverage(map, zone, w);
  const palette = earth[zone];
  const pixels = c.createImageData(pitch, height / 2);
  for (let i = 0; i < soil.length; i++) {
    if (soil[i] < 32) continue;
    const x = i % pitch,
      y = (i / pitch) | 0;
    const grain = speck(x, y);
    const clump = speck(x >> 2, y >> 1);
    const n = soil[i] + (clump - 0.5) * 29 + (grain - 0.5) * 31;
    if (n < 57) continue;
    const paved = paving[i] > 93;
    const color = paved
      ? 0x92806a
      : palette[n < 95 ? 0 : n < 132 ? 1 : n < 196 ? 2 : 3];
    const tint = (grain - 0.5) * 12 + (clump - 0.5) * 8;
    const j = i * 4;
    pixels.data[j] = (color >> 16) + tint;
    pixels.data[j + 1] = ((color >> 8) & 255) + tint;
    pixels.data[j + 2] = (color & 255) + tint;
    pixels.data[j + 3] = Math.min(255, (n - 57) * 3);
  }
  const layer = document.createElement("canvas");
  layer.width = pitch;
  layer.height = height / 2;
  layer.getContext("2d")!.putImageData(pixels, 0, 0);
  c.drawImage(layer, 0, 0, width, height);
  // Dappled patches of packed earth, loose gravel and regional ground cover.
  for (let i = 0; i < soil.length; i += 5) {
    if (soil[i] < 48 || paving[i] > 90) continue;
    const x = (i % pitch) * 2 + speck(i, 13) * 5,
      y = ((i / pitch) | 0) * 2;
    const n = speck(x, y);
    if (n > 0.22) continue;
    const edge = soil[i] < 153;
    const grit = zone === "Ridge" || edge;
    const leaf =
      edge && (zone === "Outskirts" || zone === "Deepwood") && n < 0.05;
    const w = leaf ? 4 : grit ? 1.2 + n * 12 : 2 + n * 28;
    const h = leaf ? 2.2 : 1 + speck(y, x) * 1.75;
    c.fillStyle = leaf
      ? zone === "Outskirts"
        ? n < 0.03
          ? "#bd642e"
          : "#eea73e"
        : "#748832"
      : grit
        ? "#81613e66"
        : n < 0.12
          ? "#ffedb336"
          : "#8e582721";
    c.beginPath();
    c.ellipse(x, y, w, h, leaf ? x * 0.15 : 0, 0, Math.PI * 2);
    c.fill();
    if (grit) {
      c.fillStyle = leaf ? "#fff2ba6b" : "#ffecaf99";
      c.fillRect(x - w * 0.7, y - h, w * 1.2, 1.1);
    }
  }
  for (let row = 0; row * 11 < height; row++) {
    const y = row * 11;
    // Vary the spacing along the *whole* row. A local edit cannot move
    // another stone and small branches keep the same coursing as a plaza.
    for (let left = -speck(row, 5) * 16; left < width;) {
      const span = 13 + Math.floor(11 * speck(left, y));
      const x = left + span / 2;
      left += span;
      if (x < 0 || x >= width) continue;
      const f = paving[(x >> 1) + (y >> 1) * pitch];
      if (f > 90)
        stone(c, x, y + speck(x, y) * 1.5, speck(x + 33, y), span / 2 - 0.5);
    }
  }
  c.save();
  c.translate(width / 2, height / 2);
  boardwalk(c, map, zone);
  c.globalCompositeOperation = "source-atop";
  for (const [x, y] of [
    [width / 2, 0],
    [-width / 2, 0],
    [0, height / 2],
    [0, -height / 2],
  ]) {
    const fade = c.createLinearGradient(x * 0.8, y * 0.8, x, y);
    fade.addColorStop(0, "#18352b00");
    fade.addColorStop(1, zone === "Deepwood" ? "#17313c9c" : "#27344556");
    c.fillStyle = fade;
    c.fillRect(-width / 2, -height / 2, width, height);
  }
  c.restore();
}

export function pathLayer() {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const sprite = new Sprite(Texture.from(canvas));
  sprite.anchor.set(0.5);
  let last: PathMap | undefined;
  let previous = "";
  return {
    sprite,
    update(w: World, zone: string, indoor: boolean) {
      sprite.visible = !indoor;
      if (indoor) return;
      const map = pathsFor(w, zone);
      if (last && previous === zone) {
        if (last === map) return;
        // Snapshots from the server can re-create an unchanged town map.
        const keys = Object.keys(map);
        if (
          keys.length === Object.keys(last).length &&
          keys.every((k) => last![+k] === map[+k])
        ) {
          last = map;
          return;
        }
      }
      previous = zone;
      last = map;
      paintPaths(canvas, region(zone), map, w);
      sprite.texture.source.update();
    },
  };
}
