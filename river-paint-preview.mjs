// Isolated terrain rendering test. No game session, credentials or saves.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import { createServer } from "vite";
const cacheDir = mkdtempSync(join(tmpdir(), "maple-river-"));
const server = await createServer({
  server: { host: "127.0.0.1", port: 0 },
  cacheDir,
});
await server.listen();
const b = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await b.newPage({ viewport: { width: 1600, height: 720 } });
  page.on("console", (m) => console.log(m.text()));
  await page.goto(server.resolvedUrls.local[0] + "art/tree.webp");
  await page.evaluate(async () => {
    document.documentElement.innerHTML =
      '<body style="margin:0;"><canvas width=1600 height=720></canvas></body>';
    const { riverLayer } = await import("/river-paint.ts");
    const { createTerrain } = await import("/terrain.ts");
    const image = async (name) => {
      const i = new Image();
      i.src = "/art/" + name + ".webp";
      await i.decode();
      return i;
    };

    const ctx = document.querySelector("canvas").getContext("2d");
    const stones = await image("pebble");
    const layer = riverLayer(stones);
    const get = (seed, zone) => {
      layer.update(zone, createTerrain(seed), false);
      return layer.sprite.texture;
    };
    const first = get(22, "Amberfall");
    const sample = (texture) =>
      texture.source.resource.getContext("2d").getImageData(240, 790, 1450, 410)
        .data;
    const pixels = sample(first);
    layer.update("Amberfall/tent", createTerrain(22), true);
    if (layer.sprite.visible) throw Error("River leaked into room");
    const other = get(22, "Outskirts");
    if (
      !layer.sprite.visible ||
      first === other ||
      get(22, "Amberfall") !== first
    )
      throw Error("Incorrect zone cache");
    const second = get(23, "Amberfall");
    const changes = sample(second);
    if (second === first || !pixels.some((x, i) => x !== changes[i]))
      throw Error("Seed change ignored");
    get(24, "Ridge");
    get(25, "Willowfen");
    const restored = sample(get(22, "Amberfall"));
    if (pixels.some((x, i) => x !== restored[i]))
      throw Error("Non-deterministic terrain");
    window.paint = async (seed, zone) => {
      const base = await image("vale-" + zone);
      const start = performance.now();
      const overlay = get(seed, zone).source.resource;
      ctx.drawImage(base, -210, -760);
      ctx.drawImage(overlay, -210, -760);
      console.log(zone + " " + (performance.now() - start));
    };
  });
  for (const [seed, z] of [
    [151, "town"],
    [443, "Outskirts"],
    [3, "Willowfen"],
  ]) {
    await page.evaluate(([s, z]) => window.paint(s, z), [seed, z]);
    await page.screenshot({ path: "/tmp/ra-" + z + ".jpg", quality: 95 });
  }
} finally {
  await b.close();
  await server.close();
  rmSync(cacheDir, { recursive: true, force: true });
}
