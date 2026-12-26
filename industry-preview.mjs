// PORT=5174 node --import tsx industry-preview.mjs
// Seed only the active F8 slot in a fresh, isolated Chromium profile.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun, decodeRun } from "./playtest.ts";
import { site } from "./world.ts";
import { ensureResidents } from "./residents.ts";
import { syncStorage } from "./storage.ts";

const run = preset("gear"),
  p = run.world.players[0];
const furnace = { ...site("furnace", 180, 190), uid: p.nextSite++ };
p.buildings.push(furnace, { ...site("tent", -315, 185), uid: p.nextSite++ });
p.specialists.push("flint");
p.questHistory.flint = run.world.t;
ensureResidents(p);
// Stop the preset fletcher so the two logs are reserved for this test.
for (const r of p.residents) if (r.job === "fletcher") r.job = "idle";
const flint = p.residents.find((r) => r.specialty === "flint");
Object.assign(flint, { x: 55, y: 180 });
Object.assign(p, { x: 175, y: 240, activeWorkshop: furnace.uid, wood: 8 });
Object.assign(p.storage, { copperOre: 4, wood: 2 });
syncStorage(p);
const serialized = encodeRun(run);
decodeRun(serialized);
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.setDefaultTimeout(30000);
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const advance = (ticks = 0) =>
  page.evaluate(
    ([key, ticks]) => {
      for (let i = 0; i < ticks; i++) window.stepGame();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    },
    [activeKey, ticks],
  );
const state = (hero) =>
  hero.buildings.find((b) => b.uid === furnace.uid).industry;
const panel = page.locator('.works-panel[data-station="furnace"]');
try {
  await page.addInitScript(
    ([key, data]) => {
      localStorage[key] ??= data;
      const timer = window.setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms !== 50) return timer(fn, ms, ...args);
        window.stepGame = fn;
        return 0;
      };
    },
    [activeKey, serialized],
  );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  await page.locator('footer [data-op="inventory"]').click();
  await click("bagView:industry");
  await panel.waitFor();
  await click("orderWorker");
  await click("orderOptions:copper");
  await page.locator('[data-order="more"]').click();
  await page.locator('[data-order="submit"]').click();
  const order = state(await advance()).queue[0];
  assert.deepEqual(
    [order.mode, order.count, order.delegate],
    ["quantity", 2, true],
  );
  await click("industryCancel:copper:0");
  assert.equal(state(await advance()).queue.length, 0);
  await click("orderOptions:copper");
  await page.locator('[data-mode="1"]').click();
  await page.locator('[data-order="submit"]').click();
  assert.equal(state(await advance()).queue[0].mode, "maintain");
  await click("industryCancel:copper:0");
  await click("industryReserve:up");
  await click("industryAuto:toggle");
  await click("orderOptions:copper");
  await page.locator('[data-mode="2"]').click();
  await page.locator('[data-order="submit"]').click();
  assert.equal(state(await advance()).queue[0].mode, "process");
  await click("industryPause");
  assert.ok(state(await advance(10)).paused);
  await click("industryPause");
  const walking = await advance(1);
  assert.equal(walking.storage.wood, 2);
  assert.equal(
    walking.residents.find((r) => r.specialty === "flint").status,
    "To Smelting Furnace",
  );
  const blocked = await advance(730);
  assert.equal(state(blocked).queue[0].elapsed, 600);
  assert.equal(blocked.storage.wood, 1);
  assert.equal(blocked.storage.copperOre, 2);
  assert.equal(blocked.wood, 8);
  await panel
    .getByText(/Wood held in reserve/)
    .first()
    .waitFor();
  await page.screenshot({ path: "/tmp/industry-reserve.png" });
  await click("industryReserve:down");
  const finished = await advance(330);
  assert.equal(finished.storage.copper, 1);
  assert.equal(finished.storage.wood, 0);
  assert.equal(finished.wood, 8);
  assert.ok(state(finished).queue[0].elapsed > 0);
  await click("industryCancel:copper:0");
  const cancelled = await advance(2);
  assert.equal(cancelled.storage.copperOre, 2);
  assert.equal(cancelled.storage.copper, 1);
  assert.equal(state(cancelled).queue.length, 0);
  assert.deepEqual(errors, []);
  console.log(
    "Flint smelted copper, stopped at the wood reserve and returned the cancelled load. All order modes passed.",
  );
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(-1350));
  await page.screenshot({ path: "/tmp/industry-preview-failure.png" });
  throw e;
} finally {
  await browser.close();
}
