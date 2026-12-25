// Exercise isolated playtests in a fresh Chromium context.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const origin = "http://127.0.0.1:" + (process.env.PORT || 5174);
try {
  const page = await browser.newPage({
    viewport: { width: 1260, height: 830 },
  });
  page.setDefaultTimeout(25000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  const action = (key) => page.locator('[data-op="' + key + '"]').first();
  const state = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.playtest.2"]).world.players[0];
    });
  await page.goto(origin + "/?playtest=town");
  await page.locator("header .switch-face").click();
  const dialog = page.locator('dialog[data-panel="roster"]');
  await dialog.waitFor();
  await action("rescueDuty:0").click();
  assert.equal(
    await action("rescueDuty:0").getAttribute("aria-pressed"),
    "true",
  );
  await action("lead:0").click();
  await page.locator(".founder-return").waitFor();
  assert.equal((await state()).controlledCharacterId, 0);
  await page.keyboard.press("u");
  await action("addJob:town:food").click();
  await action("addJob:field:defend").click();
  const p = await state();
  assert.deepEqual(p.founder.priorities, ["food"]);
  assert.deepEqual(p.founder.fieldJobs, ["defend"]);
  for (const width of [1260, 390]) {
    await page.setViewportSize({ width, height: 830 });
    await page.screenshot({ path: "/tmp/roster-" + width + ".png" });
    assert.ok(await dialog.evaluate((d) => d.scrollWidth <= d.clientWidth + 1));
  }
  await action("close").click();
  await page.locator(".founder-return").click();
  assert.equal((await state()).controlledCharacterId, undefined);
  await page.keyboard.press("]");
  assert.equal((await state()).controlledCharacterId, 0);
  await page.keyboard.press("[");
  assert.equal((await state()).controlledCharacterId, undefined);
  // A pre-switch campaign save can have a fallen founder. Give Fern a meal
  // and start her next to the founder so a manual rescue is possible.
  const old = await page.evaluate(() => {
    const w = JSON.parse(localStorage["maple.playtest.2"]).world;
    const p = w.players[0];
    p.dead = true;
    p.hp = 0;
    p.customized = true;
    delete p.founder;
    delete p.controlledCharacterId;
    const r = p.residents[0];
    Object.assign(r, {
      x: p.x,
      y: p.y,
      hp: 100,
      personal: [{ id: "food", amount: 2 }, null, null, null, null, null],
      rescue: false,
    });
    return JSON.stringify(w);
  });
  const c = await browser.newContext({
    storageState: {
      cookies: [],
      origins: [
        { origin, localStorage: [{ name: "maple.world.7", value: old }] },
      ],
    },
  });
  const solo = await c.newPage();
  solo.on("pageerror", (e) => errors.push(e.message));
  await solo.goto(origin);
  await solo.locator("header .switch-face").click();
  await solo.locator('dialog[data-panel="roster"] [data-op="helpMember:1000000"]').click();
  await solo.locator(".founder-return").waitFor();
  const { t, players: [result] } = await solo.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]);
  });
  assert.equal(result.controlledCharacterId, 0);
  // The real-time scene keeps ticking between the rescue and the snapshot.
  // Account for the regular 40-tick home regeneration after revival.
  const revivedAt = result.founder.aidedUntil - 60;
  assert.ok(Number.isInteger(revivedAt) && revivedAt <= t);
  const healed = Math.floor(t / 40) - Math.floor(revivedAt / 40);
  assert.equal(result.founder.hp, Math.min(100, 50 + healed));
  assert.equal(result.food, 1);
  assert.deepEqual(errors, []);
  console.log(
    "Portrait, priorities, rescue, founder return and character cycling passed",
  );
} finally {
  await browser.close();
}
