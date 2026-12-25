import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";
import { beginPart } from "./component-preview-helper.mjs";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const [size, width, animals, remaining] of [
    ["small", 1090, ["squirrel", "rabbit"], 19.75],
    ["large", 390, ["boar", "buck"], 18.5],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 790 },
      hasTouch: true,
    });
    page.setDefaultTimeout(45000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(() => {
      const timer = window.setInterval;
      window.setInterval = (fn, n, ...args) => {
        if (n === 50) {
          window.step = fn;
          return 0;
        }
        return timer(fn, n, ...args);
      };
    });
    await page.goto(
      "http://127.0.0.1:" +
        (process.env.PORT || 5174) +
        "/?playtest=dressing-" +
        size,
    );
    await page.locator("#playtest-bar").waitFor();
    const advance = (n) =>
      page.evaluate((count) => {
        for (let i = 0; i < count; i++) window.step();
      }, n);
    await advance(12);
    const buttons = page.locator("#places .harvest-marker:visible");
    await buttons.first().waitFor();
    assert.equal(await buttons.count(), 2);
    await page.screenshot({ path: "/tmp/dressing-" + size + ".png" });
    const marker = page.getByRole("button",{name:"Harvest "+animals[0],exact:true});
    assert.equal(await marker.innerText(), "");
    assert.ok((await marker.boundingBox()).width <= 32);
    await marker.click();
    await advance(35);
    const panel = page.locator(".harvest-panel");
    await panel.waitFor({ timeout: 9000 });
    const id = await panel.getAttribute("data-drop");
    await page.screenshot({ path: "/tmp/dressing-" + size + "-panel.png" });
    const stop = await beginPart(
      page,
      "processCarcass:rawMeat:" + id,
      width < 500,
    );
    await advance(45);
    await stop();
    await advance(2);
    const p = await page.evaluate((k) => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[k]).world.players[0];
    }, activeKey);
    assert.equal(p.huntingKnife, remaining);
    assert.deepEqual(errors, []);
    console.log(size, p.rawMeat, p.huntingKnife, p.skills.processing);
    await page.close();
  }
} finally {
  await browser.close();
}
