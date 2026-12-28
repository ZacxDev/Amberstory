// A disposable origin, synthetic standard pad and a new Trail chest per layout.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";

const server = await preview({
  build: { outDir: process.argv[2] || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const width of [1280, 390]) {
    const page = await browser.newPage({
      serviceWorkers: "block",
      viewport: { width, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    page.setDefaultTimeout(25000);
    await page.addInitScript((prefix) => {
      localStorage["maple.world.7"] = "solo";
      localStorage[prefix + "chest"] = "checkpoint";
      localStorage["maple.diagnostics"] = "off";
      window.pad = {
        connected: true,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
      };
      Object.defineProperty(navigator, "getGamepads", {
        value: () => [window.pad],
      });
    }, namedPrefix);
    const press = (button) =>
      page.evaluate(async (i) => {
        for (const pressed of [true, false]) {
          pad.buttons[i].pressed = pressed;
          for (let n = 0; n < 2; n++) await new Promise(requestAnimationFrame);
        }
      }, button);
    const focused = async (selector) => {
      const result = await page.evaluate(
        (sel) =>
          document.activeElement.matches(sel)
            ? null
            : document.activeElement.outerHTML.slice(0, 155),
        selector,
      );
      assert.equal(
        result,
        null,
        "Expected " + selector + ", focused " + result,
      );
    };
    const take = '[data-op="takeAllLoot:cache-trail"]';
    const loot = page.locator('[data-loot="cache-trail"]');
    const slot = (i) => '[data-loot-slot="' + i + '"]';
    await page.goto(server.resolvedUrls.local[0] + "?playtest=loot");
    await page.locator("#playtest-bar").waitFor();
    // Pick out the chest even if wildlife moves closer.
    for (
      let n = 0;
      n < 24 &&
      (await page.locator("#pad-focus").getAttribute("data-target")) !==
        "cache-trail";
      n++
    )
      await press(5);
    assert.equal(
      await page.locator("#pad-focus").getAttribute("data-target"),
      "cache-trail",
    );
    await press(2);
    await loot.waitFor();
    await page.locator(take + ":focus").waitFor();
    await press(4);
    await focused(slot(11));
    await press(5);
    await focused(slot(0));
    const count = await loot.locator("[data-loot-slot][data-item]").count();
    assert.ok(count > 0);
    const occupied = await loot
      .locator("[data-loot-slot][data-item]")
      .first()
      .getAttribute("data-loot-slot");
    for (let i = 0; i < Number(occupied); i++) await press(5);
    await press(0);
    await page.locator(slot(occupied) + ":not([data-item]):focus").waitFor();
    const ring = await page
      .locator(slot(occupied))
      .evaluate((el) => getComputedStyle(el).outlineStyle);
    assert.equal(ring, "solid");
    await press(2);
    assert.equal(
      await loot.locator("[data-loot-slot][data-item]").count(),
      count - 1,
    );
    for (let n = 1; n <= 12; n++) {
      await press(5);
      await focused(slot((Number(occupied) + n) % 12));
    }
    for (let n = 0; n < Number(occupied); n++) await press(4);
    await press(15);
    await focused(slot(1));
    await press(13);
    await focused(slot(width === 390 ? 6 : 7));
    if (width === 390) {
      await press(13);
      await focused(slot(11));
    }
    await press(13);
    await focused(take);
    await press(13);
    await focused('[data-cell="0"]');
    await press(4);
    const last = await loot
      .locator(".pack-pane [data-cell]")
      .last()
      .getAttribute("data-cell");
    await focused('[data-cell="' + last + '"]');
    await press(5);
    await focused('[data-cell="0"]');
    await press(14);
    await focused(slot(11));
    await press(13);
    await focused(take);
    await press(0);
    await page.locator(take + ":disabled").waitFor();
    assert.equal(await loot.locator("[data-loot-slot][data-item]").count(), 0);
    await focused(slot(0));
    await press(1);
    await loot.waitFor({ state: "hidden" });
    assert.deepEqual(
      await page.evaluate(
        ([key, prefix]) => {
          dispatchEvent(new Event("pagehide"));
          return [
            localStorage["maple.world.7"],
            localStorage[prefix + "chest"],
            JSON.parse(localStorage[key])
              .world.chests.find((c) => c.key === "cache-trail")
              .slots.every((s) => !s),
          ];
        },
        [activeKey, namedPrefix],
      ),
      ["solo", "checkpoint", true],
    );
    assert.deepEqual(errors, []);
    console.log(
      width,
      "Take all, slot cycling, empty focus after transfer, D-pad, backpack and save isolation passed",
    );
    await page.close();
  }
} finally {
  await browser.close();
  server.httpServer.close();
}
