// The worn shapes come from the articulated clothing sheets, never the
// freestanding item icons. Coordinates are local to each moving joint.
import { provinces } from "./field-data";

type Gear = { material?: string; set?: string };
type Part = "hat" | "body" | "sleeve" | "gloves" | "pants" | "boots";
type View = 0 | 1 | 2;
type Ctx = CanvasRenderingContext2D;

const sets = new Map<string, string>(
  Object.values(provinces).map((p) => [p.set, p.prefix]),
);
// Shadow, midtone, sunlit face, binding and stud. These match the painted sets.
const colors: Record<string, string[]> = {
  pioneer: ["#663920", "#b27740", "#eac389", "#edd4a5", "#eab048"],
  ranger: ["#571c14", "#ac3920", "#ee8443", "#ffb542", "#dda239"],
  merchant: ["#112d25", "#37562e", "#80914a", "#ffd267", "#15a478"],
  fen: ["#39411a", "#72772d", "#b6b456", "#e9bb6e", "#9bd5b1"],
  hunter: ["#241721", "#603625", "#986749", "#f5e4ce", "#c79642"],
  sentinel: ["#232539", "#626274", "#c2c7cf", "#e9cc90", "#55dafa"],
  copper: ["#542414", "#b5522d", "#ffb576", "#ffb968", "#ef9844"],
  bronze: ["#6f3005", "#c37013", "#ffd96c", "#ffc677", "#178a7c"],
  wildwood: ["#392114", "#754322", "#c48a4a", "#cba771", "#739248"],
};
function family(gear?: Gear) {
  return (gear?.set && sets.get(gear.set)) || gear?.material;
}
export function hasWearable(gear?: Gear) {
  return Object.hasOwn(colors, family(gear) ?? "");
}

const layers = new Map<string, HTMLCanvasElement>();
const hoods = new Set(["ranger", "hunter", "fen"]);
const armor = new Set(["copper", "bronze", "sentinel"]);
export const clearWearableCache = () => layers.clear();
type Source = { sheet: HTMLImageElement | HTMLCanvasElement; rect: readonly number[] };

function paints(c: Ctx, id: string) {
  const [dark, mid, lit, trim, jewel] = colors[id];
  function line(d: string, color: string, width = 1) {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke(new Path2D(d));
  }
  function shape(
    d: string,
    fill: string | CanvasGradient,
    edge = "#352016",
    width = 1.3,
  ) {
    const path = new Path2D(d);
    c.fillStyle = fill;
    c.fill(path);
    if (width) {
      c.strokeStyle = edge;
      c.lineWidth = width;
      c.stroke(path);
    }
  }
  function stud(x: number, y: number, size = 1.35, color = trim) {
    c.beginPath();
    c.arc(x, y, size, 0, Math.PI * 2);
    c.fillStyle = color;
    c.fill();
    c.strokeStyle = "#432716";
    c.lineWidth = 0.75;
    c.stroke();
    c.fillStyle = "#fff4cd";
    c.fillRect(x - size * 0.6, y - size * 0.7, size * 0.77, size * 0.64);
  }
  function curve(x: number, y: number, r: number) {
    const g = c.createRadialGradient(x, y, 1, x, y, r);
    g.addColorStop(0, lit);
    g.addColorStop(0.43, mid);
    g.addColorStop(0.88, dark);
    g.addColorStop(1, "#342018");
    return g;
  }
  return { line, shape, stud, curve, dark, mid, lit, trim, jewel };
}

