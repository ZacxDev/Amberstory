import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 840 } });
const errors = [];
page.on("pageerror", (e) => {
  console.error(e);
  errors.push(e.message);
});
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
page.setDefaultTimeout(25000);
const button = (k) => page.locator('[data-op="' + k + '"]:visible').first();
const click = (k) => button(k).click();
const shot = async (k) => {
  await page.waitForTimeout(250);
  await page.screenshot({ path: "/tmp/vale-" + k + ".png" });
};
try {
  const run = preset("cart");
  run.paused = true;
  run.world.players[0].discoveries.push("Deepwood", "Ridge");
  run.world.players[0].questHistory.tree = 19;
  await page.addInitScript(
    ([key, save, named]) => {
      if (!localStorage[key]) localStorage[key] = save;
      localStorage[named] = "untouched";
      localStorage["maple.world.7"] = "untouched";
    },
    [activeKey, encodeRun(run), namedPrefix + "atlas"],
  );
  await page.goto(url);
  await page.locator("#quest-tracker>summary span").click();
  await button("book:1").waitFor();
  await shot("journal");
  await click("book:1");
  await shot("lines");
  await click("book:2");
  await page.locator("#chronicle").fill("tree");
  await click("record:tree");
  await shot("history");
  await click("book:0");
  await click("locate:find-pip");
  await page.locator('[data-op="region:town"][aria-pressed=true]').waitFor();
  assert.equal(await page.locator('[data-op="region:Crossroads"]').count(), 0);
  assert.doesNotMatch(
    await page.locator("dialog[open]").innerText(),
    /King’s Crossing/,
  );
  await click("close");
  await page.locator("#quest-tracker>summary span").click();
  await click("track:find-pip");
  await page
    .locator("#quest-tracker-body details:first-child")
    .getByText("Meet Pip", { exact: true })
    .waitFor();
  await click("map");
  await shot("atlas");
  await click("region:Ridge");
  await click("pinMap:Ridge");
  await shot("route");
  await click("zoomMap:in");
  await shot("zoom");
  await click("waypoint:Ridge");
  await page
    .locator(".trail-sign.guided:visible, .expedition:visible")
    .first()
    .waitFor();
  await shot("waypoint");
  await page.setViewportSize({ width: 390, height: 760 });
  await click("map");
  await shot("phone");
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await click("close");
  await page.locator("#quest-tracker>summary span").click();
  await shot("book-phone");
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await click("close");
  for (const zone of [
    "Willowfen",
    "Ridge",
    "Crossroads",
    "Outskirts",
    "Deepwood",
  ]) {
    const p = run.world.players[0];
    Object.assign(p, { zone, x: 0, y: 0 });
    await page.evaluate(
      ([key, data]) =>
        window.addEventListener("pagehide", () => (localStorage[key] = data), {
          once: true,
        }),
      [activeKey, encodeRun(run)],
    );
    await page.setViewportSize({ width: 1300, height: 820 });
    await page.reload();
    await page.locator("#quest-tracker").waitFor();
    await shot(zone);
  }
  await page.goto(url + "=explore");
  await click("map");
  await shot("fog");
  assert.deepEqual(await page.locator(".map-label").allTextContents(), [
    "Home Vale",
  ]);
  assert.equal(
    await page
      .locator(".valley-fog")
      .evaluate((c) => c.getContext("2d").getImageData(500, 388, 1, 1).data[3]),
    255,
  );
  await click("close");
  await page.mouse.move(610,420);
  await page.mouse.wheel(0,120);
  await page.mouse.wheel(0,120);
  await page
    .locator("#places .door:visible")
    .filter({ hasText: "Willowfen" })
    .click();
  await page
    .locator("header strong")
    .getByText("Willowfen", { exact: true })
    .waitFor({ timeout: 40000 });
  await click("map");
  assert.equal(await button("clearRoute").count(), 0);
  await shot("fog-arrival");
  assert.equal(await button("region:Willowfen").count(), 1);
  assert.equal(await button("region:Crossroads").count(), 0);
  await click("close");
  // The southern crossing is impassable until someone builds the bridge.
  const locked = page
    .locator("#places .door:visible")
    .filter({ hasText: "King’s Crossing" });
  assert.match(await locked.getAttribute("aria-label"), /Bridge needed/);
  for (const [target, arrival] of [
    ["Home", "Amberfall"],
    ["Maplewilds", "Maplewilds"],
    ["King’s Crossing", "King’s Crossing"],
  ]) {
    const sign = page
      .locator("#places .door:visible")
      .filter({ hasText: target });
    await sign.evaluate((s) => s.click());
    await page
      .locator("header strong")
      .getByText(arrival, { exact: true })
      .waitFor({ timeout: 40000 });
  }
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await page.goto(url);
  await click("map");
  await button("region:Crossroads").waitFor();
  assert.equal(await button("region:Willowfen").count(), 1);
  assert.equal(await button("region:Ridge").count(), 0);
  await shot("fog-resumed");
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage[k], localStorage["maple.world.7"]],
      namedPrefix + "atlas",
    ),
    ["untouched", "untouched"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Quest lines, search, pinning, route, mobile layout and isolated region previews passed.",
  );
} catch (e) {
  await shot("failure").catch(() => {});
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
