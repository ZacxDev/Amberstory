import { resumePlaytest } from "./scripts/playtest-controls.mjs";
// PORT=5174 node --import tsx night-watch-preview.mjs
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
import { activeKey, namedPrefix } from "./playtest.ts";
const b = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await b.newPage({
  viewport: { width: 1320, height: 860 },
  hasTouch: true,
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(25000);
const shot = (name) =>
  page.screenshot({ path: "/tmp/watch-" + name + ".jpg", quality: 88 });
const act = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const load = async (key) => {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + key,
  );
  await page.locator("#playtest-bar").waitFor();
};
const advance = (n) =>
  page.evaluate(
    ([k, n]) => {
      while (n-- > 0) window.advanceWatch();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[k]).world.players[0];
    },
    [activeKey, n],
  );
try {
  await page.addInitScript((named) => {
    localStorage["maple.world.7"] ??= "keep";
    localStorage[named] ??= "prior";
    const timer = window.setInterval;
    window.setInterval = (fn, ms, ...rest) => {
      if (ms === 50) {
        window.advanceWatch = fn;
        return 0;
      }
      return timer(fn, ms, ...rest);
    };
  }, namedPrefix + "nightwatch");
  await load("night-watch");
  await resumePlaytest(page);
  const fight = await advance(40);
  assert.equal(fight.residents[1].status, "Fighting unarmed");
  await page.locator(".broken-kit:visible").first().waitFor();
  await shot("unarmed");
  await page.keyboard.press("h");
  await page
    .locator(".watch-person")
    .filter({ hasText: /unarmed/ })
    .waitFor();
  await shot("defense");
  await page.setViewportSize({ width: 390, height: 780 });
  await shot("phone");
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await act("lighting");
  await page.locator("dialog[open][data-panel=lighting]").waitFor();
  await page.setViewportSize({ width: 1320, height: 860 });
  await load("last-stand");
  const fallen = await advance(245);
  assert.equal(fallen.rubble.length, 1);
  await page.locator("dialog[open][data-panel=death]").waitFor();
  await shot("fallen");
  const dawn = await advance(215);
  assert.equal(dawn.lastWatch.wounded.length, 2);
  assert.equal(dawn.lastWatch.destroyed.length, 1);
  await act("respawn");
  await advance(2);
  await page.locator(".ruin:visible").first().waitFor();
  await shot("ruins");
  await act("watchReport");
  await page.locator(".watch-report").waitFor();
  await shot("report");
  await act("askClear:tent:0");
  await page.locator(".clear-confirm").waitFor();
  await act("cancelClear");
  await act("rebuildSite:tent:0");
  const fixed = await advance(1);
  assert.equal(fixed.rubble.length, 0);
  assert.equal(fixed.residents.length, 2);
  assert.deepEqual(
    await page.evaluate(
      (n) => [localStorage["maple.world.7"], localStorage[n]],
      namedPrefix + "nightwatch",
    ),
    ["keep", "prior"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Guard fallback, warnings, phone HUD, death, dawn report, rubble confirmation and rebuild passed",
  );
} catch (e) {
  console.error(errors, (await page.locator("body").innerText()).slice(-650));
  await shot("error");
  throw e;
} finally {
  await b.close();
}