// The opening follows the brow, then wraps around the temple. In profile the
// opening is on the left and the whole back of the hood covers the hair.
function hood(c: Ctx, id: string, view: View) {
  const { line, shape, stud, curve, dark, lit, trim, jewel } = paints(c, id);
  const side = view === 1,
    back = view === 2,
    fur = id === "hunter";
  const outer = side
    ? "M-39 39 Q-34 13 -11 8 L16 4 Q33 4 39 22 Q48 42 38 65 L34 76 40 84 Q20 99 -7 87 L-10 81"
    : "M-37 71 Q-51 39 -33 19 Q-24 9 0 4 Q24 7 36 23 Q48 40 37 71 L38 81 Q22 94 0 92 Q-23 94 -38 81Z";
  const opening = side
    ? "M-46 46 Q-35 36 -20 34 Q-3 34 5 52 Q10 66 -9 82 L-18 89 -48 90Z"
    : "M-27 81 Q-40 46 -1 33 Q38 46 27 81 L18 94 H-18Z";
  const cloth = fur
    ? c.createRadialGradient(-14, 22, 1, 0, 40, 52)
    : curve(-14, 19, 70);
  if (fur) {
    cloth.addColorStop(0, "#8391ab");
    cloth.addColorStop(0.53, "#384666");
    cloth.addColorStop(1, "#181827");
  }
  const fabric = new Path2D(outer);
  if (!back) fabric.addPath(new Path2D(opening));
  c.save();
  c.clip(new Path2D(outer));
  c.fillStyle = cloth;
  c.fill(fabric, "evenodd");
  c.clip(fabric, "evenodd");
  line(
    "M-40 68 Q-8 83 35 60 M-43 74 Q-13 91 36 68 M-43 79 Q-12 97 36 75",
    "#210d0b69",
    2.3,
  );
  line("M-30 75 Q-11 86 25 73 M-22 85 Q-6 90 24 81", "#fff2bf63", 1.3);
  line(
    side
      ? "M-9 8 Q35 16 34 66 M19 80 Q32 52 17 30"
      : "M0 4 Q-5 18 0 36 M-36 65 Q-40 28 -18 17 M36 65 Q39 30 19 14",
    "#280f0e62",
    2,
  );
  line("M-34 31 Q-23 14 -6 12", "#ffefd363", 2);
  if (back) {
    shape("M-40 35 Q-27 69 0 80 Q27 70 40 35 Q43 71 0 86 Q-39 71 -40 35", dark);
    line("M-38 49 Q-28 72 0 81 Q25 73 38 48", trim, 1.8);
  } else {
    line(opening, "#29140e", fur ? 10 : 6);
    line(opening, trim, fur ? 8 : 4);
    line(opening, fur ? "#ffefc9" : "#ffe69a", 1.3);
    if (fur) {
      c.setLineDash([1.4, 2.4]);
      line(opening, "#fff3d7", 9);
      c.setLineDash([]);
    }
  }
  c.restore();
  if (side)
    line("M-39 39 Q-28 33 -20 34 Q-3 34 5 52 Q10 66 -9 82", "#402212", 1.3);
  if (!back && !side) line("M-27 81Q-40 46 -1 33 Q38 46 27 81", "#452515", 1.3);
  if (!side) {
    const edge = back ? "M-32 67Q-8 84 25 73" : "M-30 72Q-7 97 32 72";
    line(edge, "#331a1266", 2);
    if (!back) stud(0, 88, 2.2, jewel);
  }
  line(outer, "#2c1713", 1.55);
  if (fur) {
    for (const x of side ? [17] : [-24, 24]) {
      c.save();
      c.translate(x, 0);
      if (x < 0) c.scale(-1, 1);
      shape("M-10 14 Q1 3 8 2 Q12 12 10 25 Q0 17 -10 14", "#364054");
      shape("M-3 13 L6 6 7 19Z", "#c28b72", "#1e1a29", 1);
      c.restore();
    }
  }
  const x = side ? 16 : back ? 0 : 23,
    y = back ? 53 : 29;
  c.save();
  c.translate(x, y);
  c.rotate(side ? 0.32 : -0.35);
  if (id === "ranger") {
    shape(
      "M0 8L-1 4 -8 1 -6 -1 -7 -5 -3 -3 -2 -7 0 -10 3 -4 7 -6 6 -2 9 0 2 4Z",
      "#efa335",
      dark,
      0.9,
    );
    line("M0 6V-6 M0 2L5 -1 M0 2L-5 -1", "#9c401d", 0.8);
  } else if (id === "fen") {
    shape(
      "M-1 5Q-10 -3 -3 -13 Q4 -6 -1 5 M0 6Q1 -6 10 -5 Q10 3 0 6",
      "#a7be68",
      dark,
      1,
    );
    line("M0 6L-3 -9 M0 6L7 -3", trim, 1);
    stud(0, 5, 2.3, jewel);
  } else if (side) {
    shape("M-9 -4 L9 -2 9 5 -9 3Z", "#714029");
    stud(0, 0, 2.4, trim);
  }
  c.restore();
}

