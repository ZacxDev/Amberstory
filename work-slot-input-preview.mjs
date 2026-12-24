// Disposable profile. Verify the touch selection and controller activation paths.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";
const b = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await b.newPage({
  viewport: { width: 390, height: 790 },
  hasTouch: true,
});
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const state = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0];
  }, activeKey);
const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
try {
  await page.addInitScript(() => {
    window.pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false })),
      connected: true,
    };
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [window.pad],
    });
  });
  const confirm = () =>
    page.evaluate(async () => {
      const advance = () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
      window.pad.buttons[0].pressed = true;
      await advance();
      window.pad.buttons[0].pressed = false;
      await advance();
    });
  await page.goto(
    "http://127.0.0.1:" +
      (process.env.PORT || 5174) +
      "/?playtest=repair-lesson",
  );
  await op("inventory").tap();
  await op("workshop").tap();
  const axe = page.locator("[data-service-worn=axe]");
  const slot = page.locator("[data-service-drop]");
  await axe.tap();
  await page.locator(".selected-work").waitFor();
  await slot.tap();
  await op("equipWork").waitFor();
  assert.equal((await state()).equipped.axe, undefined);
  await page.screenshot({ path: "/tmp/service-slot-phone.png" });
  await op("equipWork").tap();
  await axe.waitFor();
  assert.equal((await state()).equipped.axe, "axe");
  await axe.focus();
  await confirm();
  await op("putWork").focus();
  await confirm();
  await op("equipWork").focus();
  await confirm();
  await axe.waitFor();
  assert.equal((await state()).equipped.axe, "axe");
  assert.deepEqual(errors, []);
  console.log(
    "Touch transfer, physical removal, controller placement and re-equip passed.",
  );
} catch (e) {
  console.error(errors);
  await page.screenshot({ path: "/tmp/work-slot-error.png" });
  throw e;
} finally {
  await b.close();
}
