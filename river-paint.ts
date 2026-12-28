import { Texture, Sprite } from "pixi.js";
import { riverCourse, terrainAt, type TerrainState } from "./terrain";
import { region } from "./geography";
import { riverPath } from "./ground";

// Overpaint only the river and the landward bank. The authored forest edge on
// the far bank belongs to the original landscape. Roads are drawn on top.
const width = 2340,
  height = 1520;
const earth = {
  gravel: ["#b8a17b", "#947a5a", "#dfc99c"],
  sand: ["#e0bf7f", "#c69960", "#fce2a1"],
  mud: ["#98714c", "#6b502f", "#bd9259"],
  bank: ["#929244", "#747636", "#c2b75a"],
} as const;
type Paint = CanvasRenderingContext2D;
type Random = () => number;

// Diffuse relief follows the shared elevation field. Bilinear enlargement
// keeps the underlying sample grid invisible even at maximum zoom.
function relief(c: Paint, zone: string, terrain: TerrainState) {
  const shade = document.createElement("canvas");
  const cols = (shade.width = Math.ceil(width / 32));
  const rows = (shade.height = Math.ceil(height / 24));
  const brush = shade.getContext("2d")!;
  const data = brush.createImageData(cols, rows);
  const elevations = new Float32Array(cols);
  for (let j = 0; j < rows; j++) {
    let last = 0;
    for (let i = 0; i < cols; i++) {
      const t = terrainAt(
        zone,
        i * 32 + 16 - width / 2,
        j * 24 + 12 - height / 2,
        terrain,
      );
      const dh =
        (i ? t.elevation - last : 0) + (j ? t.elevation - elevations[i] : 0);
      last = elevations[i] = t.elevation;
      const k = (j * cols + i) * 4;
      const light = dh > 0;
      data.data[k] = light ? 255 : 34;
      data.data[k + 1] = light ? 229 : 63;
      data.data[k + 2] = light ? 138 : 60;
      data.data[k + 3] = Math.min(32, Math.abs(dh) * 6);
    }
  }
  brush.putImageData(data, 0, 0);
  c.drawImage(shade, -width / 2, -height / 2, width, height);
}

// Stroke the same cubic channel as the underlying map. Overlapping translucent
// glazes soften the transition from pale, shallow shoals to the blue current.
function channel(c: Paint) {
  const path = riverPath();
  c.lineCap = "round";
  for (const [w, colour] of [
    [129, "#f6d894"],
    [125, "#fff2bc"],
    [123, "#a4dfb6"],
    [118, "#77cdb6"],
    [111, "#59bfae"],
    [103, "#41b3ac"],
    [94, "#36abaf"],
    [83, "#329fae"],
    [71, "#2d96a9"],
    [59, "#288ca5"],
    [44, "#2a85a13f"],
  ] as const) {
    c.lineWidth = w;
    c.strokeStyle = colour;
    c.stroke(path);
  }
}

function dab(
  c: Paint,
  x: number,
  y: number,
  r: number,
  h: number,
  ink: string,
) {
  c.fillStyle = ink;
  c.beginPath();
  c.ellipse(x, y, r, h, 0, 0, 2 * Math.PI);
  c.fill();
}

// Feather brush strokes across surface boundaries. Keep the center solid
// enough to mask the flowers in the underlying grass painting.
function brush(base: string) {
  const spot = document.createElement("canvas");
  spot.width = spot.height = 48;
  const ctx = spot.getContext("2d")!;
  const wash = ctx.createRadialGradient(24, 24, 3, 24, 24, 24);
  wash.addColorStop(0, base);
  wash.addColorStop(0.48, base + "cb");
  wash.addColorStop(1, base + "00");
  ctx.fillStyle = wash;
  ctx.fillRect(0, 0, 48, 48);
  return spot;
}

