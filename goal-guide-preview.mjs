// PORT=5987 node --import tsx goal-guide-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { namedPrefix } from "./playtest.ts";
const out = process.env.SHOTS || "/tmp";
const browser = await chromium.launch({ executablePath: chromePath(), args: ["--enable-unsafe-swiftshader"] });
const base = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";

async function journey(width, height) {
  const phone = width < 700, errors = [];
  const page = await browser.newPage({ viewport: { width, height } });
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400 && r.request().method() === "GET") errors.push(r.url());
  });
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] = "safe";
    localStorage[prefix + "saved"] = "kept";
  }, namedPrefix);
  const click = (op) => page.locator(`[data-op="${op}"]:visible`).first().click();
  const book = (op) => page.locator(`[data-book="${op}"]:visible`).first().click();
  const guide = page.locator("#craft-tracker .goal-tracker");
  const shot = (name) => page.screenshot({ path: `${out}/goal-${name}-${width}.png` });
  const start = async (preset) => {
    await page.goto(base + preset);
    await page.locator("#playtest-bar").waitFor();
  };
  const track = async (query, id) => {
    await click("inventory");
    await click("catalog");
    await page.locator(".recipe-book").waitFor();
    // A phone reopens the last recipe instead of the list.
    if (!(await page.getByRole("searchbox").isVisible())) await book("back");
    await page.getByRole("searchbox").fill(query);
    await book("pick:" + id);
    await book("track");
    await guide.waitFor();
  };
  try {
    // A locked recipe on a new save starts with the first tool.
    await start("fresh");
    const quest = page.locator("#quest-tracker"), before = await quest.innerText();
    await track("bronze axe", "station-bronzeAxe");
    let text = await guide.innerText();
    assert.match(text, /Bronze axe/i);
    assert.match(text, /Next · Craft your axe/);
    assert.match(text, /\d\d steps to go/);
    assert.ok(await page.locator("#places .quest-target:visible").count(), "gold markers for the first supplies");
    assert.equal(await quest.innerText(), before, "the quest tracker stays as it was");
    assert.equal(await page.locator('#craft-tracker [data-op="stopGuide"] svg').evaluate((e) => getComputedStyle(e).color),
      "rgb(120, 60, 34)", "the close icon stands out from its button");
    await shot("bronze");
    await click("pathSteps");
    const list = await guide.locator(".goal-steps").innerText();
    assert.match(list, /Not discovered yet · \d+ steps/);
    assert.match(list, /Build a Hafting Bench/);
    assert.doesNotMatch(list, /Reed|Fern|Moss|Ember|First patrol/);
    await shot("steps");
    const box = await guide.boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= width + 1, "the guide fits the screen");
    await click("pathSteps");
    await click("openStep");
    await page.locator('.axe-plan[data-tool="axe"]').waitFor();
    await click("close");
    // Iron used to point at a forge that was not there.
    await track("iron bar", "station-ironBar");
    text = await guide.innerText();
    assert.match(text, /Next · Craft your axe/);
    assert.doesNotMatch(text, /forge/i);
    await click("stopGuide");
    assert.ok(await page.locator("#craft-tracker").isHidden());

    // Jobs from Town and quests from the journal.
    await start("forage");
    await click("town");
    await click("townPage:workforce");
    await page.locator('[data-op^="path:job-"]').first().waitFor();
    await shot("town");
    await page.locator('[data-op^="path:job-"]').first().click();
    await guide.waitFor();
    assert.match(await guide.innerText(), /Next · /);
    await start("artisans");
    await click("questlog");
    await page.locator('[data-op^="path:quest-"]:visible').first().waitFor();
    await shot("journal");
    await page.locator('[data-op^="path:quest-"]:visible').first().click();
    await guide.waitFor();
    assert.match(await guide.innerText(), /steps? to go/);
    // A quest step uses the journal's own directions and opens the journal's place.
    await track("arrows", "station-arrow").catch(() => {});
    await page.locator("#craft-tracker .goal-next").waitFor();
    assert.match(await page.locator("#craft-tracker").innerText(), /Next · Rescue Moss/);
    await shot("quest");
    assert.deepEqual(await page.evaluate((prefix) => [localStorage["maple.world.7"], localStorage[prefix + "saved"]], namedPrefix), ["safe", "kept"]);
    assert.deepEqual(errors, []);
    console.log((phone ? "Phone" : "Desktop") + " goal guide passed at", width);
  } catch (e) {
    await shot("fail");
    throw e;
  } finally {
    await page.close();
  }
}
try {
  for (const [w, h] of [[1340, 835], [390, 800]]) await journey(w, h);
} finally {
  await browser.close();
}
