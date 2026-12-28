// node --import tsx avatar-loading-preview.mjs [production dist directory]
// Exercise slow and unavailable images without touching an existing browser.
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
  for (const brokenPacket of [false, true]) {
    const page = await browser.newPage({ serviceWorkers: "block" });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on("pageerror", (error) => {
      errors.push(error.message);
      console.error(error.message);
    });
    const waitForMark = (name) =>
      page.waitForFunction(
        (name) =>
          performance.getEntriesByName("amberstory:" + name, "mark").length,
        name,
      );
    await page.addInitScript(() => {
      localStorage["maple.diagnostics"] = "off";
      localStorage["maple.world.7"] = "campaign";
      localStorage["maple.playtest.1.named.startup"] = "named";
    });
    const release = Promise.withResolvers();
    let originals = 0;
    await page.route("**/art/avatar-*.webp", async (route) => {
      originals++;
      if (!brokenPacket) await release.promise;
      await route.continue();
    });
    if (brokenPacket) {
      await page.route("**/assets/wardrobe-*.json", (route) =>
        route.fulfill({ status: 503, body: "Temporarily unavailable" }),
      );
    }
    await page.goto(server.resolvedUrls.local[0] + "?playtest=explore", {
      waitUntil: "commit",
    });
    await waitForMark("playable");
    await waitForMark("world-visible");
    assert.equal(await page.locator("#launch-status").count(), 0);
    const previewed = await page.evaluate(
      () =>
        performance.getEntriesByName("amberstory:avatar-preview").length > 0,
    );
    assert.equal(previewed, !brokenPacket);
    await page.keyboard.press("i");
    await page.locator('dialog[open][data-panel="inventory"]').waitFor();
    await waitForMark("first-input");
    assert.ok(originals > 0);
    release.resolve();
    await waitForMark("avatar-restored");
    await page.keyboard.press("Escape");
    await page.locator("dialog[open]").waitFor({ state: "hidden" });
    assert.deepEqual(
      await page.evaluate(() => [
        localStorage["maple.world.7"],
        localStorage["maple.playtest.1.named.startup"],
      ]),
      ["campaign", "named"],
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "Avatar previews, input before original sheets, full restoration, failed packet fallback and save isolation passed.",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
