import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(20000);
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]')
    .first()
    .click();
// Force the normal pagehide save in this isolated browser context.
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
async function until(check) {
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    const p = await state();
    if (check(p)) return p;
    await page.waitForTimeout(70);
  }
  assert.fail("Movement condition timed out: " + check);
}
try {
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  for (const k of [
    "hair",
    "color",
    "eyes",
    "skin",
    "outfit",
    "accessory",
    "hat",
  ])
    await click("style:" + k + ":1");
  await click("wear");
  const saved = await state();
  assert.deepEqual(Object.values(saved.look), [1, 1, 1, 1, 1, 1, 1]);
  await page.mouse.move(930, 425);
  await page.mouse.down();
  const right = await until((p) => p.x > 45);
  await page.screenshot({ path: "/tmp/rightward.png" });
  await page.mouse.move(330, 430);
  await until((p) => p.x < right.x - 50);
  await page.screenshot({ path: "/tmp/leftward.png" });
  await page.mouse.up();
  const end = await until((p) => !p.target);
  await page.waitForTimeout(300);
  assert.equal((await state()).x, end.x);
  await page.keyboard.press("Shift");
  await page.keyboard.press("Shift");
  await until((p) => p.skills.fitness === 1 && p.x < end.x - 150);
  await page.locator('[data-op="jump"]:enabled').waitFor();
  await page.keyboard.press("Space");
  await until((p) => p.skills.fitness === 2);
  await page.reload();
  await page.locator("footer button").first().waitFor();
  assert.deepEqual((await state()).look, saved.look);
  assert.equal(await page.locator("dialog").isVisible(), false);
  await click("settings");
  await click("creator");
  await click("style:hair:1");
  await click("wear");
  assert.equal((await state()).look.hair, 2);
  assert.deepEqual(errors, []);
  console.log(
    "Character customization, drag reversal, release, roll, jump, reload and restyling passed",
  );
} finally {
  await browser.close();
}
