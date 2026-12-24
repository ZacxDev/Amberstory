import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import { preset, encodeRun, activeKey } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 820 } });
page.setDefaultTimeout(15000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const shot = (n) => page.screenshot({ path: "/tmp/service-" + n + ".png" });
const read = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0];
  }, activeKey);
const run = preset("gear"),
  p = run.world.players[0];
run.paused = true;
const axe = p.bag.findIndex((s) => s?.id === "axe"),
  forge = p.bag.findIndex((s) => s?.id === "mail");
p.bag[axe].tool.hp = 8;
const bench = p.buildings.findIndex((b) => b.kind === "bench");
try {
  await page.addInitScript(
    ([key, value]) => (localStorage[key] ??= value),
    [activeKey, encodeRun(run)],
  );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  await click("inventory");
  await click("bags");
  const item = (i) => page.locator('.cell[data-cell="' + i + '"]').click();
  await item(0);
  assert.equal(await page.locator(".gear-inspect .care-panel").count(), 0);
  await click("closeGear");
  await click("workshop");
  const tray = page.locator("[data-service-drop]");
  const source = page.locator('.pack-pane .cell[data-cell="0"]');
  const uid = (await read()).bag[0].gear.uid;
  await source.dragTo(tray);
  await page.locator("[data-service-item]").waitFor();
  assert.equal((await read()).bag[0], null);
  await shot("loaded");
  await click("repairGear::-2");
  assert.equal((await read()).buildings[bench].workItem.tool.hp, 80);
  await click("takeWork");
  assert.equal((await read()).bag[0].gear.uid, uid);
  await item(forge);
  await page
    .locator(".care-panel")
    .getByText(/Ember’s forge · Tier 2/)
    .waitFor();
  await shot("forge");
  await click("closeGear");
  await item(axe);
  await page
    .locator(".care-panel")
    .getByText(/Carpenter’s Bench · Tier 2/)
    .waitFor();
  assert.equal(
    await page.locator(".gear-inspect [data-op=putWork]").count(),
    0,
  );
  await shot("cap");
  await click("goStation:bench:upgrade");
  await shot("upgrade");
  await page.locator('[data-tier-action="tierStart"]').click();
  assert.ok(
    (await read()).projects.some((j) => j.upgrade === p.buildings[bench].uid),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Equipment comparison, workshop repair, advanced armor station, tool level cap and station upgrade project passed.",
  );
} catch (e) {
  await shot("failure");
  console.log(errors);
  throw e;
} finally {
  await browser.close();
}
