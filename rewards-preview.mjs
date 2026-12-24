import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";
page.setDefaultTimeout(12000);
const show = async (name) => {
  await page.goto(url + name);
  await page.locator("#playtest-bar").waitFor();
};
const visible = (kind) => page.locator('[data-celebration="' + kind + '"]');
const shot = async (name) =>
  page.screenshot({ path: "/tmp/maple-reward-" + name + ".png" });
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.playtest.2"]).world.players[0];
  });
try {
  await page.addInitScript(() => {
    localStorage["maple.music"] = "off";
    window.notes = [];
    const set = AudioParam.prototype.setValueAtTime;
    AudioParam.prototype.setValueAtTime = function (v, t) {
      if (v > 90) window.notes.push(v);
      return set.call(this, v, t);
    };
  });
  await show("combo");
  await page.locator('[data-op="questlog"]').click();
  await page.locator(".quest-prize").getByText(/10 XP/).waitFor();
  await page.locator('[data-op="close"]').click();
  await page.keyboard.press("f");
  await visible("quest").getByText("Chop your first tree").waitFor();
  await page.waitForTimeout(470);
  await shot("quest");
  await visible("player").getByText("Level 2", { exact: true }).waitFor();
  await page.waitForTimeout(680);
  await shot("player");
  assert.equal(await page.locator(".reward-particle").count(), 36);
  await page.keyboard.down("a");
  await page.waitForTimeout(330);
  await page.keyboard.up("a");
  assert.ok((await state()).x < 0);
  await visible("skill").getByText("Logging · Level 2").waitFor();
  await page.waitForTimeout(480);
  await shot("skill");
  const tones = await page.evaluate(() => window.notes);
  assert.ok(
    tones.includes(523) &&
      tones.includes(880) &&
      tones.some((f) => Math.abs(f - 293.665) < 0.1),
  );
  const p = await state();
  assert.equal(p.xp, 51);
  assert.equal(p.skills.logging, 50);
  assert.ok(Object.hasOwn(p.questHistory, "tree"));
  await page.reload();
  await page.locator("#playtest-bar").waitFor();
  assert.equal(await page.locator("#celebrations:visible").count(), 0);
  await page.locator('[data-op="questlog"]').click();
  await page.locator(".quest-entry").getByText(/10 XP/).waitFor();
  await shot("journal");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 390, height: 760 });
  await show("level-up");
  await page
    .locator(".quest-target")
    .filter({ hasText: "Pick branch" })
    .first()
    .click();
  await visible("player").waitFor();
  assert.equal(await page.locator(".reward-particle").count(), 0);
  await shot("mobile");
  await show("skill-up");
  await page
    .locator(".quest-target")
    .filter({ hasText: "Pick branch" })
    .first()
    .click();
  await visible("skill").getByText("Foraging · Level 2").waitFor();
  await page.setViewportSize({ width: 1360, height: 800 });
  await show("quest-reward");
  await page.locator("#places").getByText("Fern · Settler").click();
  await page.locator('[data-op="welcome"]').click();
  await visible("quest").getByText("Welcome Fern").waitFor();
  assert.equal((await state()).storage.food, 5);
  assert.deepEqual(errors, []);
  console.log(
    "Quest preview, sequential rewards, movement, fanfare, history, reload, mobile, reduced motion and all four presets passed.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-480));
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
