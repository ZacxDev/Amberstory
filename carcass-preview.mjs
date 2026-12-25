import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix, preset, encodeRun } from "./playtest.ts";
import { leaveCarcass } from "./carcass.ts";
import { beginPart } from "./component-preview-helper.mjs";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const run = preset("build"),
    w = run.world,
    p = w.players[0];
  p.huntingKnife = 20;
  p.skills.processing = 0;
  const animals = ["fox", "muskrat", "hare", "goat", "boar"];
  for (const [i, name] of animals.entries())
    leaveCarcass(w, p, { x: p.x + 35 + i * 12, y: p.y }, name);
  const page = await browser.newPage({
    viewport: { width: 1090, height: 790 },
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ([data, key, prefix]) => {
      localStorage["maple.world.7"] = "keep";
      localStorage[prefix + "test"] = "prior";
      localStorage[key] ??= data;
      const timer = window.setInterval;
      window.setInterval = (fn, n, ...args) => {
        if (n === 50) {
          window.step = fn;
          return 0;
        }
        return timer(fn, n, ...args);
      };
      window.samples = [];
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function (...args) {
        if (this.buffer?.numberOfChannels === 1)
          window.samples.push(this.buffer.duration);
        return start.apply(this, args);
      };
    },
    [encodeRun(run), activeKey, namedPrefix],
  );
  const advance = (n) =>
    page.evaluate(
      ([n, key]) => {
        for (let i = 0; i < n; i++) window.step();
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[key]).world;
      },
      [n, activeKey],
    );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  const panel = page.locator(".harvest-panel");
  for (const species of animals) {
    const open = async () => {
      await page.locator("#playtest-bar").waitFor();
      await advance(1);
      await page.keyboard.press("f");
      await advance(2);
      await panel.waitFor();
    };
    await open();
    const id = Number(await panel.getAttribute("data-drop"));
    const part = (key) => "processCarcass:" + key + ":" + id;
    if (species === "fox") {
      const stop = await beginPart(page, part("fur"));
      await advance(6);
      await stop();
      await advance(1);
      await page.reload();
      await open();
      assert.equal(
        await panel
          .locator('[data-portion="fur"] progress')
          .evaluate((n) => n.value),
        12, // Six ticks with a knife.
      );
    }
    await page.screenshot({ path: "/tmp/field-" + species + ".png" });
    const state = await advance(1);
    const d = state.drops.find((d) => d.id === id);
    assert.equal(d.species, species);
    for (const portion of d.portions) {
      const stop = await beginPart(page, part(portion.key));
      await advance(5);
      await advance(5);
      if (species === "boar")
        await page.screenshot({ path: "/tmp/field-" + portion.key + ".png" });
      await advance(36);
      await stop();
      await advance(1);
    }
    await panel.waitFor({ state: "hidden" });
    assert.ok(!(await advance(1)).drops.some((d) => d.id === id));
    console.log(species, "processed");
  }
  const hero = (await advance(1)).players[0];
  assert.equal(hero.huntingKnife, 3.5);
  assert.equal(hero.skills.processing, 65);
  const samples = await page.evaluate(() => window.samples);
  for (const length of [0.46, 0.66, 0.55, 0.36, 0.57])
    assert.ok(
      samples.some((n) => Math.abs(n - length) < 0.005),
      JSON.stringify(samples),
    );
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
  console.log(
    "Field dressing, persistent progress, knife durability and effect playback passed.",
  );
} finally {
  await browser.close();
}
