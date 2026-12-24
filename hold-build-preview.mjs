import { chromePath } from "./scripts/browser.mjs";
import { withTools } from "./tool-fixture.ts";
// Run with node --import tsx hold-build-preview.mjs against the built game.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { world, site } from "./world.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1240, height: 730 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const w = JSON.parse(localStorage["maple.world.7"]);
    return { tick: w.t, j: w.players[0].projects[0], p: w.players[0] };
  });
async function until(check) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const s = await state();
    if (check(s)) return s;
    await page.waitForTimeout(70);
  }
  throw Error("Timeout: " + check);
}
try {
  const w = world(),
    p = w.players[0];
  withTools(p);
  Object.assign(p, { customized: true, wood: 6, leather: 2, x: 0, y: 0 });
  p.buildings.push(site("rack", -150, -60));
  p.projects.push({
    uid: 1,
    kind: "tent",
    stage: 0,
    x: 230,
    y: 0,
    progress: 0,
    paid: {},
  });
  p.nextSite = 2;
  await page.addInitScript((w) => {
    localStorage.setItem("maple.world.7", JSON.stringify(w));
    localStorage.setItem("maple.music", "off");
    window.tones = [];
    const schedule = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function (value, time) {
      if (value > 90) window.tones.push(value);
      return schedule.call(this, value, time);
    };
  }, w);
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  const marker = page.locator(".worksite:visible");
  await marker.hover();
  await page.mouse.down();
  await until((s) => s.j.progress >= 20);
  await page.mouse.up();
  const paused = await state();
  assert.ok(paused.p.x > 0);
  assert.equal(paused.p.wood, 0);
  assert.equal(paused.j.paid.wood, 6);
  await until((s) => s.tick > paused.tick + 12);
  assert.equal((await state()).j.progress, paused.j.progress);
  await marker.click();
  const once = await until((s) => s.j.progress > paused.j.progress);
  await until((s) => s.tick > once.tick + 12);
  assert.equal((await state()).j.progress, paused.j.progress + 10);
  // The foundation is beneath the marker. Cursor movement must not start steering.
  const box = await marker.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height + 45;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 12, y + 4);
  await until((s) => s.j.progress >= 60);
  await page.screenshot({ path: "/tmp/maple-building.png" });
  const next = await until((s) => s.j.stage === 1);
  assert.equal(next.p.x, paused.p.x);
  const after = await until((s) => s.tick > next.tick + 12);
  await page.mouse.up();
  assert.deepEqual(after.j.paid, {});
  assert.equal(after.p.leather, 2);
  await marker.hover();
  await page.mouse.down();
  await until((s) => s.j.progress >= 20);
  await page.keyboard.press("Escape");
  const stopped = await state();
  await until((s) => s.tick > stopped.tick + 12);
  await page.mouse.up();
  assert.equal((await state()).j.progress, stopped.j.progress);
  assert.equal(await page.evaluate(() => window.tones.includes(988)), false);
  await page.keyboard.down("Space");
  await until((s) => !s.j);
  await page.keyboard.up("Space");
  await page.screenshot({ path: "/tmp/maple-complete.png" });
  const tones = await page.evaluate(() => window.tones);
  // Count the three oscillators sharing a single randomized mallet pitch.
  const strikes = tones.filter(
    (f, i) =>
      Math.abs(tones[i + 1] / f - 465 / 215) < 0.001 &&
      Math.abs(tones[i + 2] / f - 1580 / 215) < 0.001,
  );
  assert.equal(strikes.length, 32, JSON.stringify(tones));
  assert.equal(tones.filter((f) => f === 392).length, 1);
  assert.ok(tones.includes(1976));
  assert.deepEqual(errors, []);
  console.log(
    "Held delivery marker from a distance, release, single click, foundation hold, stage boundary, Escape, Space and completion sounds passed.",
  );
} catch (error) {
  console.log((await page.locator("body").innerText()).slice(-550));
  await page.screenshot({ path: "/tmp/hold-error.png" });
  throw error;
} finally {
  await browser.close();
}
