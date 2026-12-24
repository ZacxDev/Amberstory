// PORT=5174 node --import tsx station-menu-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 760 }
        : { width: 992, height: 1150 },
      reducedMotion: mobile ? "reduce" : "no-preference",
      hasTouch: mobile,
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(20000);
    await page.addInitScript((key) => {
      localStorage["maple.world.7"] ??= "keep";
      localStorage[key] ??= "prior";
      const real = setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 50) {
          window.step = fn;
          return 0;
        }
        return real(fn, ms, ...args);
      };
    }, namedPrefix + "test");
    const step = (n) =>
      page.evaluate((n) => {
        for (let i = 0; i < n; i++) window.step();
      }, n);
    const op = (id) => page.locator('[data-op="' + id + '"]:visible').first();
    const shot = (name) =>
      page.screenshot({
        path: "/tmp/station-" + name + (mobile ? "-phone" : "") + ".png",
      });
    await page.goto(
      "http://127.0.0.1:" +
        (process.env.PORT || 5174) +
        "/?playtest=bench-practice",
    );
    await page.locator("#playtest-bar").waitFor();
    await step(1);
    await op("inventory").click();
    await op("workshop").click();
    const head = page.locator(".bench-head");
    await head.waitFor();
    assert.doesNotMatch(await head.innerText(), /XP|speed|Gear ≤/);
    assert.equal(
      await head.locator('[role="progressbar"]').getAttribute("aria-valuenow"),
      "96",
    );
    assert.equal(await head.locator(".station-benefits").count(), 0);
    await shot("start");
    for (const id of ["saw", "craftPart:binding"]) {
      const button = op(id);
      await button.scrollIntoViewIfNeeded();
      const before = await button.boundingBox();
      await page.mouse.move(before.x + 10, before.y + before.height - 1);
      await page.waitForTimeout(400);
      assert.deepEqual(await button.boundingBox(), before);
      await page.mouse.move(1, 1);
    }
    await op("craftPart:binding").click();
    await page.keyboard.down("Space");
    await step(22);
    const meter = page.locator(".work-meter");
    await meter.waitFor();
    await meter.scrollIntoViewIfNeeded();
    const progress = await meter.locator("progress").elementHandle();
    const first = await progress.evaluate((el) => el.value);
    assert.ok(first > 0 && first < 40, String(first));
    await shot("binding");
    await step(18);
    assert.ok(
      await progress.evaluate((el, v) => el.isConnected && el.value > v, first),
    );
    assert.equal(
      await meter
        .locator(".work-mini img")
        .last()
        .evaluate((el) => getComputedStyle(el).animationName === "none"),
      mobile,
    );
    assert.ok(
      await page
        .locator(".context-scroll")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await step(45);
    await page.keyboard.up("Space");
    await page.locator(".station-output [data-item=binding]").waitFor();
    assert.match(await head.innerText(), /Lv 2/);
    const perk = head.locator(".station-benefits");
    assert.match(await perk.getAttribute("data-tip"), /2.5% crafting speed/);
    if (mobile) await perk.tap();
    else await perk.hover();
    await shot("level");
    await op("saw").click();
    await page.keyboard.down("Space");
    await step(32);
    await meter.scrollIntoViewIfNeeded();
    await shot("split");
    assert.ok(await meter.locator("img[src$='avatar-axe.webp']").count());
    await page.keyboard.up("Space");
    await page.locator('[data-op^="industryCancel:"]').first().click();
    await step(2);
    const state = await page.evaluate(
      ([key, n]) => {
        dispatchEvent(new Event("pagehide"));
        return [
          JSON.parse(localStorage[key]).world.players[0],
          localStorage["maple.world.7"],
          localStorage[n],
        ];
      },
      [activeKey, namedPrefix + "test"],
    );
    assert.equal(state[0].craft, null);
    assert.equal(
      state[0].buildings.find((b) => b.kind === "bench").workXP,
      100,
    );
    assert.deepEqual(state.slice(1), ["keep", "prior"]);
    assert.deepEqual(errors, []);
    console.log(
      mobile ? "Phone" : "Desktop",
      "station hover, animation, stable live progress, level, tray, cancel and isolation passed",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
