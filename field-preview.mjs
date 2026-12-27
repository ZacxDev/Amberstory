import { resumePlaytest } from "./scripts/playtest-controls.mjs";
import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import { activeKey, namedPrefix } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 830 } });
const errors = [];
page.setDefaultTimeout(45000);
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
const open = async (preset) => {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + preset,
  );
  await page.locator("#playtest-bar").waitFor();
  await page.locator("#quest-tracker").waitFor();
  await page.waitForTimeout(350);
};
const click = async (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const shot = async (name) => {
  await page.waitForTimeout(230);
  await page.screenshot({ path: "/tmp/eco-" + name + ".png" });
};
const state = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0];
  }, activeKey);
const book = async () => {
  await page.locator('footer [data-op="map"]').click();
  await page.locator('dialog[open] [data-op^="natural:"]').first().click();
  await page.locator(".ec-book").waitFor();
};
try {
  await page.addInitScript((k) => {
    localStorage["maple.diagnostics"]="off";
    localStorage[k] ??= "protected";
    localStorage["maple.world.7"] ??= "protected";
  }, namedPrefix + "Legacy");
  await open("tailoring");
  await book();
  await click("fieldPage:2");
  await shot("sets");
  await click("fieldCraft:town:0");
  assert.ok(
    (await state()).bag.some((s) => s?.gear?.set === "Timberland Pioneer"),
  );
  await click("fieldPage:3");
  await click("fieldMake:longbow");
  await shot("bench");
  assert.equal((await state()).field.crafted.longbow, 1);
  await click("fieldPage:1");
  await click("fieldFilter");
  await click("fieldSort");
  await shot("goods");
  await click("close");
  await click("inventory");
  await shot("pack");
  await click("natural::1");
  await click("close");
  await click("map");
  await click("natural:town");
  await shot("book");
  await open("marketday");
  await book();
  await click("fieldPage:4");
  await click("fieldContract");
  await shot("market");
  await click("fieldPage:2");
  await click("fieldClaim:Crossroads:1");
  assert.ok(
    (await state()).bag.some((s) => s?.gear?.set === "Merchant's Fortune"),
  );
  await click("close");
  await shot("town");
  for (const key of ["tusker", "matriarch", "briarking", "titan"]) {
    await open(key);
    await shot(key);
    await book();
    await shot(key + "-book");
    await click("close");
    await resumePlaytest(page);
    await page.waitForTimeout(800);
    await shot(key + "-combat");
  }
  await page.setViewportSize({ width: 390, height: 760 });
  await open("willowfen");
  await book();
  await shot("phone");
  for (const i of [0, 1, 2, 3, 4, 5]) {
    await click("fieldPage:" + i);
    assert.ok(
      await page
        .locator('dialog[open][data-panel="nature"]')
        .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
      "overflow " + i,
    );
  }
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage[k], localStorage["maple.world.7"]],
      namedPrefix + "Legacy",
    ),
    ["protected", "protected"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Regional actions, tailoring, market, all four guardians, phone layout and isolated saves passed",
  );
} catch (e) {
  if(!page.isClosed()) await shot("failure").catch(()=>{});
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
