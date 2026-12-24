// Deterministic spear deflection and fresh solo save in isolated browser profiles.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world, mob } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage["maple.world.6"] = '{"old":true}';
    localStorage["maple.playtest.1.named.kept"] = "backup";
    const original = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.stepGame = fn;
        return 0;
      }
      return original(fn, ms, ...args);
    };
    window.tones = [];
    const schedule = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function (v, t) {
      if (v > 100) window.tones.push(v);
      return schedule.call(this, v, t);
    };
    localStorage["maple.music"] = "off";
  });
  await page.goto(url);
  await page.locator('[data-op="wear"]').click();
  const saved = await page.evaluate(() => [
    JSON.parse(localStorage["maple.world.7"]).players[0].buildings.length,
    localStorage["maple.world.6"],
    localStorage["maple.playtest.1.named.kept"],
  ]);
  assert.deepEqual(saved, [0, '{"old":true}', "backup"]);
  const w = world(12, true),
    p = w.players[0];
  p.customized = true;
  p.x = p.y = 0;
  p.zone = "Deepwood";
  p.lootSeed = 1972;
  p.motion.dir = { x: 1, y: 0 };
  withTools(p, ["spear"]);
  w.t = 50;
  w.mobs = [mob(p.zone, "wolf", 40, 0)];
  await page.addInitScript(
    (raw) => (localStorage["maple.world.7"] = raw),
    JSON.stringify(w),
  );
  await page.reload();
  await page.locator("main canvas").first().waitFor();
  assert.equal(await page.locator(".enemy-health:visible").count(), 0);
  await page.keyboard.press("Alt");
  const actual = await page.evaluate(() => {
    window.tones.length = 0;
    let now = performance.now();
    performance.now = () => now;
    window.stepGame();
    now += 85;
    window.dispatchEvent(new Event("pagehide"));
    return {
      tones: window.tones,
      hp: JSON.parse(localStorage["maple.world.7"]).players[0].hp,
    };
  });
  await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
  await page.screenshot({ path: "/tmp/spear-deflect.png" });
  assert.equal(actual.hp, 100);
  assert.ok(
    actual.tones.some((f) => f > 1400 && f < 1560),
    JSON.stringify(actual),
  );
  assert.ok(
    actual.tones.some((f) => f > 2140 && f < 2380),
    JSON.stringify(actual),
  );
  assert.deepEqual(errors, []);
  console.log(
    "New solo world, separate named checkpoint, frontal parry and metallic audio scheduling passed.",
  );
} finally {
  await browser.close();
}
