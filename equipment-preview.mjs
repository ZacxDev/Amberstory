import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.setDefaultTimeout(15000);
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
const shot = async (name) =>
  page.locator("dialog").screenshot({ path: "/tmp/" + name + ".png" });
const cell = (i) => page.locator('[data-cell="' + i + '"]');
const worn = (id) => page.locator('.slot[data-item="' + id + '"]');
const equip = async (i) => cell(i).dragTo(page.locator(".worn .mirror"));
const outside = async (loc) => {
  await loc.hover();
  await page.mouse.down();
  await page.mouse.move(36, 300, { steps: 6 });
  await page.mouse.up();
};
try {
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  for (let i = 0; i < 3; i++) {
    await click("style:hat:1");
    await shot("hat" + i);
  }
  await click("wear");
  await click("inventory");
  await shot("worn");
  await worn("sailorCap").dragTo(cell(0));
  await cell(0).locator("img").waitFor();
  await shot("unworn");
  await equip(0);
  await worn("sailorCap").waitFor();
  await outside(worn("sailorCap"));
  await page.locator(".quantity button[type=submit]").click();
  await worn("sailorCap").waitFor({ state: "hidden" });
  await click("close");
  await page.getByText("F · Pick up Sailor cap").waitFor();
  await page.keyboard.press("f");
  await click("inventory");
  await equip(0);
  await worn("sailorCap").waitFor();
  let index = 0;
  for (const k of [
    "scout",
    "trail",
    "workGloves",
    "hikers",
    "sprout",
    "sailorCap",
  ]) {
    await worn(k).dragTo(cell(index));
    await cell(index++).locator("img").waitFor();
  }
  await shot("linen");
  const p = await state();
  assert.deepEqual(p.equipped, {});
  assert.equal(p.bag.length, 6);
  await page.reload();
  await click("inventory");
  await equip(0);
  assert.equal((await state()).equipped.body, "scout");
  await click("shop");
  await click("browse:body");
  await shot("outfitter");
  await click("bags");
  await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const w = JSON.parse(localStorage["maple.world.7"]);
    const p = w.players[0];
    p.bag = ["beret"];
    p.pack = 2;
    p.wood = 27;
    p.stone = 0;
    p.ore = 0;
    p.food = 0;
    window.addEventListener(
      "pagehide",
      () => (localStorage["maple.world.7"] = JSON.stringify(w)),
    );
    localStorage["maple.world.7"] = JSON.stringify(w);
  });
  await page.reload();
  await click("inventory");
  await page.locator('[data-cell="1"][data-amount="20"]').waitFor();
  await cell(1).click({ button: "right" });
  const input = page.locator(".quantity input");
  await input.fill("6");
  await page.keyboard.press("Enter");
  await page.locator('[data-cell="3"][data-amount="6"]').waitFor();
  await cell(3).dragTo(cell(9));
  await cell(9).locator("img").waitFor();
  await outside(cell(9));
  assert.equal(await input.inputValue(), "6");
  await page.keyboard.press("Escape");
  await input.waitFor({ state: "hidden" });
  assert.equal((await state()).wood, 27);
  await outside(cell(9));
  await input.fill("4");
  await page.keyboard.press("Enter");
  await page.locator('[data-cell="9"][data-amount="2"]').waitFor();
  assert.equal((await state()).wood, 23);
  await cell(9).dragTo(cell(1));
  await page.locator('[data-cell="1"][data-amount="16"]').waitFor();
  await shot("stacked");
  assert.equal(await page.locator("[data-cell]").count(), 84);
  await cell(0).hover();
  await page.mouse.down();
  const bounds = await page.locator(".pack-scroll").boundingBox();
  await page.mouse.move(
    bounds.x + bounds.width - 60,
    bounds.y + bounds.height - 10,
  );
  await page.waitForFunction(
    () =>
      document.querySelector('[data-cell="83"]').getBoundingClientRect()
        .bottom <
      document.querySelector(".pack-scroll").getBoundingClientRect().bottom,
  );
  const last = await cell(83).boundingBox();
  await page.mouse.move(last.x + 20, last.y + 20);
  await page.mouse.up();
  await page.locator('[data-cell="83"][data-item="beret"]').waitFor();
  await equip(83);
  await worn("beret").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Hat customization, equipped gear, world drops, pickup, pack persistence, outfitter, stack splitting, dropping, merging and large pack scrolling passed",
  );
} finally {
  await browser.close();
}
