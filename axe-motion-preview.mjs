import { beginPart } from "./component-preview-helper.mjs";
import { activeKey } from "./playtest.ts";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 860 },
    deviceScaleFactor: 0.75,
  });
  page.setDefaultTimeout(17000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const timer = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms !== 50) return timer(fn, ms, ...args);
      window.step = fn;
      return 0;
    };
  });
  const advance = (n) =>
    page.evaluate((n) => {
      for (let i = 0; i < n; i++) window.step();
    }, n);
  const op = (id) => page.locator('[data-op="' + id + '"]:visible').first();
  const press = async (id) => {
    console.log(id);
    await op(id).click();
  };
  const stage = page.locator(".axe-motion");
  const capture = async (name) => {
    if (["flake","sinewCord","join"].includes(name)) await page.screenshot({path:"/tmp/axe-work-"+name+".png"});
    await stage.scrollIntoViewIfNeeded();
    await stage.screenshot({ path: "/tmp/axe-step-" + name + ".png" });
  };
  const pose = (selector) =>
    stage
      .locator(selector)
      .first()
      .evaluate((el) => {
        const rect = el.getBoundingClientRect(),
          base = el.closest(".axe-motion").getBoundingClientRect();
        return [
          rect.x - base.x,
          rect.y - base.y,
          rect.width,
          rect.height,
          getComputedStyle(el).opacity,
        ].map(v => typeof v === "number" ? Math.round(v * 100) / 100 : v);
      });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=flint-axe",
  );
  await page.locator("#playtest-bar").waitFor();
  await advance(1);
  await press("inventory");
  if (await op("openAxe").count()) await press("openAxe");
  await stage.waitFor();
  await page.waitForFunction(()=>document.querySelector(".axe-motion")?.style.getPropertyValue("--axe-join")==="0");
  await capture("exploded");
  const head = await pose("[data-piece=head]");
  for (const [key, n, subject] of [
    ["flake", 40, ".hammerstone"],
    ["axeHead", 60, ".hammerstone"],
    ["sinewCord", 60, ".strand"],
  ]) {
    if (key === "sinewCord") {
      await press("axeSlot:cord");
      await press("pickPart:cord");
      await page.locator('.component-picker [data-choice="sinewCord"]').click();
    }
    let release = await beginPart(page, "makeComponent:" + key + ":1");
    await advance(1);
    await stage.locator(subject).first().waitFor();
    const start = await pose(subject);
    await advance(6);
    await capture(key);
    const during = await pose(subject);
    assert.notDeepEqual(during, start);
    if (key === "flake") {
      await release();
      await advance(12);
      assert.deepEqual(await pose(subject), during);
      release = await beginPart(page, "holdComponent:" + key);
    }
    if (key === "sinewCord") {
      await page.emulateMedia({ reducedMotion: "reduce" });
      const reduced = await pose(subject);
      await advance(12);
      assert.deepEqual(await pose(subject), reduced);
      await capture("reduced");
      await page.emulateMedia({ reducedMotion: "no-preference" });
    }
    await advance(n);
    await release();
  }
  const stop = await beginPart(page,"craftTool:axe");
  await advance(32);
  await capture("join");
  assert.notDeepEqual(head, await pose("[data-piece=head]"));
  await advance(6); // halfway through the lashing, when clipping was largest
  const wrap = stage.locator('[data-piece="cord"]');
  assert.equal(await wrap.evaluate(el => getComputedStyle(el).clipPath), "none");
  await capture("wrap");
  await advance(17);
  await capture("bound");
  await advance(5);
  await stop();
  await page.locator(".axe-result").waitFor();
  await page.locator('.axe-result [data-op^="equip:axe:"]').click();
  await advance(1);
  assert.equal(await page.locator("dialog.inventory-shell").isVisible(),false);
  assert.equal(await page.evaluate(key=>{
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0].toolCondition.axe?.parts.cord.id;
  },activeKey),"sinewCord");
  assert.deepEqual(errors, []);
  console.log("Axe animation, pause, reduced motion and assembly passed");
} finally {
  await browser.close();
}
