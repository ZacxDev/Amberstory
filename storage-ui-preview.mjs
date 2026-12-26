// PORT=5174 node --import tsx storage-ui-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(18000);
const errors = [];
page.on("pageerror", (e) => {
  console.error(e);
  errors.push(e.message);
});
const read = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world.players[0];
  }, activeKey);
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const pack = (id) =>
  page.locator('.cell[data-cell][data-item="' + id + '"]').first();
const shelf = (id) =>
  page.locator('.cell[data-storage-slot][data-item="' + id + '"]').first();
const cell = (i) => page.locator('[data-storage-slot="' + i + '"]');
const amount = async (source, n) => {
  await source.click();
  await page.locator(".quantity input").fill(String(n));
  await page.keyboard.press("Enter");
  await page.locator(".quantity").waitFor({ state: "hidden" });
};
const shot = async (name) => {
  await page.screenshot({ path: "/tmp/shelf-" + name + ".png" });
  assert.ok(
    await page
      .locator("dialog[open]")
      .first()
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
    name + " fits",
  );
};
try {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=storage",
  );
  await page.locator('footer [data-op="inventory"]').click();
  await shelf("wood").waitFor();
  const initial = await read();
  assert.equal(initial.wood, 8);
  assert.equal(initial.storage.wood, 12);
  const id = initial.openStorage;
  assert.ok(id);
  await shot("pack");
  await click("bags");
  await page.locator(".paper-doll").waitFor();
  await click("crafting");
  await page.locator(".tool-recipe").first().waitFor();
  assert.equal(await page.locator(".pack-pane").count(), 1);
  assert.equal(await page.locator('[data-op="pack"]').count(), 0);
  await click("bagView:storage");
  assert.equal((await read()).openStorage, id);
  await shelf("wood").waitFor();
  await shelf("wood").dragTo(cell(4));
  assert.equal((await read()).bins[id][4].amount, 12);
  await amount(pack("wood"), 3);
  assert.equal((await read()).storage.wood, 15);
  await amount(shelf("wood"), 2);
  assert.equal((await read()).wood, 7);
  await pack("wood").dragTo(shelf("wood"));
  await shelf("wood")
    .locator("b")
    .getByText("20", { exact: true })
    .or(shelf("wood").filter({ hasText: "20" }))
    .first()
    .waitFor();
  assert.equal((await read()).wood, 0);
  await shelf("wood").dragTo(page.locator('.cell[data-cell="0"]'));
  assert.equal((await read()).wood, 20);
  await pack("axe").dragTo(cell(3));
  await shelf("axe").waitFor();
  const stored = await read();
  assert.equal(stored.bins[id][3].id, "axe");
  assert.ok(stored.bins[id][3].stockKey);
  assert.equal(stored.gearChest[0].tool.hp, 100);
  await shelf("axe").click();
  await click("takeItem::3");
  await pack("axe").waitFor();
  await pack("axe").click({ modifiers: ["Shift"] });
  await shelf("axe").waitFor();
  await shelf("axe").dragTo(page.locator('.cell[data-cell="3"]'));
  assert.equal((await read()).bag[3].tool.hp, 100);
  await pack("axe").click({ modifiers: ["Shift"] });
  await shelf("axe").click({ modifiers: ["Shift"] });
  assert.equal((await read()).bag.find((s) => s?.id === "axe").tool.hp, 100);
  assert.equal(await pack("axe").getAttribute("data-cell"), "3");
  await click("storeAll");
  const after = await read();
  assert.equal(after.storage.wood, 20);
  // A forager can deliver another meal during the open inventory.
  assert.ok(after.storage.food >= initial.storage.food + initial.food);
  assert.equal(after.food, 0);
  assert.ok(
    after.bins[id].some(
      (s) =>
        s?.id === "food" && s.amount >= initial.food + initial.storage.food,
    ),
  );
  assert.equal(after.arrow, 0);
  assert.equal(after.bag[3].tool.hp, 100);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.locator(".physical-storage").scrollIntoViewIfNeeded();
  await shot("mobile");
  await click("townPage:storage");
  await page.locator(".town-storage").waitFor();
  assert.equal(await page.locator(".storage-record").count(), 5);
  assert.equal(
    await page
      .locator(".town-storage [data-item], .town-storage [data-stock]")
      .count(),
    0,
  );
  assert.equal(
    await page
      .locator(
        ".town-storage .storage-record[data-container='" + id + "'] .cell",
      )
      .count(),
    3,
  );
  await shot("list-mobile");
  await page.locator('.town-storage [data-op="inventory"]').click();
  await page.locator(".physical-storage").waitFor();
  await click("townPage:storage");
  await page.setViewportSize({ width: 1360, height: 800 });
  await shot("list");
  await click("townPage:roster");
  await shot("town");
  assert.equal(
    await page.locator('[data-metric="population"] b').textContent(),
    "5",
  );
  assert.equal(
    await page.locator('[data-metric="beds"] b').textContent(),
    "5/5",
  );
  await page.locator('progress[aria-label="Town experience"]').waitFor();
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=storage",
  );
  await click("inventory");
  await click("quickStack");
  await shelf("wood").filter({ hasText: "20" }).waitFor();
  const stacked = await read();
  assert.equal(stacked.wood, 0);
  assert.equal(stacked.storage.wood, 20);
  assert.equal(stacked.fiber, initial.fiber);
  assert.deepEqual(errors, []);
  console.log(
    "Physical shelf quantities, stack merging, gear transfer and condition, storage ledger, housing and population passed.",
  );
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(-760));
  await page.screenshot({ path: "/tmp/shelf-error.png" });
  throw e;
} finally {
  await browser.close();
}