// Draw actual front, profile and rear cuts instead of rotating an icon.
function crown(c: Ctx, id: string, view: View) {
  if (hoods.has(id)) return hood(c, id, view);
  const { line, shape, stud, curve, dark, mid, lit, trim, jewel } = paints(
    c,
    id,
  );
  const side = view === 1,
    back = view === 2,
    metal = armor.has(id);
  const merchant = id === "merchant",
    cap = id === "pioneer",
    iron = id === "sentinel";
  const edge = side
    ? "M-39 38 Q-12 28 14 43 L38 50"
    : back
      ? "M-39 43 Q1 60 39 43"
      : "M-39 45 Q0 25 39 45";
  const top = merchant
    ? " L43 37 Q49 27 37 17 Q21 5 -4 11 L-26 16 Q-51 24 -39 38Z"
    : " Q39 7 0 6 Q-36 6 -39 " + (side ? 38 : back ? 43 : 45) + "Z";
  if (iron) {
    shape(
      "M-22 16 L-17 5 -10 8 -4 1 2 7 10 2 14 9 20 6 24 20Z",
      "#307dc3",
      "#17283d",
    );
    line("M-17 6L-13 16 M-4 2L-3 14 M10 3L7 17", "#84f4ff", 2);
  }
  if (!merchant && !cap) {
    for (const x of side ? [19] : [-33, 33]) {
      c.save();
      c.translate(x, side ? 40 : 41);
      if (x < 0) c.scale(-1, 1);
      shape("M-6 -5L6 -1 5 18Q3 24 -7 25L-10 21Q-5 10 -6 -5", curve(-5, 4, 24));
      line("M-5 1Q-4 11 -8 21 L-5 22", trim, 1.35);
      stud(0, 16, 1.55);
      c.restore();
    }
  }
  shape(edge + top, curve(-14, 15, 57));
  c.save();
  c.clip(new Path2D(edge + top));
  if (!merchant) {
    const seam = side ? "M-1 6 Q-2 17 14 43" : "M0 6 Q-2 17 0 43";
    line(seam, dark, metal ? 6 : 2.4);
    line(seam, trim, metal ? 3.5 : 0.9);
    line("M-2 7Q-23 13 -25 45 M2 7Q25 13 26 46", "#2e160d66", 1.3);
    line("M-30 26Q-22 14 -13 13 M-26 27L-23 23", "#fff3bc96", 2.4);
  } else {
    line("M-32 28Q-15 25 -11 17 M28 40Q38 28 33 19", "#122c25", 2.3);
  }
  if (id === "bronze" || merchant) {
    for (const dir of [-1, 1]) {
      c.save();
      c.scale(dir, 1);
      c.translate(0, side && dir > 0 ? 6 : 0);
      line(
        "M6 30 Q13 17 21 24 Q24 29 18 28 Q15 27 17 25 M10 30 Q18 29 28 32",
        merchant ? trim : jewel,
        2.2,
      );
      c.restore();
    }
  }
  c.restore();
  // Welt and inner contact shadow directly on the fringe.
  c.save();
  c.translate(0, 3);
  line(edge, "#27150c74", 6);
  c.restore();
  line(edge, "#291710", 7);
  line(edge, metal ? trim : "#55301e", 4.8);
  c.save();
  c.translate(0, -1.8);
  line(edge, metal ? "#fff0a5" : lit, 0.9);
  c.restore();
  for (const x of [-31, -15, 0, 15, 31]) {
    const y = side
      ? (x < 0 ? 35 : 39) + x * 0.18
      : back
        ? 51 - 0.005 * x * x
        : 35 + 0.0065 * x * x;
    if (!merchant) stud(x, y, 1.3, metal ? mid : trim);
  }
  if (iron) {
    const crest = side
      ? "M-12 11L-4 1 2 6 10 1 14 9 23 6 29 15 36 17 36 29Q17 12 -12 11Z"
      : "M-19 12L-17 6 -10 8 -4 1 2 7 10 2 14 9 20 6 23 14 Q2 6 -19 12Z";
    shape(crest, "#359fdb", "#202738", 1.2);
    line("M-4 2L-3 10M10 3L8 10", "#b6f5ff", 1.6);
    if (side) line("M23 7L18 14M29 16L25 18", "#8ee4ff", 1.8);
    if (!back) {
      const x = side ? 14 : 30,
        y = side ? 45 : 44;
      for (const sign of side ? [1] : [-1, 1]) {
        c.save();
        c.translate(x * sign, y);
        c.scale(sign, 1);
        shape("M-7 -7Q3 -16 9 -8L11 8Q5 14 -6 6Z", curve(-2, -6, 17));
        shape("M2 -8L7 0 2 6 -3 0Z", jewel, dark, 0.8);
        line("M-1 0L2 -6", "#e0fbff", 1.5);
        c.restore();
      }
    }
  }
  if (id === "wildwood") {
    c.save();
    c.translate(side ? 18 : 26, side ? 39 : 33);
    shape(
      "M0 1Q-12 -8 -5 -20 Q4 -13 0 1 M1 1Q2 -12 11 -12 Q13 -3 1 1",
      jewel,
      dark,
      1.3,
    );
    line("M1 0L-4 -15 M1 1L9 -9", "#d7ca78", 1.1);
    stud(0, 1, 2.2);
    c.restore();
  }
  if (!back && cap) {
    shape(
      side
        ? "M-38 34Q-50 37 -50 43Q-35 38 -13 36Z"
        : "M-32 40Q0 28 32 40 Q15 39 0 44Q-19 48 -32 40",
      curve(-15, 35, 40),
    );
  }
  if (!back && (iron || id === "bronze" || merchant)) {
    const x = side ? (merchant ? 13 : -24) : merchant ? 16 : 0;
    c.save();
    c.translate(x, side ? (merchant ? 42 : 34) : merchant ? 36 : 35);
    shape("M0 -7L7 0 0 7 -7 0Z", trim);
    shape("M0 -5L4 0 0 5 -4 0Z", jewel, dark, 0.8);
    line("M-2 0L0 -3", "#fff8cc", 1.4);
    c.restore();
  }
  if (merchant) {
    shape("M16 34Q18 10 38 4L36 12L39 10Q38 24 16 34", "#fff1cf");
    line("M16 34L34 10 M25 23L32 18 M27 20L27 15", dark, 0.9);
  }
}

