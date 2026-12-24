import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(20000);
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.playtest.2"]).world.players[0];
  });
const trail = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.playtest.2"]).world.chests.find(
      (c) => c.key === "cache-trail",
    );
  });
const marker = (text) =>
  page
    .locator("#places .expedition.quest-target:visible, #places .trail-sign.guided:visible")
    .filter({ hasText: text });
try {
  await page.goto(url + "explore");
  await page.locator('.trail-sign.guided:visible').waitFor();
  await page.screenshot({ path: "/tmp/maple-portal.png" });
  await marker("Maplewilds").click();
  await marker("Reed").waitFor();
  await page.screenshot({ path: "/tmp/maple-reed.png" });
  assert.equal(
    await page.getByText("Ember · Smith", { exact: true }).count(),
    0,
  );
  await page.locator('[data-cache="cache-trail"]:visible').click();
  const loot = page.locator('[data-loot="cache-trail"]');
  await loot.waitFor();
  await page.locator(".bag-tabs [data-op=bags]").click();
  await page.locator(".paper-doll").waitFor();
  await page.locator('.bag-tabs [data-op="bagView:loot"]').click();
  await loot.waitFor();
  const xp = (await state()).skills.looting;
  assert.equal(xp, 10);
  assert.equal(await loot.locator("[data-loot-slot]").count(), 12);
  await page.screenshot({ path: "/tmp/maple-discovery.png" });
  const first = (await trail()).slots.find((s) => s?.gear);
  assert.equal(first.gear.source, "Outskirts · Trail chest");
  const target = loot.locator('[data-cell="8"]');
  await loot.locator("[data-loot-slot][data-rarity]").dragTo(target);
  assert.equal((await state()).bag[8].gear.uid, first.gear.uid);
  await target.dragTo(loot.locator('[data-loot-slot="11"]'));
  assert.equal((await trail()).slots[11].gear.uid, first.gear.uid);
  await loot
    .locator('[data-loot-slot="11"]')
    .dragTo(loot.locator('[data-loot-slot="10"]'));
  assert.equal((await trail()).slots[10].gear.uid, first.gear.uid);
  const gold = (await state()).gold;
  const prize = (await trail()).slots.find((s) => s?.id === "gold");
  await loot.locator('[data-item="gold"]').dragTo(target);
  assert.equal((await state()).gold, gold + prize.amount);
  await page.keyboard.press("Escape");
  await loot.waitFor({ state: "hidden" });
  await page.reload();
  await page.locator('[data-cache="cache-trail"]:visible').click();
  await loot.waitFor();
  assert.equal((await state()).skills.looting, xp);
  assert.equal((await trail()).slots[10].gear.uid, first.gear.uid);
  await page.setViewportSize({ width: 375, height: 760 });
  await page.screenshot({ path: "/tmp/maple-discovery-phone.png" });
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await loot.locator('[data-op="takeAllLoot:cache-trail"]').click();
  assert.ok((await trail()).slots.every((s) => !s));
  await page.keyboard.press("Escape");
  await page.setViewportSize({ width: 1360, height: 800 });
  await marker("Reed").click();
  await page.locator('[data-op="recruit:reed"]').waitFor();
  assert.ok(Object.hasOwn((await state()).questHistory, "explore"));
  await page.reload();
  await page.locator("#playtest-bar").waitFor();
  assert.ok((await trail()).open);
  assert.ok((await trail()).slots.every((s) => !s));
  assert.equal(
    (await state()).bag.find((s) => s?.gear).gear.uid,
    first.gear.uid,
  );
  await page.keyboard.press("F8");
  const panel = page.locator("#playtest-menu");
  await panel.locator("summary").click();
  await panel.getByLabel("Special property").selectOption("Iron Sentinel");
  await panel.getByLabel("Rarity").selectOption("mythic");
  await panel.getByLabel("Item level").fill("7");
  await panel.getByRole("button", { name: "Add four-piece set" }).click();
  await panel.getByRole("button", { name: "Spawn chest" }).click();
  await panel.getByRole("button", { name: "Close playtest menu" }).click();
  await page.locator('[data-cache="cache-test"]').click();
  const testChest = page.locator('[data-loot="cache-test"]');
  await testChest.waitFor();
  assert.equal(await testChest.locator("[data-loot-slot]").count(), 12);
  assert.equal(await page.locator(".gear-drop:visible").count(), 0);
  await testChest.locator('[data-op="takeAllLoot:cache-test"]').click();
  await page.keyboard.press("Escape");
  assert.equal(
    (await state()).bag.filter(
      (s) =>
        s?.gear?.set === "Iron Sentinel" &&
        s.gear.level === 7 &&
        s.gear.rarity === "mythic",
    ).length,
    4,
  );
  console.log(
    "Exploration, shared chest drag and drop, gold, reload, Looting, mobile take-all, meeting Reed, reload, set generation and test chest passed.",
  );
  await page.setViewportSize({ width: 375, height: 760 });
  await page.goto(url + "explore");
  await page.locator('.expedition[data-offscreen="true"]:visible').waitFor();
  await page.screenshot({ path: "/tmp/maple-portal-phone.png" });
  await marker("Maplewilds").click();
  await marker("Reed").waitFor();
  await page.screenshot({ path: "/tmp/maple-reed-phone.png" });
  await marker("Reed").click();
  await page.locator('[data-op="recruit:reed"]').waitFor();
  assert.ok(Object.hasOwn((await state()).questHistory, "explore"));
  assert.equal(await page.locator(".expedition:visible").count(), 0);
  await page.setViewportSize({ width: 1360, height: 800 });
  console.log(
    "Offscreen Outskirts portal, Reed and quest marker cleanup passed on mobile.",
  );
  await page.addInitScript(() => {
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.advance = fn;
        return 0;
      }
      return interval(fn, ms, ...args);
    };
  });
  for (const reducedMotion of ["no-preference", "reduce"]) {
    await page.emulateMedia({ reducedMotion });
    await page.goto(url + "duel");
    await page.locator("#playtest-bar").waitFor();
    assert.equal(await page.locator(".enemy-health:visible").count(), 0);
    await page.evaluate(() => {
      for (let i = 0; i < 23; i++) window.advance();
    });
    await page.locator('.damage-number.incoming[data-damage="12"]').waitFor();
    assert.equal(await page.locator(".enemy-health:visible").count(), 0);
    await page.keyboard.down("Space");
    await page.evaluate(() => window.advance());
    await page.keyboard.up("Space");
    await page.locator('.enemy-health[data-level="3"]').waitFor();
    await page.locator('.damage-number.outgoing[data-damage="10"]').waitFor();
    await page.screenshot({
      path: "/tmp/maple-damage-" + reducedMotion + ".png",
    });
    assert.equal((await state()).hp, 88);
  }
  assert.deepEqual(errors, []);
  console.log("Combat feedback at normal and reduced motion passed.");
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-650));
  await page.screenshot({ path: "/tmp/treasure-error.png" });
  throw e;
} finally {
  await browser.close();
}
