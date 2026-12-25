import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ hasTouch: true });
  page.setDefaultTimeout(45000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=fresh",
  );
  const bag = page.locator('footer [data-op="inventory"]');
  const arrow = page.locator("#character-arrow");
  const menu = page.locator("#character-tabs");
  const dialog = page.locator("dialog[open][data-panel=inventory]");
  const close = () => dialog.locator('[data-op="close"]').first().click();
  await bag.waitFor();
  for (const width of [1360, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 780 });
    const click = (loc) => (width < 600 ? loc.tap() : loc.click());
    const items = await page
      .locator("footer button:has(b)")
      .evaluateAll((nodes) =>
        nodes.map((n) => {
          const r = n.getBoundingClientRect(),
            t = n.querySelector("b").getBoundingClientRect();
          return [r.left, r.right, t.left, t.right];
        }),
      );
    assert.equal(items.length, 6);
    assert.ok(
      items.every(
        ([l, r, a, b]) => l >= 0 && r <= width && a >= l - 1 && b <= r + 1,
      ),
      JSON.stringify(items),
    );
    assert.equal(
      await page.locator("header .stock, footer [data-op=skills]").count(),
      0,
    );
    await click(bag);
    await dialog.locator("h2 .character-gold").waitFor();
    assert.match(await dialog.locator("h2").innerText(), /Character/);
    assert.equal(await dialog.locator("[data-op=shop]").count(), 0);
    const tabs = await dialog
      .locator(".bag-tabs button")
      .evaluateAll((nodes) => nodes.map((n) => n.getAttribute("aria-label")));
    await close();
    await click(arrow);
    await menu.waitFor();
    await menu.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    const bounds = await menu.boundingBox();
    assert.ok(
      bounds.y + bounds.height <= (await arrow.boundingBox()).y &&
        bounds.x >= 0 &&
        bounds.x + bounds.width <= width,
    );
    assert.deepEqual(await menu.locator("button").allTextContents(), tabs);
    await page.screenshot({ path: "/tmp/character-nav-" + width + ".png" });
    await click(menu.locator('[data-op="characterTab:skills"]'));
    await dialog.locator("[data-view=skills] .weapon-skill").first().waitFor();
    await page.screenshot({ path: "/tmp/character-skills-" + width + ".png" });
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
    await click(dialog.locator(".bag-tabs [data-op=bags]"));
    await dialog.locator("[data-view=bags]").waitFor();
    await close();
    console.log("Character tabs passed at", width);
  }
  for (const [key, view] of [
    ["k", "skills"],
    ["c", "bags"],
    ["x", "crafting"],
  ]) {
    await page.keyboard.press(key);
    await dialog.locator('[data-view="' + view + '"]').waitFor();
  }
  await page.keyboard.press("Escape");
  await arrow.click();
  await page.keyboard.press("Escape");
  await menu.waitFor({ state: "hidden" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
