// PORT=5174 node cart-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => {
  console.error(e);
  errors.push(e.message);
});
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.playtest.2"]).world.players[0];
  });
const button = (op) => page.locator('[data-op="' + op + '"]:visible').first();
const shot = (name) =>
  page.screenshot({ path: "/tmp/maple-cart-" + name + ".png" });
const menu = page.locator("dialog[data-panel]");
const door = (name) =>
  page.locator("#places .door:visible").filter({ hasText: name }).first();
try {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=cart",
  );
  await page.locator("#playtest-bar").waitFor();
  await page.keyboard.press("F8");
  const panel = page.locator("#playtest-menu");
  await panel.getByRole("button", { name: "5×", exact: true }).click();
  await panel.getByRole("button", { name: "Close playtest menu" }).click();
  await button("questlog").click();
  await button("findShop").waitFor();
  await shot("quest");
  await button("findShop").click();
  await button("craftWheel").waitFor();
  assert.ok(await button("craftCart").isDisabled());
  await shot("workshop");
  await button("craftWheel").click();
  await page.keyboard.down("Space");
  await page.locator('.craft-status.working img[src$="wheel.webp"]').waitFor();
  await button("cancelCart").dispatchEvent("click");
  await page.keyboard.up("Space");
  assert.equal((await state()).cart.job, "");
  await button("craftWheel").click();
  await page.keyboard.down("Space");
  const collect = async (id) =>
    menu
      .locator('[data-side="other"][data-item="' + id + '"]')
      .click({ modifiers: ["Shift"] });
  await collect("wheel");
  await page.keyboard.up("Space");
  await menu.getByText("1 / 2 collected", { exact: true }).waitFor();
  await button("craftWheel").click();
  await page.keyboard.down("Space");
  await collect("wheel");
  await page.keyboard.up("Space");
  await menu.getByText("2 / 2 collected", { exact: true }).waitFor();
  await button("craftCart").click();
  await page.keyboard.down("Space");
  await page.locator('.craft-status.done img[src$="handcart.webp"]').waitFor();
  await collect("handcart");
  await page.keyboard.up("Space");
  await button("hitch").click();
  await button("unhitch").click();
  assert.equal((await state()).cart.hitched, false);
  await page
    .locator('#places .expedition[aria-label="Handcart"]:visible')
    .click();
  await button("hitch").click();
  assert.ok((await state()).cart.hitched);
  await shot("pull");
  await door("Maplewilds").click();
  await page.locator('[data-cache="cache-trail"]:visible').click();
  await button("loadCart:cache-trail").waitFor();
  await shot("load");
  await button("loadCart:cache-trail").click();
  const loaded = await state();
  assert.equal(loaded.cart.cargo.key, "cache-trail");
  await shot("haul");
  await page.reload();
  await page.locator("#playtest-bar").waitFor();
  assert.deepEqual((await state()).cart.cargo, loaded.cart.cargo);
  await door("Home").click();
  await button("placeChest").waitFor();
  await shot("return");
  await button("placeChest").click();
  await page.waitForFunction(() => document.body.classList.contains("placing"));
  await page.waitForTimeout(480);
  // Place just above the player. The parked cart must leave the chest clickable.
  await page.mouse.move(920, 445);
  await page.waitForTimeout(200);
  await shot("place");
  await page.mouse.click(920, 445);
  await page.waitForFunction(
    () => !document.body.classList.contains("placing"),
  );
  const after = await state();
  assert.ok(!after.cart.hitched && !after.cart.cargo);
  const site = after.buildings.find((b) => b.hauled);
  assert.ok(site);
  assert.ok(Math.abs(site.x - after.cart.x) >= 96);
  for (const reward of ["wheel", "handcart", "haul"])
    assert.ok(Object.hasOwn(after.questHistory, reward));
  await page.mouse.click(920, 424);
  await page.locator(".physical-storage").waitFor();
  const prize = loaded.cart.cargo.slots.find((s) => s?.id === "gold");
  const claim = page.locator('[data-op^="claimSpecial:"][data-prize="gold"]');
  await claim.waitFor();
  await shot("storage");
  await claim.click();
  assert.equal((await state()).gold, after.gold + prize.amount);
  assert.deepEqual(errors, []);
  console.log(
    "Optional workshop, wheel cancellation, assembly, hitching, parking, loaded cart persistence, physical chest placement and claiming gold passed.",
  );
} catch (e) {
  await shot("error");
  const p = await state().catch(() => null);
  console.error(
    p?.cart,
    p?.zone,
    p?.x,
    p?.y,
    (await page.locator("body").innerText()).slice(-650),
  );
  throw e;
} finally {
  await browser.close();
}
