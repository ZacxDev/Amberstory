// PORT=5174 node --import tsx gear-lesson-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";
import { industryRecipes } from "./industry.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
try {
  for (const [kind, tier, key] of [
    ["haft", 1, "stoneSpear"],
    ["leatherworks", 1, "wildwoodGloves"],
    ["haft", 2, "upgrade"],
    ["haft", 2, "copperHammer"],
    ["leatherworks", 3, "bronzeBoots"],
  ]) {
    const run = preset("smelting");
    const p = run.world.players[0];
    if (tier === 1) delete p.questHistory.firstGear;
    else p.questHistory.firstCopper = 36;
    if (tier === 3)
      Object.assign(p.questHistory, {
        copperGear: 37,
        firstTin: 38,
        firstBronze: 39,
      });
    const b = p.buildings.find((a) => a.kind === kind);
    b.level = key === "upgrade" ? 1 : tier;
    Object.assign(p, {
      activeWorkshop: b.uid,
      x: b.x,
      y: b.y + 52,
      copperHammerHead:1,copper: 5,
      bronze: 5,
    });
    if (key === "wildwoodGloves") p.binding = 0;
    const page = await browser.newPage({
      viewport: { width: 1360, height: 800 },
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(18000);
    await page.addInitScript(
      ([id, value, named]) => {
        localStorage[id] = value;
        localStorage[named] = "untouched";
        localStorage["maple.world.7"] = "untouched";
        const timer = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.stepGame = fn;
            return 0;
          }
          return timer(fn, ms, ...args);
        };
      },
      [activeKey, encodeRun(run), namedPrefix + "gear-lesson"],
    );
    const step = async (ticks) =>
      page.evaluate((n) => {
        for (let i = 0; i < n; i++) window.stepGame();
      }, ticks);
    const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
    const click = async (k) => {
      await op(k).click();
      await step(1);
    };
    await page.goto(url);
    await page.locator("#playtest-bar").waitFor();
    await step(1);
    await click("inventory");
    await click("bagView:industry");
    const panel = page.locator(".works-panel");
    const note = panel.locator(".gear-instruction");
    await note.waitFor();
    const marked = panel.locator(
      ".quest-pattern [data-op^='industryQueue:'] .quest-cue",
    );
    if (key === "upgrade") {
      const badge = page.locator(
        "button[data-station-upgrade=haft] .quest-cue",
      );
      await badge.waitFor();
      await page.locator("button[data-station-upgrade=haft]").click();
      await page.locator("button[data-tier-action=tierStart]").waitFor();
      assert.equal(await marked.count(), 0);
      assert.deepEqual(errors, []);
      await page.close();
      console.log("Quest guidance passed", key);
      continue;
    }
    assert.equal(await marked.count(), kind === "haft" ? 6 : 5);
    if (tier > 1) {
      await click("orderTier::1");
      assert.equal(await marked.count(), 0);
      await op("orderTier::" + tier)
        .locator(".quest-cue")
        .waitFor();
      await click("orderTier::" + tier);
    }
    if (kind === "leatherworks")
      await page.setViewportSize({ width: 390, height: 760 });
    assert.deepEqual(
      await page
        .locator(".context-scroll,.pack-scroll,dialog[open]")
        .evaluateAll((nodes) =>
          nodes
            .filter((n) => n.scrollWidth > n.clientWidth + 2)
            .map((n) => n.className),
        ),
      [],
    );
    await page.screenshot({ path: "/tmp/lesson-" + key + ".png" });
    await click("industryQueue:" + key);
    assert.equal(await marked.count(), 0);
    if (tier > 1) {
      await panel.locator('[data-op^="industryFuel:"] .quest-cue').waitFor();
      await click("industryFuel:wood");
    }
    assert.match(await note.innerText(), /Stay idle/);
    await page.keyboard.down("Space");
    await step(industryRecipes[key].ticks + 5);
    await page.keyboard.up("Space");
    const item = panel.locator(".station-output [data-item]:has(.quest-cue)");
    await item.waitFor();
    assert.match(await note.innerText(), /Collect your gear/);
    await item.click({ modifiers: ["Shift"] });
    await step(1);
    assert.equal(await item.count(), 0);
    assert.equal(await note.count(), 0);
    assert.deepEqual(
      await page.evaluate(
        (k) => [localStorage[k], localStorage["maple.world.7"]],
        namedPrefix + "gear-lesson",
      ),
      ["untouched", "untouched"],
    );
    assert.deepEqual(errors, []);
    await page.close();
    console.log("Quest guidance passed", key);
  }
} catch (e) {
  for (const c of browser.contexts())
    for (const p of c.pages())
      console.error((await p.locator("body").innerText()).slice(-1100));
  throw e;
} finally {
  await browser.close();
}
