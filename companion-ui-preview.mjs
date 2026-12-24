// Independent desktop and touch browser profiles; no real membership, campaign or checkpoints.
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix, preset, encodeRun } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1190, height: 840 },
  hasTouch: true,
});
page.setDefaultTimeout(21000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
const click = (k) => op(k).click();
const shot = (k) =>
  page.screenshot({ path: "/tmp/companion-ui-" + k + ".png" });
const state = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0];
  }, activeKey);
const checkWidth = async () =>
  assert.ok(
    await page
      .locator("dialog[open]")
      .first()
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
try {
  await page.addInitScript((key) => {
    localStorage["maple.world.7"] ??= "keep";
    localStorage[key] ??= "old";
  }, namedPrefix + "prior");
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=companions",
  );
  await click("town");
  await click("findResident:0");
  await click("residentTab:companion");
  const fern = (await state()).residents[0];
  if (fern.fieldJobs?.length) await click("partyJobs::0");
  await click("partyTask:copperOre:0");
  await op("partyTask:tinOre:0").focus();
  await page.keyboard.press("Shift+Enter");
  assert.deepEqual((await state()).residents[0].fieldJobs, [
    "copperOre",
    "tinOre",
  ]);
  await click("partyJobs:tinOre,copperOre:0");
  assert.deepEqual((await state()).residents[0].fieldJobs, [
    "tinOre",
    "copperOre",
  ]);
  const start = await page
    .locator('[data-priority="copperOre"] b')
    .boundingBox();
  const end = await page.locator('[data-priority="tinOre"]').boundingBox();
  await page.mouse.move(start.x + 5, start.y + 8);
  await page.mouse.down();
  await page.mouse.move(end.x + 45, end.y + 5, { steps: 5 });
  await page.mouse.up();
  assert.deepEqual((await state()).residents[0].fieldJobs, [
    "copperOre",
    "tinOre",
  ]);
  await click("partyJoin::0");
  await op("partyOrder:hold:0").waitFor();
  assert.deepEqual((await state()).residents[0].priorities, fern.priorities);
  await checkWidth();
  await shot("desktop");
  await click("close");
  await click("partyOrder:hold:-1");
  assert.equal((await state()).residents[0].companion.mode, "hold");
  await click("toggleParty");
  assert.equal(await op("partyInspect:0").count(), 0);
  await click("toggleParty");
  await click("partyOrder:resume:-1");
  assert.equal((await state()).residents[0].companion.mode, "follow");
  await page.setViewportSize({ width: 375, height: 760 });
  await shot("hud");
  await op("partyInspect:0").tap();
  await page.locator(".party-section").waitFor();
  await checkWidth();
  await shot("phone");
  await op("partyTask:wood:0").tap();
  assert.deepEqual((await state()).residents[0].fieldJobs, [
    "copperOre",
    "tinOre",
    "wood",
  ]);
  await click("residentTab:inventory");
  await page.locator('[data-exchange="resident"]').waitFor();
  await checkWidth();
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage["maple.world.7"], localStorage[k]],
      namedPrefix + "prior",
    ),
    ["keep", "old"],
  );
  await page.goto(
    "http://127.0.0.1:" +
      (process.env.PORT || 5174) +
      "/?playtest=party-defense",
  );
  await op("partyInspect:0").waitFor();
  await shot("fight");
  await op("partyInspect:0").tap();
  await click("residentTab:equipment");
  assert.ok(
    await page
      .locator('[data-kit-slot="tool"]')
      .getByRole("button")
      .first()
      .isDisabled(),
  );
  await shot("equipment");
  await click("residentTab:inventory");
  await page.locator('[data-exchange="resident"]').waitFor();
  await checkWidth();
  await shot("inventory");
  const food = page.locator("[data-side=pack][data-item=food]");
  await food.tap();
  await page.locator("[data-side=other][data-item=food]").tap();
  await food.waitFor();
  assert.equal((await state()).food, 6);
  await click("close");
  await click("town");
  await click("findResident:1");
  await click("residentTab:companion");
  await op("partyOrder:hold:1").waitFor();
  // Seed only this disposable profile. Compare the same party before and after repair.
  const run = preset("party-defense");
  const [miner, guard] = run.world.players[0].residents;
  const gear = [miner.kit.tool.tool ?? miner.kit.tool, guard.kit.weapon];
  const hp = gear.map((item) => item.hp);
  await page.addInitScript((key) => {
    if (sessionStorage.fixture)
      localStorage.setItem(key, sessionStorage.fixture);
  }, activeKey);
  for (const broken of [true, false]) {
    gear.forEach((item, i) => (item.hp = broken ? 0 : hp[i]));
    await page.evaluate(
      (value) => (sessionStorage.fixture = value),
      encodeRun(run),
    );
    await page.reload();
    await op("partyInspect:0").waitFor();
    const warning = page.locator("#places .broken-kit:visible");
    if (broken) {
      await warning.nth(1).waitFor();
      assert.match(await warning.first().getAttribute("aria-label"), /Broken/i);
      await page.locator(".party-damage").nth(1).waitFor();
      await shot("broken");
      await page.setViewportSize({ width: 1190, height: 840 });
      await warning.nth(1).waitFor();
      await shot("broken-desktop");
    } else assert.equal(await warning.count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Desktop and touch party setup, independent priorities, keyboard order, HUD, quick orders and companion inventory passed",
  );
} catch (e) {
  console.error(
    errors,
    (
      await page
        .locator("dialog[open]")
        .first()
        .innerText({ timeout: 1200 })
        .catch(() => "")
    ).slice(-650),
  );
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
