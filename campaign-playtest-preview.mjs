// Run after npm run build against the local game. All storage is disposable.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
import { holdPart } from "./component-preview-helper.mjs";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1260, height: 840 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.setDefaultTimeout(45000);
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] ??= "prior campaign";
    localStorage[prefix + "keep"] ??= "prior checkpoint";
    const interval = window.setInterval;
    window.setInterval = (fn, n, ...args) => {
      if (n === 50) {
        window.step = fn;
        return 0;
      }
      return interval(fn, n, ...args);
    };
  }, namedPrefix);
  const state = (n = 0) =>
    page.evaluate(
      ([n, k]) => {
        for (let i = 0; i < n; i++) window.step();
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[k]);
      },
      [n, activeKey],
    );
  const ready = () => page.locator("#playtest-bar").waitFor();
  const origin = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/";
  const menu = page.locator("#playtest-menu");
  const click = (op) =>
    page
      .locator('[data-op="' + op + '"]:visible')
      .first()
      .click();
  const shot = (k) => page.screenshot({ path: "/tmp/campaign-" + k + ".png" });
  await page.goto(origin + "?playtest=worn-binding");
  await ready();
  const initial = await state(1);
  assert.equal(initial.origin.id, "worn-binding");
  const hero = initial.world.players[0];
  assert.ok(hero.xp && hero.residents.length && hero.buildings.length);
  assert.equal(hero.toolCondition.axe.hp, 0);
  assert.equal(hero.plantCord, 1);
  await click("toolWarning");
  await page.locator('[data-tool-slot="axe"][data-wear="broken"]').click();
  await shot("before");
  const fixed = await holdPart(page, "holdService:plantCord", () => state(40));
  assert.equal(fixed.world.players[0].toolCondition.axe.hp, 60);
  assert.equal(fixed.completed, true);
  assert.deepEqual(fixed.world.players[0].questHistory, hero.questHistory);
  await click("backRepair");
  await click("close");
  const tracker = page.locator("#quest-tracker-body");
  await tracker
    .getByText(/Tools of the trade/)
    .first()
    .waitFor();
  await shot("next");
  await page.reload();
  await ready();
  await state(1);
  await tracker
    .getByText(/Tools of the trade/)
    .first()
    .waitFor();
  await page.keyboard.press("k");
  await page.locator(".skill-help").waitFor();
  const skills = await page.locator("dialog[data-panel=inventory]").innerText();
  assert.match(skills, /hunting/i);
  assert.match(skills, /processing/i);
  await page
    .getByText(/Wildlife damage/)
    .first()
    .scrollIntoViewIfNeeded();
  await shot("skills");
  await page.keyboard.press("Escape");
  await page.keyboard.press("F8");
  await menu.waitFor();
  const map = menu.locator(".campaign-quest-map");
  const search = map.locator("input[type=search]");
  const list = menu.locator("[data-campaign-view=list]");
  await search.waitFor();
  await shot("index");
  await search.fill("First volley");
  await map.locator("[data-result=volley]").click();
  const nearest = map.locator('[data-prerequisite="after-equip_bow"]');
  await nearest.waitFor();
  assert.equal((await state()).origin.id, "worn-binding");
  await list.click();
  const actions = menu.locator("[data-checkpoint]");
  await menu
    .locator('[data-checkpoint="worn-binding"]')
    .waitFor({ state: "attached" });
  assert.equal(await actions.count(), 94);
  assert.equal(await menu.locator("[data-campaign-quest]").count(), 79);
  const before = menu.locator('[data-checkpoint="before-hunt"]');
  await before.evaluate((el) => (el.closest("details").open = true));
  await page.setViewportSize({ width: 390, height: 790 });
  await before.scrollIntoViewIfNeeded();
  assert.ok(await menu.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await shot("phone");
  const launch = async (el) => {
    await Promise.all([page.waitForEvent("load"), el.click()]);
    await ready();
    return state();
  };
  const first = await launch(before);
  assert.equal(first.origin.id, "before-hunt");
  assert.equal(first.world.players[0].questHistory.hunt, undefined);
  await page.keyboard.press("F8");
  await search.fill("hunt");
  await map.locator("[data-result=hunt]").click();
  const after = map.locator('[data-checkpoint="after-hunt"]');
  await after.waitFor();
  assert.ok(await menu.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  const completed = await launch(after);
  assert.equal(completed.origin.id, "after-hunt");
  assert.ok(completed.world.players[0].questHistory.hunt > 0);
  assert.ok(completed.world.players[0].skills.hunting > 0);
  await page.keyboard.press("F8");
  await search.fill("First volley");
  await map.locator("[data-result=volley]").click();
  const earlier = await launch(nearest);
  assert.equal(earlier.origin.id, "after-equip_bow");
  assert.ok(earlier.world.players[0].questHistory.equip_bow > 0);
  assert.equal(earlier.world.players[0].questHistory.volley, undefined);
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "keep"],
      ],
      namedPrefix,
    ),
    ["prior campaign", "prior checkpoint"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Campaign repair, continuation after reload, skill UI, 94 entries, before/after rewards and save isolation passed",
  );
} finally {
  await browser.close();
}