// Reuse the folds, rim light and antialiasing of the native animated garment.
// The palette is applied to each panel before the trim and contact shadows.
function fabric(
  c: Ctx,
  id: string,
  part: Part,
  source: Source,
  width: number,
  height: number,
  view: View,
) {
  const [sx, sy, sw, sh] = source.rect;
  const plate = armor.has(id);
  const [shadow, base, light, trim] = colors[id];
  const rgb = (color: string) =>
    [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16));
  const merchantGear =
    id === "merchant" && (part === "boots" || part === "gloves");
  const dye = (
    merchantGear
      ? ["#201810", "#28301b", "#596931", "#a7af61", "#fff7ca"]
      : ["#23130e", shadow, base, light, "#fff2cf"]
  ).map(rgb);
  const leather = ["#21120f", "#4d2515", "#92542e", "#d7a665", "#ffe0a1"].map(
    rgb,
  );
  const braid = ["#26150d", "#723808", "#c88733", trim, "#fff2be"].map(rgb);
  const w = Math.round(2 * width),
    h = Math.round(2 * height);
  c.drawImage(source.sheet, sx, sy, sw, sh, 0, 0, w, h);
  const pixels = c.getImageData(0, 0, w, h);
  const a = pixels.data;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (x + y * w) * 4;
      if (!a[i + 3]) continue;
      const r = a[i],
        g = a[i + 1],
        b = a[i + 2];
      const u = x / w,
        v = y / h;
      const belt = part === "body" && v > 0.6 && v < 0.78;
      const edging =
        plate && r > 1.22 * b && g > 1.3 * b && g > 0.58 * r && r > 110;
      const palette = edging
        ? braid
        : belt || (!plate && part === "boots" && v > 0.38 && id !== "merchant")
          ? leather
          : dye;
      let tone = (0.31 * r + 0.58 * g + 0.11 * b) / 255;
      // Retain the relief of the painted armorer's metal underneath the dye.
      if (plate && !edging) tone = (tone - 0.47) * 1.06 + 0.48;
      if (merchantGear) {
        // The plum mitts have deep purple shadows. Lift the cloth while
        // preserving the outline and the separation between the fingers.
        const lift = part === "gloves" ? 0.31 : 0.19;
        tone += lift * Math.min(1, Math.max(0, (tone - 0.09) * 6));
        if (part === "boots" && v > 0.84) tone *= 0.45;
      }
      if (id === "hunter") tone += 0.14;
      if (id === "pioneer" && part === "gloves") tone += 0.22;
      if (part === "body") {
        tone -= Math.max(0, 0.4 - v) * 0.55;
        tone -= Math.max(0, Math.abs(u - 0.5) - 0.28) * 0.6;
        if (view === 1) tone -= 0.1 * u;
      } else if (part === "pants") tone -= 0.15 * (1 - v);
      else if (part === "sleeve") tone -= 0.14 * (1 - v);
      const t = Math.max(0, Math.min(3.999, tone * 4));
      const lo = Math.floor(t);
      for (let j = 0; j < 3; j++)
        a[i + j] =
          palette[lo][j] + (palette[lo + 1][j] - palette[lo][j]) * (t - lo);
    }
  c.putImageData(pixels, 0, 0);
  c.scale(2, 2);
  c.translate(width / 2, 0);
  const { line, shape, stud, curve, dark, lit, jewel } = paints(c, id);
  const side = view === 1,
    back = view === 2;
  if (part === "body") {
    // The under-chin shadow follows the collar; side panels turn around the ribs.
    c.save();
    c.globalCompositeOperation = "source-atop";
    const shade = c.createLinearGradient(0, 7, 0, 23);
    shade.addColorStop(0, "#220e0ba8");
    shade.addColorStop(1, "#29100600");
    c.fillStyle = shade;
    c.fillRect(-width / 2, 0, width, 23);
    if (back) {
      line("M-16 14Q0 32 16 14", "#3b180e9e", 4);
      line("M-16 13Q0 31 16 13", trim, 1);
      if (plate) {
        for (const y of [28, 33, 38]) {
          line(`M-18 ${y}Q0 ${y + 6} 18 ${y}`, dark, 2.6);
          line(`M-17 ${y - 1}Q0 ${y + 5} 17 ${y - 1}`, lit, 1.05);
        }
      }
    } else if (side) {
      line("M-12 14L-14 33M-13 40L-17 53", trim, 1.4);
      line("M8 12Q2 28 11 52", dark, 2);
      if (plate) line("M-21 25Q-9 31 9 26M-21 30Q-9 36 9 31", trim, 1);
    } else {
      if (plate) {
        line("M-15 20Q-4 22 0 27Q4 22 15 20", dark, 3);
        line("M-15 19Q-4 21 0 26Q4 21 15 19", trim, 1.4);
        line("M0 27V34", lit, 1);
      }
      if (id === "merchant" || id === "ranger") {
        line("M-7 11L-10 49 M7 11L10 49", trim, 1.7);
        for (const x of [-1, 1]) line(`M${x * 6} 26L${x * 13} 25`, trim, 1.4);
      }
      if (id === "hunter" || id === "pioneer") {
        line("M-18 12Q0 23 18 12", dark, 6);
        c.setLineDash([2, 1]);
        line("M-18 12Q0 23 18 12", trim, 5);
        c.setLineDash([]);
      }
      if (id === "fen" || id === "wildwood") {
        for (const s of [-1, 1]) {
          c.save();
          c.scale(s, 1);
          shape("M3 21Q4 14 11 14Q10 21 3 21", jewel, dark, 1);
          c.restore();
        }
      }
      if (plate || id === "merchant" || id === "ranger") {
        shape("M0 13L4 17 0 22 -4 17Z", trim, dark, 1);
        stud(0, 17, 2.3, jewel);
      }
    }
    c.restore();
  }
  if (part === "sleeve" && plate) {
    shape("M-8 10Q-8 2 0 1Q8 2 8 11Q2 14 -8 10", curve(-3, 4, 12));
    line("M-7 10Q0 13 7 11", trim, 1.15);
    stud(0, 8, 1.6, jewel);
  }
  if (part === "gloves" || part === "boots") {
    if (id === "merchant") {
      const gold = "#ffda76";
      const sprig = (x: number, y: number, scale: number) => {
        c.save();
        c.translate(x, y);
        c.scale(scale, scale);
        const stem = "M0 0Q-1 -4 0 -8 M0 -1Q1 -5 4 -5 M0 -3Q-2 -7 -4 -6";
        line(stem, "#6e4116", 2.4);
        line(stem, gold, 1.45);
        for (const [u, v] of [
          [0, -8],
          [4, -5],
          [-4, -6],
        ]) {
          c.fillStyle = "#ffe59b";
          c.beginPath();
          c.arc(u, v, 1.1, 0, Math.PI * 2);
          c.fill();
        }
        c.restore();
      };
      if (part === "gloves") {
        const linen = c.createLinearGradient(-8, 0, 8, 0);
        linen.addColorStop(0, "#a9824e");
        linen.addColorStop(0.38, "#ffedc5");
        linen.addColorStop(1, "#b7915a");
        shape("M-8 0 Q0 2 8 0 L7 6 Q0 8 -7 6Z", linen, "#4b311c", 1);
        line("M-7 2 Q0 4 7 2", "#b68c54", 0.8);
        line("M-7 6 Q0 8 7 6", "#83551c", 1.5);
        stud(side ? 3 : 0, 6, 1.9, gold);
        if (!back) sprig(side ? 1.5 : 0, 16, 0.82);
      } else {
        // V-shaped embroidered shaft and a leather strap over the instep.
        shape("M-7 0Q0 2 8 0L7 7L0 10L-6 7Z", curve(-3, 1, 14), dark, 1);
        line("M-7 1Q0 3 8 1M-6 7L0 10L7 7", gold, 1.25);
        if (!back) sprig(side ? -1 : 0, 8.5, 0.62);
        line("M-7 18Q0 19 8 18", "#321e10", 2.6);
        line("M-7 17.5Q0 18.5 8 17.5", "#ad7541", 1);
        if (back) {
          line("M-6 12Q0 14 7 12", "#794421", 2.4);
        } else {
          shape("M-6 10Q0 9 7 12L7 15Q0 12 -7 13Z", "#804b2c", "#301b10", 1);
          c.save();
          c.translate(side ? -3 : -1, 11.6);
          c.rotate(0.15);
          shape("M-3 -2H3V2H-3Z", "#4d2a16", gold, 1.3);
          c.restore();
          line("M-6 15L-4 14.6", "#fff6c8", 1.35);
        }
      }
      return;
    }
    // Cuff overlaps the cut line, with the contact shadow on the lower piece.
    const x = part === "boots" ? 7.3 : 7.7;
    const cuff = `M${-x} 1 Q0 3 ${x} 1 L${x - 1} 5 Q0 7 ${1 - x} 5Z`;
    c.save();
    c.translate(0, 1);
    shape(cuff, "#3116108c", "#34150e52", 1);
    c.restore();
    shape(cuff, curve(-3, 1, 13), dark, 1);
    line(`M${1 - x} 1Q0 3 ${x - 1} 1`, trim, 0.9);
    if (!back) stud(2.4, 3.6, 1.4, plate ? jewel : trim);
    if (part === "boots" && back) {
      shape("M-7 9Q0 7 7 9L7 18Q0 20 -7 18Z", curve(-3, 8, 15), dark, 1);
      line("M-7 15Q0 17 7 15", trim, 1.2);
    }
    if (id === "fen") {
      line("M-6 5 L5 10 M5 5 L-6 10", trim, 1.2);
      if (part === "boots" && !back) {
        for (let i = 0; i < 5; i++) {
          const a = (i * Math.PI * 2) / 5;
          stud(2.6 * Math.cos(a), 4 + 2.6 * Math.sin(a), 1.55, "#fffbe6");
        }
        stud(0, 4, 1.6, "#e3a72a");
      }
    }
    if (id === "ranger" && part === "gloves") {
      shape("M-6 5L6 5 5 13 0 15 -5 13Z", curve(-3, 6, 12), dark, 0.9);
      shape("M0 6L1 8 4 7 2 11 0 12 -2 11 -4 7 -1 8Z", trim, dark, 0.4);
    }
    if (id === "hunter") {
      c.setLineDash([1, 1.3]);
      line("M-7 2Q0 4 7 2", "#ffeac3", 3);
    }
  }
}

