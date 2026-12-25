// PORT=5174 node --import tsx public-works-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1280, height: 835 },
  hasTouch: true,
});
page.setDefaultTimeout(35000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
await page.addInitScript((prefix) => {
  localStorage["maple.world.7"] ??= "keep";
  localStorage[prefix + "test"] ??= "checkpoint";
  const timer = window.setInterval;
  window.setInterval = (fn, t, ...a) => {
    if (t === 50) {
      window.stepGame = fn;
      return 0;
    }
    return timer(fn, t, ...a);
  };
  window.__PIXI_APP_INIT__ = (app) => {
    window.at = (key) =>
      app.stage.getChildByLabel(key, true)?.toGlobal({ x: 0, y: -6 });
  };
}, namedPrefix);
const advance = (ticks = 1) =>
  page.evaluate(
    ([ticks, key]) => {
      for (let i = 0; i < ticks; i++) window.stepGame();
      window.dispatchEvent(new Event("pagehide"));
      const w = JSON.parse(localStorage[key]).world;
      return {
        t: w.t,
        s: w.publicWorks.sites.find((s) => s.kind === "bridge"),
        zone: w.players[0].zone,
        x: w.players[0].x,
        y: w.players[0].y,
        notice: w.players[0].notice,
      };
    },
    [ticks, activeKey],
  );
const shot = (k) =>
  page.screenshot({ path: "/tmp/public-" + k + ".jpg", quality: 88 });
try {
  await page.goto(
    "http://127.0.0.1:" +
      (process.env.PORT || 5174) +
      "/?playtest=crossing-build",
  );
  await page.locator("#playtest-bar").waitFor();
  const resume = page.locator('#playtest-bar [aria-label="Resume time"]');
  if (await resume.count()) await resume.click();
  await advance();
  await page.keyboard.press("v");
  const plan = page.locator('[data-op="publicPlan:bridge"]');
  await plan.waitFor();
  await shot("build-menu");
  await page.setViewportSize({ width: 390, height: 810 });
  await plan.scrollIntoViewIfNeeded();
  await shot("build-mobile");
  assert.ok(
    await page
      .locator("dialog[open]")
      .first()
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await page.setViewportSize({ width: 1280, height: 835 });
  await plan.click();
  await advance();
  await page.waitForFunction(() => !!window.at?.("ghost"));
  const at = await page.evaluate(() => window.at("ghost"));
  await page.mouse.click(at.x, at.y);
  const marker = page
    .locator('button[aria-label^="Timber bridge"]:visible')
    .first();
  console.log("Placed", await advance(2));
  await marker.waitFor();
  for (let stage = 0; stage < 3; stage++) {
    await marker.hover();
    await page.mouse.down();
    await page.waitForTimeout(310);
    const result = await advance(160);
    await page.mouse.up();
    console.log("After stage", stage + 1, result.s?.stage, result.notice);
    assert.equal(result.s?.stage, stage + 1);
  }
  assert.ok((await advance()).s.built);
  await shot("crossing");
  await page.keyboard.down("s");
  const deck = await advance(34);
  await page.keyboard.up("s");
  await advance();
  console.log("Walking on deck", deck.x, deck.y);
  assert.ok(deck.y > 440);
  await shot("on-deck");
  const sign = page
    .locator(".trail-sign")
    .filter({ hasText: "Willowfen" })
    .first();
  await sign.click();
  const arrived = await advance(115);
  assert.equal(arrived.zone, "Willowfen");
  await page.waitForTimeout(750);
  await page
    .locator(".trail-sign")
    .filter({ hasText: "King’s Crossing" })
    .first()
    .click();
  assert.equal((await advance(110)).zone, "Crossroads");
  await shot("return");
  assert.deepEqual(errors, []);
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "test"],
      ],
      namedPrefix,
    ),
    ["keep", "checkpoint"],
  );
  console.log(
    "Bridge plan on desktop and mobile, three held stages, two-way travel and save isolation passed.",
  );
} catch (e) {
  console.error(await advance(0).catch(() => null));
  await shot("fail");
  throw e;
} finally {
  await browser.close();
}
