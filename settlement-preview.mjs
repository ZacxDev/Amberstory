// PORT=5174 node --import tsx settlement-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { scenarioGroups } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400 && r.url().includes("/art/")) errors.push(r.url());
});
const base = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
async function check(selector, id) {
  const icon = page.locator(selector + '[src="/art/' + id + '.webp"]').first();
  await icon.waitFor({ state: "attached" });
  await icon.evaluate((img) => img.decode());
  assert.ok(await icon.evaluate((img) => img.naturalWidth > 0));
}
try {
  const stages = scenarioGroups.HUD.filter((id) =>
    id.startsWith("settlement-"),
  );
  assert.equal(stages.length, 6);
  for (const id of stages) {
    await page.goto(base + id);
    await page.locator("#playtest-bar").waitFor();
    await check("#town-xp img", id);
    assert.equal(
      await page.locator("#town-xp").getAttribute("aria-valuenow"),
      "25",
    );
    await page.locator('footer [data-op="town"]').click();
    await check(".town-level > img", id);
    await page.screenshot({ path: "/tmp/" + id + ".png" });
    await click("close");
    await click("map");
    await check('.atlas-badge[aria-label*="Your settlement"] img', id);
    await check(".gazette > img", id);
    console.log(id, "HUD, roster, map and XP passed");
  }
  assert.deepEqual(errors, []);
} catch (e) {
  await page.screenshot({ path: "/tmp/settlement-failure.png" });
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
