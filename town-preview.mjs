// PORT=5174 node --import tsx town-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(14000);
const errors = [];
page.on("pageerror", (e) => {
  console.error(e);
  errors.push(e.message);
});
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
const go = async (scenario) => {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + scenario,
  );
  await page.locator('footer [data-op="town"]').click();
};
const dialog = page.locator("dialog");
const control = (op) => dialog.locator('[data-op="' + op + '"]').first();
const click = (op) => control(op).click();
const shot = async (name) => {
  await page.waitForTimeout(160);
  await page.screenshot({ path: "/tmp/town-" + name + ".png" });
  assert.ok(
    await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    name + " fits width",
  );
};
try {
  await go("supply");
  assert.equal(await dialog.locator(".roll-entry").count(), 5);
  assert.equal(await dialog.locator(".town-tabs button").count(), 6);
  assert.doesNotMatch(
    await dialog.innerText(),
    /Ember|Specialists|Balanced|Food first/,
  );
  await shot("roster");
  await click("findResident:1");
  assert.deepEqual(await dialog.locator(".duty-group>b").allInnerTexts(), [
    "Food",
    "Materials",
    "Production",
    "Crafting",
    "Defense",
  ]);
  await shot("activities");
  await click("residentTab:equipment");
  await dialog.locator(".resident-kit").waitFor();
  await shot("equipment");
  await click("residentTab:skills");
  await dialog.locator(".resident-skills").getByText("Lv 3").waitFor();
  await shot("skills");
  await click("residentTab:inventory");
  await dialog.locator(".personal-bag").getByText("Quiver").waitFor();
  await shot("inventory");
  await click("townPage:roster");
  await click("findResident:4");
  await control("unassign:farm").waitFor();
  await click("townPage:roster");
  await click("townPage:buildings");
  await dialog.getByText("Buildings", { exact: true }).last().waitFor();
  await click("townPage:roster");
  await page.setViewportSize({ width: 375, height: 760 });
  await shot("compact");
  await click("findResident:1");
  await shot("mobile");
  for (const key of ["skills", "inventory", "equipment"]) {
    await click("residentTab:" + key);
    await shot("small-" + key);
  }
  await go("large");
  await click("roster:1");
  await click("findResident:6");
  await click("townPage:roster");
  await control("findResident:6").waitFor();
  const link = dialog.locator('.roll-entry [data-op^="locateHome:"]').first();
  const uid = (await link.getAttribute("data-op")).split(":")[1];
  await link.click();
  await page
    .locator(
      '.home-locator[data-home-uid="' +
        uid +
        '"][data-offscreen="true"]:visible',
    )
    .waitFor();
  const marker = await page.locator(".home-locator").boundingBox();
  const bar = await page.locator("#playtest-bar").boundingBox();
  assert.ok(marker.y >= bar.y + bar.height || marker.x + marker.width <= bar.x);
  await page.screenshot({ path: "/tmp/town-locator.png" });
  await go("rescue");
  assert.ok(
    await dialog.locator('[data-op^="locateHome:"]').first().isDisabled(),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Roster, resident activities, skills, equipment, carried inventory, specialists, upgrades, mobile layout, pagination and home locator passed.",
  );
} catch (e) {
  await page.screenshot({ path: "/tmp/town-error.png" });
  throw e;
} finally {
  await browser.close();
}
