import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1250, height: 810 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.on("response", (r) => {
  if (r.status() >= 400 && r.request().method() === "GET") errors.push(r.url());
});
page.setDefaultTimeout(25000);
const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
const click = (k) => op(k).click();
const screenshot = (name) =>
  page.screenshot({ path: "/tmp/social-" + name + ".jpg", quality: 90 });
const read = () =>
  page.evaluate((k) => {
    dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world;
  }, activeKey);
const start = async (name) => {
  await page.goto(
    "http://127.0.0.1:" +
      (process.env.PORT ?? 5174) +
      "/?playtest=social-" +
      name,
  );
  await page.locator("#playtest-bar").waitFor();
  await click("diplomacy");
  await click("socialTab:people");
};
const fits = () =>
  page
    .locator("dialog[open]")
    .evaluate((el) => el.scrollWidth <= el.clientWidth + 1);
try {
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] = "original";
    localStorage[prefix + "keep"] = "unchanged";
  }, namedPrefix);
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT ?? 5174) + "/?playtest=social-merchant",
  );
  await page.locator("#playtest-bar").waitFor();
  const merchant = page.getByRole("button", { name: "Traveling merchant", exact: true });
  const quote = async (attitude, price) => {
    // Click the painted sprite so an overlapping companion fails this check.
    await merchant.scrollIntoViewIfNeeded();
    const box = await merchant.boundingBox();
    assert.ok(box);
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    assert.ok((await op("person:merchant/0").innerText()).includes(attitude));
    assert.equal(await op("fieldImport:wood").innerText(), "Buy · " + price);
    assert.equal((await read()).t, 80);
    await click("close");
  };
  await quote("Distrustful", 7);
  await click("roster");
  await click("lead:0");
  await quote("Neutral", 6);
  await page.locator(".founder-return").click();
  await quote("Distrustful", 7);
  await start("meeting");
  await screenshot("people");
  await click("person:r/0/0");
  await screenshot("fern");
  await click("socialChat:r/0/0");
  await click("socialPromise:r/0/0");
  const before = await read();
  assert.equal(before.social.promises.length, 1);
  await click("socialRepay:r/0/0");
  const after = await read();
  assert.equal(after.players[0].food, before.players[0].food - 1);
  assert.equal(after.social.promises.length, 0);
  await click("socialTab:journal");
  await page.locator(".soc-search").fill("promise");
  assert.equal(await page.locator("[data-social-record]:visible").count(), 1);
  await screenshot("journal");
  await page.setViewportSize({ width: 390, height: 800 });
  await start("rumor");
  assert.ok(await fits());
  await click("person:r/0/0");
  await click("socialNews:r/0/0");
  await click("socialTab:journal");
  assert.ok(await fits());
  assert.ok(
    (await read()).social.memories["f:0"].some(
      (m) => m.source === "corroborated",
    ),
  );
  await screenshot("rumor");
  await start("conflict");
  await click("person:r/0/0");
  await click("socialConfirm:r/0/0");
  await screenshot("warning");
  assert.ok(await fits());
  assert.equal((await read()).social.events.length, 0);
  await click("socialCancel:r/0/0");
  assert.equal((await read()).social.events.length, 0);
  await click("socialConfirm:r/0/0");
  await click("civilianAttack:r/0/0");
  assert.ok((await read()).social.events.some((e) => e.kind === "harm"));
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "keep"],
      ],
      namedPrefix,
    ),
    ["original", "unchanged"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Merchant quotes across switches, conversation, promise, journal search, corroboration, deliberate hostility, phone layout and save isolation passed.",
  );
} catch (e) {
  console.error(e);
  await screenshot("failed").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
