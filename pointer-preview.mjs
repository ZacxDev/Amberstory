// PORT=5174 node --import tsx pointer-preview.mjs
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1360, height: 800 },
  hasTouch: true,
});
page.setDefaultTimeout(11000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const url = "http://127.0.0.1:" + (process.env.PORT || 5174);
const op = (key) => page.locator('[data-op="' + key + '"]:visible').first();
const hint = page.locator("#control-tip");
async function check(label) {
  await hint.filter({ hasText: label }).waitFor();
  assert.ok(
    await hint.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.left >= 0 &&
        r.right <= innerWidth &&
        r.top >= 0 &&
        r.bottom <= innerHeight &&
        getComputedStyle(el).pointerEvents === "none"
      );
    }),
    label + " stays in the viewport",
  );
}
async function hover(button, label) {
  await button.hover();
  await check(label);
}
const shot = (name) =>
  page.screenshot({ path: "/tmp/maple-pointer-" + name + ".png" });
try {
  await page.goto(url + "/?playtest=priorities");
  await op("settings").waitFor();
  const css = await page.evaluate(() =>
    ["main canvas", "header [data-op=settings]"].map(
      (sel) => getComputedStyle(document.querySelector(sel)).cursor,
    ),
  );
  css.push(
    await page.evaluate(() =>
      getComputedStyle(document.documentElement)
        .getPropertyValue("--maple-disabled")
        .trim(),
    ),
  );
  assert.match(css[2], /svg.*12 2, not-allowed/);
  assert.match(css[0], /svg.*2 2, default/);
  assert.match(css[1], /svg.*12 2, pointer/);
  await page.evaluate(async (styles) => {
    const panel = document.createElement("div");
    panel.id = "pointer-review";
    panel.style.cssText =
      "display:grid;grid-template-columns:repeat(3,130px);place-items:center;position:fixed;top:0;left:0;background:#49613d;z-index:9999";
    document.body.append(panel);
    for (const size of [32, 112])
      for (const style of styles) {
        const image = new Image();
        image.src = style.split('"')[1];
        await image.decode();
        image.width = image.height = size;
        panel.append(image);
      }
  }, css);
  await page
    .locator("#pointer-review")
    .screenshot({ path: "/tmp/pointer-review.png" });
  await page.locator("#pointer-review").evaluate((el) => el.remove());
  await hover(op("settings"), "Field guide");
  await shot("hud");
  await hover(op("calendar"), "Day");
  await op("town").click();
  await hover(op("townPage:storage"), "Storage");
  await shot("town");
  await hover(page.locator('[data-metric="beds"]'), "beds occupied");
  await op("findResident:0").click();
  await hover(op("homes:0"), "Change home for Fern");
  await shot("fern");
  await page.mouse.move(0, 0);
  await hint.waitFor({ state: "hidden" });
  await op("residentTab:activities").focus();
  await page.keyboard.press("Tab");
  await check("Equipment");
  await page.keyboard.press("Escape");
  await hint.waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 375, height: 740 });
  await op("town").click();
  await hover(op("townPage:storage"), "Storage");
  await shot("mobile");
  await op("townPage:storage").tap();
  await page.waitForTimeout(275);
  await hint.waitFor({ state: "hidden" });
  await page.goto(url + "/?playtest=fresh");
  await op("inventory").click();
  await op("crafting").click();
  await op("openAxe").click();
  const disabled = op("craftTool:axe");
  assert.ok(await disabled.isDisabled());
  assert.match(
    await disabled.evaluate((el) => getComputedStyle(el).cursor),
    /svg.*12 2, not-allowed/,
  );
  await hover(disabled, "Hold to assemble");
  await shot("disabled");
  assert.deepEqual(errors, []);
  console.log(
    "Maple cursors, HUD, town, resident, keyboard, touch, mobile and disabled hints passed.",
  );
} catch (err) {
  await shot("error");
  console.log(errors);
  throw err;
} finally {
  await browser.close();
}
