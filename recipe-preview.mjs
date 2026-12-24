// PORT=5174 node --import tsx recipe-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  for (const [scene, tab, item, label, width] of [
    ["splitting", "crafting", "axe", "Damage with skill", 1360],
    ["forge", "workshop", "beret", "distinct bonuses", 390],
    ["bronzework", "bagView:industry", "copperFlail", "Damage with skill", 390],
    ["supply", "townPage:armory", "kit-basket", "Resident equipment", 1360],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      hasTouch: true,
    });
    page.setDefaultTimeout(18000);
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const run = preset(scene),
      p = run.world.players[0];
    run.paused = true;
    if (scene === "bronzework") {
      const b = p.buildings.find((b) => b.kind === "haft");
      Object.assign(p, { x: b.x, y: b.y + 54, activeWorkshop: b.uid });
    }
    await page.addInitScript(
      ([k, raw, old]) => {
        localStorage[k] = raw;
        localStorage["maple.world.7"] = "keep";
        localStorage[old] = "keep";
      },
      [activeKey, encodeRun(run), namedPrefix + "prior"],
    );
    const click = (k) =>
      page
        .locator('[data-op="' + k + '"]:visible')
        .first()
        .click();
    const img = page.locator('[data-recipe-preview="' + item + '"]').first();
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
    );
    await click(scene === "supply" ? "town" : "inventory");
    await click(tab);
    await img.scrollIntoViewIfNeeded();
    if (width < 500) await img.tap();
    else await img.hover();
    const preview = page.locator("#recipe-preview");
    await preview.waitFor();
    assert.match(await preview.innerText(), new RegExp(label));
    const bounds = await preview.boundingBox();
    assert.ok(
      bounds.x >= 0 &&
        bounds.y >= 0 &&
        bounds.x + bounds.width <= width &&
        bounds.y + bounds.height <= 800,
    );
    await page.screenshot({ path: "/tmp/recipe-preview-" + item + ".png" });
    await page.keyboard.press("Escape");
    await preview.waitFor({ state: "hidden" });
    await img.focus();
    if (!(await preview.isVisible())) await img.press("Enter");
    await preview.waitFor();
    const after = await page.evaluate(
      ([k, old]) => {
        window.dispatchEvent(new Event("pagehide"));
        const player = JSON.parse(localStorage[k]).world.players[0];
        return [
          player.gearSerial,
          player.lootSeed,
          player.armorySerial,
          localStorage[old],
          localStorage["maple.world.7"],
        ];
      },
      [activeKey, namedPrefix + "prior"],
    );
    assert.deepEqual(after, [
      p.gearSerial,
      p.lootSeed,
      p.armorySerial,
      "keep",
      "keep",
    ]);
    console.log(item, "passed");
    await page.close();
  }
  assert.deepEqual(errors, []);
} catch (e) {
  for (const ctx of browser.contexts())
    for (const page of ctx.pages()) {
      console.error((await page.locator("body").innerText()).slice(-750));
      await page.screenshot({ path: "/tmp/recipe-failure.png" });
    }
  throw e;
} finally {
  await browser.close();
}
