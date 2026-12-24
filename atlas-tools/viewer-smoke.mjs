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
      colorScheme: "dark",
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
      assert.doesNotMatch(xml, /var\(|light-dark\(/);
      assert.ok(
        xml.includes(
          await page.evaluate(() =>
            getComputedStyle(document.documentElement)
              .getPropertyValue("--paper")
              .trim(),
          ),
        ),
      );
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
    const theme = page.getByRole("combobox", { name: "Theme" });
    const mode = () =>
      page.evaluate(() => document.documentElement.dataset.mode);
    assert.equal(await theme.inputValue(), "system");
    assert.equal(await mode(), "dark");
    await shot("dark-map");
    await download();
    await page.emulateMedia({ colorScheme: "light" });
    await page.waitForFunction(
      () => document.documentElement.dataset.mode === "light",
    );
    assert.equal(await mode(), "light");
    await check();
    await shot("map");
    await theme.selectOption("dark");
    await page.reload();
    assert.equal(await mode(), "dark");
    await tab("Health");
    await page
      .getByText("Simultaneous positive and negative relationships")
      .waitFor();
    assert.ok((await page.locator(".health-card").count()) > 12);
    await check();
    await page.getByText("7 days without player actions").waitFor();
    await page
      .getByRole("heading", { name: "Maintenance", exact: true })
      .waitFor();
    await page
      .getByText("Bronze axe from a fresh start", { exact: true })
      .waitFor();
    await shot("health");
    await tab("Playstyles");
    await page.getByText("Different choices on the way to bronze").waitFor();
    await check();
    await shot("playstyles");
    await action("profile:spend-first");
    assert.equal(await page.inputValue("#style-focus-id"), "spend-first");
    await page.getByText("Stress test", { exact: true }).first().waitFor();
    await page.selectOption("#style-reference", "builder");
    await page.selectOption("#style-focus-id", "explorer");
    assert.equal(await page.inputValue("#style-focus-id"), "explorer");
    await check();
    await tab("Experiment");
    await page.fill("#exp-seconds", "15");
    await page.click("#exp-apply");
    assert.match(await page.innerText("#exp-results"), /305[\s\S]*311/);
    await check();
    await shot("experiment");
    const saveDraft = page.waitForEvent("download");
    await page.click("#exp-save");
    const draft = readFileSync(await (await saveDraft).path());
    await page.fill("#exp-cost", "missingOre=1");
    await page.click("#exp-apply");
    assert.match(await page.innerText("#exp-results"), /Missing source/);
    await page.click("#exp-reset");
    await page.locator("#exp-load").setInputFiles({
      name: "draft.json",
      mimeType: "application/json",
      buffer: draft,
    });
    await page.getByText("Scenario loaded.").waitFor();
    assert.match(await page.innerText("#exp-results"), /311/);
    await tab("Insights");
    await page.getByText(/% of processing time/).waitFor();
    assert.equal(await page.locator(".insight").count(), 6);
    await check();
    await shot("insights");
    await page.locator(".insight .link").first().click();
    await page
      .getByText(/One batch/)
      .first()
      .waitFor();
    await action("all");
    await theme.selectOption("light");
    await download();
    await page.locator('svg [data-id="system:combat"]').click();
    await action("catalog");
    await page.locator(".grid button").first().click();
    await check();
    await tab("Catalog");
    await page.locator("#query").fill("recipe:bronzeAxe");
    await page.locator('.grid [data-id="recipe:bronzeAxe"]').first().click();
    await page
      .getByText(/One batch/)
      .first()
      .waitFor();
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
    await theme.selectOption("dark");
    await shot("dark-scaling");
    await download();
    await check();
    await tab("Simulations");
    await check();
    await tab("Audit");
    await check();
    await page.getByText("Verified playthroughs").waitFor();
    await tab("History");
    const old = await page.evaluate(() =>
      JSON.stringify({
        ...snapshot,
        sourceHash: "b".repeat(64),
        health: {
          ...snapshot.health,
          milestones: snapshot.health.milestones.map((m, i) =>
            i ? m : { ...m, ticks: 1 },
          ),
        },
        nodes: snapshot.nodes.map((n, i) =>
          i ? n : { ...n, label: "Old name" },
        ),
      }),
    );
    await page.locator("#previous").setInputFiles({
      name: "old.json",
      mimeType: "application/json",
      buffer: Buffer.from(old),
    });
    await page.locator("#output .stats").waitFor();
    await page.getByText("Changed · 1", { exact: true }).waitFor();
    await page.getByText("Timing changes to review").waitFor();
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
