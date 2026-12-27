// PORT=5174 node --import tsx town-level-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world } from "./world.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/";
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(18000);
const bar = page.locator("#town-xp");
const banner = page.locator('[data-celebration="town"]');
const shot = (name) =>
  page.screenshot({ path: "/tmp/town-level-" + name + ".png" });
try {
  await page.addInitScript(() => {
    localStorage["maple.music"] = "off";
    window.notes = [];
    const set = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function (v, t) {
      if (v > 90) window.notes.push(v);
      return set.call(this, v, t);
    };
  });
  for (const mobile of [false, true]) {
    if (mobile) {
      await page.setViewportSize({ width: 390, height: 760 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.addInitScript(() => {
        localStorage["maple.effects"] = "off";
      });
    }
    await page.goto(url + "?playtest=quest-reward");
    await page.locator('#town-xp[aria-valuetext^="Amberfall · Level 1 "]').waitFor();
    assert.equal(await bar.getAttribute("aria-valuenow"), "65");
    await page.locator("#places").getByText("Fern · Settler").click();
    await page.locator('[data-op="welcome"]').click();
    await page.locator('#town-xp[aria-valuetext^="Amberfall · Level 2 "]').waitFor();
    assert.equal(await bar.getAttribute("aria-valuenow"), "10");
    assert.equal(await bar.getAttribute("aria-valuemax"), "400");
    await banner.getByText("Town Level 2").waitFor();
    await banner.getByText(/Unlocked · Outdoor storage crate/).waitFor();
    assert.equal(
      await banner.locator(".reward-particle").count(),
      mobile ? 0 : 36,
    );
    await page.waitForTimeout(700);
    await shot(mobile ? "mobile" : "desktop");
    const notes = await page.evaluate(() => window.notes);
    assert.equal(
      notes.some((f) => Math.abs(f - 220) < 0.01),
      !mobile,
    );
    await page.reload();
    await page.locator('#town-xp[aria-valuetext^="Amberfall · Level 2 "]').waitFor();
    assert.equal(await banner.count(), 0);
  }
  await page.goto(url + "?playtest=bedroll");
  await page.getByRole("button", { name: "Enter tent", exact: true }).click();
  await page.getByRole("button", { name: "Bedroll", exact: true }).waitFor();
  assert.equal(await bar.getAttribute("aria-valuenow"), "50");
  await page.locator('#places img[src="/art/bedroll.webp"]').first().waitFor();
  await shot("tent");
  await page.setViewportSize({ width: 1360, height: 800 });
  const w = world(5174, true);
  Object.assign(w.players[0], {
    customized: true,
    zone: "Crossroads",
    x: 270,
    y: -125,
  });
  w.players[1].townXP = 500;
  await page.addInitScript(
    (w) => (localStorage["maple.world.7"] = JSON.stringify(w)),
    w,
  );
  await page.goto(url);
  await page.locator("#places .door").filter({ hasText: "Willowmere" }).click();
  await page.locator('#town-xp[aria-valuetext^="Willowmere · Level 3 "]').waitFor();
  assert.equal(await banner.count(), 0);
  assert.equal(await page.locator('[data-op="home"]').count(), 0);
  await page.locator("#places .door").filter({ hasText: "Maplewilds" }).click();
  await page
    .locator("header strong")
    .filter({ hasText: "Maplewilds" })
    .waitFor();
  assert.ok(await bar.isHidden());
  assert.deepEqual(errors, []);
  console.log(
    "Local town and interiors, visiting, wilderness, reload, XP, bell fanfare, muted and reduced motion passed.",
  );
} catch (e) {
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
