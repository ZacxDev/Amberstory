// PORT=5174 node gold-preview.mjs. All saves stay in a fresh browser profile.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const muted of [false, true]) {
    const page = await browser.newPage({
      viewport: muted
        ? { width: 390, height: 760 }
        : { width: 1360, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((muted) => {
      localStorage["maple.effects"] = muted ? "off" : "on";
      localStorage["maple.music"] = "off";
      window.strikes = [];
      // Record the real Web Audio schedule without replacing the mixer.
      const set = AudioParam.prototype.setValueAtTime;
      AudioParam.prototype.setValueAtTime = function (value, at) {
        if (value === 1175 || value === 1760)
          window.strikes.push({ value, at });
        return set.call(this, value, at);
      };
    }, muted);
    const strikes = () => page.evaluate(() => window.strikes);
    const purse = page.locator('header [title="gold"]');
    const chest = page.locator('[data-loot="cache-trail"]');
    const coin = chest.locator('[data-item="gold"]');
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=loot",
    );
    await page.locator('[data-cache="cache-trail"]:visible').click();
    await coin.waitFor();
    for (const parent of [
      purse,
      coin,
      chest.locator(".treasure-heading").last(),
    ]) {
      const img = parent.locator('img[src="/art/gold.webp"]');
      await img.evaluate((el) => el.decode());
      assert.ok((await img.boundingBox()).width >= 16);
    }
    const before = Number(await purse.innerText());
    const amount = Number(await coin.locator("b").innerText());
    assert.ok(amount > 0);
    await page.screenshot({
      path: muted ? "/tmp/gold-mobile.png" : "/tmp/gold-chest.png",
    });
    assert.deepEqual(await strikes(), []);
    if (muted) await chest.locator('[data-op^="takeAllLoot"]').click();
    else await coin.click();
    await page.waitForFunction(
      (expected) =>
        Number(document.querySelector('header [title="gold"]').innerText) ===
        expected,
      before + amount,
    );
    await page.keyboard.press("Escape");
    await page.waitForTimeout(500);
    const notes = await strikes();
    assert.deepEqual(
      notes.map((n) => n.value),
      muted ? [] : [1175, 1760],
    );
    if (!muted) assert.ok(Math.abs(notes[1].at - notes[0].at - 0.082) < 0.001);
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
    );
    await purse.waitFor();
    assert.equal(Number(await purse.innerText()), before + amount);
    await page.keyboard.press("i");
    await page.waitForTimeout(300);
    assert.deepEqual(await strikes(), []);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "Maple gold artwork, single pickup, muted Take all and silent reload passed.",
  );
} finally {
  await browser.close();
}
