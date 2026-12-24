// PORT=5174 node --import tsx mining-preview.mjs
// Uses disposable browser profiles, never the live campaign or checkpoints.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { holdHarvest } from "./hold-preview-helper.mjs";
import { world, site } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { miningNodes } from "./mining.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174);
const errors = [];
try {
  for (const kind of ["copperOre", "tinOre"]) {
    const page = await browser.newPage({
      viewport: { width: 1360, height: 800 },
    });
    page.setDefaultTimeout(30000);
    page.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    page.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.url());
    });
    const state = () =>
      page.evaluate(() => {
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage["maple.world.7"]).players[0];
      });
    const shot = (name) =>
      page.screenshot({ path: "/tmp/maple-" + name + ".png" });
    const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
    const w = world(114),
      p = w.players[0];
    w.players = [p];
    w.mobs = [];
    const n = miningNodes().find(
      (v) => v.kind === kind && (kind === "tinOre" || v.x === -414),
    );
    Object.assign(p, {
      zone: n.zone,
      x: n.x - 76,
      y: n.y + 23,
      customized: true,
      food: 6,
      nextSite: 3,
    });
    p.discoveries.push(n.zone);
    p.buildings.push(
      { ...site("tent", -120, 40), uid: 1 },
      { ...site("kiln", 245, -10), uid: 2 },
    );
    withTools(p);
    await page.addInitScript(
      (w) => (localStorage["maple.world.7"] ??= JSON.stringify(w)),
      w,
    );
    await page.goto(url);
    await op("settings").waitFor();
    await page.waitForTimeout(800);
    await shot(kind);
    // Outdoor camera at default zoom and this viewport.
    const scale = 800 / 730;
    const left = Math.min(
      680 - p.x * (scale - 1360 / 1730),
      1196 - p.x * scale,
    );
    const top = 408 - p.y * (scale - 800 / 990);
    const point = [left + n.x * scale, top + (n.y - 22) * scale];
    assert.equal(
      await page.evaluate(
        ([x, y]) => document.elementFromPoint(x, y)?.tagName,
        point,
      ),
      "CANVAS",
    );
    await holdHarvest(page, point, kind);
    await page.keyboard.press("f");
    await page.waitForFunction((k) => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]).players[0][k] > 0;
    }, kind);
    const hero = await state();
    assert.equal(hero[kind], kind === "copperOre" ? 3 : 6);
    await op("map").click();
    await op("region:Willowfen").click();
    await page
      .locator(".map-fact")
      .filter({ hasText: kind === "copperOre" ? "Copper ·" : "Tin ·" })
      .waitFor();
    await shot(kind + "-atlas");
    await op("close").click();
    if (kind === "copperOre") {
      await page
        .locator("#places")
        .getByText("Flint · Metalsmith", { exact: true })
        .click();
      await op("recruit:flint").waitFor();
      await shot("flint-invite");
      await op("recruit:flint").click();
      await page.waitForFunction(() => {
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(
          localStorage["maple.world.7"],
        ).players[0].recruits.includes("flint");
      });
      const saved = await state();
      assert.ok("flint" in saved.questHistory);
      assert.equal(saved.food, 0);
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Willowfen pointer mining, ore pickups, atlas marks and Flint recruitment passed.",
  );
} finally {
  await browser.close();
}
