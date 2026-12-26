// PORT=5997 node --import tsx accord-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: 810 },
      hasTouch: width < 500,
    });
    const errors = [];
    page.setDefaultTimeout(18000);
    page.on("pageerror", (e) => errors.push(e.message));
    const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
    const click = async (k) => (width < 500 ? op(k).tap() : op(k).click());
    const read = () =>
      page.evaluate((k) => {
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[k]).world;
      }, activeKey);
    await page.addInitScript((prefix) => {
      localStorage["maple.world.7"] = "keep";
      localStorage[prefix + "sample"] = "prior";
    }, namedPrefix);
    try {
      await page.goto(
        "http://127.0.0.1:" +
          (process.env.PORT || 5174) +
          "/?playtest=social-treaty",
      );
      await page.locator("#playtest-bar").waitFor();
      await click("diplomacy");
      await op("accord:trade:1").waitFor();
      assert.ok(await op("accord:defense:1").isDisabled());
      await click("accord:trade:1");
      await op("endAccord:trade:1").waitFor();
      const state = await read();
      assert.ok(
        state.diplomacy.treaties.some((t) => t.kind === "trade" && t.active),
      );
      await click("trade::1");
      const traded = await read();
      assert.equal(
        traded.players[0].storage.wood,
        state.players[0].storage.wood + 11,
      );
      assert.equal(
        traded.players[1].storage.wood,
        state.players[1].storage.wood - 11,
      );
      await click("gift::1");
      await click("accord:defense:1");
      await op("endAccord:defense:1").waitFor();
      assert.ok(await op("attack::1").isDisabled());
      const modal = page.locator("dialog[open]");
      assert.ok(
        await modal.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
      );
      await page.screenshot({ path: "/tmp/accord-" + width + ".png" });
      await click("endAccord:trade:1");
      await op("accord:trade:1").waitFor();
      const after = await read();
      assert.deepEqual(
        after.diplomacy.treaties.map((t) => t.kind),
        ["defense"],
      );
      assert.equal(after.players[0].gold, state.players[0].gold - 20);
      assert.deepEqual(
        await page.evaluate(
          (prefix) => [
            localStorage["maple.world.7"],
            localStorage[prefix + "sample"],
          ],
          namedPrefix,
        ),
        ["keep", "prior"],
      );
      assert.deepEqual(errors, []);
      console.log(
        width,
        "trade, gift, mutual defense, cancellation and isolation passed",
      );
    } catch (err) {
      await page.screenshot({ path: "/tmp/accord-fail-" + width + ".png" });
      console.error(errors);
      throw err;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
