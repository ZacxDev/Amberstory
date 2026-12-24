import { industryRecipes } from "./industry.ts";
// PORT=5174 node --import tsx metalwork-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import {
  preset,
  activeKey,
  encodeRun,
  decodeRun,
  namedPrefix,
} from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const errors = [];
try {
  for (const [scenario, kind, level, recipe] of [
    ["artisans", "bench", 1, ""],
    ["smelting", "furnace", 1, "copper"],
    ["bronzework", "haft", 2, "copperAxe"],
    ["bronzework", "leatherworks", 3, "bronzeBody"],
  ]) {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 800 },
    });
    page.setDefaultTimeout(18000);
    page.on("pageerror", (e) => {
      errors.push(e.message);
      console.log(e.message);
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const run = preset(scenario),
      p = run.world.players[0],
      b = p.buildings.find((b) => b.kind === kind);
    if (level === 3) {
      p.bronze = 6;
      b.level = level;
    }
    Object.assign(p, { x: b.x, y: b.y + 52, activeWorkshop: b.uid, xp: 2500 });
    const save = encodeRun(run);
    decodeRun(save);
    await page.addInitScript(
      ([key, save, old]) => {
        localStorage[key] ??= save;
        localStorage["maple.world.7"] ??= "keep";
        localStorage[old] ??= "keep";
        const interval = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.stepGame = fn;
            return 0;
          }
          return interval(fn, ms, ...args);
        };
      },
      [activeKey, save, namedPrefix + "old"],
    );
    const step = async (ticks) =>
      page.evaluate(
        ([n, key]) => {
          for (let i = 0; i < n; i++) window.stepGame();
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
    const shot = async (key) => {
      await page.waitForTimeout(200);
      await page.screenshot({ path: "/tmp/works-" + key + ".png" });
    };
    await page.goto(url);
    await page.locator("#playtest-bar").waitFor();
    await step(1);
    await shot(kind + "-town");
    if(kind==="furnace"){
      await page.locator('#places [aria-label^="Smelting Furnace"]:visible').first().click();
      await step(2);
    }else await click("inventory");
    if (kind === "bench") {
      await click("workshop");
      assert.equal(
        await page.locator('[data-op="craftPart:fitting"]').count(),
        0,
      );
      assert.equal(await page.locator('[data-op="practice"]').count(), 0);
      await shot("carpenter");
      await click("close");
      await click("build");
      for (const k of ["haft", "leatherworks"])
        await page.locator('[data-op="place:' + k + '"]').waitFor();
      await shot("choice");
    } else {
      if(kind!=="furnace")await click("bagView:industry");
      await click("industryAuto:charcoal");
      await click("industryAuto:toggle");
      await click("industryQueue:" + recipe);
      if(kind!=="furnace") await page.keyboard.down("Space");
      await step(30);
      await shot(recipe);
      const ticks = industryRecipes[recipe].ticks;
      const next = await step(ticks);
      if(kind!=="furnace") await page.keyboard.up("Space");
      const output = page
        .locator('.station-output [data-side="other"][data-item]')
        .first();
      await output.waitFor();
      assert.ok(
        next.buildings.find((a) => a.uid === b.uid).finished.some(Boolean),
      );
      await output.click({ modifiers: ["Shift"] });
      const hero = await step(1);
      if (kind === "furnace") assert.equal(hero.copper, 1);
      else
        assert.ok(
          hero.bag.some(
            (s) => s?.gear?.material === (level === 3 ? "bronze" : "copper"),
          ),
        );
      if (kind === "leatherworks") {
        await click("bags");
        await page
          .locator('.pack-pane [data-item="mail"]')
          .dragTo(page.locator('[data-equip-slot="body"]'));
        await page
          .locator('[data-equip-slot="body"][data-item="mail"]')
          .waitFor();
        await page.mouse.move(16,16);
        await shot("bronze-worn");
        await click("bagView:industry");
      }
      await page.setViewportSize({ width: 390, height: 760 });
      await shot(recipe + "-phone");
      assert.deepEqual(
        await page
          .locator(".context-scroll,.pack-scroll,dialog[open]")
          .evaluateAll((a) =>
            a
              .filter((n) => n.scrollWidth > n.clientWidth + 2)
              .map((n) => n.className),
          ),
        [],
      );
    }
    assert.deepEqual(
      await page.evaluate(
        (k) => [localStorage["maple.world.7"], localStorage[k]],
        namedPrefix + "old",
      ),
      ["keep", "keep"],
    );
    console.log(scenario, kind, "passed");
    await page.close();
  }
  assert.deepEqual(errors, []);
} catch (e) {
  for (const page of browser.contexts().flatMap((c) => c.pages()))
    await page.screenshot({ path: "/tmp/works-fail.png" });
  throw e;
} finally {
  await browser.close();
}
