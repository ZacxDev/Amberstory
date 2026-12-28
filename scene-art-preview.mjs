// node --import tsx scene-art-preview.mjs [path to production build]
// Hold every full-size image until the world has already accepted a crossing.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { chromePath } from "./scripts/browser.mjs";

const server = await preview({
  build: { outDir: process.argv[2] ?? "dist" },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 1360, height: 800 },
  });
  page.setDefaultTimeout(30000);
  const failures = [],
    requests = [];
  page.on("pageerror", (e) => {
    failures.push(e.message);
    console.error(e.message);
  });
  await page.addInitScript(() => {
    localStorage["maple.diagnostics"] = "off";
    window.__PIXI_APP_INIT__ = (app) => {
      window.ground = () =>
        app.stage.children[0]?.children[0]?.texture?.source?.resource;
    };
  });
  const original = Promise.withResolvers();
  await page.route("**/art/**", async (route) => {
    requests.push(new URL(route.request().url()).pathname);
    await original.promise;
    await route.continue();
  });
  await page.goto(server.resolvedUrls.local[0] + "?playtest=explore", {
    waitUntil: "commit",
  });
  await page
    .locator('link[href*="/assets/scene-"]')
    .first()
    .waitFor({ state: "attached" });
  assert.equal(await page.locator('link[href*="/assets/scene-"]').count(), 2);
  const out = page.getByRole("button", { name: "Maplewilds", exact: true });
  const home = page.getByRole("button", { name: "Home", exact: true });
  await out.waitFor();
  assert.equal(
    await page.evaluate(() => window.ground() instanceof HTMLCanvasElement),
    true,
  );
  assert.ok(requests.includes("/art/vale-town.webp"));
  assert.ok(!requests.includes("/art/maplevale.webp"), "HUD uses thumbnail");
  assert.ok(
    !requests.some((p) =>
      /room-(hall|tower|forge|market)|vale-(Deepwood|Ridge|Crossroads)/.test(p),
    ),
  );
  await out.click();
  await home.waitFor();
  await page.locator("#travel-fade").waitFor({ state: "hidden" });
  const dimensions = () =>
    page.evaluate(() => [window.ground().width, window.ground().height]);
  assert.deepEqual(await dimensions(), [2340, 1520]);
  assert.ok(requests.includes("/art/vale-Outskirts.webp"));
  original.resolve();
  await page.waitForFunction(() =>
    window.ground()?.src?.endsWith("/art/vale-Outskirts.webp?terrain=2"),
  );
  assert.deepEqual(await dimensions(), [2340, 1520]);
  await home.click();
  await out.waitFor();
  await page.waitForFunction(() =>
    window.ground()?.src?.endsWith("/art/vale-town.webp?terrain=2"),
  );
  assert.deepEqual(failures, []);
  console.log(
    "Painted previews, crossing without originals, full detail restoration, return travel passed.",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
