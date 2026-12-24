import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import { chromePath } from "../scripts/browser.mjs";
const path = process.argv[2];
assert.ok(path, "Pass the generated HTML path");
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  for (const width of [1340, 390]) {
    const errors = [];
    const page = await browser.newPage({
      viewport: { width, height: 840 },
      offline: true,
    });
    page.setDefaultTimeout(5000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("request", (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url());
    });
    await page.goto(pathToFileURL(path).href);
    assert.deepEqual(errors, []);
    const action = (k) =>
      page
        .locator('[data-action="' + k + '"]')
        .first()
        .click();
    const tab = (k) => action("view:" + k);
    const check = async () =>
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 2,
        ),
      );
    const shot = async (name) => {
      if (process.env.ATLAS_PREVIEW)
        await page.screenshot({
          path: "/tmp/amber-" + name + "-" + width + ".png",
        });
    };
    const download = async () => {
      const save = page.waitForEvent("download");
      await action("export");
      const xml = readFileSync(await (await save).path(), "utf8");
      assert.ok(
        await page.evaluate(
          (x) =>
            !new DOMParser()
              .parseFromString(x, "image/svg+xml")
              .querySelector("parsererror"),
          xml,
        ),
      );
    };
    await check();
    await shot("map");
    await download();
    await page.locator('svg [data-id="system:combat"]').click();
    await action("catalog");
    await page.locator(".grid button").first().click();
    await check();
    await tab("Catalog");
    await page.locator("#query").fill("recipe:bronzeAxe");
    await page.locator('.grid [data-id="recipe:bronzeAxe"]').first().click();
    await page.getByText(/One batch/).first().waitFor();
    await shot("recipe");
    await tab("Catalog");
    await page.locator("#query").fill("quest:");
    assert.ok(await page.locator(".grid button").count());
    await page.locator(".grid button").first().click();
    await check();
    await tab("Depth");
    await action("sort:scaling");
    await check();
    await tab("Scaling");
    await check();
    await shot("scaling");
    await download();
    await tab("Simulations");
    await check();
    await tab("Audit");
    await check();
    await page.getByText("Verified playthroughs").waitFor();
    await tab("History");
    const old = await page.evaluate(() => JSON.stringify({...snapshot, sourceHash:"b".repeat(64), nodes:snapshot.nodes.map((n,i)=>i?n:{...n,label:"Old name"})}));
    await page
      .locator("#previous")
      .setInputFiles({
        name: "old.json",
        mimeType: "application/json",
        buffer: Buffer.from(old),
      });
    await page.locator("#output .stats").waitFor();
    await page.getByText("Changed · 1",{exact:true}).waitFor();
    await shot("history");
    await check();
    assert.deepEqual(errors, []);
    await page.close();
    console.log(
      "Offline atlas navigation, filters, chart and map SVGs, history at",
      width,
    );
  }
} finally {
  await browser.close();
}
