import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1340, height: 835 } });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.on("response", (r) => {
  if (r.status() >= 400 && r.request().method() === "GET") errors.push(r.url());
});
const url =
  "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=archery";
const click = (key) =>
  page
    .locator('[data-op="' + key + '"]:visible')
    .first()
    .click();
const book = (key) =>
  page
    .locator('[data-book="' + key + '"]:visible')
    .first()
    .click();
const search = page.getByRole("searchbox");
const shot = (name) =>
  page.screenshot({ path: "/tmp/catalog-" + name + ".jpg", quality: 86 });
try {
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] = "safe";
    localStorage[prefix + "saved"] = "kept";
  }, namedPrefix);
  await page.goto(url);
  await page.locator("#playtest-bar").waitFor();
  await click("inventory");
  await click("bags");
  await page
    .locator('.pack-pane [data-cell][data-item="flightFeather"]')
    .first()
    .click();
  await page.locator('.book-detail [data-book="uses:flightFeather"]').waitFor();
  await book("return");
  await page.locator(".catalog-launch").click();
  await book("reset");
  await search.waitFor();
  await shot("desktop");
  await search.fill("arow");
  await book("pick:station-arrow");
  await shot("arrows");
  await book("material:fletching");
  await book("follow:station-fletching");
  await book("material:flightFeather");
  assert.match(await page.locator(".book-detail").innerText(), /Pluck/);
  await book("uses:flightFeather");
  assert.equal(await page.locator(".book-cards button").count(), 1);
  await book("reset");
  await book("category:Weapons");
  await shot("weapons");
  await book("filters");
  await page.locator('[data-filter="tier"]').selectOption("3");
  await page.locator('[data-filter="station"]').selectOption("Hafting Bench");
  await page.locator('[data-filter="sort"]').selectOption("Name");
  await book("layout");
  assert.ok(
    await page
      .locator('.book-cards.as-list [data-book="pick:station-bronzeSpear"]')
      .count(),
  );
  await book("layout");
  await book("reset");
  await search.fill("Trestle Bench");
  await book("pick:plan-bench");
  await book("open");
  await page.locator('[data-op="place:bench"]').waitFor();
  await click("close");
  await click("inventory");
  await click("catalog");
  await book("reset");
  await page.setViewportSize({ width: 390, height: 800 });
  await search.fill("arrow");
  await shot("mobile");
  await book("pick:station-arrow");
  await shot("detail");
  await book("back");
  await search.fill("flint flake");
  await book("pick:component-flake");
  await book("open");
  await page.locator('[data-op^="findPart:flintStone:"]').first().waitFor();
  await click("catalog");
  await book("back");
  assert.equal(await search.inputValue(), "flint flake");
  await search.fill("arrows");
  await book("pick:station-arrow");
  await book("track");
  await page.locator("#craft-tracker .gathering-guide").waitFor();
  assert.match(await page.locator("#craft-tracker").innerText(), /shafts/);
  await page.setViewportSize({ width: 1280, height: 800 });
  await click("inventory");
  await click("catalog");
  await book("reset");
  await search.fill("arrow shafts");
  await book("pick:station-arrowShaft");
  await book("open");
  const resume = page.getByRole("button", { name: "Resume time" });
  if (await resume.isVisible()) await resume.click();
  await page
    .locator('.arrow-project [data-op="craftPart:arrowShaft"]')
    .waitFor();
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "saved"],
      ],
      namedPrefix,
    ),
    ["safe", "kept"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Catalog search, nested ingredients, filters, mobile navigation, knapping, arrow tracking and save isolation passed.",
  );
} catch (e) {
  await shot("fail");
  throw e;
} finally {
  await browser.close();
}
