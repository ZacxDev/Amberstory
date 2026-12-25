// PORT=5174 node --import tsx throwing-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { observeTargets } from "./scripts/combat-browser.mjs";
import { world, mob } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { ensureResidents } from "./residents.ts";
import { namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 850 },
  });
  page.setDefaultTimeout(40000);
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await observeTargets(page);
  const w = world(5278, true),
    p = w.players[0];
  p.customized = true;
  p.workers = 1;
  ensureResidents(p);
  withTools(p, ["spear"]);
  p.pebble = 4;
  p.branch = 2;
  p.aimSeed = 1;
  w.mobs = [mob(p.zone, "slime", p.x + 86, p.y)];
  await page.addInitScript(
    ([w, prefix]) => {
      localStorage["maple.world.7"] ??= JSON.stringify(w);
      localStorage[prefix + "test"] ??= "preserved";
      const timer = window.setInterval;
      window.setInterval = (fn, t, ...args) => {
        if (t === 50) {
          window.stepGame = fn;
          return 0;
        }
        return timer(fn, t, ...args);
      };
    },
    [w, namedPrefix],
  );
  const save = (n = 1) =>
    page.evaluate((n) => {
      for (let i = 0; i < n; i++) window.stepGame();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]);
    }, n);
  const hero = async (n) => (await save(n)).players[0];
  const action = (k) => page.locator('[data-op="' + k + '"]:visible').first();
  const loaded = () => page.locator("header .switch-face").waitFor();
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174) + "/");
  await loaded();
  await page.keyboard.press("r");
  assert.equal((await hero()).readyThrow, "spear");
  await page.waitForFunction(() => !!window.enemyCenter?.("m0"));
  const target = await page.evaluate(() => window.enemyCenter("m0"));
  await page.mouse.move(target.x, target.y);
  await page.mouse.down();
  await page.waitForTimeout(300);
  // Past throw recovery (18), before the first slime slam pushes the hero out of reach.
  const landed = await save(20);
  await page.mouse.up();
  assert.equal(landed.throws.length, 1);
  assert.equal(landed.players[0].readyThrow, "pebble");
  assert.equal(landed.players[0].preferredDrop, landed.throws[0].id);
  await page
    .locator("#moves [data-op=toggleWeapon] em")
    .filter({ hasText: "↪4" })
    .waitFor();
  assert.equal(landed.players[0].skills.throwing, 1);
  assert.equal(landed.players[0].equipped.spear, undefined);
  await page.reload();
  await loaded();
  assert.equal((await save()).throws.length, 1);
  await page.keyboard.press("f");
  const recovered = await save();
  assert.equal(recovered.throws.length, 0);
  assert.equal(recovered.players[0].readyThrow, "spear");
  assert.equal(recovered.players[0].weaponMode, "ranged");
  assert.equal(
    recovered.players[0].toolCondition.spear.hp,
    p.toolCondition.spear.hp - 1,
  );
  await page.keyboard.press("i");
  await action("readyWeapon:branchMelee").click();
  assert.equal((await hero()).readyMelee, "branch");
  await page.setViewportSize({ width: 390, height: 820 });
  await action("readyWeapon:pebble").click();
  assert.equal((await hero()).readyThrow, "pebble");
  assert.ok(
    await page
      .locator("dialog[open]")
      .first()
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await action("close").click();
  await page.keyboard.press("]");
  assert.equal((await hero()).controlledCharacterId, 0);
  assert.equal((await hero()).readyThrow, null);
  await page.keyboard.press("[");
  const founder = await hero();
  assert.equal(founder.readyThrow, "pebble");
  assert.equal(founder.readyMelee, "branch");
  assert.equal(founder.weaponMode, "ranged");
  assert.equal(founder.skills.throwing, 1);
  assert.equal(
    await page.evaluate((k) => localStorage[k + "test"], namedPrefix),
    "preserved",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Weapon toggle, spear recovery after reload, phone selector and personal weapon choices passed.",
  );
} finally {
  await browser.close();
}
