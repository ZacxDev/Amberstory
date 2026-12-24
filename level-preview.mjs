import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(12000);
const url =
  "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=level-";
try {
  const counts = { player: 36, skill: 0 };
  for (const [level, mobile] of [
    [10, false],
    [20, false],
    [30, false],
    [30, true],
  ]) {
    if (mobile) {
      await page.setViewportSize({ width: 390, height: 760 });
      await page.emulateMedia({ reducedMotion: "reduce" });
    }
    await page.goto(url + level);
    await page.locator("#playtest-bar").waitFor();
    await page.keyboard.press("f");
    for (const kind of ["player", "skill"]) {
      const banner = page.locator(
        `[data-celebration="${kind}"][data-tier="${level / 10}"].milestone`,
      );
      await banner
        .locator("strong")
        .filter({ hasText: "Level " + level })
        .waitFor();
      assert.equal(await banner.locator(".reward-crest").count(), 1);
      assert.equal(
        await banner.locator(".reward-wing").count(),
        level >= 20 ? 2 : 0,
      );
      assert.equal(
        await banner.locator(".reward-crest svg").count(),
        level >= 30 ? 1 : 0,
      );
      const particles = await banner.locator(".reward-particle").count();
      if (mobile) assert.equal(particles, 0);
      else {
        assert.ok(particles > counts[kind]);
        counts[kind] = particles;
        assert.equal(await banner.locator(".reward-wave").count(), 1);
        await page.waitForTimeout(kind === "player" ? 790 : 510);
      }
      await page.screenshot({
        path:
          "/tmp/level-" +
          kind +
          "-" +
          level +
          (mobile ? "-mobile" : "") +
          ".png",
      });
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Level 10, 20, 30 and reduced-motion player and skill reveals passed.",
  );
} finally {
  await browser.close();
}
