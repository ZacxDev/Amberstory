import { holdPart } from "./component-preview-helper.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const phone of [false, true]) {
    const page = await browser.newPage({
      hasTouch: phone,
      deviceScaleFactor: phone ? 1 : 0.6,
      viewport: phone
        ? { width: 390, height: 780 }
        : { width: 1320, height: 830 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const run = preset("fresh");
    Object.assign(run.world.players[0], {
      wood: 4,
      flintStone: 2,
      treeResin:1,
      stone: 3,
      fiber: 8,
    });
    await page.addInitScript(
      ([data, key, prefix]) => {
        localStorage[key] = data;
        localStorage["maple.world.7"] = "keep";
        localStorage[prefix + "test"] = "prior";
        const old = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.step = fn;
            return 0;
          }
          return old(fn, ms, ...args);
        };
      },
      [encodeRun(run), activeKey, namedPrefix],
    );
    const advance = (n) =>
      page.evaluate(
        ([ticks, key]) => {
          for (let i = 0; i < ticks; i++) window.step();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[key]).world.players[0];
        },
        [n, activeKey],
      );
    const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
    const press = (loc) => (phone ? loc.tap() : loc.click());
    const click = (k) => press(op(k));
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
    );
    await page.locator("#playtest-bar").waitFor();
    await advance(1);
    for (const [tool, head, hp] of [
      ["pickaxe", "pickHead", 100],
      ["hammer", "hammerHead", 150],
      ["spear", "spearPoint", 80],
      ["axe", "axeHead", 100],
    ]) {
      await click("inventory");
      if (!(await op("openAxe").count())) await click("crafting");
      await click(tool === "axe" ? "openAxe" : "openTool:" + tool);
      const assemble = "craftTool:" + tool;
      assert.ok(await op(assemble).isDisabled());
      if (tool === "axe" || tool === "spear") {
        await holdPart(page,"makeComponent:flake:1",()=>advance(40),phone);
      }
      assert.equal((await holdPart(page,"makeComponent:"+head+":1",()=>advance(60),phone))[head], 1);
      assert.ok(await op(assemble).isDisabled());
      await holdPart(page,"makeComponent:plantCord:1",()=>advance(60),phone);
      await page.screenshot({
        path: "/tmp/assembled-" + tool + "-" + phone + ".png",
      });
      // Releasing a hold must not open the picker or select another binding.
      assert.equal(await page.locator(".component-picker[open]").count(), 0);
      assert.equal(await page.locator(".axe-plan").getAttribute("data-axe-cord"), "plantCord");
      assert.ok(await op(assemble).isEnabled());
      const ready = await holdPart(page,assemble,()=>advance(60),phone);
      assert.equal(ready[head] + ready.plantCord, 0);
      await press(page.locator('.axe-result [data-op^="equip:"]'));
      const p = await advance(1);
      assert.equal(p.toolCondition[tool].parts.head.id, head);
      assert.equal(p.toolCondition[tool].hp, hp);
      console.log(phone ? "Phone" : "Desktop", tool, "passed");
    }
    assert.deepEqual(
      await page.evaluate(
        (prefix) => [
          localStorage["maple.world.7"],
          localStorage[prefix + "test"],
        ],
        namedPrefix,
      ),
      ["keep", "prior"],
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
