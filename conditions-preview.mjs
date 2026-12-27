import { resumePlaytest } from "./scripts/playtest-controls.mjs";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix, preset, encodeRun } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1100, height: 780 } });
page.setDefaultTimeout(30000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const shot = (name) =>
  page.screenshot({ path: "/tmp/conditions-" + name + ".png" });
const read = () =>
  page.evaluate((key) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[key]).world;
  }, activeKey);
try {
  const run = preset("exhaustion"),
    p = run.world.players[0];
  run.paused = true;
  Object.assign(p, { hp: 32, hunger: 20 });
  Object.assign(p.residents[0], { hp: 25, hunger: 10, rest: 12 });
  await page.addInitScript(
    ([key, value, prior]) => {
      localStorage[key] ??= value;
      localStorage["maple.world.7"] ??= "keep";
      localStorage[prior] ??= "old";
    },
    [activeKey, encodeRun(run), namedPrefix + "old"],
  );
  await page.goto(url);
  const cue = page.locator(".profile .condition-cue");
  await cue.waitFor();
  assert.match(await cue.innerText(), /Injured/);
  await shot("cue");
  await cue.waitFor({ state: "hidden" });
  await page.locator(".profile .bar").click();
  const list = page.locator("dialog[open] .condition-list");
  await list.waitFor();
  for (const term of ["Injured", "Hungry", "Exhausted", "Combined"])
    assert.ok((await list.innerText()).includes(term));
  assert.match(await list.innerText(), /Heal with food/);
  await shot("panel");
  await page.keyboard.press("Escape");
  await page
    .locator("#places .duty-icon:visible")
    .first()
    .click({ force: true });
  await page.locator(".person-sheet").waitFor();
  await page.locator(".resident-vitals .condition-list").waitFor();
  assert.match(await list.innerText(), /Recovers at home/);
  await shot("resident");
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto(url + "=exhaustion");
  await cue.waitFor();
  await shot("phone");
  await page.locator(".rest-meter").click();
  await list.waitFor();
  assert.ok(
    await page
      .locator("dialog[open]")
      .first()
      .evaluate((d) => d.scrollWidth <= d.clientWidth + 1),
  );
  await page.goto(url + "=fen-night");
  await resumePlaytest(page);
  await page.waitForFunction((key) => {
    window.dispatchEvent(new Event("pagehide"));
    const w = JSON.parse(localStorage[key]).world;
    return w.players[0].hp < 100;
  }, activeKey);
  const after = await read();
  assert.equal(after.players[0].zone, "Willowfen");
  await shot("fen");
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage["maple.world.7"], localStorage[k]],
      namedPrefix + "old",
    ),
    ["keep", "old"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Temporary status cue, combined penalties, resident details, phone and Willowfen night encounter passed",
  );
} catch (e) {
  await shot("error");
  console.error(errors);
  throw e;
} finally {
  await browser.close();
}
