// PORT=5174 node --import tsx travel-preview.mjs
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
import { activeKey, namedPrefix, decodeRun } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url =
  "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=explore";
try {
  for (const touch of [false, true]) {
    const page = await browser.newPage({
      viewport: touch
        ? { width: 390, height: 790 }
        : { width: 1360, height: 800 },
      hasTouch: touch,
      reducedMotion: touch ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.setDefaultTimeout(30000);
    const shot = (label) =>
      page.screenshot({
        path: "/tmp/road-" + (touch ? "phone" : "desk") + "-" + label + ".png",
      });
    await page.addInitScript((key) => {
      localStorage["maple.world.7"] = "untouched";
      localStorage[key] = "old";
      window.crossings = [];
      new MutationObserver((records) => {
        const fade = records.find((r) => r.target.id === "travel-fade")?.target;
        if (fade && !fade.hidden)
          window.crossings.push(fade.getAnimations({ subtree: true }).length);
      }).observe(document, {
        attributes: true,
        attributeFilter: ["hidden"],
        subtree: true,
      });
    }, namedPrefix + "journey");
    await page.goto(url);
    const out = page.getByRole("button", { name: "Maplewilds", exact: true });
    const home = page.getByRole("button", { name: "Home", exact: true });
    try {
      await out.waitFor();
      if (!touch) {
        assert.equal(await out.locator("b").isVisible(), false);
        await out.hover();
        await out.locator("b").waitFor();
        await page.mouse.move(10, 10);
        await out.focus();
        await out.locator("b").waitFor();
      }
      await shot("before");
      if (touch) await out.tap();
      else await page.keyboard.press("Enter");
      await home.waitFor();
      await page.locator("#travel-fade").waitFor({ state: "hidden" });
      await home.locator("b").waitFor();
      const tip = await home.locator("b").boundingBox();
      const journal = await page.locator("aside").boundingBox();
      assert.ok(
        tip &&
          journal &&
          (tip.x >= journal.x + journal.width ||
            tip.y >= journal.y + journal.height ||
            tip.y + tip.height <= journal.y),
      );
      await shot("home");
      if (touch) await home.tap();
      else await home.click();
      await out.waitFor();
      await page.locator("#travel-fade").waitFor({ state: "hidden" });
      const [raw, world, checkpoint, animations] = await page.evaluate(
        ([k, n]) => {
          window.dispatchEvent(new Event("pagehide"));
          return [
            localStorage[k],
            localStorage["maple.world.7"],
            localStorage[n],
            window.crossings,
          ];
        },
        [activeKey, namedPrefix + "journey"],
      );
      const p = decodeRun(raw).world.players[0];
      assert.equal(p.zone, p.name);
      assert.equal(world, "untouched");
      assert.equal(checkpoint, "old");
      assert.equal(animations.length, 2);
      assert.ok(animations.every((count) => (touch ? count === 0 : count > 0)));
      assert.deepEqual(errors, []);
      console.log(
        touch ? "Touch and reduced motion" : "Hover, keyboard and fades",
        "round trip passed",
      );
    } catch (e) {
      await shot("error");
      throw e;
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
}
