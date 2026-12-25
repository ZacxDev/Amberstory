import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";
import { site } from "./world.ts";
import { tanTicks } from "./tanning.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: mobile ? 360 : 1260, height: 780 },
      hasTouch: mobile,
    });
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const run = preset("build"),
      p = run.world.players[0];
    p.buildings.push({ ...site("rack", 0, 0), uid: p.nextSite++ });
    p.hide = 2;
    p.rawSinew = 1;
    await page.addInitScript(
      ([key, data]) => {
        localStorage[key] = data;
        const timer = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.step = fn;
            return 0;
          }
          return timer(fn, ms, ...args);
        };
      },
      [activeKey, encodeRun(run)],
    );
    const advance = (n) =>
      page.evaluate(
        ([n, key]) => {
          for (let i = 0; i < n; i++) window.step();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world.players[0];
        },
        [n, activeKey],
      );
    const item = (id) =>
      page.locator('.pack-pane .cell[data-item="' + id + '"]').first();
    const slot = page.locator("[data-rack]");
    const shot = (phase) =>
      page.screenshot({ path: "/tmp/rack-" + mobile + "-" + phase + ".png" });
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
    );
    await page.getByRole("button", { name: "Open rack", exact: true }).click();
    await advance(10);
    await slot.waitFor();
    assert.equal(await item("hide").getAttribute("data-fit"), "true");
    assert.equal(await item("rawSinew").getAttribute("data-fit"), "true");
    assert.equal(await item("wood").getAttribute("data-fit"), "false");
    await shot("empty");
    await item("wood").click({ modifiers: ["Shift"] });
    assert.equal((await advance(1)).buildings.at(-1).batch, undefined);
    if (mobile) {
      await item("hide").tap();
      await slot.tap();
    } else await item("hide").dragTo(slot);
    assert.equal((await advance(4)).hide, 1);
    await page.locator('[data-motion="tan"]').waitFor();
    await shot("tanning");
    await advance(tanTicks);
    await page.locator('[data-op="takeRack"]').click();
    assert.equal((await advance(1)).leather, 1);
    if (mobile) {
      await item("rawSinew").tap();
      await slot.tap();
    } else await item("rawSinew").click({ modifiers: ["Shift"] });
    assert.equal((await advance(8)).rawSinew, 0);
    await page.locator('[data-motion="dry"]').waitFor();
    await shot("drying");
    await page.locator('dialog[open] [data-op="close"]').first().click();
    await page.keyboard.down("d");
    await advance(24);
    await page.keyboard.up("d");
    const marker = page.locator("#places .production.rack-progress");
    await marker.locator("[data-material=driedSinew]").waitFor();
    assert.equal(await marker.textContent(), "");
    assert.equal(
      await marker.evaluate((el) => getComputedStyle(el, "::before").content),
      "none",
    );
    await shot("world");
    assert.deepEqual(errors, []);
    console.log(
      "Rack gestures, filters, animations and badge passed",
      mobile ? "phone" : "desktop",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
