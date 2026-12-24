import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      hasTouch: phone,
      viewport: phone
        ? { width: 390, height: 780 }
        : { width: 1360, height: 820 },
      deviceScaleFactor: phone ? 1 : 0.8,
    });
    const errors = [];
    page.on("pageerror", (e) => {
      console.error(e);
      errors.push(e.message);
    });
    page.setDefaultTimeout(24000);
    await page.addInitScript((prefix) => {
      localStorage["maple.world.7"] = "prior";
      localStorage[prefix + "river"] = "keep";
      const old = window.setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms !== 50) return old(fn, ms, ...args);
        window.step = fn;
        return 0;
      };
    }, namedPrefix);
    const step = (n) =>
      page.evaluate(
        ([n, key]) => {
          for (let i = 0; i < n; i++) window.step();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world.players[0];
        },
        [n, activeKey],
      );
    const load = async (key) => {
      await page.goto(url + key);
      await page.locator("#playtest-bar").waitFor();
      await step(2);
      await page.waitForTimeout(850);
    };
    const press = (loc) => (phone ? loc.tap() : loc.click());
    const shot = (name) =>
      page.screenshot({
        path: "/tmp/terrain-" + (phone ? "phone-" : "desktop-") + name + ".png",
      });
    const flint = page
      .locator("#places .quest-target:visible")
      .filter({ hasText: "Pick flint" })
      .first();
    try {
      await load("riverbank");
      await flint.waitFor();
      await page.waitForTimeout(400);
      await shot("shore");
      await page.keyboard.press("F8");
      await press(page.locator(".terrain-toggle"));
      const panel = page.locator("#terrain-readout");
      await panel.getByText(/Moisture .*Depth/).waitFor();
      await panel.locator("select").selectOption("flint");
      await panel.locator("input").check();
      await shot("inspect");
      await press(panel.locator("button"));
      await press(flint);
      assert.equal((await step(40)).flintStone, 1);
      await page.reload();
      await page.locator("#playtest-bar").waitFor();
      assert.equal((await step(1)).flintStone, 1);
      await load("flint-trail");
      await shot("depleted");
      const out = page
        .locator(".trail-sign.guided:visible, .expedition:visible")
        .filter({ hasText: "Maplewilds" })
        .first();
      await press(out);
      assert.equal((await step(30)).zone, "Outskirts");
      await page.waitForTimeout(1050);
      await flint.waitFor();
      await shot("next");
      await press(flint);
      const trip = await step(190);
      assert.equal(trip.flintStone, 1);
      await shot("collected");
      assert.deepEqual(
        await page.evaluate(
          (prefix) => [
            localStorage["maple.world.7"],
            localStorage[prefix + "river"],
          ],
          namedPrefix,
        ),
        ["prior", "keep"],
      );
      assert.deepEqual(errors, []);
      console.log(
        phone ? "Phone" : "Desktop",
        "terrain, inspector, gathering, reload and regional flint passed",
      );
    } catch (e) {
      await shot("error");
      console.error((await page.locator("body").innerText()).slice(-650));
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
