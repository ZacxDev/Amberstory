// PORT=5174 node --import tsx station-upgrade-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix, decodeRun } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 810 },
  hasTouch: true,
});
const errors = [];
page.setDefaultTimeout(22000);
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const base = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";
const snapshot = async () =>
  decodeRun(
    await page.evaluate((k) => {
      window.dispatchEvent(new Event("pagehide"));
      return localStorage[k];
    }, activeKey),
  ).world.players[0];
const op = (k) =>
  page
    .locator('[data-op="' + k + '"]:visible')
    .first()
    .click();
const tier = (k) => page.locator('[data-tier-action="' + k + '"]');
const trigger = page.locator("[data-station-upgrade]");
async function visit(scenario) {
  await page.goto(base + scenario);
  await page.locator("#playtest-bar").waitFor();
  await op("inventory");
  await op(
    ["smelting", "bronzework"].includes(scenario)
      ? "bagView:industry"
      : "workshop",
  );
  await trigger.waitFor();
}
const shot = (id) => page.screenshot({ path: "/tmp/tier-" + id + ".png" });
try {
  await page.addInitScript((k) => {
    localStorage["maple.world.7"] ??= "keep";
    localStorage[k] ??= "keep";
  }, namedPrefix + "prior");
  await visit("bench-upgrade");
  assert.equal(await trigger.getAttribute("data-state"), "active");
  await trigger.click();
  assert.match(await page.locator(".tier-supplies").innerText(), /3\/8/);
  await tier("tierDeliver").click();
  await tier("tierHammer").waitFor();
  await shot("funded");
  await tier("tierHammer").hover();
  await page.mouse.down();
  await page.waitForFunction(
    () => document.querySelector(".tier-meter progress")?.value > 0,
  );
  await page.mouse.up();
  const stopped = await snapshot();
  await page.waitForTimeout(950);
  assert.equal(
    (await snapshot()).projects[0].progress,
    stopped.projects[0].progress,
  );
  await tier("tierHammer").focus();
  await page.keyboard.down("Space");
  await page
    .locator(".bench-summary")
    .getByText(/Tier 2/)
    .waitFor({ timeout: 60000 });
  await page.keyboard.up("Space");
  const completed = await snapshot();
  assert.equal(completed.projects.length, 0);
  const b = completed.buildings.find((b) => b.kind === "bench");
  assert.equal(b.level, 2);
  assert.equal(b.workXP, 96);
  assert.equal(b.uid, stopped.projects[0].upgrade);
  await shot("completed");
  await visit("forge");
  await trigger.click();
  await tier("tierStart").click();
  const indoor = await snapshot();
  assert.equal(indoor.projects[0].upgrade, indoor.roomId);
  assert.equal(await tier("tierDeliver").isDisabled(), true);
  await shot("indoor");
  await tier("tierCancel").click();
  assert.equal((await snapshot()).projects.length, 0);
  await visit("bronzework");
  assert.equal(await trigger.getAttribute("data-state"), "max");
  await trigger.click();
  assert.match(await page.locator(".tier-details").innerText(), /Maximum tier/);
  assert.equal(await tier("tierStart").count(), 0);
  await page.setViewportSize({ width: 390, height: 760 });
  await visit("smelting");
  assert.equal(await trigger.getAttribute("data-state"), "locked");
  assert.match(await trigger.getAttribute("aria-label"), /2 copper/);
  await trigger.tap();
  await tier("tierStart").tap();
  await tier("tierDeliver").tap();
  const partial = await snapshot();
  assert.deepEqual(partial.projects[0].paid, { wood: 4, stone: 4 });
  assert.ok(await tier("tierDeliver").isDisabled());
  await shot("partial");
  assert.ok(
    await page
      .locator(".context-scroll")
      .evaluate((n) => n.scrollWidth <= n.clientWidth + 1),
  );
  await tier("tierCancel").tap();
  const after = await snapshot();
  assert.equal(after.projects.length, 0);
  assert.equal(
    after.storage.wood + after.pending.wood,
    partial.storage.wood + partial.pending.wood + 4,
  );
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage["maple.world.7"], localStorage[k]],
      namedPrefix + "prior",
    ),
    ["keep", "keep"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Existing upgrade, pack delivery, pointer hold/release, keyboard completion, XP, touch, material shortfall and refund passed.",
  );
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(-900));
  await shot("failure");
  throw e;
} finally {
  await browser.close();
}
