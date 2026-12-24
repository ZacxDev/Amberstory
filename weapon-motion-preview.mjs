import { observeTargets, strikeSprite } from "./scripts/combat-browser.mjs";
// Capture real avatar frames as the renderer paints each weapon on a melee hit.
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";
import { command } from "./world.ts";
import { meleeTicks } from "./weapons.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const weapon of ["club", "flail"]) {
    const run = preset("flail-novice");
    const w = run.world,
      p = w.players[0];
    if (weapon === "club")
      command(w, p, {
        op: "equip",
        key: weapon,
        i: p.bag.findIndex((s) => s?.id === weapon),
      });
    assert.equal(p.equipped.spear, weapon);
    run.paused = false;
    const page = await browser.newPage({
      viewport: { width: 1200, height: 780 },
    });
    const errors = [];
    await observeTargets(page);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(
      ([k, s, id]) => {
        const original = CanvasRenderingContext2D.prototype.drawImage,
          canvases = new Set();
        CanvasRenderingContext2D.prototype.drawImage = function (img, ...args) {
          if (
            this.canvas.width === 560 &&
            img.src?.endsWith("stone-" + id + ".webp")
          )
            canvases.add(this.canvas);
          return original.call(this, img, ...args);
        };
        const timer = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.step = fn;
            return 0;
          }
          return timer(fn, ms, ...args);
        };
        window.framesSeen = () =>
          [...canvases].map((c) => c.toDataURL().split(",")[1]);
        localStorage[k] = s;
      },
      [activeKey, encodeRun(run), weapon],
    );
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
    );
    await strikeSprite(page);
    for (let i = 0; i < meleeTicks(weapon); i++)
      await page.evaluate(async () => {
        window.step();
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        );
      });
    const frames = await page.evaluate(() => window.framesSeen());
    console.log(weapon, frames.length, "avatar frames");
    assert.ok(new Set(frames).size >= 4);
    frames.forEach((data, i) =>
      writeFileSync(
        "/tmp/me-swing-" + weapon + i + ".png",
        Buffer.from(data, "base64"),
      ),
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
