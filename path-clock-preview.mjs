import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const failure of [false, true]) {
    const page = await browser.newPage({
      viewport: failure
        ? { width: 390, height: 800 }
        : { width: 992, height: 1150 },
    });
    page.setDefaultTimeout(18000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    if (failure) await page.route("**/midnight.webp", (r) => r.abort());
    const run = preset("midnight");
    run.world.t = 36000 + 29998;
    run.paused = false;
    await page.addInitScript(
      ([k, s]) => {
        localStorage[k] ??= s;
        const timer = setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.sim = fn;
            return 0;
          }
          return timer(fn, ms, ...args);
        };
      },
      [activeKey, encodeRun(run)],
    );
    const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
    await page.goto(url);
    const clock = page.locator("#world-clock .dial");
    const step = (n) =>
      page.evaluate((n) => {
        for (let i = 0; i < n; i++) window.sim();
      }, n);
    await clock.locator("img[src$='moon.webp']").waitFor({ state: "attached" });
    const dial = await clock.elementHandle();
    await step(3);
    const face = failure ? "svg" : "img[src$='midnight.webp']";
    await clock.locator("img[src$='moon.webp']").waitFor({ state: "attached" });
    await step(30);
    assert.ok(await dial.evaluate((e) => e.isConnected));
    await page.locator("#world-clock [data-op=calendar]").click();
    await page.locator(".calendar-banner " + face).waitFor();
    assert.equal(
      await page
        .locator("#world-clock img,.calendar-banner img")
        .evaluateAll((imgs) => imgs.some((i) => !i.naturalWidth)),
      false,
    );
    await page.screenshot({
      path: "/tmp/maple-night-" + (failure ? "fallback" : "normal") + ".png",
    });
    if (!failure) {
      await page.goto(url + "=crossing-exits");
      await page.locator("#playtest-bar").waitFor();
      await page
        .locator("#places")
        .locator('.trail-sign[aria-label="Willowfen"]')
        .first()
        .evaluate((el) => el.click());
      await step(75);
      const zone = await page.evaluate((k) => {
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[k]).world.players[0].zone;
      }, activeKey);
      assert.equal(zone, "Willowfen");
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "Exact exit, deep night change, calendar and missing texture fallback passed.",
  );
} finally {
  await browser.close();
}
