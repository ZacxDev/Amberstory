import { observeTargets, strikeSprite } from "./scripts/combat-browser.mjs";
// PORT=5174 node --import tsx trails-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(18000);
const errors = [];
await observeTargets(page);
page.on("pageerror", (e) => {
  console.error(e);
  errors.push(e.message);
});
const go = (name) =>
  page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + name,
  );
const shot = (name) => page.screenshot({ path: "/tmp/trail-" + name + ".png" });
try {
  await go("explore");
  const out = page
    .locator(".trail-sign.guided:visible, .expedition:visible")
    .filter({ hasText: "Maplewilds" });
  await out.click();
  const home = page.locator(".door:visible").filter({ hasText: "Home" });
  await home.waitFor();
  await home.hover();
  await page.waitForTimeout(500);
  assert.ok(await home.locator("b").isVisible());
  assert.equal(await page.locator("#control-tip:popover-open").count(), 0);
  await shot("arrival");
  await home.click();
  await out.waitFor();
  await go("loot");
  const chest = page.locator('[data-cache="cache-trail"]:visible');
  await chest.waitFor();
  assert.equal(await chest.textContent(), "");
  await shot("chest");
  await page.evaluate(() => {
    window.framesSeen = [];
    const button = document.querySelector('[data-cache="cache-trail"]');
    const record = () => window.framesSeen.push(button.dataset.lid);
    record();
    new MutationObserver(record).observe(button, {
      attributes: true,
      attributeFilter: ["data-lid"],
    });
  });
  await chest.click();
  await page.locator("[data-loot]").waitFor();
  await shot("slots");
  const poses = await page.evaluate(() =>
    Array.from(new Set(window.framesSeen)),
  );
  assert.ok(poses.includes("closed") && poses.includes("open"), poses.join());
  console.log("Observed lid positions", poses);
  await go("duel");
  const enemy = page.locator(".enemy-health[data-enemy]:visible").first();
  await page.waitForFunction(() => window.enemyCenter?.("m0"));
  assert.equal(await enemy.count(), 0);
  await strikeSprite(page);
  await enemy.waitFor();
  assert.doesNotMatch(await enemy.innerText(), /HP/);
  assert.equal(
    await enemy.evaluate((el) => getComputedStyle(el, "::after").height),
    "4px",
  );
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll(".enemy-health[data-enemy]")).some(
      (el) => parseFloat(el.style.getPropertyValue("--health")) < 100,
    ),
  );
  await shot("fight");
  await go("cart");
  await page.locator("#playtest-bar").waitFor();
  await shot("shop");
  assert.deepEqual(errors, []);
  console.log(
    "Trail round trip, lid animation, chest window and enemy health reduction passed",
  );
} catch (e) {
  await shot("failed");
  throw e;
} finally {
  await browser.close();
}
