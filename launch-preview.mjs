// A private Chromium context, no real profiles. Compare to a saved dist by
// passing BASELINE=1 and DIST=/path/to/old/dist. No credentials or bodies logged.
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { gamePolicy, staticFile } from "./static-files.ts";
import assert from "node:assert/strict";

const root = resolve(process.env.DIST || "dist");
const baseline = !!process.env.BASELINE;
const server = createServer((req, res) => {
  res.setHeader("Content-Security-Policy", gamePolicy);
  if (req.url === "/game-events") return res.writeHead(204).end();
  if (req.url === "/api/config") return res.end("{}");
  staticFile(root, new URL(req.url, "http://localhost").pathname, req, res);
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const rate of (process.env.MBPS || "10,2,0").split(",").map(Number)) {
    const context = await browser.newContext({
      viewport: { width: 1180, height: 800 },
    });
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(180000);
    const session = await context.newCDPSession(page);
    await session.send("Network.enable");
    if (rate)
      await session.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: 100,
        downloadThroughput: rate * 125000,
        uploadThroughput: 125000,
      });
    await page.addInitScript(() => {
      performance.setResourceTimingBufferSize(4000);
      localStorage.setItem("maple.diagnostics", "off");
      localStorage.setItem("maple.playtest.1.named.sentinel", "unchanged");
      const observer = new MutationObserver(() => {
        if (
          !document.querySelector("footer [data-op=build]") ||
          !document.querySelector("main canvas")
        )
          return;
        performance.mark("hud");
        observer.disconnect();
      });
      observer.observe(document, { subtree: true, childList: true });
    });
    async function launch(mode) {
      await page.goto(origin, { waitUntil: "commit" });
      await page.waitForFunction(
        () => performance.getEntriesByName("hud").length > 0,
      );
      const stats = await page.evaluate(() => {
        const time = (name) =>
          Math.round(performance.getEntriesByName(name)[0]?.startTime || 0);
        const entries = performance
          .getEntriesByType("resource")
          .filter((r) => r.responseEnd <= time("hud") + 1);
        return {
          hud: time("hud"),
          playable: time("amberstory:playable"),
          requests: entries.length,
          bytes: entries.reduce((n, r) => n + r.transferSize, 0),
        };
      });
      if (await page.locator('[data-op="wear"]').count())
        await page.locator('[data-op="wear"]').click();
      await page.keyboard.press("i");
      await page.locator("dialog[open] .inventory-grid").waitFor();
      const result = await page.evaluate(() => [
        localStorage["maple.playtest.1.named.sentinel"],
        performance.getEntriesByName("amberstory:first-input").length,
      ]);
      console.log(JSON.stringify({ mode, rate, ...stats, errors }));
      assert.equal(result[0], "unchanged");
      assert.deepEqual(errors, []);
      if (!baseline) {
        assert.ok(stats.playable > 0 && result[1] > 0);
        // On loopback optional full-resolution art may finish before the HUD.
        if (rate) assert.ok(stats.bytes < 2200000, "Startup transfer exceeds 2.2 MB");
      }
    }
    await launch("cold");
    if (!rate && !baseline) {

      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await context.setOffline(true);
      await launch("offline");
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
