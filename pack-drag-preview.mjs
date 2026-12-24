// PORT=5174 node --import tsx pack-drag-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, activeKey, encodeRun } from "./playtest.ts";

const run = preset("gear");
run.paused = true;
const player = run.world.players[0];
player.wood = 6;
player.bag.push({ id: "beret", amount: 1 });
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 840 },
  });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await page.addInitScript(
    ([key, data]) => (localStorage[key] = data),
    [activeKey, encodeRun(run)],
  );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  const state = () =>
    page.evaluate((key) => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    }, activeKey);
  await page.locator("[data-op=inventory]:visible").first().click();
  const bag = (id) =>
    page.locator('.pack-pane [data-item="' + id + '"]').first();
  const hat = page.locator("[data-equip-slot=hat]");
  await bag("beret").hover();
  await page.mouse.down();
  assert.equal(
    await page.locator("[data-equip-slot=hat].drop-compatible").count(),
    1,
  );
  assert.equal(await page.locator(".drop-compatible").count(), 1);
  await page.locator("[data-equip-slot=boots]").hover();
  await page.mouse.up();
  assert.equal((await state()).equipped.hat, "beanie");
  await bag("beret").dragTo(hat);
  await page.locator("[data-equip-slot=hat][data-item=beret]").waitFor();
  await hat.dragTo(page.locator('.pack-pane [data-cell="12"]'));
  await page.locator('.pack-pane [data-cell="12"][data-item=beret]').waitFor();
  await bag("spear").dragTo(page.locator("[data-tool-slot=spear]"));
  await page.locator("[data-tool-slot=spear][data-gear]").waitFor();
  await page.locator(".bag-tabs [data-op=workshop]").click();
  const before = await state();
  const row = page
    .locator(".station-recipe")
    .filter({ has: page.locator("[data-material=wood]") })
    .first();
  await bag("wood").dragTo(row);
  await page.locator(".station-recipe.selected-recipe").waitFor();
  await bag("mail").dragTo(row);
  await page.locator(".gear-inspect").waitFor();
  const after = await state();
  assert.deepEqual(after.bag, before.bag);
  assert.deepEqual(after.equipped, before.equipped);
  assert.deepEqual(after.craft, before.craft);
  assert.deepEqual(errors, []);
  console.log(
    "Precise clothing and weapon drops, rejected wrong slot, return to pack and non-spending station selections passed",
  );
} finally {
  await browser.close();
}
