// Run with PORT=5294 node --import tsx worksite-preview.mjs.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const phone of [false, true]) {
    const viewport = phone
      ? { width: 390, height: 844 }
      : { width: 1280, height: 760 };
    const page = await browser.newPage({
      viewport,
      hasTouch: phone,
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const shot = (name) =>
      page.screenshot({ path: "/tmp/sites-" + name + ".png" });
    const url = "http://127.0.0.1:" + (process.env.PORT || 5174);
    await page.goto(url + "/?playtest=crowded-sites");
    const markers = page.locator(".worksite:visible");
    const partial = page.locator('.worksite[data-site="work-4"]');
    const tip = page.locator("#worksite-tip");
    await partial.waitFor();
    await shot(phone ? "mobile" : "desktop");
    assert.equal(await markers.count(), 4);
    assert.equal(await page.locator(".worksite.tracked").count(), 1);
    assert.equal(await tip.isVisible(), false);
    const positions = await markers.evaluateAll((list) =>
      list.map((el) => {
        const r = el.getBoundingClientRect();
        return {
          x: r.x,
          y: r.y,
          width: r.width,
          height: r.height,
          icon: el.querySelector("img").offsetWidth,
          text: el.textContent,
          clickable:
            el ===
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2),
        };
      }),
    );
    for (const [i, a] of positions.entries()) {
      assert.equal(a.text, "");
      assert.ok(a.clickable, JSON.stringify(a));
      assert.ok(a.width >= (phone ? 44 : 32) && a.icon <= 26);
      for (const b of positions.slice(i + 1))
        assert.ok(
          Math.abs(a.x - b.x) >= a.width || Math.abs(a.y - b.y) >= a.height,
        );
    }
    assert.equal(
      await partial.evaluate((b) => b.style.getPropertyValue("--complete")),
      "50%",
    );
    if (!phone) {
      await partial.hover();
      await tip.waitFor();
      assert.match(await tip.innerText(), /3\/6/);
      await shot("hover");
      await page.mouse.move(3, 3);
      await tip.waitFor({ state: "hidden" });
      await page.keyboard.press("Tab");
      await partial.focus();
      await tip.waitFor();
      await page.keyboard.press("Escape");
      await tip.waitFor({ state: "hidden" });
      await partial.click();
    } else await partial.tap();
    await tip.waitFor();
    const rect = await tip.boundingBox();
    assert.ok(
      rect &&
        rect.x >= 0 &&
        rect.x + rect.width <= viewport.width &&
        rect.y >= 0 &&
        rect.y + rect.height <= viewport.height,
    );
    await shot(phone ? "tap" : "click");
    await page.locator('.worksite.hammer[data-site="work-4"]').waitFor();
    await page.waitForFunction(() =>
      document.querySelector("#worksite-tip").textContent.includes("6/6"),
    );
    if (phone) await tip.waitFor({ state: "hidden", timeout: 10000 });
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "Desktop and touch worksite markers, partial delivery, hover, focus, Escape and live details passed.",
  );
} finally {
  await browser.close();
}
