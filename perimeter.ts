import type { Region } from "./geography";
import { bounds } from "./terrain";

const paints = [
  "tree",
  "autumn-maple",
  "young-pine",
  "willow",
  "bush",
  "reed",
  "fern",
  "grass",
  "rock",
  "small-rock",
  "pebble",
] as const;
type Paint = (typeof paints)[number];

async function loadPaint(name: Paint) {
  const img = new Image();
  img.src = "/art/" + name + ".webp";
  await img.decode();
  return [name, img] as const;
}

const groves: Record<Region, Paint[]> = {
  town: ["tree", "tree", "young-pine", "autumn-maple"],
  Deepwood: ["young-pine", "tree", "young-pine"],
  Ridge: ["rock", "rock", "small-rock", "young-pine"],
  Outskirts: ["autumn-maple", "autumn-maple", "tree"],
  Willowfen: ["willow", "willow", "tree"],
  Crossroads: ["tree", "autumn-maple", "tree"],
};

// Bake once behind the playable scene. None of these decorative plants are
// resource nodes, blockers or targets. Keep the dirt roads open to the horizon.
export async function perimeter(
  c: CanvasRenderingContext2D,
  zone: Region,
  roads: Path2D,
  river: Path2D,
  rand: () => number,
) {
  const images = new Map(await Promise.all(paints.map(loadPaint)));
  const pick = (list: Paint[]) => list[Math.floor(rand() * list.length)];
  const marsh = zone === "Willowfen",
    stone = zone === "Ridge";
  const props: { x: number; y: number; h: number; name: Paint }[] = [];
  const near = (shape: Path2D, x: number, y: number, width: number) => {
    c.lineWidth = width;
    return c.isPointInStroke(shape, x + 1170, y + 760);
  };

  // Sample the far bank from the same path as the water, including the
  // upstream extension. The river bends back on itself near the west edge.
  const farBank = new Map<number, number>();
  for (let x = -1240; x <= 1240; x += 10) {
    let y = 860;
    while (y > 0 && !near(river, x, y, 170)) y -= 10;
    farBank.set(x, y || 1000);
  }

  const field = zone === "Crossroads";
  for (let row = 0; row < 45; row++) {
    const large = row < 20;
    const step = large ? 82 : 53;
    const baseline = -730 + (large ? row * 85 : (row - 20) * 66);
    for (let x0 = -1220; x0 < 1220; x0 += step) {
      const x = x0 + rand() * step,
        y = baseline + rand() * step;
      const distance = Math.max(
        Math.abs(x) - bounds.east,
        bounds.north - y,
        y - bounds.south,
      );
      const bank = farBank.get(Math.round(x / 10) * 10)!;
      const beyond = y > bank;
      if (!beyond && distance < 12 + rand() * 30) continue;
      if (near(river, x, y, 170) || near(roads, x, y, large ? 162 : 118))
        continue;
      const hedge =
        field && ((y < -575 && Math.abs(x) < 840) || (beyond && x < -420));
      if (hedge && (large || !beyond)) continue;
      const shore = beyond && y - bank < 100;
      const name =
        large && !shore
          ? pick(groves[zone])
          : pick(
              stone
                ? ["rock", "small-rock", "pebble", "grass"]
                : shore || marsh
                  ? ["reed", "reed", "grass", "rock", "fern"]
                  : ["bush", "fern", "grass", "bush", "rock"],
            );
      let h = large && !shore ? 122 + rand() * 85 : 30 + rand() * 40;
      if (beyond) h = Math.min(h, y - bank + 33);
      if (y > bounds.south && !beyond && Math.abs(x) < 1000)
        h = Math.min(h, y - bounds.south + 16);
      if (near(roads, x, y - h * 0.5, 138)) continue;
      props.push({ x, y, h, name });
    }
  }
  if (field) {
    for (let y = -728; y < -620; y += 26) {
      c.fillStyle = "#93643e66";

      for (let x = -800; x < 800; x += 30)
        if (!near(roads, x, y, 152)) {
          c.fillRect(x - 15, y, 30, 16);
          props.push({ x, y, h: 29 + rand() * 8, name: "grass" });
        }
    }
    for (let x = -800; x < 800; x += 64) {
      if (near(roads, x, -601, 190)) continue;
      c.fillStyle = "#654129";
      c.fillRect(x, -623, 66, 8);
      c.fillRect(x, -635, 9, 37);
      c.fillStyle = "#dc9954";
      c.fillRect(x, -622, 66, 3);
      c.fillRect(x + 1, -634, 5, 32);
    }
  }

  props.sort((a, b) => a.y - b.y);
  c.imageSmoothingQuality = "high";
  for (const { x, y, h, name } of props) {
    const image = images.get(name)!;
    const w = (h * image.width) / image.height;
    c.save();
    c.translate(x, y);
    c.scale(rand() < 0.5 ? -1 : 1, 1);
    c.fillStyle = "#28401845";
    c.beginPath();
    c.ellipse(0, -h * 0.045, w * 0.44, h * 0.085, 0, 0, Math.PI * 2);
    c.fill();
    c.drawImage(image, -w / 2, -h, w, h);
    c.restore();
  }
  // Shade the receding vegetation without dimming the play space.
  for (const [x, y] of [
    [1170, 0],
    [-1170, 0],
    [0, 760],
    [0, -760],
  ]) {
    const fade = c.createLinearGradient(x * 0.8, y * 0.8, x, y);
    fade.addColorStop(0, "#18352b00");
    fade.addColorStop(1, zone === "Deepwood" ? "#17313c9c" : "#27344556");
    c.fillStyle = fade;
    c.fillRect(-1170, -760, 2340, 1520);
  }
}