function bars(
  c: Paint,
  zone: string,
  terrain: TerrainState,
  stones: CanvasImageSource,
  rand: Random,
) {
  const course = riverCourse;
  // Scatter in a local tangent frame rather than axis-aligned terrain cells.
  // The upper and lower banks remain continuous through the west bend.
  const points: { x: number; y: number; soil: keyof typeof earth }[] = [];
  const brushes = new Map(
    Object.values(earth).map(([base]) => [base, brush(base)]),
  );
  for (let i = 1; i < course.length; i++) {
    const a = course[i - 1],
      b = course[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const dx = (b.x - a.x) / len,
      dy = (b.y - a.y) / len;
    for (let j = 0; j < len; j += 1.5) {
      const d = 62 + rand() * 86;
      const x = a.x + dx * j + dy * d,
        y = a.y + dy * j - dx * d;
      const soil = terrainAt(zone, x, y, terrain).surface;
      if (soil === "grass" || soil === "river" || soil === "shallows") continue;
      points.push({ x, y, soil });
    }
  }
  for (const { x, y, soil } of points) {
    const [base] = earth[soil];
    c.globalAlpha = soil === "bank" ? 0.4 : 0.9;
    const w = 22 + rand() * 13,
      h = 15 + rand() * 7;
    c.drawImage(brushes.get(base)!, x - w, y - h, 2 * w, 2 * h);
  }
  c.globalAlpha = 1;
  for (const { x, y, soil } of points) {
    const [, dark, light] = earth[soil];
    for (let k = 0; k < 7; k++) {
      const u = x + rand() * 20 - 10,
        v = y + rand() * 10 - 5;
      const size = rand() ** 2 * (soil === "gravel" ? 4 : 2.6) + 0.7;
      dab(c, u, v, size, size * 0.58, dark + "86");
      dab(
        c,
        u - size * 0.17,
        v - size * 0.42,
        size * 0.77,
        size * 0.41,
        light + "b5",
      );
    }
    if (soil === "gravel" && rand() < 0.37) {
      const w = 5 + rand() ** 2 * 13;
      c.globalAlpha = 0.65 + rand() * 0.28;
      c.drawImage(stones, x - w / 2, y - w * 0.4, w, w * 0.64);
      c.globalAlpha = 1;
    }
    if (
      (soil === "bank" && rand() < 0.65) ||
      (soil === "mud" && rand() < 0.4)
    ) {
      for (let j = 0; j < 3; j++) {
        const u = x + j * 3,
          v = y + rand() * 4;
        c.strokeStyle = j % 2 ? "#beba5e" : "#66752d";
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(u, v);
        c.lineTo(u + (j - 1) * 3, v - 2 - rand() * 6);
        c.stroke();
      }
    }
  }
  channel(c);
  for (let i = 1; i < course.length; i++) {
    const a = course[i - 1],
      b = course[i];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const dx = (b.x - a.x) / len,
      dy = (b.y - a.y) / len;
    for (let j = 0; j < len; j += 1.6) {
      const x = a.x + dx * j,
        y = a.y + dy * j;
      const side = rand() < 0.5 ? 1 : -1;
      const bank = side * (61 + rand() * 3);
      dab(
        c,
        x + dy * bank,
        y - dx * bank,
        1 + rand() * 5,
        0.7 + rand() * 1.7,
        "#fcf4c9a6",
      );
      if (rand() < 0.28) {
        const d = side * (48 + rand() * 10);
        const w = 4 + rand() * 9;
        c.globalAlpha = 0.31;
        c.drawImage(
          stones,
          x + dy * d - w / 2,
          y - dx * d - w * 0.3,
          w,
          w * 0.58,
        );
        c.globalAlpha = 1;
      }
      const offset = rand() * 114 - 57;
      const u = x + dy * offset,
        v = y - dx * offset;
      // Broken, tapered glints follow the current. Keep the little white
      // crests concentrated near the shallower edges of the channel.
      const l = 3 + rand() ** 2 * 27;
      const crest = Math.abs(offset) > 38 && rand() < 0.35;
      c.strokeStyle = crest
        ? "#e8ffefb8"
        : rand() < 0.48
          ? "#92efd746"
          : "#1459892e";
      c.lineWidth = crest ? 1.5 : 0.7 + rand() * 2;
      c.beginPath();
      c.moveTo(u, v);
      c.quadraticCurveTo(
        u + dx * l * 0.5,
        v + dy * l * 0.5 - 1.8,
        u + dx * l,
        v + dy * l,
      );
      c.stroke();
      if (crest) dab(c, u - 4, v, 1.5, 0.9, "#fffdea");
    }
  }
}

export function paintBanks(
  canvas: HTMLCanvasElement,
  zone: string,
  terrain: TerrainState,
  stones: CanvasImageSource,
) {
  let seed = terrain.seed;
  for (const ch of region(zone)) seed = Math.imul(seed, 31) + ch.charCodeAt(0);
  const rand = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const c = canvas.getContext("2d")!;
  c.clearRect(0, 0, width, height);
  c.save();
  c.translate(width / 2, height / 2);
  relief(c, zone, terrain);
  bars(c, zone, terrain, stones, rand);
  c.restore();
}

export function riverLayer() {
  const sprite = new Sprite();
  sprite.anchor.set(0.5);
  // Keep only the two most recent banks. Crossing a gate and returning
  // immediately should not repaint or retain an entire world's textures.
  const recent = new Map<string, Texture>();
  let prior = "";
  return {
    sprite,
    update(zone: string, terrain: TerrainState, indoor: boolean, stones: CanvasImageSource) {
      sprite.visible = !indoor;
      if (indoor) return;
      const edits = terrain.edits[zone];
      const key =
        region(zone) +
        (stones instanceof HTMLCanvasElement ? ":preview:" : ":") +
        terrain.version +
        ":" +
        terrain.seed +
        ":" +
        (edits ? JSON.stringify(edits) : "");
      if (prior === key) return;
      let texture = recent.get(key);
      if (!texture) {
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        paintBanks(canvas, zone, terrain, stones);
        texture = Texture.from(canvas);
      }
      sprite.texture = texture;
      recent.delete(key);
      recent.set(key, texture);
      if (recent.size > 2) {
        const oldest = recent.keys().next().value!;
        recent.get(oldest)!.destroy(true);
        recent.delete(oldest);
      }
      prior = key;
    },
  };
}
