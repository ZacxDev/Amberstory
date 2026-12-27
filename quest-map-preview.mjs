// Disposable browser storage. Exercise both directions on a genuine fork.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 850 },
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  const run = preset("artisans");
  run.paused = true;
  await page.addInitScript(
    ([key, slot, raw]) => {
      localStorage[key] = raw;
      localStorage[slot] = "checkpoint";
      localStorage["maple.world.7"] = "solo";
      localStorage["maple.diagnostics"] = "off";
    },
    [activeKey, namedPrefix + "graph", encodeRun(run)],
  );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  await page.locator("#playtest-bar").waitFor();
  await page.keyboard.press("F8");
  const menu = page.locator("#playtest-menu");
  await menu
    .locator(".test-tabs")
    .getByText("Campaign", { exact: true })
    .click();
  const map = menu.locator(".campaign-quest-map"),
    plane = map.locator(".qm-world");
  const cards = map.locator("[data-quest-node]");
  await plane.waitFor();
  assert.equal(await cards.count(), 79);
  const choose = async (id, text) => {
    await map.locator("input[type=search]").fill(text);
    await map.locator("[data-result=" + id + "]").click();
  };
  await choose("firstShop", "workshop");
  const current = map.locator("[data-quest-node=firstGear]");
  await current.click();
  assert.equal(await current.getAttribute("aria-pressed"), "true");
  assert.match(await map.locator(".qm-detail").innerText(), /OR · Any one/);
  assert.ok(await map.locator('.qm-detail [data-atlas="plan:haft"]').count());
  assert.equal(
    await map.locator(".qm-atlas a").getAttribute("href"),
    "/atlas#/map/quest:firstGear",
  );
  await map.locator("[data-trace=down]").click();
  assert.ok(await map.locator("[data-quest-node=firstShop].is-dim").count());
  await map.locator("[data-trace=up]").click();
  assert.equal(
    await map.locator("[data-quest-node=firstShop].is-dim").count(),
    0,
  );
  await map.locator("[data-trace=both]").click();
  const zoom = async () =>
    parseInt(await map.locator("[data-reset]").innerText());
  const before = await zoom();
  await current.hover();
  await page.mouse.wheel(0, -180);
  await page.waitForFunction(
    (n) =>
      parseInt(document.querySelector(".quest-map [data-reset]").textContent) >
      n,
    before,
  );
  const transform = () => plane.evaluate((w) => w.style.transform);
  const start = await transform();
  const box = await current.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x - 80, y, { steps: 4 });
  await page.mouse.up();
  assert.notEqual(await transform(), start);
  assert.equal(await current.getAttribute("aria-pressed"), "true");
  const moved = await transform();
  await menu.locator("[data-campaign-view=list]").click();
  await menu.locator("[data-campaign-view=map]").click();
  await plane.waitFor();
  assert.equal(await transform(), moved);
  await map.locator("[data-fit]").click();
  assert.ok((await zoom()) < before);
  await map.locator("[data-overview]").click();
  assert.equal(await cards.count(), 10);
  await map.locator('[data-quest-node="chapter-8"]').click();
  assert.ok((await cards.count()) > 10);
  await map.locator("[data-fold]").click();
  assert.equal(await cards.count(), 10);
  await map.locator("[data-overview]").click();
  const filter = map.locator(".qm-filter");
  await filter.selectOption("exact");
  assert.equal(await cards.count(), 46);
  await filter.selectOption("missing");
  assert.equal(await cards.count(), 33);
  await filter.selectOption("earlier");
  assert.ok((await cards.count()) > 0);
  await map.locator("[data-current]").click();
  assert.equal(
    await map.locator("[data-state=tracked][aria-pressed=true]").count(),
    1,
  );
  await page.keyboard.press("Escape");
  await page.locator('#quest-tracker [data-op="journalGraph"]').click();
  const journal = page.locator(".journal-quest-map");
  await journal.locator(".qm-world").waitFor();
  assert.ok((await journal.locator("[data-quest-node]").count()) < 79);
  assert.equal(await journal.locator("[data-quest-node=defense]").count(), 0);
  await journal.locator("input").fill("defense");
  assert.equal(await journal.locator("[data-result=defense]").count(), 0);
  const [saved, slot, solo] = await page.evaluate(
    ([key, name]) => {
      window.dispatchEvent(new Event("pagehide"));
      return [
        JSON.parse(localStorage[key]),
        localStorage[name],
        localStorage["maple.world.7"],
      ];
    },
    [activeKey, namedPrefix + "graph"],
  );
  assert.equal(slot, "checkpoint");
  assert.equal(solo, "solo");
  assert.deepEqual(
    saved.world.players[0].questHistory,
    run.world.players[0].questHistory,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Quest map selection, traces, Atlas references, camera, coverage, spoiler filtering and save isolation passed.",
  );
} finally {
  await browser.close();
}
