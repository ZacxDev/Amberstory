import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      hasTouch: mobile,
      viewport: mobile
        ? { width: 390, height: 800 }
        : { width: 1280, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => {
      errors.push(e);
      console.error(e.message);
    });
    await page.addInitScript(() => {
      const old = setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 50) {
          window.step = fn;
          return 0;
        }
        return old(fn, ms, ...args);
      };
    });
    const advance = (n) =>
      page.evaluate(
        ([n, key]) => {
          for (let i = 0; i < n; i++) window.step();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world.players[0];
        },
        [n, activeKey],
      );
    const head = (p) =>
      p.buildings.find((b) => b.kind === "bench").industry.queue[0];
    const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
    const url =
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";
    await page.goto(url + "bench-practice");
    await page.locator("#playtest-bar").waitFor();
    await advance(1);
    await op("inventory").click();
    await op("workshop").click();
    await op("craftPart:binding").click();
    await op("craftPart:binding").click();
    assert.equal(head(await advance(0)).count, 2);
    await op("industryLess:binding:0").click();
    await op("saw").click();
    await op("industryUp:plank:1").click();
    assert.equal(head(await advance(0)).key, "plank");
    await op("industryCancel:plank:0").click();
    await op("industryPause").click();
    assert.ok(
      (await advance(0)).buildings.find((b) => b.kind === "bench").industry
        .paused,
    );
    await op("industryPause").click();
    assert.equal(head(await advance(25)).elapsed, 25);
    const toggle = () =>
      mobile ? op("industryPause").tap() : op("industryPause").click();
    await toggle();
    assert.equal(head(await advance(35)).elapsed, 25);
    await page.screenshot({
      path: "/tmp/active-craft-" + (mobile ? "phone" : "desktop") + ".png",
    });
    await toggle();
    const done = await advance(55);
    assert.equal(done.craft, null);
    assert.equal(done.buildings.find((b) => b.kind === "bench").workXP, 100);
    await op("craftPart:binding").click();
    await op("industryDelegate:binding:0").click();
    await page.locator(".station-recipe .order-row").waitFor();
    await page.locator(".station-recipe .order-row").scrollIntoViewIfNeeded();
    await page.screenshot({
      path: "/tmp/resident-order-" + (mobile ? "phone" : "desktop") + ".png",
    });
    assert.equal(
      (await advance(100)).buildings.find((b) => b.kind === "bench").industry
        .queue[0].elapsed,
      0,
    );
    await op("close").click();
    await op("town").click();
    await op("findResident:0").click();
    await op("job:craft").click();
    const tasked = await advance(300);
    assert.equal(tasked.storage.binding, 1);
    assert.equal(tasked.buildings.find((b) => b.kind === "bench").workXP, 104);
    if (!mobile) {
      await page.goto(url + "craft-priority");
      await page.locator("#playtest-bar").waitFor();
      assert.equal((await advance(10)).residents[0].job, "craft");
      const delivered = await advance(300);
      assert.equal(delivered.storage.binding, 1);
      assert.equal(delivered.residents[0].job, "food");
      await page.goto(url + "held-work");
      await page.locator("#playtest-bar").waitFor();
      await advance(1);
      await op("inventory").click();
      await op("workshop").click();
      await op("saw").click();
      assert.equal(head(await advance(20)).elapsed, 20);
      const split = await advance(80);
      assert.equal(
        split.buildings.find((b) => b.kind === "bench").finished[0].amount,
        2,
      );
      await page.goto(url + "craft");
      await page.locator("#playtest-bar").waitFor();
      await advance(1);
      await op("inventory").click();
      if (!(await op("openAxe").count())) await op("crafting").click();
      await op("openAxe").click();
      await op("craftTool:axe").click();
      assert.equal((await advance(30)).craft.elapsed, 30);
      assert.ok((await advance(30)).crafted.axe);
    }
    await page.goto(url + "batch-handoff");
    await page.locator("#playtest-bar").waitFor();
    const before = await advance(1);
    await op("inventory").click();
    await op("workshop").click();
    const axe = page.locator('.station-recipe [data-recipe-preview="axe"]');
    await axe.click();
    await page.locator("#recipe-preview:visible").waitFor();
    await op("industryQueue:fieldAxe").click();
    const started = await advance(32);
    assert.equal(head(started).elapsed, 32);
    await op("industryDelegate:fieldAxe:0").click();
    assert.ok(head(await advance(1)).delegate);
    const supplied = await advance(300);
    assert.equal(head(supplied), undefined);
    for (const material of ["wood", "axeHead", "plantCord"])
      assert.equal(supplied.storage[material], before.storage[material] - 1);
    assert.equal(supplied.gearChest.length, before.gearChest.length + 1);
    assert.equal(supplied.gearChest.at(-1).id, "axe");
    assert.equal(supplied.gearChest.at(-1).tool.hp, 100);
    assert.deepEqual(errors, []);
    await page.close();
  }
  console.log(
    "Automatic work, pointer and touch pause, hand tools, resident orders and XP passed.",
  );
} finally {
  await browser.close();
}
