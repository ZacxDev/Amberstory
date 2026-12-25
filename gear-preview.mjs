// PORT=5174 node --import tsx gear-preview.mjs. Only the temporary browser
// profile is seeded, leaving real campaign saves and playtest checkpoints alone.
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
import { world, site } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { rollGear, rarities } from "./gear.ts";
import { gearStack } from "./treasure.ts";
const w = world(5174);
const p = w.players[0];
p.tutorial.legacy = true;
p.customized = true;
p.xp = 5000;
p.knownSets = {};
Object.assign(p.questHistory, {
  patrol: 1,
  practice: 2,
  repair: 3,
  salvage: 4,
  blade: 5,
});
p.specialists.push("forge");
p.recruits.push("forge");
Object.assign(p.storage, { wood: 12, binding: 12, fitting: 12, spearhead: 12 });
p.buildings.push(
  { ...site("bench", -100, 80), uid: 2 },
  { ...site("jeweler", 250, -160), uid: 3 },
);
p.x = -70;
p.y = 75;
p.gems.ruby = 2;
p.recipes = ["mail"];
p.buildings.push({ ...site("forge", 135, 65), uid: 1 });
p.storage.fiber = 10;
p.storage.leather = 10;
p.storage.ore = 10;
withTools(p);
for (const [i, rarity] of rarities.entries()) {
  const gear = rollGear(p, 5, rarity, "Outskirts", {
    id: i === 3 ? "mail" : i === 2 ? "spear" : "beret",
    set: i === 3 ? "Iron Sentinel" : undefined,
  });
  gear.requiredSkills = i === 5 ? { combat: 20 } : {};
  if (i === 3) gear.durability -= 1;
  if (i === 2)
    gear.mods = [
      { stat: "knockback", value: 1 },
      { stat: "beastDamage", value: 1 },
    ];
  p.bag.push(gearStack(gear));
}
for (const id of ["trail", "gauntlets", "hikers"]) {
  const g = rollGear(p, 5, "rare", "Outskirts", { id, set: "Iron Sentinel" });
  g.requiredSkills = {};
  p.bag.push(gearStack(g));
}
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(25000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const item = (i) => page.locator('.cell[data-cell="' + i + '"]');
const control = (op) => page.locator('[data-op="' + op + '"]').first();
const click = (op) => control(op).click();
// Advance the game's own simulation while Space is held, including work
// rates, payments and tray delivery even on slow software-rendered frames.
const advanceWork = (ticks) =>
  page.evaluate((n) => {
    for (let step = 0; step < n; step++) window.workTick();
  }, ticks);
const work = (i) => page.locator('.pack-pane .cell[data-cell="' + i + '"]');
const url = "http://127.0.0.1:" + (process.env.PORT || 5174);
const station = async (kind) => {
  await page.evaluate((kind) => (sessionStorage.fixtureStation = kind), kind);
  await page.reload();
  await page.locator('header [data-op="inventory"]').click();
  await click("workshop");
  await page.locator('[data-station="' + kind + '"]').waitFor();
};
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
try {
  await page.addInitScript((w) => {
    const timer = window.setInterval;
    window.setInterval = (callback, ms, ...args) => {
      if (ms === 50) window.workTick = callback;
      return timer(callback, ms, ...args);
    };
    if (!localStorage["maple.world.7"])
      localStorage["maple.world.7"] = JSON.stringify(w);
    const kind = sessionStorage.fixtureStation;
    if (!kind) return;
    delete sessionStorage.fixtureStation;
    // Seed only the player's location, then use the same nearby-station
    // checks, inventory, unlocks and costs as an ordinary campaign.
    const world = JSON.parse(localStorage["maple.world.7"]);
    const p = world.players[0];
    const b = p.buildings.find((b) => b.kind === kind);
    Object.assign(p, {
      x: b.x,
      y: b.y,
      zone: p.name,
      roomId: 0,
      activeWorkshop: b.uid,
    });
    if (kind === "forge")
      Object.assign(p, {
        zone: p.name + "/forge",
        roomId: b.uid,
        x: 0,
        y: 110,
      });
    localStorage["maple.world.7"] = JSON.stringify(world);
  }, w);
  await page.goto(url);
  await page.locator('header [data-op="inventory"]').click();
  await click("bags");
  await item(3).waitFor();
  const borders = await page
    .locator(".cell[data-gear]")
    .evaluateAll((els) => els.map((el) => getComputedStyle(el).borderColor));
  assert.equal(new Set(borders).size, 6);
  await item(3).hover();
  await page.locator(".gear-tooltip .gear-deltas").waitFor();
  await page.screenshot({ path: "/tmp/gear-tooltip.png" });
  await item(3).click();
  await page.locator(".gear-inspect .gear-set").waitFor();
  assert.equal(await page.locator(".gear-inspect .gear-sheet").count(), 2);
  await page.screenshot({ path: "/tmp/gear-compare.png" });
  assert.equal(await page.locator(".gear-inspect .gear-set small").count(), 0);
  assert.equal(await page.locator(".gear-inspect .gear-work").count(), 0);
  assert.ok(await page.locator(".gear-inspect .gear-socket").count());
  assert.doesNotMatch(
    await page.locator(".gear-inspect").innerText(),
    /No bonus modifiers|Empty socket|scrap/i,
  );
  await click("closeGear");
  await click("workshop");
  await click("saw");
  await page.keyboard.down("Space");
  await advanceWork(100);
  await page
    .locator('[data-side="other"][data-item="plank"]')
    .first()
    .click({ modifiers: ["Shift"], timeout: 60000 });
  assert.equal((await state()).plank, 2);
  await page.keyboard.up("Space");
  await work(3).click();
  await click("putWork");
  const tray = page.locator("[data-service-item]");
  await tray.waitFor();
  assert.equal(await tray.getAttribute("data-gear"), p.bag[3].gear.uid);
  assert.equal((await state()).bag[3], null);
  await click("repairGear::-2");
  console.log("Work-slot repair passed");
  await click("takeWork");
  await work(2).click({ modifiers: ["Shift"] });
  await click("selectMod:0");
  await page.screenshot({ path: "/tmp/gear-improve.png" });
  await click("improveGear:0:-2:0");
  console.log("Improvement passed");
  await click("takeWork");
  assert.equal((await state()).bag[2].gear.mods[0].stat, "crit");
  await station("forge");
  await work(3).dragTo(page.locator("[data-service-drop]"));
  await click("upgradeGear::-2");
  console.log("Forge upgrade passed");
  await click("takeWork");
  await station("jeweler");
  await work(3).click({ modifiers: ["Shift"] });
  await tray.waitFor();
  await page.screenshot({ path: "/tmp/gear-inlay.png" });
  assert.equal(await control("socketGear:2:-2").count(), 0);
  await click("socketGear:0:-2");
  console.log("Jeweler passed");
  await click("takeWork");
  await page.locator('.bag-tabs [data-op="bags"]').click();
  await click("bags");
  await item(3).click();
  assert.deepEqual(
    await page
      .locator(".gear-inspect [data-op]")
      .evaluateAll((nodes) => nodes.map((n) => n.dataset.op)),
    ["closeGear", "wearGear"],
  );
  assert.equal(await control("salvageGear::3").count(), 0);
  const g = (await state()).bag[3].gear;
  assert.ok(!g.locked);
  assert.equal(g.durability, g.maxDurability);
  assert.equal(g.upgrade, 1);
  assert.equal(g.sockets[0], "ruby");
  assert.deepEqual(g.mods, p.bag[3].gear.mods);
  await click("closeGear");
  await click("chest");
  await item(3).click();
  await page.locator('[data-chest="0"]').click();
  await click("takeGear::0");
  await click("bags");
  await click("sortGear");
  assert.equal(
    await page.locator(".cell[data-gear]").first().getAttribute("data-rarity"),
    "mythic",
  );
  await click("filterGear:gear");
  await item(3).click();
  await click("wearGear");
  await page.locator('.worn [data-rarity="epic"]').waitFor();
  assert.equal((await state()).wornGear.body.uid, g.uid);
  await click("filterGear:all");
  await item(2).dragTo(page.locator('[data-tool-slot="spear"]'));
  assert.equal((await state()).wornGear.spear.uid, p.bag[2].gear.uid);
  for (const i of [6, 7, 8]) {
    await item(i).click();
    assert.equal(
      await page.locator(".gear-inspect .gear-set small").count(),
      i === 6 ? 0 : 1,
    );
    await click("wearGear");
  }
  assert.equal((await state()).knownSets["Iron Sentinel"], 4);
  await page.locator('.worn [data-gear="' + g.uid + '"]').click();
  await click("removeGear");
  await page.reload();
  await page.locator('header [data-op="inventory"]').click();
  await click("bags");
  const chestpiece = (await state()).bag.findIndex(
    (s) => s?.gear?.uid === g.uid,
  );
  assert.ok(chestpiece >= 0);
  await item(chestpiece).click();
  assert.equal(await page.locator(".gear-inspect .gear-set small").count(), 2);
  assert.equal(
    await page.locator(".gear-inspect .gear-set .active").count(),
    1,
  );
  await click("closeGear");
  await item(5).click();
  assert.equal(await control("wearGear").isDisabled(), true);
  await page.setViewportSize({ width: 390, height: 760 });
  await page.screenshot({ path: "/tmp/gear-mobile.png" });
  assert.ok(
    await page
      .locator(".gear-inspect")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  await click("closeGear");
  await station("bench");
  assert.equal(await control("craftPart:ironPoint").count(), 0);
  await work(chestpiece).click({ modifiers: ["Shift"] });
  assert.ok(await control("salvageGear::-2").isEnabled());
  await click("takeWork");
  await work(5).click({ modifiers: ["Shift"] });
  await click("salvageGear::-2");
  await click("keepGear");
  assert.equal(await tray.getAttribute("data-gear"), p.bag[5].gear.uid);
  await click("salvageGear::-2");
  await click("confirmGear::-2");
  assert.ok(
    (await state()).bag.some((s) => s?.id === "binding" && s.amount === 6),
  );
  await station("forge");
  await control("craftGear:mail").waitFor();
  assert.equal(await control("craftGear:gauntlets").count(), 0);
  await page.setViewportSize({ width: 1360, height: 800 });
  await click("craftGear:mail");
  await page.keyboard.down("Space");
  await page.locator(".work-meter").waitFor();
  await page.screenshot({ path: "/tmp/forge-craft.png" });
  await advanceWork(270);
  await page
    .locator(".station-output [data-item=mail]")
    .waitFor({ timeout: 60000 });
  await page.keyboard.up("Space");
  await page
    .locator("[data-side=other][data-item=mail]")
    .click({ modifiers: ["Shift"] });
  // Blue ore parts are worked at the forge, and land in its tray.
  await click("craftPart:ironPoint");
  await page.keyboard.down("Space");
  await page.locator(".work-meter").waitFor();
  await advanceWork(270);
  await page
    .locator(".station-output [data-item=ironPoint]")
    .waitFor({ timeout: 60000 });
  await page.keyboard.up("Space");
  await page.screenshot({ path: "/tmp/forge-iron-point.png" });
  await click("close");
  await page.waitForFunction(
    () => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]).players[0].bag.some(
        (s) => s?.gear?.source === "Town forge",
      );
    },
    null,
    { timeout: 25000 },
  );
  await page.goto(url + "/?playtest=repair-lesson");
  await page.locator('header [data-op="inventory"]').click();
  await click("workshop");
  await click("practice");
  await page.screenshot({ path: "/tmp/gear-lesson.png" });
  await click("craftPart:binding");
  await page.keyboard.down("Space");
  await page.locator('.work-meter[data-motion="spin"]').waitFor();
  await advanceWork(100);
  await page
    .locator(".station-output [data-item=binding]")
    .waitFor({ timeout: 60000 });
  await page.keyboard.up("Space");
  await page
    .locator("[data-side=other][data-item=binding]")
    .click({ modifiers: ["Shift"] });
  await click("close");
  await page.waitForFunction(
    () => {
      window.dispatchEvent(new Event("pagehide"));
      const p = JSON.parse(localStorage["maple.playtest.2"]).world.players[0];
      return p.binding === 1 && !p.craft;
    },
    null,
    { timeout: 25000 },
  );
  await page.locator('header [data-op="inventory"]').click();
  await click("workshop");
  const practice = page
    .locator(".pack-pane .cell")
    .filter({ hasText: "Reed’s practice spear" });
  await practice.click({ modifiers: ["Shift"] });
  await click("repairGear::-2");
  await click("salvageGear::-2");
  await click("confirmGear::-2");
  await tray.waitFor({ state: "hidden" });
  await practice.waitFor({ state: "hidden" });
  assert.equal(await page.locator(".bench-lesson").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Equipment comparison, six rarity borders, repair, upgrades, targeted improvements, sockets, set discovery, practice lesson, chest, sort, filter, equip, drag, reload, mobile, salvage and forging passed.",
  );
} catch (e) {
  await page.screenshot({ path: "/tmp/gear-error.png" });
  throw e;
} finally {
  await browser.close();
}
