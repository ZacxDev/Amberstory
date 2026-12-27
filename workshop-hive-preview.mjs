// Local isolated browser. Exercise the player-facing interaction, including a real walk away.
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, decodeRun, namedPrefix } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 992, height: 1150 } });
page.setDefaultTimeout(17000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const click = (id) =>
  page
    .locator('[data-op="' + id + '"]:visible')
    .first()
    .click();
const shot = (name) => page.screenshot({ path: "/tmp/hive-" + name + ".png" });
const read = async (n = 1) =>
  decodeRun(
    await page.evaluate(
      ([n, k]) => {
        while (n-- > 0) window.step();
        window.dispatchEvent(new Event("pagehide"));
        return localStorage[k];
      },
      [n, activeKey],
    ),
  ).world.players[0];
const open = async (id) => {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + id,
  );
  await page.locator("#playtest-bar").waitFor();
  await read();
};
try {
  await page.addInitScript((key) => {
    localStorage["maple.world.7"] ??= "keep";
    localStorage[key] ??= "saved";
    const old = setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.step = fn;
        return 0;
      }
      return old(fn, ms, ...args);
    };
  }, namedPrefix + "old");
  await open("batch-handoff");
  await click("town");
  await click("townPage:buildings");
  const station = (await read()).buildings.findIndex((b) => b.kind === "bench");
  await click("reviewTier::" + station);
  await page.locator('[data-tier-action="tierStart"]').waitFor();
  assert.equal((await read()).projects.length, 0);
  await page.locator("[data-station-upgrade]").click();
  await page.locator(".bench-head").waitFor();
  assert.equal(await page.locator(".work-piece,.resident-orders").count(), 0);
  assert.deepEqual(
    await page.locator("[data-service-worn]").evaluateAll((items) =>
      items
        .map((item) => item.dataset.serviceWorn)
        .filter((k) => ["axe", "hammer", "pickaxe", "spear"].includes(k))
        .sort(),
    ),
    ["axe", "hammer", "pickaxe", "spear"],
  );
  assert.equal(await page.locator('[data-op="craftPart:binding"]').count(), 1);
  const guide = page.locator('[data-op="guideRecipe:binding"]');
  assert.equal(await guide.innerText(), "");
  assert.equal(await guide.locator("svg").count(), 1);
  const tier = page.locator("[data-station-upgrade]");
  await tier.click();
  assert.equal((await read(10)).projects.length, 0);
  await tier.click();
  await click("orderOptions:binding");
  await page.locator('[data-quantity="5"]').click();
  const count = page.locator(".order-picker input");
  await count.fill("4");
  await read(5);
  assert.equal(await count.inputValue(), "4");
  await count.fill("5");
  await shot("recipes");
  await page.locator('[data-order="submit"]').click();
  const before = await read(24);
  assert.equal(before.buildings[station].industry.queue[0].count, 5);
  assert.equal(before.buildings[station].industry.queue[0].elapsed, 24);
  await shot("working");
  assert.equal(await page.locator('[data-op^="industryDelegate:binding"]').count(),0);
  await click("close");
  await read(15);
  const handoff = (await read(0)).buildings[station].industry.queue[0];
  assert.ok(!handoff.delegate && handoff.elapsed >= 24);
  await page.keyboard.down("a");
  await read(40);
  await page.keyboard.up("a");
  const away = await read(5);
  assert.equal(away.craft, null);
  assert.equal(
    away.buildings.find((b) => b.kind === "bench").industry.queue[0].count,
    5,
  );
  const end = await read(1300);
  assert.equal(end.buildings[station].finished.filter(s=>s?.id==="binding").length,5);
  assert.equal(end.fiber, before.fiber);
  assert.equal(end.projects.length, 0);
  await open("hive");
  const target = page
    .locator("#places")
    .getByText("Beehive · Guarded", { exact: true });
  await target.waitFor();
  await shot("wild");
  await target.click();
  const inspect = await read(7);
  assert.equal(inspect.field.pouch.honey, undefined);
  await page.locator('dialog[data-panel="hive"]').waitFor();
  await shot("inspect");
  await click("comb:0");
  const result = await read(2);
  assert.equal(result.field.pouch.honey, 2);
  assert.equal(result.skills.beekeeping, 20);
  await page.locator('[data-op="hiveRetreat"]').waitFor();
  await shot("bee");
  await click("hiveRetreat");
  const safe = await read(65);
  assert.equal(safe.hp, result.hp);
  assert.ok(safe.y > -128);
  await shot("retreat");
  await page.locator('footer [data-op="map"]').click();
  await page.locator('dialog[open] [data-op^="natural:"]').first().click();
  await click("fieldPage:1");
  await page.locator('dialog img[src$="/honeycomb.webp"]').first().waitFor();
  await shot("satchel");
  await click("fieldPage:0");
  await click("fieldWalk:patch:0");
  const again = await read(42);
  await page.locator('dialog[data-panel="hive"]').waitFor();
  assert.equal(again.field.pouch.honey, 2);
  assert.equal(again.hp, safe.hp);
  await open("hive");
  await target.click();
  await read(7);
  await click("comb:0");
  const stung = await read(75);
  assert.equal(stung.hp, 93);
  const poison = page.locator(".condition-cue.poison");
  await poison.waitFor();
  assert.match(await poison.innerText(), /Poisoned/);
  await shot("poison");
  await read(340);
  await poison.waitFor({ state: "hidden" });
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage["maple.world.7"], localStorage[k]],
      namedPrefix + "old",
    ),
    ["keep", "saved"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Tier inspection, five-batch transfer, hive inspection, surplus, retreat and honeycomb satchel passed.",
  );
} catch (e) {
  console.error(errors, (await page.locator("body").innerText()).slice(-800));
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
