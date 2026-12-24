// PORT=5174 node --import tsx activity-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, decodeRun } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const base = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";
const op = (k) =>
  page
    .locator('[data-op="' + k + '"]:visible')
    .first()
    .click();
const step = async (n) =>
  decodeRun(
    await page.evaluate(
      ([n, k]) => {
        for (let i = 0; i < n; i++) window.stepGame();
        window.dispatchEvent(new Event("pagehide"));
        return localStorage[k];
      },
      [n, activeKey],
    ),
  ).world.players[0];
try {
  await page.addInitScript(() => {
    const timer = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.stepGame = fn;
        return 0;
      }
      return timer(fn, ms, ...args);
    };
  });
  await page.goto(base + "fresh");
  await page.locator("#playtest-bar").waitFor();
  const idle = await step(10);
  await page.keyboard.down("d");
  const moving = await step(10);
  await page.keyboard.up("d");
  const stopped = await step(10);
  assert.equal(idle.hungerTicks, 10);
  assert.equal(moving.hungerTicks, 22);
  assert.equal(stopped.hungerTicks, 32);
  assert.ok(moving.x > idle.x);
  assert.ok(idle.rest - moving.rest > moving.rest - stopped.rest);
  await page.goto(base + "bench-practice");
  await page.locator("#playtest-bar").waitFor();
  await step(1);
  await op("inventory");
  await op("workshop");
  await op("craftPart:binding");
  const prepared = await step(10);
  assert.equal(prepared.craft.elapsed, 0);
  await page.keyboard.down("Space");
  const worked = await step(20);
  await page.keyboard.up("Space");
  assert.equal(worked.craft.elapsed, 20);
  assert.equal(worked.hungerTicks - prepared.hungerTicks, 26);
  await op("close");
  await op("calendar");
  const effort = page.locator(".clock-effort");
  assert.match(
    await effort.innerText(),
    /Sewing[\s\S]*Hunger ×1.3[\s\S]*Rest drain ×1.3/,
  );
  await page.screenshot({ path: "/tmp/me-effort.png" });
  const released = await step(12);
  assert.equal(released.hungerTicks - worked.hungerTicks, 12);
  assert.equal(released.craft.elapsed, 20);
  await effort.getByText("Idle").waitFor();
  await page.goto(base + "town");
  await page.locator("#playtest-bar").waitFor();
  await step(30);
  await op("town");
  await op("findResident:0");
  await page.locator('.resident-vitals progress[aria-label="Rest"]').waitFor();
  await page.screenshot({ path: "/tmp/me-resident-rest.png" });
  assert.deepEqual(errors, []);
  console.log(
    "Idle, actual walking, held sewing, clock costs, release, stored fractional effort and resident Rest meter passed.",
  );
} finally {
  await browser.close();
}
