// Run against the production build with node --import tsx playtest-preview.mjs.
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
import { world } from "./world.ts";
import {
  activeKey,
  automaticPrefix,
  namedPrefix,
  scenarios,
  scenarioGroups,
} from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(String(e));
  console.error(e.message);
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/";
const menu = page.locator("#playtest-menu");
const button = (name) => menu.getByRole("button", { name, exact: true });
const bar = page.locator("#playtest-bar");
const shot = (name) =>
  page.screenshot({ path: "/tmp/playtest-" + name + ".png" });
const read = (key) => page.evaluate((k) => localStorage[k], key);
const state = async () => JSON.parse(await read(activeKey));
const snapshot = async () => {
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  return state();
};
const navigate = async (fn) => {
  await Promise.all([page.waitForEvent("load"), fn()]);
  await bar.waitFor();
};
try {
  const main = world();
  Object.assign(main.players[0], { customized: true, gold: 347 });
  const original = JSON.stringify(main);
  await page.addInitScript((original) => {
    if (!localStorage["maple.world.7"]) {
      localStorage["maple.world.7"] = original;
      localStorage["maple.look"] = "0000032";
    }
  }, original);
  await page.goto(url + "?playtest=before-fern");
  await page.locator(".worksite.hammer").waitFor();
  await shot("fern");
  await bar.locator("button").first().click();
  await menu.waitFor();
  await shot("menu");
  const category = menu.getByLabel("Scenario category");
  const cards = menu.locator("[data-scenario]");
  const featureCount=await cards.count();
  await button("Stress tests").click();
  assert.equal(await cards.count()+featureCount, Object.keys(scenarios).length);
  await button("Feature tests").click();
  await page.waitForFunction(() =>
    Array.from(
      document.querySelectorAll("#playtest-menu [data-scenario] img"),
    ).every((img) => img.complete && img.naturalWidth > 0),
  );
  await category.selectOption("Equipment");
  assert.deepEqual(
    await cards.evaluateAll((nodes) =>
      nodes.map((node) => node.dataset.scenario),
    ),
    scenarioGroups.Equipment,
  );
  await category.selectOption("");
  assert.equal(await cards.count(), featureCount);
  const start = (await snapshot()).world;
  assert.equal(start.players[0].projects[0].progress, 150);
  assert.equal(start.players[0].food, 0);
  await button("1 tick").click();
  await page.waitForTimeout(250);
  const checkpoint = (await snapshot()).world;
  assert.equal(checkpoint.t, start.t + 1);
  await button("5×").click();
  await menu.getByLabel("Checkpoint name").fill("Last strike");
  await button("Save").click();
  assert.deepEqual(
    JSON.parse(await read(namedPrefix + "Last strike")).world,
    checkpoint,
  );
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    button("Export current").click(),
  ]);
  await menu.locator('input[type="file"]').setInputFiles(await download.path());
  await menu
    .getByText(/Imported ·/)
    .first()
    .waitFor();
  const imported = await page.evaluate(
    (prefix) => Object.keys(localStorage).find((k) => k.startsWith(prefix)),
    namedPrefix + "Imported ·",
  );
  assert.deepEqual(JSON.parse(await read(imported)).world, checkpoint);
  await menu.locator('input[type="file"]').setInputFiles({
    name: "invalid.json",
    mimeType: "application/json",
    buffer: Buffer.from(original),
  });
  await menu.getByText(/Could not import/).waitFor();
  assert.deepEqual((await snapshot()).world, checkpoint);
  await button("Resume").click();
  await button("Close playtest menu").click();
  await page.locator(".worksite.hammer").click();
  await page
    .locator("#places")
    .getByText("Fern · Settler", { exact: true })
    .waitFor();
  await shot("arrival");
  const arrived = (await snapshot()).world.players[0];
  assert.equal(arrived.projects.length, 0);
  assert.equal(arrived.workers, 0);
  assert.equal(arrived.food + arrived.storage.food, 0);
  assert.ok(await read(automaticPrefix + "Tent complete"));
  assert.ok(await read(automaticPrefix + "Fern at the gate"));
  await page.keyboard.press("F8");
  await navigate(() =>
    menu
      .locator(".test-list > div")
      .filter({ hasText: "Last strike" })
      .getByText("Load", { exact: true })
      .click(),
  );
  const loaded = await snapshot();
  assert.deepEqual(loaded.world, checkpoint);
  assert.ok(loaded.paused);
  await page.keyboard.press("F8");
  await navigate(() => button("Restart").click());
  await page.locator(".worksite.hammer").waitFor();
  assert.equal((await state()).speed, 1);
  assert.equal(await read("maple.world.7"), original);
  assert.equal(await read("maple.look"), "0000032");
  await page.setViewportSize({ width: 390, height: 760 });
  await page.keyboard.press("F8");
  await menu.waitFor();
  assert.ok(await menu.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await shot("mobile");
  await Promise.all([
    page.waitForURL(url),
    button("Return to main game").click(),
  ]);
  await page.locator('footer [data-op="inventory"]').click();
  await page.locator(".character-gold").filter({hasText:"347"}).waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await bar.count(), 0);
  await page.locator('[data-op="settings"]').click();
  await page.locator('[data-op="playtest"]').click();
  await button("Feature tests").click();
  await navigate(() => menu.locator('[data-scenario="craft"]').click());
  await page.locator("#inventory-key").waitFor();
  assert.equal((await state()).scenario, "craft");
  assert.equal(JSON.parse(await read("maple.world.7")).players[0].gold, 347);
  assert.deepEqual(errors, []);
  console.log(
    "Playtest presets, final strike, Fern, controls, checkpoints, file round trip, mobile layout and campaign isolation passed.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-700));
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
