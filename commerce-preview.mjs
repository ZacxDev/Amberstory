import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1300, height: 870 },
  hasTouch: true,
});
page.setDefaultTimeout(16000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const btn = (op) => page.locator('[data-op^="' + op + '"]:visible').first();
const advance = (n) =>
  page.evaluate((n) => {
    for (let i = 0; i < n; i++) window.step();
  }, n);
const read = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world;
  }, activeKey);
const shoot = async (name) => {
  const panel = page.locator("dialog[open]");
  assert.ok(await panel.evaluate((e) => e.scrollWidth <= e.clientWidth + 1));
  await page.screenshot({ path: "/tmp/counter-" + name + ".png" });
};
const open = async () => {
  await page.locator("#playtest-bar").waitFor();
  const resume = page.getByRole("button", { name: "Resume time" });
  if (await resume.isVisible()) await resume.click();
  await advance(3);
  await page
    .getByRole("button", { name: /Market stall ·/ })
    .first()
    .click();
  await advance(26);
  await btn("openCommerce:").click();
  await page.locator(".counter-head").waitFor();
};
try {
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] = "keep";
    localStorage[prefix + "keep"] = "original";
    const old = window.setInterval;
    window.setInterval = (fn, n, ...args) => {
      if (n === 50) {
        window.step = fn;
        return 0;
      }
      return old(fn, n, ...args);
    };
  }, namedPrefix);
  await page.goto(
    "http://127.0.0.1:" +
      (process.env.PORT || 5174) +
      "/?playtest=crossing-trade",
  );
  await open();
  const wood = page
    .locator(".counter-row")
    .filter({ has: page.locator('[data-op$=":wood"]') })
    .first();
  await wood.locator("[id^=units-]").fill("4");
  await wood.locator("[id^=price-]").fill("11");
  await wood.getByRole("button", { name: "List", exact: true }).click();
  await advance(1);
  const owner = await read();
  const own = owner.publicWorks.sites.find(
    (s) => s.owner === 0 && s.kind === "stall",
  );
  const current = (w) => w.commerce.stalls.find((s) => s.id === own.id);
  const listing = current(owner).listings.find(
    (l) => l.stack.id === "wood" && l.price === 11,
  );
  assert.equal(listing.stack.amount, 4);
  await page.locator("#ask-" + listing.id).fill("9");
  await btn("stallPrice:" + own.id + ":" + listing.id).click();
  await page.locator("#stall-start").selectOption("18");
  await page.locator("#stall-end").selectOption("7");
  await btn("stallHours:").click();
  await btn("stallOffline:").click();
  await advance(1);
  const store = current(await read());
  assert.equal(store.listings.find((l) => l.id === listing.id).price, 9);
  assert.deepEqual([store.open, store.close, store.offline], [18, 7, true]);
  await page.locator(".counter").evaluate((e) => (e.scrollTop = 0));
  await shoot("desktop");
  await page.setViewportSize({ width: 390, height: 780 });
  await shoot("phone");
  await btn("stallTake:" + own.id + ":" + listing.id).click();
  await advance(1);
  assert.equal((await read()).players[0].wood, owner.players[0].wood + 4);
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "keep"],
      ],
      namedPrefix,
    ),
    ["keep", "original"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Listing, partial stock, repricing, overnight hours, offline setting, return, desktop and phone passed.",
  );
} catch (e) {
  await page.screenshot({ path: "/tmp/counter-fail.png" });
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
