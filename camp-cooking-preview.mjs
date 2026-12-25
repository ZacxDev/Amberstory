import { beginPart, holdPart } from "./component-preview-helper.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";
import { command } from "./world.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      hasTouch: phone,
      viewport: phone
        ? { width: 320, height: 760 }
        : { width: 1250, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const run = preset("build"),
      p = run.world.players[0];
    Object.assign(p, { rawMeat: 2, flintStone: 1, wood: 5, fiber: 2 });
    command(run.world, p, { op: "placeLight", key: "campfire", x: 0, y: 65 });
    const food = p.food;
    await page.addInitScript(
      ([data, key, prefix]) => {
        localStorage[key] = data;
        localStorage["maple.world.7"] = "untouched";
        localStorage[prefix + "camp"] = "original";
        const old = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.step = fn;
            return 0;
          }
          return old(fn, ms, ...args);
        };
      },
      [encodeRun(run), activeKey, namedPrefix],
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
    const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
    );
    await page.locator("#playtest-bar").waitFor();
    await advance(1);
    await page.keyboard.press("x");
    await op("campCraft:huntingKnife").waitFor();
    const initial = op("campCraft:huntingKnife");
    await initial.scrollIntoViewIfNeeded();
    const before = await initial.boundingBox();
    const stop = await beginPart(page, "campCraft:huntingKnife", phone);
    await advance(15);
    assert.deepEqual(
      await op("holdComponent:huntingKnife").boundingBox(),
      before,
    );
    const knife = await advance(45);
    await stop();
    assert.equal(knife.huntingKnife, 20);
    const roast = op("campCraft:food");
    await roast.scrollIntoViewIfNeeded();
    const box = await roast.boundingBox();
    const release = await beginPart(page, "campCraft:food", phone);
    const working = await advance(32);
    assert.equal(working.craft?.elapsed, 32);
    assert.equal(working.rawMeat, 2);
    await release();
    assert.equal((await advance(12)).craft?.elapsed, 32);
    const resume = op("holdComponent:food");
    assert.deepEqual(await resume.boundingBox(), box);
    await page.screenshot({ path: "/tmp/amber-cooking-" + phone + ".png" });
    const meal = await holdPart(
      page,
      "holdComponent:food",
      () => advance(48),
      phone,
    );
    assert.equal(meal.rawMeat, 1);
    assert.equal(meal.food, food + 2);
    assert.equal(meal.craft, null);
    assert.deepEqual(
      await page.evaluate(
        (prefix) => [
          localStorage["maple.world.7"],
          localStorage[prefix + "camp"],
        ],
        namedPrefix,
      ),
      ["untouched", "original"],
    );
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      phone ? "Phone" : "Desktop",
      "campfire cooking, knife crafting and stationary hold passed",
    );
  }
} finally {
  await browser.close();
}
