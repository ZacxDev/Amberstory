// PORT=5174 node --import tsx axe-guide-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      viewport: phone
        ? { width: 390, height: 780 }
        : { width: 1280, height: 820 },
      deviceScaleFactor: phone ? 1 : 0.7,
      hasTouch: phone,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((prefix) => {
      localStorage["maple.world.7"] = "campaign";
      localStorage[prefix + "test"] = "saved";
      const timer = window.setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms !== 50) return timer(fn, ms, ...args);
        window.advance = fn;
        return 0;
      };
    }, namedPrefix);
    const step = (n) =>
      page.evaluate(
        ([n, key]) => {
          for (let i = 0; i < n; i++) window.advance();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world.players[0];
        },
        [n, activeKey],
      );
    const op = (id) => page.locator(`[data-op="${id}"]:visible`).first();
    const press = (loc) => (phone ? loc.tap() : loc.click());
    const click = (id) => press(op(id));
    const shot = (name) =>
      page.screenshot({
        path:
          "/tmp/axe-guide-" +
          (phone ? "phone" : "desktop") +
          "-" +
          name +
          ".png",
      });
    try {
      await page.goto(
        "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=fresh",
      );
      await page.locator("#playtest-bar").waitFor();
      await step(1);
      await click("inventory");
      await click("crafting");
      await op("openAxe").locator(".quest-cue").waitFor();
      await click("openAxe");
      await op("findPart:flintStone:1").locator(".quest-cue").waitFor();
      await click("findPart:flintStone:1");
      await step(1);
      const tracker = page.locator("#craft-tracker .gathering-guide");
      await tracker.waitFor();
      const mark = (label) =>
        page
          .locator("#places .quest-target:visible")
          .filter({ hasText: label })
          .first();
      await mark("Pick flint").waitFor();
      assert.equal(await mark("Pick branch").count(), 0);
      await shot("target");
      await press(mark("Pick flint"));
      assert.equal((await step(180)).flintStone, 1);
      const key = page.locator("#inventory-key:visible");
      await key.waitFor();
      await press(key);
      await page.locator('.axe-plan[data-slot="head"]').waitFor();
      await op("makeComponent:flake:1").waitFor();
      await step(1);
      await tracker.waitFor({ state: "hidden" });
      await shot("return");
      await click("axeSlot:cord");
      await click("findPart:fiber:2");
      await step(1);
      for (let i = 1; i <= 2; i++) {
        await press(mark("Gather grass"));
        assert.equal((await step(180)).fiber, i);
        assert.equal(await key.isVisible(), i === 2);
      }
      await click("viewRecipe");
      await page.locator('.axe-plan[data-slot="cord"]').waitFor();
      await op("makeComponent:plantCord:1").waitFor();
      await step(1);
      await tracker.waitFor({ state: "hidden" });
      await shot("cord");
      assert.deepEqual(
        await page.evaluate(
          (prefix) => [
            localStorage["maple.world.7"],
            localStorage[prefix + "test"],
          ],
          namedPrefix,
        ),
        ["campaign", "saved"],
      );
      assert.deepEqual(errors, []);
      console.log(
        phone ? "Phone" : "Desktop",
        "flint and fiber tracking, Inventory and guide returns passed",
      );
    } catch (e) {
      await shot("error");
      console.error(
        (await page.locator("body").innerText()).slice(-540),
        errors,
      );
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