function texture(
  c: Ctx,
  id: string,
  part: Part,
  view: View,
  w: number,
  h: number,
  source?: Source,
) {
  const key = [id, part, view, w, h, source?.rect.join(",")].join("/");
  let layer = layers.get(key);
  if (!layer) {
    layer = document.createElement("canvas");
    layer.width = 2 * w;
    layer.height = 2 * h;
    const ctx = layer.getContext("2d", { willReadFrequently: true })!;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.imageSmoothingQuality = "high";
    if (part === "hat") {
      ctx.scale(2, 2);
      ctx.translate(w / 2, 0);
      crown(ctx, id, view);
      // Fine mottling breaks up the highlights to match the painted clothing.
      const image = ctx.getImageData(0, 0, layer.width, layer.height);
      for (let i = 0; i < image.data.length; i += 4) {
        if (!image.data[i + 3]) continue;
        const grain =
          Math.sin(i * 213.75) * 6 + Math.cos(Math.floor(i / 12) * 103.33) * 5;
        for (let j = 0; j < 3; j++) image.data[i + j] += grain;
      }
      ctx.putImageData(image, 0, 0);
    } else fabric(ctx, id, part, source!, w, h, view);
    layers.set(key, layer);
  }
  c.drawImage(layer, -w / 2, -h / 2, w, h);
}

