// Isolated save. The live player and their named checkpoints are never opened.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { activeKey, preset, encodeRun } from "./playtest.ts";
import { daylightTicks } from "./clock.ts";
import { chromePath } from "./scripts/browser.mjs";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 840 } });
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const state = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0];
  }, activeKey);
const shot = async (name) => {
  await page.waitForTimeout(180);
  await page.screenshot({ path: "/tmp/maple-lights-" + name + ".png" });
};
try {
  const run = preset("build"),
    w = run.world,
    p = w.players[0];
  w.t = daylightTicks + 10;
  p.wood = 10;
  p.stone = 7;
  p.fiber = 6;
  p.food = 5;
  p.ore = 2;
  await page.addInitScript(
    ([key, data]) => {
      localStorage[key] ??= data;
    },
    [activeKey, encodeRun(run)],
  );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  await click("build");
  await click("lighting");
  await page.locator(".light-chart").waitFor();
  await click("makeTorch");
  await click("makeOil");
  await shot("panel");
  assert.equal((await state()).lighting.oil, 2);
  assert.equal((await state()).lighting.carried, "torch");
  await click("lightPlan:campfire");
  await page.locator("body.placing").waitFor();
  await page.mouse.move(690, 432);
  await shot("preview");
  await page.mouse.click(690, 432);
  await page.locator("body.placing").waitFor({ state: "detached" });
  await shot("placed");
  const light = (await state()).lighting.fixtures[0];
  assert.equal(light.kind, "campfire");
  await page.keyboard.press("l");
  await click("refuelLight::" + light.uid);
  assert.ok((await state()).lighting.fixtures[0].fuel > 12000);
  await page.setViewportSize({ width: 390, height: 760 });
  await shot("phone");
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await click("close");
  await page.reload();
  await page.locator("#quest-tracker").waitFor();
  assert.equal((await state()).lighting.fixtures[0].uid, light.uid);
  assert.deepEqual(errors, []);
  console.log(
    "Lighting previews, placement, portable torch, oil, refill, phone and reload passed.",
  );
} catch (e) {
  await shot("failure");
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
