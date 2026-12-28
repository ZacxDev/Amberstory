import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(14000);
await page.addInitScript(() => {
  window.pad = {
    axes: [0, 0, 0, 0],
    connected: true,
    buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
  };
  Object.defineProperty(navigator, "getGamepads", {
    value: () => [window.pad],
  });
});
const push = (i, pressed) =>
  page.evaluate(
    ([i, v]) => {
      window.pad.buttons[i].pressed = v;
    },
    [i, pressed],
  );
try {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=duel",
  );
  await page.locator("#playtest-bar").waitFor();
  await page.waitForTimeout(300);
  const bar = page.locator(".enemy-health:visible").first();
  assert.equal(await bar.isVisible(), false);
  await push(6, true);
  await page.waitForTimeout(500);
  await push(6, false);
  assert.equal(await bar.isVisible(), false);
  await push(7, true);
  await bar.waitFor();
  await push(7, false);
  await page.screenshot({ path: "/tmp/rt-hit.jpg" });
  console.log(
    "Trigger lock does not reveal HP. Actual controller strike reveals it.",
    await bar.innerText(),
  );
  await page.keyboard.press("o");
  await page.locator("[data-op=controls]").click();
  await page
    .locator("[data-bind-action=skills][data-bind-slot=secondary]")
    .click();
  await page.mouse.click(460, 330, { button: "middle" });
  await page.keyboard.press("Escape");
  // Leaving Controls returns to Settings. Close it before testing gameplay.
  await page.locator('dialog[open][data-panel="settings"]').waitFor();
  await page.keyboard.press("Escape");
  await page.locator("dialog[open]").waitFor({ state: "hidden" });
  await page.mouse.click(700, 540, { button: "middle" });
  await page.locator("dialog[open] [data-view=skills]").waitFor();
  console.log("Mouse 3 rebound to Skills.");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