export function drawWearable(
  c: Ctx,
  part: Part,
  view: View,
  gear: Gear | undefined,
  w: number,
  h: number,
  source: Source,
) {
  if (!hasWearable(gear)) return false;
  c.save();
  c.filter = "none";
  texture(c, family(gear)!, part, view, w, h, source);
  c.restore();
  return true;
}

// The back lining belongs behind the hair, the brow rim in front. Keep the
// character's own eyes, fringe and skin in the opening at every angle.
export function dressedHead(
  c: Ctx,
  gear: Gear,
  view: View,
  drawHair?: () => void,
) {
  const id = family(gear)!;
  const hooded = hoods.has(id);
  const side = view === 1,
    back = view === 2;
  if (hooded && !back) {
    c.fillStyle = colors[id][0];
    c.fill(
      new Path2D(
        side
          ? "M-8 38Q31 8 32 47L31 78Q8 90 -11 80Z"
          : "M-35 47Q0 -2 35 47L31 79Q0 101 -31 79Z",
      ),
    );
  }
  if (drawHair && !(hooded && back)) {
    c.save();
    const limit = hooded
      ? side
        ? "M-49 31L-48 89L8 84L16 33Z"
        : "M-34 28L-29 87H29L34 28Z"
      : side
        ? "M-39 31 Q-7 9 38 38L64 100H-54Z"
        : back
          ? "M-39 37 Q0 6 39 37L50 93H-50Z"
          : "M-38 37 Q0 8 38 37L56 92H-56Z";
    c.clip(new Path2D(limit));
    drawHair();
    c.restore();
  }
  c.save();
  c.translate(0, 48);
  texture(c, id, "hat", view, 108, 96);
  c.restore();
}
