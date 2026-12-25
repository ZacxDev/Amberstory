import { observeTargets, strikeSprite } from "./scripts/combat-browser.mjs";
// PORT=5174 node --import tsx weapons-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world, site, mob } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { smithOutput } from "./smith.ts";
import { firstFree } from "./inventory.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(15000);
await observeTargets(page);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
try {
  const w = world(5278, true),
    p = w.players[0];
  p.customized = true;
  p.xp = 1200;
  withTools(p);
  p.toolCondition.spear.hp = 52;
  const b = { ...site("haft", 250, 80), level: 3 };
  p.bag[firstFree(p)] = smithOutput(p, b, "stoneClub");
  p.bag[firstFree(p)] = smithOutput(p, b, "bronzeFlail");
  w.mobs = [mob(p.zone, "slime", p.x + 42, p.y)];
  await page.addInitScript((w) => {
    localStorage["maple.world.7"] ??= JSON.stringify(w);
    const timer = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.stepGame = fn;
        return 0;
      }
      return timer(fn, ms, ...args);
    };
  }, w);
  const advance = async (n = 1) =>
    page.evaluate((n) => {
      for (let i = 0; i < n; i++) window.stepGame();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]).players[0];
    }, n);
  const click = async (op) => {
    await page
      .locator('[data-op="' + op + '"]:visible')
      .first()
      .click();
    await advance();
  };
  const enter = async () => {
    await page.locator('header [data-op="inventory"]').waitFor();
    await page.keyboard.press("i");
    await page.locator(".melee-selector").waitFor();
  };
  const equip = async (id) => {
    await page
      .locator('.pack-pane [data-item="' + id + '"]')
      .first()
      .click();
    await click("wearGear");
    await page
      .locator('[data-tool-slot="spear"][data-item="' + id + '"]')
      .waitFor();
  };
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174) + "/");
  await enter();
  await equip("club");
  assert.ok(
    (await advance()).bag.some((s) => s?.id === "spear" && s.tool.hp === 52),
  );
  await click("selectMelee:axe");
  assert.equal((await advance()).meleeSlot, "axe");
  await equip("flail");
  await page.getByRole("button", { name: "Fight with Flail" }).waitFor();
  await page.screenshot({ path: "/tmp/weapon-belt.png" });
  await click("close");
  await strikeSprite(page);
  const hero = await advance();
  assert.equal(hero.action, "flail");
  assert.equal(hero.weaponXP.flail, 1);
  await page.keyboard.press("k");
  await page
    .locator("[data-family=flail]")
    .getByText(/1\/4 XP/)
    .waitFor();
  await page.setViewportSize({ width: 390, height: 760 });
  await click("selectMelee:hammer");
  await page.screenshot({ path: "/tmp/weapon-skills.png" });
  await page.reload();
  await enter();
  assert.equal((await advance()).meleeSlot, "hammer");
  assert.equal((await advance()).weaponXP.flail, 1);
  const overflow = await page
    .locator(".context-scroll, dialog[open]")
    .evaluateAll((nodes) =>
      nodes
        .filter((n) => n.scrollWidth > n.clientWidth + 2)
        .map((n) => n.className),
    );
  assert.deepEqual(overflow, []);
  assert.deepEqual(errors, []);
  console.log(
    "Club and flail swaps, melee selector, proficiency, desktop, phone and reload passed.",
  );
} catch (e) {
  console.error(errors, (await page.locator("body").innerText()).slice(-850));
  await page.screenshot({ path: "/tmp/weapon-preview-failure.png" });
  throw e;
} finally {
  await browser.close();
}
