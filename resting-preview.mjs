// PORT=5174 node --import tsx resting-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { preset, activeKey, encodeRun } from "./playtest.ts";
import { tick } from "./world.ts";
import { daylightTicks } from "./clock.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  for (const cottage of [false, true]) {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 800 },
    });
    page.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    page.setDefaultTimeout(12000);
    const run = preset(cottage ? "town" : "sleeping"),
      w = run.world,
      p = w.players[0];
    if (cottage) {
      w.t = daylightTicks;
      const house = p.buildings.find((b) => b.kind === "house");
      Object.assign(p, {
        zone: p.name + "/house",
        roomId: house.uid,
        x: 0,
        y: 160,
        entrance: { x: house.x, y: house.y + 65 },
      });
    }
    for (let i = 0; i < 600; i++) tick(w);
    run.paused = true;
    const sleepers = p.residents.filter(
      (r) => r.home === p.roomId && r.status === "Resting",
    );
    assert.ok(sleepers.length);
    await page.addInitScript(
      ([k, v]) => {
        localStorage[k] ??= v;
      },
      [activeKey, encodeRun(run)],
    );
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
    );
    const badge = page.locator(
      '#places .duty-icon:visible[aria-label$=" · Resting"]',
    );
    await badge.first().waitFor();
    assert.deepEqual(
      (
        await badge.evaluateAll((els) => els.map((e) => e.dataset.resident))
      ).sort(),
      sleepers.map((r) => String(r.id)).sort(),
    );
    await page.waitForTimeout(330);
    await page.screenshot({
      path: "/tmp/rest-" + (cottage ? "house" : "tent") + ".png",
    });
    await badge.first().click();
    await page
      .locator(".person-sheet")
      .filter({ hasText: sleepers[0].name })
      .waitFor();
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Tent and cottage sleepers match their roster, badges open resident details.",
  );
} finally {
  await browser.close();
}
