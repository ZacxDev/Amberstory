import { chromium } from "playwright";
import { chromePath } from "./browser.mjs";
import { activeKey, preset, encodeRun } from "../playtest.ts";
import { site } from "../world.ts";
import { tanTicks } from "../tanning.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const mobile of [false]) {
    const page = await browser.newPage({
      viewport: { width: mobile ? 360 : 1260, height: 780 },
      hasTouch: mobile,
    });
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const run = preset("build"),
      p = run.world.players[0];
    p.buildings.push({ ...site("rack", 0, 0), uid: p.nextSite++ });
    p.hide = 2;
    p.rawSinew = 1;
    await page.addInitScript(
      ([key, data]) => {
        localStorage[key] = data;
        window.pad = {
          connected: true,
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 18 }, () => ({ pressed: false })),
        };
        Object.defineProperty(navigator, "getGamepads", {
          value: () => [window.pad],
        });
        const timer = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.step = fn;
            return 0;
          }
          return timer(fn, ms, ...args);
        };
      },
      [activeKey, encodeRun(run)],
    );
    const advance = (n) =>
      page.evaluate(
        ([n, key]) => {
          for (let i = 0; i < n; i++) window.step();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world.players[0];
        },
        [n, activeKey],
      );
    const item = (id) =>
      page.locator('.pack-pane .cell[data-item="' + id + '"]').first();
    const slot = page.locator("[data-rack]");
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5318) + "/?playtest",
    );
    await page.getByRole("button", { name: "Open rack", exact: true }).click();
    await advance(10);
    await slot.waitFor();
    assert.equal(await item("hide").getAttribute("data-fit"), "true");
    assert.equal(await item("rawSinew").getAttribute("data-fit"), "true");
    assert.equal(await item("wood").getAttribute("data-fit"), "false");
    const y = async (pressed) =>
      page.evaluate(async (pressed) => {
        pad.buttons[3].pressed = pressed;
        for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      }, pressed);
    const next = page.locator("[data-station-next]");
    console.log(await next.innerText());
    await item("hide").focus();
    await y(true);
    await y(false);
    assert.equal((await advance(5)).hide, 1);
    await page.locator('[data-motion="tan"]').waitFor();
    console.log(await next.innerText());
    await y(true);
    await advance(tanTicks + 2);
    await page.locator('[data-op="takeRack"]').waitFor();
    assert.equal((await advance(1)).leather, 0);
    await y(false);
    await y(true);
    await y(false);
    assert.equal((await advance(2)).leather, 1);
    console.log(
      "Y loaded one hide, stayed blocked until released and collected one output",
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
