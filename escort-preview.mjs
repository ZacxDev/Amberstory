import { markTownRoute } from "./scripts/playtest-controls.mjs";
// PORT=5174 node --import tsx escort-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const step = (ticks) =>
  page.evaluate(
    ([ticks, key]) => {
      for (let i = 0; i < ticks; i++) window.advance();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    },
    [ticks, activeKey],
  );
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const shot = (name) =>
  page.screenshot({ path: "/tmp/maple-escort-" + name + ".png" });
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
try {
  await page.addInitScript(() => {
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.advance = fn;
        return 0;
      }
      return interval(fn, ms, ...args);
    };
  });
  await page.goto(url + "=escort");
  const row = page.locator("#escort-hud .escort-row");
  await row.waitFor();
  const travelling = await step(1);
  const id = travelling.tutorial.guardId;
  const reed = (p) => p.residents.find((r) => r.id === id);
  await shot("journey");
  const down = await step(30);
  assert.equal(reed(down).hp, 0);
  assert.equal(reed(down).home, reed(travelling).home);
  assert.match(
    await row.getAttribute("aria-label"),
    /Revive Reed.*Maplewilds.*0 \/ 100 HP/,
  );
  const mark = page.locator("#places .escort-revive:visible");
  await mark.waitFor();
  await shot("down");
  await click("map");
  await page.locator("dialog .escort-row.downed").waitFor();
  await shot("map");
  await click("close");
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto(url);
  await mark.waitFor();
  await shot("phone");
  assert.ok(
    await row.evaluate(
      (el) =>
        el.getBoundingClientRect().right <= innerWidth &&
        el.scrollWidth <= el.clientWidth + 1,
    ),
  );
  assert.ok(
    await mark.evaluate(
      (el) =>
        el.getBoundingClientRect().left >= 0 &&
        el.getBoundingClientRect().right <= innerWidth,
    ),
  );
  await mark.click();
  const healed = await step(70);
  assert.ok(reed(healed).hp > 0);
  assert.equal(healed.food, down.food - 1);
  await shot("revived");
  await markTownRoute(page);
  await page.locator(".trail-sign.guided:visible, .expedition:visible").first().evaluate(el=>el.click());
  await step(200);
  await step(1);
  await shot("away");
  await row.click();
  assert.equal(
    (await step(80)).zone,
    "Outskirts",
    "HUD follows the trail toward the recruit",
  );
  await markTownRoute(page);
  await page.locator(".trail-sign.guided:visible, .expedition:visible").first().evaluate(el=>el.click());
  await step(200);
  await step(1);
  await page.setViewportSize({ width: 1360, height: 800 });
  // After arrival the ordinary resident marker replaces the travelling card.
  const settled = await step(320);
  assert.equal(reed(settled).escort, undefined);
  assert.equal(reed(settled).home, reed(down).home);
  assert.equal(await row.count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Travelling resident HP and zone, downed state, map and phone markers, revival and arrival passed.",
  );
} catch (e) {
  await shot("error");
  console.error((await page.locator("body").innerText()).slice(-750), errors);
  throw e;
} finally {
  await browser.close();
}
