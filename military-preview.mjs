// Step isolated solo scenarios through real production UI and rendering.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const show = async (name) => {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + name,
  );
  await page.locator("#playtest-bar").waitFor();
};
const advance = async (ticks) =>
  page.evaluate((n) => {
    for (let i = 0; i < n; i++) window.advance();
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.playtest.2"]).world.players[0];
  }, ticks);
const shot = (name) =>
  page.screenshot({ path: "/tmp/garrison-" + name + ".png" });
try {
  await page.addInitScript(() => {
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.advance = fn;
        return 0;
      }
      return interval(fn, ms, ...args);
    };
    window.kits = [];
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (image.src?.includes("/art/kit-") && this.canvas.width === 560)
        window.kits.push(image.src.split("/").pop());
      return draw.call(this, image, ...args);
    };
  });
  await show("military");
  const watch = await advance(100);
  await page.waitForFunction(
    () =>
      window.kits.includes("kit-reinforcedBow.webp") &&
      window.kits.includes("kit-ironSpear.webp"),
  );
  assert.equal(watch.residents[1].quiver, 30);
  await shot("rally");
  const battle = await advance(306);
  assert.equal(battle.residents[1].quiver, 29);
  assert.ok(battle.underAttack);
  await shot("volley");
  const won = await advance(650);
  assert.equal(won.defenses, 1);
  assert.equal(won.residents[1].quiver, 30);
  await show("breach");
  const approaching = await advance(55);
  assert.equal(approaching.residents[4].status, "Intercepting");
  const breach = await advance(15);
  assert.ok(
    breach.residents[4].kit.weapon.hp < approaching.residents[4].kit.weapon.hp,
  );
  assert.ok(breach.residents[0].wounded);
  assert.equal(breach.residents[1].status, "Backup spear");
  assert.equal(breach.residents[4].status, "Defending");
  assert.equal(breach.residents[5].status, "Sheltering");
  await page.waitForTimeout(500);
  await shot("breach");
  await show("supply");
  await advance(100);
  await page.locator(".production.working img[src*='kit-arrows']").waitFor();
  await page.waitForFunction(() =>
    window.kits.includes("kit-fletcherKnife.webp"),
  );
  await shot("supply");
  const stocked = await advance(140);
  assert.equal(stocked.residents[1].quiver, 10);
  await show("hunger");
  const hungry = await advance(130);
  assert.ok(hungry.residents[0].hp < 100);
  await page.locator(".hunger-hud.low").waitFor();
  await page.locator('footer [data-op="town"]').click();
  await page.locator('[data-op="findResident:0"]').first().click();
  await page.locator('[data-op="job:farm"]').click();
  if (await page.locator('.priority-choice[open]').count())
    await page.locator('[data-priority-choice="replace"]').click();
  await page.locator('[data-op="close"]').click();
  const fed = await advance(900);
  assert.ok(fed.hunger > 25 && fed.residents.every((r) => r.hunger > 25));
  assert.deepEqual(errors, []);
  console.log(
    "Rally, held spears and bow, arrow use and refill, breach, militia, shelter, recovery, fletching and feeding passed.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-800));
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
