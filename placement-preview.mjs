// Check the on-screen outline and actual acceptance at the same coordinates.
// PORT=5174 node --import tsx placement-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(14000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const count = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0].projects.length;
  }, activeKey);
try {
  await page.addInitScript(() => {
    window.__PIXI_APP_INIT__ = (app) => {
      window.rackPoint = (dx) =>
        app.stage
          .getChildByLabel("b0", true)
          .parent.toGlobal({ x: -150 + dx, y: -60 });
      window.plan = () => {
        const sprite = app.stage.getChildByLabel("ghost", true);
        return sprite?.visible
          ? { color: sprite.tint, height: sprite.height }
          : null;
      };
    };
  });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=priorities",
  );
  await click("build");
  await click("place:weaver");
  for (const [dx, legal] of [
    [84, false],
    [90, true],
  ]) {
    const pt = await page.evaluate((dx) => window.rackPoint(dx), dx);
    await page.mouse.move(pt.x, pt.y);
    await page.waitForFunction(
      (color) => window.plan()?.color === color,
      legal ? 0xccffb0 : 0xff6358,
    );
    assert.equal(
      Math.round((await page.evaluate(() => window.plan())).height),
      82,
    );
    await page.screenshot({ path: "/tmp/spacing-" + dx + ".png" });
    await page.mouse.click(pt.x, pt.y);
    assert.equal(await count(), Number(legal));
  }
  assert.deepEqual(errors, []);
  console.log(
    "Weaving preview at actual height rejects overlap at 84 units, accepts a close neighbour at 90.",
  );
} finally {
  await browser.close();
}
