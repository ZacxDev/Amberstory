// PORT=5174 node --import tsx market-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const button = (op) => page.locator('[data-op="' + op + '"]:visible').first();
const read = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0];
  }, activeKey);
const shot = async (name) => {
  await page.screenshot({ path: "/tmp/market-" + name + ".png" });
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
};
page.setDefaultTimeout(12000);
try {
  const run = preset("marketday"),
    p = run.world.players[0];
  Object.assign(p.cart, {
    built: true,
    hitched: true,
    zone: p.zone,
    x: p.x,
    y: p.y,
  });
  await page.addInitScript(
    ([k, data]) => {
      localStorage[k] ??= data;
    },
    [activeKey, encodeRun(run)],
  );
  await page.goto(url);
  await button("natural::4").click();
  await button("fieldImportCart:stone").click();
  let hero = await read();
  assert.equal(hero.cart.freight.stone, 10);
  assert.equal(hero.gold, p.gold - 10);
  await button("fieldImport:flintStone").click();
  hero = await read();
  assert.equal(hero.flintStone, p.flintStone + 3);
  assert.equal(hero.gold, p.gold - 22);
  await shot("loaded");
  await button("close").click();
  await page.reload();
  await page.setViewportSize({ width: 390, height: 750 });
  await button("natural::4").click();
  await button("fieldUnload:stone").click();
  hero = await read();
  assert.equal(hero.stone, p.stone + 10);
  assert.equal(hero.cart.freight, undefined);
  await button("fieldSell:stone").click();
  hero = await read();
  assert.equal(hero.stone, p.stone);
  assert.equal(hero.gold, p.gold - 17);
  await shot("phone");
  assert.deepEqual(errors, []);
  console.log(
    "Market buy to cart, save, reload, unload, sale and phone layout passed.",
  );
} catch (error) {
  await page.screenshot({ path: "/tmp/market-fail.png" });
  console.error(errors);
  throw error;
} finally {
  await browser.close();
}
