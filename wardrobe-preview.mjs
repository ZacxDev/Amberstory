// PORT=5174 node --import tsx wardrobe-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world } from "./world.ts";
import { craftedGear, rollGear } from "./gear.ts";
import { gearStack } from "./treasure.ts";
import { namedPrefix } from "./playtest.ts";

const w = world(5174);
const p = w.players[0];
Object.assign(p, { customized: true, xp: 5000 });
const piece = rollGear(p, 1, "rare", "Outskirts", {
  id: "mail",
  set: "Iron Sentinel",
});
piece.requiredSkills = {};
p.bag.push(gearStack(piece), gearStack(craftedGear(p, "sabatons", "bronze")));
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 390, height: 818 }
        : { width: 1360, height: 850 },
      hasTouch: mobile,
      reducedMotion: mobile ? "reduce" : "no-preference",
    });
    page.on("pageerror", (err) => errors.push(err.message));
    page.setDefaultTimeout(20000);
    await page.addInitScript(
      ({ w, named, mobile }) => {
        window.__PIXI_APP_INIT__ = (app) => (window.stage = app.stage);
        localStorage["maple.world.7"] = JSON.stringify(w);
        localStorage[named + "keep"] = "kept";
        localStorage["amberstory.theme.v1"] = JSON.stringify({
          theme: mobile ? "dark" : "light",
        });
      },
      { w, named: namedPrefix, mobile },
    );
    const shot = (name) =>
      page.screenshot({
        path: "/tmp/wardrobe-" + (mobile ? "mobile-" : "") + name + ".jpg",
        quality: 88,
      });
    const click = (id) =>
      page
        .locator('[data-op="' + id + '"]:visible')
        .first()
        .click();
    const avatar = page.locator(".doll-avatar");
    const pixels = () => avatar.evaluate((c) => c.toDataURL());
    const cell = page.locator('[data-cell][data-gear="' + piece.uid + '"]');
    const version = async () =>
      page.evaluate((prefix) => {
        dispatchEvent(new Event("pagehide"));
        const p = JSON.parse(localStorage["maple.world.7"]).players[0];
        return [p.wornGear.body?.uid ?? "", localStorage[prefix + "keep"]];
      }, namedPrefix);
    try {
      await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174) + "/");
      await click("inventory");
      await click("bags");
      await avatar.waitFor();
      const fieldSprite = () =>
        page.evaluate(() =>
          window.stage
            .getChildByLabel("p0", true)
            .texture.source.resource.toDataURL(),
        );
      const beforeEquip = await fieldSprite();
      const original = await pixels();
      await shot("base");
      await page.locator('[data-turn="1"]').click();
      assert.equal(await avatar.getAttribute("data-view"), "side");
      assert.notEqual(await pixels(), original);
      await page.locator('[data-pose="walk"]').click();
      if (!mobile) await page.locator('.doll-avatar[data-frame="2"]').waitFor();
      await page.locator('[data-pose="ready"]').click();
      await page.locator('[data-turn="1"]').click();
      assert.equal(await avatar.getAttribute("data-view"), "back");
      await page.locator('[data-turn="1"]').click();
      await page.locator('[data-pose="idle"]').click();
      assert.equal(await pixels(), original);
      if (!mobile) {
        await cell.hover();
        await page.locator("[data-equip-slot=body].try-slot").waitFor();
        assert.notEqual(await pixels(), original);
        await shot("try");
        await page.mouse.move(0, 0);
        assert.equal(await pixels(), original);
        await cell.focus();
        assert.notEqual(await pixels(), original);
        await page.keyboard.press("Enter");
      } else {
        // On a phone the browser may retarget a tap to a nearby anchor.
        // The corner opens the record, the center still opens the inspector.
        await page.context().route("**/atlas", route => route.fulfill({contentType:"text/html",body:"Atlas"}));
        await cell.locator(".atlas-corner").tap();
        const dialog = page.locator("#atlas-dialog[open]");
        await dialog.waitFor();
        assert.equal(new URL(await dialog.locator("a").getAttribute("href")).hash, "#/map/item:mail");
        await dialog.locator('[aria-label="Close Atlas"]').tap();
        assert.deepEqual(await version(), ["", "kept"]);
        await cell.tap();
      }
      await page.locator(".gear-inspect .try-gear summary").click();
      await page.locator(".try-gear canvas").first().waitFor();
      assert.equal(await page.locator(".try-gear canvas").count(), 3);
      await shot("compare");
      assert.deepEqual(await version(), ["", "kept"]);
      assert.equal(
        await fieldSprite(),
        beforeEquip,
        "try-on changed the world sprite",
      );
      await click("wearGear");
      await page
        .locator('[data-equip-slot=body][data-gear="' + piece.uid + '"]')
        .waitFor();
      assert.deepEqual(await version(), [piece.uid, "kept"]);
      assert.notEqual(await pixels(), original);
      assert.ok(
        await page
          .locator("dialog[open]")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      );
      await shot("worn");
      await click("close");
      await page.waitForFunction(
        (before) =>
          window.stage
            .getChildByLabel("p0", true)
            .texture.source.resource.toDataURL() !== before,
        beforeEquip,
      );
      if (!mobile) {
        const standing = await fieldSprite();
        await page.keyboard.down("d");
        try {
          await page.waitForFunction(
            (before) =>
              window.stage
                .getChildByLabel("p0", true)
                .texture.source.resource.toDataURL() !== before,
            standing,
          );
          await shot("walking");
        } finally {
          await page.keyboard.up("d");
        }
      }
    } catch (error) {
      await shot("failed");
      throw error;
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Rotation, walking, try-on, keyboard, touch, wear and isolated saves passed.",
  );
} finally {
  await browser.close();
}
