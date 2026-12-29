import { chromium } from "playwright";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromePath } from "./scripts/browser.mjs";
const server = await preview({
  build: { outDir: process.argv[2] || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const b = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await b.newPage({
  serviceWorkers: "block",
  viewport: { width: 1200, height: 760 },
});
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.setDefaultTimeout(30000);
try {
  await page.addInitScript(() => {
    localStorage["maple.diagnostics"] = "off";
    window.pad = {
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
    };
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [window.pad],
    });
  });
  const press = (i) =>
    page.evaluate(async (i) => {
      for (const state of [true, false]) {
        window.pad.buttons[i].pressed = state;
        // One poll down is a tap even on slow software renderers.
        for (let n = 0; n < (i===9 && state ? 1 : 4); n++) await new Promise(requestAnimationFrame);
      }
    }, i);
  const active = () =>
    page.evaluate(() => document.activeElement.outerHTML.slice(0, 175));
  const focus = async (selector) => {
    console.log(await active());
    assert.ok(
      await page.evaluate(
        (sel) => document.activeElement.matches(sel),
        selector,
      ),
      selector,
    );
  };
  const close = page.locator("dialog[open] [data-op=close]");
  await page.goto(server.resolvedUrls.local[0] + "?playtest=explore");
  await page.locator("#playtest-bar").waitFor();
  await press(9);
  await focus('[data-op="controls"]');
  assert.equal(await close.isVisible(), false);
  await page.screenshot({ path: "/tmp/pad-menu-settings.png" });
  await press(5);
  await focus("[data-volume=music]");
  const level = await page.locator("[data-volume=music]").inputValue();
  await press(14);
  assert.equal(Number(await page.locator("[data-volume=music]").inputValue()),Math.max(0, Number(level)-5));
  await press(4);
  await focus('[data-op="controls"]');
  await press(0);
  await focus("[data-bind-action=use]");
  assert.equal(
    await page.locator("[data-bind-tab=gamepad]").getAttribute("aria-pressed"),
    "true",
  );
  await press(1);
  await focus('[data-op="controls"]');
  await press(1);
  assert.equal(await page.locator("dialog[open]").count(), 0);
  await press(3);
  await page.screenshot({ path: "/tmp/pad-menu-bags.png" });
  await focus('dialog[open] :is([data-item],button:not([data-op="close"]))');
  const gear = page.locator("dialog[open] [data-inspect][data-item]").first();
  await gear.focus();
  await press(2);
  await page.locator(".gear-inspect[open]").waitFor();
  await focus(
    '.gear-inspect :is(button:not([data-op="closeGear"]),[role=button])',
  );
  assert.equal(
    await page.locator(".gear-inspect [data-op=closeGear]").isVisible(),
    false,
  );
  await press(1);
  assert.equal(await page.locator(".gear-inspect[open]").count(), 0);
  assert.equal(await page.locator("dialog[open]").count(), 1);
  const cursor = () =>
    page.evaluate(
      () => getComputedStyle(document.querySelector("main canvas")).cursor,
    );
  assert.equal(await cursor(), "none");
  await page.mouse.move(200, 200);
  await close.waitFor();
  assert.notEqual(await cursor(), "none");
  await page.waitForTimeout(1200);
  await page.mouse.move(215, 200);
  await page.waitForTimeout(1100);
  assert.notEqual(await cursor(), "none");
  await close.waitFor({ state: "hidden" });
  assert.equal(await cursor(), "none");
  assert.equal(await page.locator("html.pad-mode").count(), 1);
  await page.mouse.move(240, 200);
  await close.waitFor();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await page.keyboard.press("o");
  await close.waitFor();
  await press(13);
  assert.equal(await close.isVisible(), false);
  await page.evaluate(() => (window.pad.connected = false));
  await close.waitFor();
  assert.notEqual(await cursor(), "none");
  await close.click();
  assert.deepEqual(errors, []);
  console.log(
    "Controller action focus, nested B, mouse/keyboard restoration and disconnect passed.",
  );
} finally {
  await b.close();
  server.httpServer.close();
}
