import { markTownRoute } from "./scripts/playtest-controls.mjs";
import { observeTargets, strikeSprite } from "./scripts/combat-browser.mjs";
// PORT=5174 node --import tsx rescue-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(45000);
const errors = [];
await observeTargets(page);
page.on("pageerror", (e) => errors.push(e.message));
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const shot = (name) =>
  page.screenshot({ path: "/tmp/rescue-" + name + ".png" });
const advance = async (ticks = 0) =>
  page.evaluate(
    ({ ticks, activeKey }) => {
      for (let i = 0; i < ticks; i++) window.stepGame();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[activeKey]).world.players[0];
    },
    { ticks, activeKey },
  );
try {
  // Sample the live controls at exact ticks without changing campaign data.
  await page.addInitScript(() => {
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.stepGame = fn;
        return 0;
      }
      return interval(fn, ms, ...args);
    };
    window.bows = [];
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (image.src?.endsWith("/art/kit-bow.webp"))
        window.bows.push([this.canvas.width, this.canvas.height]);
      return draw.call(this, image, ...args);
    };
  });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=rescue",
  );
  const help = page
    .locator("#places .quest-target:visible")
    .filter({ hasText: "Moss" });
  await help.waitFor();
  await shot("waiting");
  await help.click();
  const started = await advance(12);
  assert.equal(started.rescue.phase, "fighting");
  assert.equal(started.rescue.enemies.length, 0);
  assert.equal(started.rescue.wave, 1);
  const hud = page.locator("#moss-wave");
  await hud.getByText("Wave 1 of 2").waitFor();
  await shot("warning");
  const arrivals = await advance(70);
  assert.equal(arrivals.rescue.enemies.length, 2);
  await hud.locator(".moss-bearing:visible").first().waitFor();
  await shot("incoming");
  await page.locator("#places").getByText("Moss · Covering fire").waitFor();
  await shot("assist");
  await page.keyboard.down("e");
  let state = arrivals;
  for (let i = 0; i < 35 && state.rescue.wave === 1; i++)
    state = await advance(10);
  assert.equal(state.rescue.wave, 2);
  assert.equal(state.rescue.arrived, 0);
  await hud.getByText(/Regroup/).waitFor();
  await shot("regroup");
  state = await advance(155);
  assert.equal(state.rescue.arrived, 3);
  await hud.getByText("Wave 2 of 2").waitFor();
  await shot("second-wave");
  for (let i = 0; i < 55 && state.rescue.phase === "fighting"; i++)
    state = await advance(10);
  await hud.waitFor({ state: "hidden" });
  await page.keyboard.up("e");
  assert.ok(!state.dead);
  assert.equal(state.rescue.phase, "saved");
  assert.ok(state.toolCondition.spear.hp < started.toolCondition.spear.hp);
  await page.keyboard.press("i");
  await page.locator('[data-op^="equip:bow:"]').first().click();
  await page.locator('[data-tool-slot="ranged"][data-item="bow"]').waitFor();
  await click("close");
  await markTownRoute(page);
  await page.locator(".trail-sign.guided:visible, .expedition:visible").first().evaluate(el=>el.click());
  await advance(200);
  const equipped = await advance(12);
  assert.equal(equipped.equipped.spear, "spear");
  assert.equal(equipped.equipped.ranged, "bow");
  assert.ok(equipped.arrow > 0);
  await page.waitForTimeout(450);
  await strikeSprite(page, "boar-0");
  const shotState = await advance(1);
  assert.equal(shotState.action, "bow");
  assert.equal(shotState.arrow, equipped.arrow - 1);
  await shot("player-bow");
  await advance(15);
  await page.locator('[data-boar="boar-0"]:visible').click();
  await advance(1);
  // Dodge the boar's telegraphed rush before firing the finishing shot.
  await page.keyboard.down("a");
  await advance(14);
  await page.keyboard.up("a");
  await advance(1);
  await page.locator('[data-boar="boar-0"]:visible').click();
  const won = await advance(1);
  assert.ok(won.questHistory.volley !== undefined);
  assert.equal(won.arrow, equipped.arrow - 3);
  await advance(1);
  await page
    .locator("#places")
    .getByText("Moss · Archer", { exact: true })
    .waitFor();
  await shot("camp");
  await page
    .locator("#places")
    .getByText("Moss · Archer", { exact: true })
    .click();
  await advance(35);
  await page.locator('[data-op="inviteMoss"]').waitFor();
  await click("inviteMoss");
  state = await advance(1);
  assert.ok(
    state.residents.some((r) => r.name === "Moss" && r.job === "archer"),
  );
  const draws = await page.evaluate(() => window.bows);
  assert.ok(draws.some(([w, h]) => w === 560 && h === 316));
  assert.ok(draws.some(([w, h]) => w === 96 && h === 96));
  assert.deepEqual(errors, []);
  console.log(
    "Moss rescue, archer support, village camp, invitation, paired ranged and melee slots and a player bow shot passed.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-1400), errors);
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
