// Read only intercepted events in an isolated browser. No reports or saves reach
// the operator's existing game server.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
import { gameSnapshots } from "./game-reader.ts";
import { formatEvent } from "./event-log.ts";

const server = await preview({
  build: { outDir: process.argv[2] || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const b = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await b.newPage({
    serviceWorkers: "block",
    viewport: { width: 1220, height: 830 },
  });
  const errors = [],
    rows = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("**/game-events", async (route) => {
    const batch = route.request().postDataJSON();
    if (batch[0]?.event === "game-v1") rows.push(...batch.map(formatEvent));
    await route.fulfill({ status: 204 });
  });
  await page.addInitScript((prefix) => {
    Object.defineProperty(navigator, "webdriver", { get: () => false });
    localStorage["maple.world.7"] = "kept";
    localStorage[prefix + "AI"] = "kept";
    localStorage["maple.diagnostics"] = "off";
  }, namedPrefix);
  await page.goto(server.resolvedUrls.local[0] + "?playtest=fresh", {
    waitUntil: "commit",
  });
  await page.locator("#playtest-bar").waitFor();
  await page.keyboard.press("y");
  const details = page.locator("dialog[open] .rival-panel");
  if (!(await details.evaluate((el) => el.open)))
    await details.locator("summary").click();
  await details.locator("article").first().waitFor();
  assert.match(await details.innerText(), /Willowmere/);
  assert.match(await details.innerText(), /Supplies held/);
  assert.equal(rows.length, 0);
  await page.evaluate(() => {
    localStorage.removeItem("maple.diagnostics");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  for (let i = 0; !rows.length && i < 50; i++) await page.waitForTimeout(100);
  const reports = gameSnapshots(rows.join(""));
  assert.equal(reports.length, 1);
  assert.equal(reports[0].mode, "playtest");
  assert.equal(reports[0].forest.floor, 86);
  assert.ok(reports[0].rivals[0].intent);
  assert.doesNotMatch(
    JSON.stringify(reports),
    /\.named|bag|gearChest|token|session|seed/,
  );
  await page.waitForTimeout(1200);
  assert.ok(await details.locator("article").first().isVisible());
  await page.screenshot({ path: "/tmp/amber-rival-panel.png" });
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 390, height: 780 });
  await page.keyboard.press("m");
  if (!(await details.evaluate((el) => el.open)))
    await details.locator("summary").click();
  await details.locator("article").first().waitFor();
  assert.ok(
    await details.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  assert.deepEqual(
    await page.evaluate(
      ([active, prefix]) => [
        !!localStorage[active],
        localStorage[prefix + "AI"],
        localStorage["maple.world.7"],
      ],
      [activeKey, namedPrefix],
    ),
    [true, "kept", "kept"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Live decisions, narrow layout, opt-in recorder delivery, session isolation and private projection passed.",
  );
} finally {
  await b.close();
  server.httpServer.close();
}
