// PORT=5174 node --import tsx ranged-ui-preview.mjs
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";
import { rescueMoss } from "./residents.ts";
import { site } from "./world.ts";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
const controlClock = (view) =>
  view.addInitScript(() => {
    const timer = window.setInterval;
    window.setInterval = (fn, t, ...args) => {
      if (t === 50) {
        window.stepGame = fn;
        return 0;
      }
      return timer(fn, t, ...args);
    };
  });
const advance = (view, n) =>
  view.evaluate((n) => {
    for (let i = 0; i < n; i++) window.stepGame();
  }, n);
await controlClock(page);

page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.setDefaultTimeout(25000);
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const inv = () => page.locator('footer [data-op="inventory"]').click();
const state = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0];
  }, activeKey);
const shot = (name) => page.screenshot({ path: "/tmp/bow-" + name + ".png" });
const slot = page.locator('[data-tool-slot="ranged"]');
const arrows = page.locator('[data-cell][data-item="arrow"]');
const bow = page.locator('[data-cell][data-item="bow"]');
try {
  const url = "http://127.0.0.1:" + (process.env.PORT || 5174);
  const fixture = preset("archery");
  // The pack now transfers arrows at a physical container and crafting
  // requires a nearby bench. Stand in reach of both.
  Object.assign(fixture.world.players[0], { x: 55, y: -45, wood: 2, fiber: 2 });
  await page.addInitScript(
    ([k, s]) => (localStorage[k] ??= s),
    [activeKey, encodeRun(fixture)],
  );
  await page.goto(url + "/?playtest");
  await page.locator("#playtest-bar").waitFor();
  await advance(page, 2);
  await inv();
  await click("bags");
  await bow.waitFor();
  const initial = await state();
  assert.equal(initial.equipped.spear, "spear");
  assert.equal(initial.arrow, 20);
  await shot("pack");
  await bow.dragTo(slot);
  await page.locator('[data-tool-slot="ranged"][data-item="bow"]').waitFor();
  const equipped = await state();
  assert.equal(equipped.equipped.ranged, "bow");
  assert.equal(equipped.equipped.spear, "spear");
  await slot.dragTo(page.locator(".cell[data-cell]:not([data-item])").first());
  await bow.waitFor();
  assert.equal((await state()).equipped.ranged, undefined);
  await page.locator('[data-op^="equip:bow:"]').click();
  assert.equal((await state()).equipped.ranged, "bow");
  await click("bagView:storage");
  const shelf = page.locator('[data-stock][data-item="arrow"]').first();
  await arrows
    .first()
    .dragTo(page.locator(".cell[data-storage-slot]:not([data-item])").first());
  await shelf.waitFor();
  assert.equal((await state()).arrow, 0);
  assert.equal((await state()).arrows, initial.arrows + 20);
  await shelf.dragTo(page.locator(".cell[data-cell]:not([data-item])").first());
  assert.equal((await state()).arrow, 20);
  await click("crafting");
  await shot("recipes");
  const batch = async (view) => {
    assert.equal(
      await view.locator('[data-op="craftArrows"]:visible').count(),
      0,
    );
    await view.locator('[data-op="arrowRecipe"]:visible').first().click();
    await advance(view, 14);
    for (const key of ["arrowShaft", "arrowPoint", "fletching", "arrow"]) {
      const action = key === "arrow" ? "craftArrows" : "craftPart:" + key;
      await view
        .locator('[data-op="' + action + '"]:visible')
        .first()
        .click();
      await advance(view, 2);
      await view.locator(".work-meter").first().waitFor();
      await advance(view, 90);
      await view
        .locator('[data-side="other"][data-item="' + key + '"]')
        .first()
        .click({ modifiers: ["Shift"] });
    }
  };
  await batch(page);
  await page.locator('dialog [data-op="close"]').click();
  assert.equal((await state()).arrow, 30);
  await page.setViewportSize({ width: 390, height: 760 });
  await inv();
  await click("bags");
  await slot.scrollIntoViewIfNeeded();
  await shot("mobile");
  assert.ok(
    await page
      .locator('dialog[data-panel="inventory"]')
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await click("close");
  await page.keyboard.press("k");
  await page
    .getByText(/Archery · Lv/i)
    .first()
    .waitFor();
  await page.close();
  // Continue at the ranged-kill milestone in a separate, seeded profile.
  const onward = preset("archery").world;
  const town = onward.players[0];
  Object.assign(town, { x: 55, y: -45, wood: 2, fiber: 2 });
  town.questHistory.volley = onward.t;
  assert.ok(rescueMoss(town));
  town.questHistory.moss = onward.t;
  town.buildings.push({ ...site("tent", 0, 180), uid: town.nextSite++ });
  town.arrival = onward.t + 1;
  const next = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  next.setDefaultTimeout(35000);
  await controlClock(next);
  next.on("pageerror", (e) => errors.push(e.message));
  await next.addInitScript(
    (w) => (localStorage["maple.world.7"] = JSON.stringify(w)),
    onward,
  );
  await next.goto(url);
  await next.locator("footer [data-op=inventory]").waitFor();
  await advance(next, 3);
  const op = (k) => next.locator('[data-op="' + k + '"]:visible').first();
  await next.locator('footer [data-op="inventory"]').click();
  await op("crafting").click();
  await batch(next);
  await next.locator('dialog [data-op="close"]').click();
  await next.locator('footer [data-op="inventory"]').click();
  const delivery = next.locator('.guided-action [data-op="deliverArrows"]');
  await delivery.waitFor();
  await next.screenshot({ path: "/tmp/bow-town-supply.png" });
  await delivery.click();
  await op("close").click();
  await advance(next, 24);
  await next
    .locator("#places")
    .getByText(/ · Settler$/)
    .click();
  await advance(next, 75);
  await op("welcome").click();
  await advance(next, 5);
  await op("town").click();
  await op("findResident:3").click();
  await next
    .locator('.job-guide .job-next [data-op="job:fletcher:3"]')
    .waitFor();
  await next.screenshot({ path: "/tmp/bow-fletcher.png" });
  await op("job:fletcher:3").click();
  await advance(next, 5);
  await next.locator(".job-guide").waitFor({ state: "hidden" });
  await next.close();
  assert.deepEqual(errors, []);
  console.log(
    "Bow drag, unequip, click equip, melee retention, arrow delivery, transfers, crafting, mobile pack, archery and guided fletcher training passed.",
  );
} catch (e) {
  console.error(e);
  await shot("error").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
