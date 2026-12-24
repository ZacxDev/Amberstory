// PORT=5174 node --import tsx camps-preview.mjs. Isolated profile, no live saves.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 800 },
  hasTouch: true,
});
page.setDefaultTimeout(18000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400 && r.url().includes("/art/")) errors.push(r.url());
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const view = (id) => page.goto(url + "=" + id);
const read = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world;
  }, activeKey);
const shot = (name) => page.screenshot({ path: "/tmp/camps-" + name + ".png" });
const cache = page.locator("[data-cache=cache-slope]:visible");
const entrance = page.locator("[data-cache=cache-road]:visible");
const axe = page.locator("[data-demolish=cache-road]:visible");
const outside = page
  .locator("#places .door:visible")
  .filter({ hasText: "Outside" });
const health = page.locator("#places .enemy-health:visible");
const enter = async () => {
  await entrance.click();
  await outside.waitFor();
  assert.equal((await read()).players[0].zone, "Outskirts/tent");
  assert.equal(await page.locator("footer button:visible").count(), 0);
};
const leave = async () => {
  await outside.click();
  await axe.waitFor();
  assert.equal((await read()).players[0].zone, "Outskirts");
};
const breakTent = async () => {
  await axe.hover();
  await page.mouse.down();
  try {
    await axe.waitFor({ state: "hidden" });
  } finally {
    await page.mouse.up();
  }
  const w = await read();
  assert.equal(w.camps.Outskirts.hits, 3);
  assert.equal(
    w.drops.filter((d) => d.kind === "wood" || d.kind === "leather").length,
    2,
  );
  return w;
};
try {
  await view("supply-cache");
  await cache.waitFor();
  const before = await read(),
    hero = before.players[0];
  await shot("cache");
  await cache.click();
  await cache.waitFor({ state: "hidden" });
  const found = await read();
  assert.deepEqual(
    found.drops.map((d) => d.kind),
    ["gold", "wood", "gem", "recipe", "gear"],
  );
  assert.equal(found.players[0].gold, hero.gold);
  assert.equal(found.players[0].wood, hero.wood);
  await shot("find");
  for (let i = 0; i < 5; i++) await page.keyboard.press("f");
  const collected = await read(),
    p = collected.players[0];
  assert.equal(collected.drops.length, 0);
  assert.equal(p.gold, hero.gold + found.drops[0].amount);
  assert.equal(p.gems[found.drops[2].gem], 1);
  assert.ok(p.recipes.includes(found.drops[3].recipe));
  assert.ok(p.bag.some((s) => s?.gear?.uid === found.drops[4].gear.uid));
  await view("camp-loot");
  await axe.waitFor();
  await shot("outside");
  await enter();
  await shot("room");
  await page.keyboard.press("f");
  const indoors = await read();
  assert.equal(indoors.drops.length, 4);
  await page.goto(url);
  await outside.waitFor();
  assert.deepEqual((await read()).drops, indoors.drops);
  await leave();
  const loot = await breakTent();
  assert.deepEqual(
    loot.drops.slice(0, 4).map((d) => d.id),
    indoors.drops.map((d) => d.id),
  );
  assert.ok(loot.drops.every((d) => d.zone === "Outskirts"));
  await shot("salvage");
  await page.goto(url);
  await page.locator("#playtest-bar").waitFor();
  assert.equal(await axe.count(), 0);
  await view("camp-monsters");
  await enter();
  assert.ok((await read()).mobs.some(m => m.zone === "Outskirts/tent"));
  assert.equal(await health.count(), 0);
  await shot("ambush");
  await leave();
  const spill = await breakTent();
  assert.equal(
    spill.mobs.filter((m) => m.zone === "Outskirts" && m.den === undefined)
      .length,
    1,
  );
  await shot("released");
  await page.setViewportSize({ width: 375, height: 740 });
  await view("camp-empty");
  await entrance.waitFor();
  for (const control of [entrance, axe]) {
    const box = await control.boundingBox();
    assert.ok(
      box && box.x >= 0 && box.x + box.width <= 375,
      "camp action fits the phone",
    );
  }
  await shot("mobile");
  await entrance.tap();
  await outside.waitFor();
  const empty = await read();
  assert.equal(empty.camps.Outskirts.encounter, "empty");
  assert.equal(empty.drops.length, 0);
  await shot("empty");
  await outside.tap();
  await axe.waitFor();
  await axe.tap();
  assert.equal((await read()).camps.Outskirts.hits, 1);
  await shot("chopped");
  assert.deepEqual(errors, []);
  console.log(
    "Supply cache floor pickups, loot/empty/ambush tents, retreat, reload, hold-to-demolish, salvage, release and mobile tap passed.",
  );
} catch (e) {
  await shot("error");
  console.error((await page.locator("body").innerText()).slice(-950), errors);
  throw e;
} finally {
  await browser.close();
}
