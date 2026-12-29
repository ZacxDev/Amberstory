// PORT=5174 node --import tsx controls-management-preview.mjs
// Real browser input and a standard-layout virtual gamepad in an isolated profile.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1100, height: 830 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(45000);
await page.addInitScript((prefix) => {
  localStorage["maple.world.7"] ??= "campaign";
  localStorage[prefix + "old"] ??= "checkpoint";
  localStorage["maple.music"] = "off";
  window.pad = {
    connected: true,
    index: 0,
    mapping: "standard",
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ value: 0, pressed: false })),
  };
  Object.defineProperty(navigator, "getGamepads", {
    value: () => (window.pad ? [window.pad] : []),
  });
}, namedPrefix);
const panel = (name) =>
  page.locator(`dialog[open][data-panel="${name}"]`).waitFor();
const binding = (action, slot = "primary") =>
  page.locator(`[data-bind-action="${action}"][data-bind-slot="${slot}"]`);
const key = (key) => page.keyboard.press(key);
const press = (i) =>
  page.evaluate(async (i) => {
    const btn = window.pad.buttons[i];
    btn.pressed = true;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
    btn.pressed = false;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  }, i);
const x = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0].x;
  }, activeKey);
const ready = () => page.locator("#playtest-bar").waitFor();
const preferences = async () => {
  await key("o");
  await panel("settings");
  await page.locator('dialog[open] [data-op="controls"]').click();
  await binding("map").waitFor();
};
const close = async () => {
  await key("Escape");
  if (await page.locator("dialog[open]").count()) await key("Escape");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
};
try {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=explore",
  );
  await ready();
  await key("m");
  await panel("map");
  await close();
  await key("k");
  await panel("inventory"); await page.locator('[data-view="skills"]').waitFor();
  await close();
  await preferences();
  await binding("map").click();
  await key("k");
  await page.locator('[data-binding="swap"]').click();
  assert.equal(await binding("skills").innerText(), "M");
  assert.equal(await binding("map").innerText(), "K");
  await binding("map", "secondary").click();
  await key("z");
  await page.locator('[data-binding="swap"]').click();
  await page.screenshot({ path: "/tmp/maple-controls-keys.png" });
  await page.locator("[data-bind-tab=gamepad]").click();
  await binding("map", "pad").click();
  await press(3);
  await page.locator('[data-binding="swap"]').click();
  assert.equal(await binding("map", "pad").innerText(), "Y");
  await page.screenshot({ path: "/tmp/maple-controls-pad.png" });
  await page.reload();
  await ready();
  await key("m");
  await panel("inventory"); await page.locator('[data-view="skills"]').waitFor();
  await close();
  await key("z");
  await panel("map");
  await close();
  await press(3);
  await panel("map");
  await press(1);
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await press(9);
  await panel("settings");
  await page.locator('dialog[open] [data-op="controls"]').focus();
  await press(13);
  assert.ok(
    await page.evaluate(
      () =>
        !!document.activeElement.closest("dialog[open]") &&
        document.activeElement.dataset.op !== "controls",
    ),
  );
  await press(1);
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  const before = await x();
  await page.evaluate(() => (window.pad.axes[0] = 0.08));
  await page.waitForTimeout(300);
  assert.equal(await x(), before);
  await page.evaluate(() => (window.pad.axes[0] = 1));
  await page.waitForFunction(
    ([k, before]) => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[k]).world.players[0].x > before + 5;
    },
    [activeKey, before],
  );
  await page.evaluate(() => (window.pad = null));
  await page.waitForTimeout(300);
  const stopped = await x();
  await page.waitForTimeout(300);
  assert.equal(await x(), stopped);
  await page.setViewportSize({ width: 375, height: 740 });
  await preferences();
  assert.ok(
    await page
      .locator(".binding-panel")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await page.locator('[data-binding="reset"]').click();
  assert.equal(await binding("map").innerText(), "M");
  await page.screenshot({ path: "/tmp/maple-controls-mobile.png" });
  assert.deepEqual(
    await page.evaluate(
      (p) => [localStorage["maple.world.7"], localStorage[p + "old"]],
      namedPrefix,
    ),
    ["campaign", "checkpoint"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Controls passed: shortcuts, alternate key, conflict swap, persisted gamepad, menu focus, drift, movement, disconnect, phone layout and reset.",
  );
} catch (e) {
  console.error(errors, (await page.locator("body").innerText()).slice(-450));
  await page.screenshot({ path: "/tmp/maple-controls-failed.png" });
  throw e;
} finally {
  await browser.close();
}
