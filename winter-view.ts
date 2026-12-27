// Snow lies below the river banks and paths. Patterns are generated once,
// in map coordinates, so the camera cannot slide them over the terrain.
function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d")!;
}
function noise(seed: number) {
  return () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export function snowCover() {
  const g = surface(1024, 640),
    random = noise(843);
  g.fillStyle = "rgba(211,231,253,.72)";
  g.fillRect(0, 0, 1024, 640);
  for (let i = 0; i < 920; i++) {
    const x = random() * 1024,
      y = random() * 640,
      w = 5 + random() * 55;
    const light = i % 3;
    g.fillStyle = light ? "rgba(250,254,255,.23)" : "rgba(121,157,202,.13)";
    g.beginPath();
    g.ellipse(x, y, w, w * (0.18 + random() * 0.36), -0.14, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 4300; i++) {
    const x = random() * 1024,
      y = random() * 640;
    g.fillStyle = i % 4 ? "#fffefa9c" : "#5479ab51";
    g.fillRect(x, y, 1 + random() * 2, 1);
  }
  return g.canvas;
}
export function winterTree(variant: number) {
  const g = surface(154, 176),
    random = noise(170 + variant * 7249);
  g.lineCap = "round";
  g.lineJoin = "round";
  const line = (
    x: number,
    y: number,
    x2: number,
    y2: number,
    width: number,
    color: string,
  ) => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x2, y2);
    g.stroke();
  };
  const limb = (
    x: number,
    y: number,
    a: number,
    len: number,
    w: number,
    depth: number,
  ) => {
    const end = x + Math.sin(a) * len,
      top = y - Math.cos(a) * len;
    line(x, y, end, top, w + 2, "#3c2c30");
    line(x, y, end, top, w, "#805843");
    line(
      x - w * 0.27,
      y,
      end - w * 0.27,
      top,
      Math.max(1, w * 0.25),
      "#c38e61",
    );
    if (depth && Math.abs(a) > 0.54) {
      line(x, y - w * 0.38, end, top - w * 0.38, w * 0.6 + 2, "#afc8e0");
      line(x, y - w * 0.55, end, top - w * 0.55, w * 0.53 + 2, "#fffdf1");
    }
    if (w > 5) {
      for (let j = 0; j < 5; j++) {
        const t = random(),
          dx = random() * w * 0.58 - w * 0.29;
        const xx = x + (end - x) * t + dx,
          yy = y + (top - y) * t;
        line(
          xx,
          yy,
          xx + (end - x) * 0.09,
          yy + (top - y) * 0.09,
          1.1,
          j % 2 ? "#624032" : "#b67f4e",
        );
      }
    }
    if (!depth) {
      if (random() < 0.52) {
        g.fillStyle = "#adc5e6";
        g.beginPath();
        g.ellipse(end, top, 4, 2.7, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = "#f9faff";
        g.beginPath();
        g.ellipse(end - 0.5, top - 1.4, 3.8, 2.1, 0, 0, Math.PI * 2);
        g.fill();
      }
      return;
    }
    limb(
      end,
      top,
      a * 0.65 - 0.22 - random() * 0.61,
      len * 0.72,
      w * 0.64,
      depth - 1,
    );
    limb(
      end,
      top,
      a * 0.65 + 0.22 + random() * 0.61,
      len * 0.72,
      w * 0.64,
      depth - 1,
    );
  };
  g.fillStyle = "#7289af64";
  g.beginPath();
  g.ellipse(81, 162, 38, 9, 0, 0, 7);
  g.fill();
  for (const d of [-1, 1]) limb(78, 146, d * 2.1, 30, 9, 0);
  limb(78, 153, -0.04, 49, 19, 0);
  limb(76, 110, -1.06, 31, 10, 4);
  limb(76, 103, 0.96, 30, 11, 4);
  limb(76, 111, 0.05, 36, 15, 4);
  line(49, 161, 65, 157, 8, "#eef9ff");
  line(75, 164, 99, 162, 7, "#f6fbff");
  return g.canvas;
}
