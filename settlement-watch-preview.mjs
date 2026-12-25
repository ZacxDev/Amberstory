import { observeTargets, strikeSprite } from "./scripts/combat-browser.mjs";
// PORT=5174 node --import tsx settlement-watch-preview.mjs
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";
import { site } from "./world.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const base = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
const errors = [];
page.setDefaultTimeout(20000);
await observeTargets(page);
page.on("pageerror", (e) => errors.push(e.message));
async function step(n = 1) {
  return await page.evaluate(
    ([n, key]) => {
      for (let i = 0; i < n; i++) window.step();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world;
    },
    [n, activeKey],
  );
}
const shot = (name) => page.screenshot({ path: "/tmp/watch-" + name + ".png" });
try {
  await page.addInitScript(() => {
    const orig = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.step = fn;
        return 0;
      }
      return orig(fn, ms, ...args);
    };
  });
  await page.goto(base + "=fresh");
  await op("build").click();
  const place = op("place:rack");
  assert.equal(await place.innerText(), "Place plan");
  assert.ok(await place.isEnabled());
  await shot("free-plan");
  await place.click();
  await step();
  await page.locator("body.placing").waitFor();
  await page.mouse.click(680, 315);
  const planned = (await step()).players[0];
  assert.equal(planned.wood + planned.stone, 0);
  assert.equal(planned.projects[0].kind, "rack");
  assert.deepEqual(planned.projects[0].paid, {});
  await shot("site");
  await page.goto(base + "=watch");
  const boar = page.locator('[data-boar="boar-0"]:visible');
  await page.locator("#playtest-bar").waitFor();
  assert.equal(await boar.filter({hasText:"Lv"}).count(), 0);
  const old = (await step()).players[0].toolCondition.spear.hp;
  await strikeSprite(page, "boar-0");
  const fight = await step(22);
  await boar.filter({hasText:"Lv"}).waitFor();
  assert.ok(fight.boars[0].hp < 20);
  const reed = fight.players[0].residents.find((r) => r.name === "Reed");
  assert.ok(reed.lastStrike > 0);
  await shot("assist");
  const done = await step(105);
  assert.equal(done.boars[0].hp, 0);
  assert.equal(done.players[0].toolCondition.spear.hp, old - 1);
  assert.equal(done.drops.filter((d) => d.kind === "hide").length, 1);
  await page.goto(base);
  await page.locator("#playtest-bar").waitFor();
  const saved = await step();
  assert.equal(saved.boars[0].hp, 0);
  const run = preset("build"),
    p = run.world.players[0];
  p.buildings.push({ ...site("rack", 0, 0), uid: p.nextSite++ });
  p.hide = 2;
  await page.addInitScript(
    ([key, data]) => localStorage.setItem(key, data),
    [activeKey, encodeRun(run)],
  );
  await page.reload();
  await page.getByRole("button", { name: "Open rack", exact: true }).click();
  await step(10);
  await page.locator('.pack-pane [data-item="hide"]').first().click({modifiers:["Shift"]});
  await step(1);
  await page.locator(".tanning-tray progress").waitFor();
  await shot("tanning");
  assert.equal(await page.locator("#feedback").innerText(), "");
  assert.doesNotMatch(
    await page.locator("body").innerText(),
    /Tanning started/,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Placed with zero supplies, one boar strike plus local defender assist, reload and silent tanning start passed.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-780), errors);
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
