import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun } from "./playtest.ts";
import { world } from "./world.ts";
import { rollGear } from "./gear.ts";
import { formatEvent } from "./event-log.ts";
import { latestEquipment } from "./equipment-reader.ts";

const w = world(5174),
  p = w.players[0];
p.customized = true;
p.equipped.body = "mail";
p.wornGear.body = rollGear(p, 1, "rare", "Outskirts", {
  id: "mail",
  set: "Iron Sentinel",
});
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ serviceWorkers: "block" });
  const errors = [],
    reports = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Intercept before enabling the manual-browser path. No test data hits disk.
  await page.route("**/game-events", async (route) => {
    const events = route.request().postDataJSON();
    if (events[0]?.event === "equipment-v1")
      reports.push(latestEquipment(events.map(formatEvent).join("")));
    await route.fulfill({ status: 204 });
  });
  await page.addInitScript((w) => {
    localStorage["maple.world.7"] = JSON.stringify(w);
    localStorage["maple.playtest.1.named.keep"] = "untouched";
    if (location.hash === "#background") {
      localStorage.removeItem("maple.diagnostics");
      Object.defineProperty(document, "hidden", { get: () => true });
    } else localStorage["maple.diagnostics"] = "off";
    Object.defineProperty(navigator, "webdriver", { get: () => false });
  }, w);
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174) + "/");
  await page.locator('[data-op="inventory"]').first().waitFor();
  await page.waitForTimeout(2500);
  assert.equal(reports.length, 0);
  await page.evaluate(() => localStorage.removeItem("maple.diagnostics"));
  for (let i = 0; !reports.length && i < 50; i++)
    await page.waitForTimeout(200);
  const chest = reports[0]?.equipment.find((e) => e.slot === "body");
  assert.equal(chest?.set, "Iron Sentinel");
  assert.equal(chest.sprite, "sentinel-body");
  assert.equal(
    await page.evaluate(() => localStorage["maple.playtest.1.named.keep"]),
    "untouched",
  );
  reports.length = 0;
  await page.goto(
    "http://127.0.0.1:" +
      (process.env.PORT || 5174) +
      "/?check=load#background",
  );
  await page.locator('[data-op="inventory"]').first().waitFor();
  for (let i = 0; !reports.length && i < 50; i++)
    await page.waitForTimeout(200);
  assert.equal(reports[0]?.tick, w.t);
  assert.equal(
    reports[0]?.equipment.find((e) => e.slot === "body")?.sprite,
    "sentinel-body",
  );
  assert.equal(reports[0].mode, "campaign");
  const run = preset("town");
  const player = run.world.players[0];
  for (const [slot, id] of [
    ["boots", "deck"],
    ["gloves", "mitts"],
  ]) {
    player.equipped[slot] = id;
    player.wornGear[slot] = rollGear(player, 1, "rare", "Outskirts", {
      id,
      set: "Merchant's Fortune",
    });
  }
  await page.evaluate(
    (raw) => (localStorage["maple.playtest.2"] = raw),
    encodeRun(run),
  );
  reports.length = 0;
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest#background",
  );
  await page.locator('[data-op="inventory"]').first().waitFor();
  for (let i = 0; !reports.length && i < 50; i++)
    await page.waitForTimeout(200);
  assert.equal(reports[0]?.mode, "playtest");
  for (const slot of ["boots", "gloves"]) {
    const item = reports[0].equipment.find((e) => e.slot === slot);
    assert.equal(item.set, "Merchant's Fortune");
    assert.equal(item.sprite, "merchant-" + slot);
  }
  assert.equal(
    await page.evaluate(() => localStorage["maple.playtest.1.named.keep"]),
    "untouched",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Local report, diagnostics pause, set artwork and checkpoint passed.",
  );
} finally {
  await browser.close();
}
