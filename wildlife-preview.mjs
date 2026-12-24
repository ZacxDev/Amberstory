import { chromePath } from "./scripts/browser.mjs";
// Run with node --import tsx wildlife-preview.mjs against the built game.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { world } from "./world.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1240, height: 730 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (!r.ok()) errors.push(r.url());
  });
  const w = world(),
    p = w.players[0];
  Object.assign(p, { customized: true, x: 0, y: 0 });
  // Hold two rabbits in opposite poses away from the trees.
  const pair = w.prey.filter((a) => a.zone === p.zone);
  for (const [i, a] of pair.entries())
    Object.assign(a, { x: i ? 120 : -120, y: 0, left: !i, until: 10000 });
  await page.addInitScript(
    (w) => localStorage.setItem("maple.world.7", JSON.stringify(w)),
    w,
  );
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  await page.locator('aside button[data-op="questlog"]').waitFor();
  await page.waitForTimeout(600);
  await page.screenshot({ path: "/tmp/maple-rabbits.png" });
  for (const a of pair) {
    await page.mouse.click(620 + a.x, 730 * 0.51 - 10);
    await page.waitForFunction(
      ({ zone, left }) => {
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage["maple.world.7"]).prey.some(
          (b) =>
            b.zone === zone &&
            b.left === left &&
            b.fleeUntil > 0 &&
            Math.abs(b.x) > 130,
        );
      },
      a,
      { timeout: 6500 },
    );
  }
  const save = await page.evaluate(() =>
    JSON.parse(localStorage["maple.world.7"]),
  );
  assert.deepEqual([save.players[0].x, save.players[0].y], [0, 0]);
  assert.deepEqual(errors, []);
  console.log(
    "Both rabbit orientations accepted clicks and fled without moving the player.",
  );
} finally {
  await browser.close();
}
