import { Texture } from "pixi.js";

import { Gem, ScrollText, type IconNode } from "lucide";
import { icon } from "./icons";

// Reuse the chest's gem and recipe glyphs for the same ground items.
async function lootGlyph(symbol: IconNode, fill: string) {
  const image = new Image();
  const svg = icon(symbol)
    .replace(
      "<svg ",
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" ',
    )
    .replace('fill="none"', 'fill="' + fill + '"')
    .replace("currentColor", "#502d1d");
  image.src = "data:image/svg+xml," + encodeURIComponent(svg);
  await image.decode();
  return Texture.from(image);
}
export async function lootTextures() {
  const ring = document.createElement("canvas");
  ring.width = ring.height = 128;
  const r = ring.getContext("2d")!;
  const g = r.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, "#fff7acff");
  g.addColorStop(0.65, "#ffcd4488");
  g.addColorStop(1, "#ffc02000");
  r.fillStyle = g;
  r.fillRect(0, 0, 128, 128);
  r.lineWidth = 3;
  r.strokeStyle = "#fff7bb";
  r.beginPath();
  r.arc(64, 64, 44, 0, 2 * Math.PI);
  r.stroke();
  return {
    halo: Texture.from(ring),
    gem: await lootGlyph(Gem, "#ffffff"),
    recipe: await lootGlyph(ScrollText, "#ffe7a3"),
  };
}
