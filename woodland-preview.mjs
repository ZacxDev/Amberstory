// Exercise the actual controls with an isolated world, keyboard and touch events.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";
const b = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await b.newPage({
  viewport: { width: 1260, height: 820 },
  hasTouch: true,
});
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(16000);
const shot = (key) =>
  page.screenshot({ path: "/tmp/wood-" + key + ".jpg", quality: 86 });
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const open = (panel) =>
  page.locator('dialog[data-panel="' + panel + '"][open]').waitFor();
const read = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0];
  }, activeKey);
try {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=companions",
  );
  await page.locator("#playtest-bar").waitFor();
  await shot("hud");
  for (const [key, panel] of Object.entries({
    i: "inventory",
    t: "town",
    m: "map",
    k: "inventory",
    q: "questlog",
    v: "build",
    b: "atlas",
    p: "town",
    c: "inventory",
    x: "inventory",
    y: "diplomacy",
    h: "raid",
    l: "lighting",
    o: "settings",
  })) {
    await page.keyboard.press(key);
    if (panel === "atlas") {
      await page.locator("#atlas-dialog[open]").waitFor();
      await page.locator('[aria-label="Close Atlas"]').click();
      continue;
    }
    await open(panel);
    if (key === "k") await page.locator('[data-view="skills"]').waitFor();
    if (key === "p") await page.locator(".party-section").waitFor();
    if (key === "x")
      await page.locator(".inventory-shell[data-hand-craft=true]").waitFor();
    await shot(key);
    if (key !== "o") await page.keyboard.press("Escape");
  }
  await click("controls");
  await open("controls");
  await shot("controls");
  await page.setViewportSize({ width: 375, height: 780 });
  await page.locator("[data-bind-tab=touch]").tap();
  await page.locator("[data-touch=enabled]").check();
  await page.locator("[data-side-choice=Left]").tap();
  await shot("touch-options");
  await click("close");
  await page.reload();
  const stick = page.locator("#touch-stick");
  await stick.waitFor();
  await shot("touch");
  const box = await stick.boundingBox();
  assert.ok(box.x > 160);
  const session = await page.context().newCDPSession(page);
  const move = (type, delta) =>
    session.send("Input.dispatchTouchEvent", {
      type,
      touchPoints:
        type === "touchEnd" ? [] : [{ x: box.x + 50 + delta, y: box.y + 50 }],
    });
  const x = (await read()).x;
  await move("touchStart", 0);
  await move("touchMove", -32);
  await page.waitForFunction(
    ([k, x]) => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[k]).world.players[0].x < x - 10;
    },
    [activeKey, x],
  );
  await move("touchEnd", 0);
  await page.waitForTimeout(400);
  const still = (await read()).x;
  await page.waitForTimeout(300);
  assert.equal((await read()).x, still);
  await page.locator("[data-touch-action=jump]").tap();
  await page.waitForTimeout(160);
  assert.ok((await read()).motion.jumpReady > 0);
  assert.deepEqual(errors, []);
  console.log(
    "Fourteen keyboard shortcuts, touch persistence, left-handed layout, joystick movement, release and jump passed.",
  );
} catch (e) {
  console.log(errors);
  await shot("error");
  throw e;
} finally {
  await b.close();
}
