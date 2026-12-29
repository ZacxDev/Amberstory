// PORT=5174 node --import tsx settings-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world } from "./world.ts";
import { activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const errors = [];
  const page = await browser.newPage({
    viewport: { width: 1240, height: 810 },
  });
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && r.url().includes("/art/")) errors.push(r.url());
  });
  const w = world(5174, true);
  w.players[0].customized = true;
  await page.addInitScript(
    ([data, named]) => {
      localStorage["maple.world.7"] ??= data;
      localStorage[named + "retained"] ??= "untouched";
      const interval = window.setInterval;
      window.setInterval = (fn, n, ...rest) => {
        if (n === 50) {
          window.advance = fn;
          return 0;
        }
        return interval(fn, n, ...rest);
      };
    },
    [JSON.stringify(w), namedPrefix],
  );
  const origin = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/";
  const read = (n = 1, run = false) =>
    page.evaluate(
      ([count, key]) => {
        for (let i = 0; i < count; i++) window.advance();
        window.dispatchEvent(new Event("pagehide"));
        const value = JSON.parse(localStorage[key]);
        return (value.world ?? value).t;
      },
      [n, run ? activeKey : "maple.world.7"],
    );
  const visibility = (hidden) =>
    page.evaluate((hidden) => {
      Object.defineProperty(document, "hidden", {
        value: hidden,
        configurable: true,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    }, hidden);
  const panel = (k) =>
    page.locator('dialog[open][data-panel="' + k + '"]').waitFor();
  const op = (k) =>
    page
      .locator('[data-op="' + k + '"]:visible')
      .first()
      .click();
  const press = (k) => page.keyboard.press(k);
  const ready = () => page.locator("header [data-op=settings]").waitFor();
  await page.goto(origin);
  await ready();
  const initial = await read();
  await press("i");
  await panel("inventory");
  assert.equal(await read(4), initial + 4);
  await press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await press("Escape");
  await panel("settings");
  assert.equal(await read(60), initial + 4);
  await page.screenshot({ path: "/tmp/amber-settings.png" });
  await op("controls");
  await panel("controls");
  assert.equal(await read(20), initial + 4);
  await press("Escape");
  await panel("settings");
  await page.locator('dialog[open] a[href="/atlas"]').waitFor();
  assert.equal(await read(10), initial + 4);
  assert.equal(await page.getByText("How to play").count(),0);
  assert.equal(await page.getByText("Launch timings").count(),0);
  assert.equal(await page.locator('.game-settings [data-op=online]').count(),1);
  await page.locator('.game-settings [data-op=online]').click();
  await page.locator("#multiplayer[open]").waitFor();
  await page.locator('#multiplayer [data-op=dismiss]').click();
  await panel("settings");
  await op("creator");
  await panel("creator");
  assert.equal(await page.locator('dialog[data-panel=creator] [data-op=online]').count(),0);
  await press("Escape");
  await panel("settings");
  await page.locator('[data-settings-tab=preferences]').click();
  await op("music");
  await page.locator("[data-volume=effects]").fill("35");
  await op("adjustZoom:in");
  assert.deepEqual(
    await page.evaluate(() => [
      localStorage["maple.music"],
      localStorage["maple.volume.effects"],
      Math.round(Number(localStorage["maple.zoom"]) * 100),
    ]),
    ["off", "35", 114],
  );
  await page.setViewportSize({ width: 360, height: 760 });
  await page.screenshot({ path: "/tmp/amber-settings-phone.png" });
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await op("saveResume");
  assert.equal(await read(5), initial + 9);
  await press("o");
  await panel("settings");
  await press("Escape");
  assert.equal(await read(2), initial + 11);
  await visibility(true);
  assert.equal(await read(10), initial + 11);
  await visibility(false);
  await page.locator("#return-to-game[open]").waitFor();
  assert.equal(await read(10), initial + 11);
  await page.locator("#return-to-game button").click();
  assert.equal(await read(1), initial + 12);
  await op("settings");
  await panel("settings");
  await op("closeSettings");
  assert.equal(await read(1), initial + 13);
  await page.goto(origin + "?playtest=build");
  await page.locator("#playtest-bar").waitFor();
  const at = await read(1, true);
  await press("Escape");
  await panel("settings");
  assert.equal(await read(5,true), at);
  assert.equal(await page.locator("[data-op=saveResume]").count(), 0);
  await op("closeSettings");
  assert.equal(await read(5,true),at+5);
  assert.equal(
    await page.evaluate((key) => localStorage[key + "retained"], namedPrefix),
    "untouched",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Settings, nested solo pause, resume, hidden tabs, volume, zoom, phone layout and playtest isolation passed",
  );
} finally {
  await browser.close();
}
