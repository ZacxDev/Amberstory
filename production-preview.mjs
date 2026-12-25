import { chromePath } from "./scripts/browser.mjs";
// node --import tsx production-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { world, site } from "./world.ts";
import { ensureResidents } from "./residents.ts";
import { tanTicks } from "./tanning.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
let page;
try {
  page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const w = world(),
    p = w.players[0];
  p.customized = true;
  p.quest = 1;
  w.t = 300;
  p.questHistory.patrol = w.t;
  const rack = (x, remaining) => ({
    ...site("rack", x, -55),
    batch: { ready: w.t + remaining, worker: false },
  });
  p.buildings = [
    site("crate", -400, 50), // First site has no effect.
    rack(-160, tanTicks),
    rack(80, 0),
    site("bench", 275, 120),
    site("farm", -200, 185),
    site("market", 290, -58),
  ];
  p.buildings.forEach((b) => (b.uid = p.nextSite++));
  p.workers = 1;
  p.job = "plank";
  p.storage.wood = 60;
  p.specialists = ["farm", "market"];
  p.herd.adults = 1;
  ensureResidents(p);
  p.residents[0].kit.tool = {
    id: "axe",
    amount: 1,
    tool: { hp: 100, reinforced: false },
  };
  for (const r of p.residents) {
    const b = p.buildings.find((b) => b.kind === (r.specialty || "bench"));
    r.x = b.x;
    r.y = b.y + 36;
  }
  await page.addInitScript(
    (w) => {
      localStorage.setItem("maple.world.7", JSON.stringify(w));
      const timer = window.setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 50) window.stepGame = fn;
        return timer(fn, ms, ...args);
      };
    },
    w,
  );
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  const badges = page.locator("#places .production:visible");
  const label = (text) =>
    page.locator(`#places .production[aria-label^="${text}"]:visible`);
  await label("Tanning").waitFor();
  assert.equal(await label("Tanning").innerText(), "");
  assert.equal(await label("Tanning").evaluate(e=>getComputedStyle(e,"::before").content),"none");
  const pickup = page.getByRole("button", {
    name: "Collect leather",
    exact: true,
  });
  await pickup.locator('[data-material="leather"] img').waitFor();
  assert.equal(await pickup.textContent(), "");
  await label("Trading").waitFor();
  await label("Farming").waitFor();
  await label("Splitting").waitFor();
  for (const value of await badges.allTextContents())
    assert.doesNotMatch(value, /[a-z]/i);
  await page.screenshot({ path: "/tmp/production.png" });
  const start = await label("Tanning").evaluate((e) =>
    e.style.getPropertyValue("--progress"),
  );
  await pickup.click();
  await page.locator('[data-op="collectLeather"]').click();
  await page.locator('dialog [data-op="close"]').click();
  await pickup.waitFor({ state: "hidden" });
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.notEqual(
    await label("Tanning").evaluate((e) =>
      e.style.getPropertyValue("--progress"),
    ),
    start,
  );
  assert.equal(
    await label("Tanning").evaluate(
      (e) => getComputedStyle(e, "::before").animationName,
    ),
    "none",
  );
  // Advance the live simulation without waiting for hundreds of rendered frames.
  await page.evaluate(ticks => {
    for (let i = 0; i < ticks; i++) window.stepGame();
  }, tanTicks);
  await pickup.waitFor();
  assert.equal(await label("Tanning").count(), 0);
  await pickup.click();
  await page.locator('[data-op="collectLeather"]').click();
  await page.locator('dialog [data-op="close"]').click();
  await pickup.waitFor({ state: "hidden" });
  const saved = await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
  assert.equal(saved.leather, 2);
  assert.equal(saved.storage.plank > 0, true);
  assert.deepEqual(errors, []);
  console.log(
    "Separate rack timers, pickup, live producers and reduced motion passed.",
  );
} catch (e) {
  console.log(await page.locator("body").innerText());
  await page.screenshot({ path: "/tmp/production-error.png" });
  throw e;
} finally {
  await browser.close();
}
