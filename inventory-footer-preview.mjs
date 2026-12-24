import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ hasTouch: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=fresh",
  );
  const bag = page.locator('footer [data-op="inventory"]');
  await bag.waitFor();
  for (const width of [1360, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 780 });
    const items = await page.locator("footer button").evaluateAll((nodes) =>
      nodes.map((n) => {
        const r = n.getBoundingClientRect(),
          t = n.querySelector("b").getBoundingClientRect();
        return [r.left, r.right, t.left, t.right];
      }),
    );
    assert.equal(items.length, 7);
    assert.ok(
      items.every(
        ([l, r, a, b]) => l >= 0 && r <= width && a >= l - 1 && b <= r + 1,
      ),
      JSON.stringify(items),
    );
    await page.screenshot({ path: "/tmp/weapons-footer-" + width + ".png" });
    await (width < 600 ? bag.tap() : bag.click());
    await page.locator("dialog[open][data-panel=inventory]").waitFor();
    await page.locator("dialog[open] [data-op=close]").first().click();
  }
  assert.deepEqual(errors, []);
  console.log("Inventory opens at all four widths");
} finally {
  await browser.close();
}
