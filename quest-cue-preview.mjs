// PORT=5174 node --import tsx quest-cue-preview.mjs. No persistent browser profile.
import { activeKey, preset, encodeRun } from "./playtest.ts";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(18000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.url().includes("/art/") && r.status() >= 400) errors.push(r.url());
});
const start = async (id) => {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + id,
  );
  await page.locator("#playtest-bar").waitFor();
};
const op = (key) =>
  page
    .locator('[data-op="' + key + '"]:visible')
    .first()
    .click();
const shot = (name) =>
  page.screenshot({ path: "/tmp/quest-cue-" + name + ".png" });
async function check(selector, asset, motion = true) {
  const cue = page.locator(selector + " .quest-cue:visible").first();
  await cue.waitFor();
  await cue.locator("img").evaluate((img) => img.decode());
  assert.equal(
    await cue.locator("img").getAttribute("src"),
    "/art/" + asset + ".webp",
  );
  assert.equal(await cue.getAttribute("aria-hidden"), "true");
  const info = await cue.evaluate((el) => {
    const style = getComputedStyle(el),
      r = el.getBoundingClientRect(),
      d = el.closest("dialog");
    return [
      style.animationName,
      style.pointerEvents,
      r.x >= 0 &&
        r.right <= innerWidth &&
        r.y >= 0 &&
        r.bottom <= innerHeight &&
        (!d ||
          (d.scrollWidth <= d.clientWidth + 1 &&
            r.y >= d.getBoundingClientRect().top &&
            r.bottom <= d.getBoundingClientRect().bottom)),
    ];
  });
  assert.deepEqual(
    info,
    [motion ? "furnish-nudge" : "none", "none", true],
    selector + " · " + asset,
  );
}
try {
  await start("build");
  await check('footer [data-op="build"]', "rack");
  await shot("build");
  await op("build");
  await check(".quest-plan", "rack");
  await shot("plan");
  await page.setViewportSize({ width: 375, height: 740 });
  await check(".quest-plan", "rack");
  await shot("mobile-plan");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await check(".quest-plan", "rack", false);
  await op("place:rack");
  await page.locator("body.placing").waitFor();
  assert.equal(await page.locator(".quest-cue:visible").count(), 0);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await start("forage");
  await check('footer [data-op="town"]', "mushroom");
  await op("town");
  await check(".guided-row", "mushroom");
  await shot("roster");
  await op("findResident:0");
  await check(".job-next", "mushroom");
  await shot("assign");
  await op("residentTab:skills");
  await check(".return-activities", "mushroom");
  await op("residentTab:activities");
  await op("job:food");
  await page.locator(".job-next").waitFor({ state: "hidden" });
  assert.equal(await page.locator(".person-sheet .quest-cue").count(), 0);
  await start("craft");
  await op("inventory");
  await check(".tool-recipe.suggested", "avatar-axe");
  await shot("craft");
  await start("archery");
  await op("inventory");
  await check(".guided-action", "kit-bow");
  await shot("bow");
  await start("storehouse");
  await check('footer [data-op="build"]', "house");
  await op("build");
  await check(".quest-plan", "house");
  await shot("storehouse");
  const rooms = [
    ["house", 0],
    ["house", 1],
    ["farm", 2],
  ];
  const fixtures = {};
  for (const [kind, index] of rooms) {
    const run = preset("town"),
      p = run.world.players[0];
    const room = p.buildings.find((b) => b.kind === kind);
    // Ember needs a vacancy as well as the hearth. Keep both cottage beds.
    room.placed = room.placed.filter((f) => index === 1 && f.index === 0);
    Object.assign(p, {
      zone: p.name + "/" + kind,
      roomId: room.uid,
      x: 0,
      y: 160,
      farmDelivery: index === 1,
    });
    fixtures["#" + kind + index] = encodeRun(run);
  }
  await page.addInitScript(
    ([key, runs]) => {
      if (runs[location.hash]) localStorage[key] = runs[location.hash];
    },
    [activeKey, fixtures],
  );
  for (const [kind, index] of rooms) {
    await page.goto(
      "http://127.0.0.1:" +
        (process.env.PORT || 5174) +
        "/?playtest&roomFixture=" +
        kind +
        index +
        "#" +
        kind +
        index,
    );
    const picture = kind + "-" + index;
    await check('footer [data-op="build"]', picture);
    await op("build");
    await check(".quest-plan", picture);
    assert.equal(
      await page.locator(".quest-plan button").getAttribute("data-op"),
      "furniture:" + index,
    );
    await shot(picture);
  }
  assert.deepEqual(errors, []);
  console.log(
    "Painted cues passed for Build, plans, Town, assignments, tabs, axe, bow, storehouse, cottage and farm furnishings, mobile layout, motion preferences and clearing.",
  );
} catch (e) {
  console.log(errors);
  await shot("failure");
  throw e;
} finally {
  await browser.close();
}
