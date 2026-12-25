import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";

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
  const run = preset("fresh"),
    p = run.world.players[0];
  Object.assign(p, { x: 0, y: 0, zone: "Crossroads", wood: 4, stone: 1 });
  p.discoveries.push("Crossroads");
  await page.addInitScript(
    ([key, data, prefix]) => {
      localStorage[key] ??= data;
      localStorage[prefix + "test"] = "retained";
      localStorage["maple.world.7"] = "retained";
      const interval = setInterval;
      window.setInterval = (fn, n, ...args) => {
        if (n === 50) {
          window.step = fn;
          return 0;
        }
        return interval(fn, n, ...args);
      };
    },
    [activeKey, encodeRun(run), namedPrefix],
  );
  const frame = () =>
    page.evaluate((key) => {
      window.step();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    }, activeKey);
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  await page.locator("#playtest-bar").waitFor();
  await frame();
  await page.keyboard.press("l");
  await page.getByText("Regional lights", { exact: true }).waitFor();
  await page.locator('[data-op="lightPlan:campfire"]').click();
  await page.mouse.move(620, 730 * 0.51 + 91);
  await page.waitForTimeout(300);
  await page.screenshot({ path: "/tmp/amber-crossing-light.png" });
  await page.mouse.click(620, 730 * 0.51 + 91);
  const state = await frame();
  assert.equal(state.lighting.fixtures[0]?.zone, "Crossroads");
  assert.equal(state.wood, 2);
  await page.reload();
  await page.locator("#playtest-bar").waitFor();
  await frame();
  await page.keyboard.press("l");
  await page.getByText("Campfire #1", { exact: true }).waitFor();
  await page.screenshot({ path: "/tmp/amber-crossing-light-map.png" });
  await page.locator('[data-op="refuelLight::1"]').click();
  assert.equal((await frame()).lighting.fixtures[0].fuel, 24000);
  await page.setViewportSize({ width: 375, height: 780 });
  await page.screenshot({ path: "/tmp/amber-crossing-light-mobile.png" });
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage[prefix + "test"],
        localStorage["maple.world.7"],
      ],
      namedPrefix,
    ),
    ["retained", "retained"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Regional light placement, refuel, save isolation, desktop and phone coverage passed",
  );
} finally {
  await browser.close();
}
