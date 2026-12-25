// PORT=5174 node --import tsx hover-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const w = world(5174, true),
    p = w.players[0];
  p.customized = true;
  withTools(p);
  p.bag = [
    { id: "scout", amount: 1 },
    { id: "sailorCap", amount: 1 },
    { id: "trail", amount: 1 },
  ];
  const page = await browser.newPage();
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    (w) => (localStorage["maple.world.7"] = JSON.stringify(w)),
    w,
  );
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174) + "/");
  await page.locator("footer [data-op=inventory]").click();
  for (const width of [1360, 960, 740, 390]) {
    await page.setViewportSize({ width, height: 820 });
    for (const key of [
      '[data-cell="0"]',
      '[data-cell="2"]',
      '[data-tool-slot="axe"]',
    ]) {
      const node = page.locator(key).first();
      await node.hover();
      const tip = page.locator(".gear-tooltip");
      await tip.waitFor();
      const a = await node.boundingBox(),
        b = await tip.boundingBox();
      assert.ok(
        b.x >= 5 &&
          b.y >= 5 &&
          b.x + b.width <= width - 5 &&
          b.y + b.height <= 815,
      );
      assert.ok(
        b.x + b.width <= a.x - 7 ||
          a.x + a.width <= b.x - 7 ||
          b.y + b.height <= a.y - 7 ||
          a.y + a.height <= b.y - 7,
        JSON.stringify({ key, width, a, b }),
      );
      if (key.includes('"0"'))
        await page.screenshot({
          path: "/tmp/inventory-hover-" + width + ".png",
        });
      await page.mouse.move(5, 5);
    }
    console.log(width, "worn item and pack hover passed");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
