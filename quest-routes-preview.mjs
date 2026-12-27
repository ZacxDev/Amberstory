// PORT=5174 node --import tsx quest-routes-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 840 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  const run = preset("bronzework");
  run.paused = true;
  const p = run.world.players[0];
  p.questHistory.firstBronze = 40;
  delete p.questHistory.firstPlanks;
  await page.addInitScript(
    ([key, save, named]) => {
      localStorage[key] = save;
      localStorage[named] = "keep";
      localStorage["maple.world.7"] = "keep";
    },
    [activeKey, encodeRun(run), namedPrefix + "routes"],
  );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  const track = async (key, title) => {
    await page.locator("#quest-tracker>summary span").click();
    await page.locator('dialog [data-op="track:' + key + '"]:visible').click();
    await page
      .locator("#quest-tracker-body details:first-child")
      .getByText(title, { exact: true })
      .waitFor();
  };
  const mapShortcut = page.locator(
    '#quest-tracker > summary [data-op="journalGraph"]',
  );
  const inspectMap = async (key) => {
    const tracker = page.locator("#quest-tracker");
    const open = await tracker.evaluate((t) => t.open);
    await mapShortcut.click();
    const dialog = page.locator('dialog[open][data-panel="questlog"]');
    await dialog.locator('.qm-detail [data-op="track:' + key + '"]').waitFor();
    assert.equal(await tracker.evaluate((t) => t.open), open);
    assert.equal(
      await dialog.locator('[data-quest-node="defense"]').count(),
      0,
    );
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
    await dialog.locator('[data-op="journalList"]').click();
    await dialog.locator(".pages .folio").waitFor();
    await dialog.locator('h2 [data-op="journalGraph"]').click();
    await dialog
      .locator(".journal-quest-map [data-quest-node]")
      .first()
      .waitFor({ state: "attached" });
    await page.keyboard.press("Escape");
  };
  await track("watch-rescue", "Rescue Moss");
  await inspectMap("watch-rescue");
  await track("practice", "Reed’s spare spear");
  await track("woodworking", "First planks");
  await page.setViewportSize({ width: 390, height: 790 });
  await track("bronze-saw", "A bronze saw");
  await inspectMap("bronze-saw");
  await page.locator("#quest-tracker>summary span").click();
  await page.locator('dialog [data-op="journalGraph:rescue"]').first().click();
  await page.locator('.qm-detail [data-op="track:watch-rescue"]').click();
  await page
    .locator("#quest-tracker-body details:first-child")
    .getByText("Rescue Moss", { exact: true })
    .waitFor();
  await track("main", "The Bronze Age");
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage[k], localStorage["maple.world.7"]],
      namedPrefix + "routes",
    ),
    ["keep", "keep"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Settlement, practice, planks, bronze saw and metalworking pins passed.",
  );
} finally {
  await browser.close();
}
