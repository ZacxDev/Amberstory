// PORT=5174 node --import tsx patrol-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, encodeRun, preset } from "./playtest.ts";
import { site } from "./world.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(20000);
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const step = (ticks = 1) =>
  page.evaluate(
    ([ticks, key]) => {
      for (let i = 0; i < ticks; i++) window.advance();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    },
    [ticks, activeKey],
  );
const shot = (name) =>
  page.screenshot({ path: "/tmp/patrol-" + name + ".png" });
try {
  await page.addInitScript(() => {
    const original = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.advance = fn;
        return 0;
      }
      return original(fn, ms, ...args);
    };
  });
  await page.goto(url + "=reed");
  await page.locator(".expedition").filter({ hasText: "Talk to Reed" }).click();
  await step(10);
  await shot("offer");
  await click("recruit:reed");
  const p = await step();
  assert.equal(p.gold, 5);
  assert.equal(p.food, 0);
  const reed = p.residents.find((r) => r.name === "Reed");
  assert.equal(reed.kit.weapon.id, "woodenSpear");
  assert.equal(reed.kitLocks.weapon, true);
  assert.equal(await page.locator("[data-entry=invite-reed]").count(), 0);
  await click("town");
  await click("findResident:" + reed.id);
  await click("job:guard:" + reed.id);
  await click("close");
  assert.equal(reed.escort.zone, "Outskirts");
  const patrolled = await step(510);
  assert.ok("patrol" in patrolled.questHistory);
  await page.locator('[data-entry="find-pip"]').waitFor();
  await shot("post");
  await page.locator("#places .door").filter({ hasText: "King’s Crossing" }).click();
  assert.equal((await step(105)).zone, "Crossroads");
  await page.locator("#places .door").filter({ hasText: "Pip" }).click();
  await step(120);
  const requirements = await page
    .locator(".invitation-checks .invite-cost")
    .evaluateAll((items) =>
      items.map((item) => item.getAttribute("aria-label")),
    );
  assert.equal(requirements.length, 3);
  assert.match(requirements.join(" "), /Farm built/);
  assert.doesNotMatch(requirements.join(" "), /fletcher|workbench|storehouse/i);
  await shot("pip");
  await click("close");
  await step();
  assert.equal(await page.locator("[data-entry=find-pip]").count(), 0);
  await page.locator("[data-entry=invite-farm]").waitFor();
  const run = preset("reed"),
    hero = run.world.players[0];
  hero.zone = "Crossroads";
  hero.x = 130;
  hero.y = 68;
  hero.food = 6;
  hero.questHistory.patrol = 90;
  hero.buildings.push({
    ...site("farm", -200, 180),
    uid: hero.nextSite++,
    placed: [],
  });
  await page.evaluate(
    ([key, raw]) =>
      window.addEventListener(
        "pagehide",
        () => localStorage.setItem(key, raw),
        { once: true },
      ),
    [activeKey, encodeRun(run)],
  );
  await page.goto(url);
  await page.locator("#places .door").filter({ hasText: "Pip" }).click();
  await step(10);
  await click("recruit:farm");
  const joined = await step();
  assert.equal(joined.food, 0);
  assert.ok(joined.recruits.includes("farm"));
  assert.deepEqual(errors, []);
  console.log(
    "Reed’s field invitation, locked spear, patrol, Crossroads introduction and Pip’s farm-only workplace check passed.",
  );
} catch (error) {
  await shot("error");
  console.error((await page.locator("body").innerText()).slice(-880), errors);
  throw error;
} finally {
  await browser.close();
}
