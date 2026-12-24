// PORT=5174 node --import tsx woodworking-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import {
  activeKey,
  automaticPrefix,
  namedPrefix,
  decodeRun,
} from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const step = (n) =>
  page.evaluate((n) => {
    for (let i = 0; i < n; i++) window.stepGame();
  }, n);
const read = (key) =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return localStorage[k];
  }, key);
const snapshot = async () => decodeRun(await read(activeKey)).world.players[0];
try {
  await page.addInitScript((k) => {
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.stepGame = fn;
        return 0;
      }
      return interval(fn, ms, ...args);
    };
    localStorage["maple.world.7"] ??= "keep";
    localStorage[k] ??= "keep";
  }, namedPrefix + "prior");
  for (const id of ["splitting", "bronze-saw", "sawmill"]) {
    const early = id === "splitting";
    await page.goto(url + "=" + id);
    await page.locator("#playtest-bar").waitFor();
    await step(1);
    const before = await snapshot();
    await click("inventory");
    await click("workshop");
    if (id === "bronze-saw") {
      await click("installSaw");
      await step(2);
      await page.waitForFunction(
        (k) => !!localStorage[k],
        automaticPrefix + "Bronze saw",
      );
      const saw = decodeRun(await read(automaticPrefix + "Bronze saw"));
      assert.ok(saw.world.players[0].buildings.some((b) => b.bronzeSaw));
    }
    const button = page.locator('[data-op="saw"]:visible').first();
    await button.waitFor();
    assert.match(await button.innerText(), early ? /split/i : /saw/i);
    await page.screenshot({ path: "/tmp/bench-" + id + ".png" });
    await click("saw");
    await page.keyboard.down("Space");
    await step(85);
    await page.keyboard.up("Space");
    const output = page
      .locator('.station-output [data-side="other"][data-item="plank"]')
      .first();
    await output.waitFor();
    const ready = await snapshot();
    assert.equal(ready.plank, 0);
    assert.equal(
      ready.buildings.find((b) => b.kind === "bench").finished.find(Boolean)
        .amount,
      early ? 2 : 4,
    );
    await output.click({ modifiers: ["Shift"] });
    await step(2);
    await output.waitFor({ state: "hidden" });
    const after = await snapshot();
    assert.equal(after.plank, early ? 2 : 4);
    assert.equal(
      after.toolCondition.axe.hp,
      before.toolCondition.axe.hp - (early ? 1 : 0),
    );
    if (early) assert.ok(await read(automaticPrefix + "First planks"));
    console.log(id, "passed");
  }
  assert.equal(await read("maple.world.7"), "keep");
  assert.equal(await read(namedPrefix + "prior"), "keep");
  assert.deepEqual(errors, []);
} catch (error) {
  console.log((await page.locator("body").innerText()).slice(-860));
  await page.screenshot({ path: "/tmp/woodworking-failure.png" });
  throw error;
} finally {
  await browser.close();
}
