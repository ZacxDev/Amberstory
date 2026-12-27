import { resumePlaytest } from "./scripts/playtest-controls.mjs";
// PORT=5174 node --import tsx scenario-preview.mjs
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, automaticPrefix } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(22000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const start = async (name) => {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + name,
  );
  await page.locator("#playtest-bar").waitFor();
  await page.screenshot({ path: "/tmp/preset-" + name + ".png" });
};
const op = (key) =>
  page
    .locator('[data-op="' + key + '"]:visible')
    .first()
    .click();
const state = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0];
  }, activeKey);
const saved = async (name) =>
  assert.ok(
    await page.evaluate((key) => !!localStorage[key], automaticPrefix + name),
    name,
  );
try {
  await start("parry");
  await resumePlaytest(page);
  await page.waitForFunction((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.t > 0;
  }, activeKey);
  assert.equal((await state()).hp, 100);
  console.log("Paused spear parry passed");
  await start("forge");
  await page.getByRole("button", { name: "Stone anvil", exact: true }).click();
  await page.locator('.pack-pane .cell[data-cell="0"]').click();
  await op("putWork");
  await op("upgradeGear::-2");
  await op("takeWork");
  assert.equal((await state()).bag[0].gear.upgrade, 1);
  await saved("First upgrade");
  console.log("Ember’s forge passed");
  await start("jeweler");
  await page
    .getByRole("button", { name: "Visit the jeweler", exact: true })
    .click();
  await page
    .locator('.pack-pane .cell[data-cell="0"]')
    .click({ modifiers: ["Shift"] });
  await op("socketGear:3:-2");
  await op("takeWork");
  assert.equal((await state()).bag[0].gear.sockets[0], "amber");
  await saved("First gem set");
  console.log("Jeweler passed");
  await start("fletcher");
  await op("town");
  await op("findResident:3");
  await op("job:fletcher:3");
  await saved("Fletcher trained");
  console.log("Ivy’s lesson passed");
  await start("loaded-cart");
  // A chest halves walking speed. Exercise the same route and simulation
  // speed control as the full cart journey, including on software rendering.
  await page.keyboard.press("F8");
  const panel = page.locator("#playtest-menu");
  await panel.getByRole("button", { name: "5×", exact: true }).click();
  await panel.getByRole("button", { name: "Close playtest menu" }).click();
  const before = await state();
  await page
    .locator(".trail-sign.west:visible")
    .filter({ hasText: "Home" })
    .click();
  await page.locator('[data-op="placeChest"]:visible').waitFor();
  const after = await state();
  assert.equal(after.zone, after.name);
  assert.deepEqual(after.cart.cargo, before.cart.cargo);
  assert.deepEqual(errors, []);
  console.log("Loaded cart returned home with all slots intact");
} catch (e) {
  await page.screenshot({ path: "/tmp/preset-failed.png" });
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
