// PORT=5174 node --import tsx resident-help-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";
import { tick } from "./world.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(25000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.url().includes("/art/") && r.status() >= 400) errors.push(r.url());
});
const click = (op) => page.locator(`[data-op="${op}"]:visible`).first().click();
const alert = page.locator(".resident-alert");
const shot = async (name) => {
  await page.screenshot({ path: "/tmp/resident-alert-" + name + ".png" });
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    name + " fits",
  );
};
async function visit(mode) {
  const run = preset(mode === "shelf" ? "storage" : "priorities"),
    p = run.world.players[0],
    r = p.residents[0];
  if (mode === "tool") {
    p.stone = 2;
    r.job = "stone";
    p.job = "stone";
  } else {
    p.storage.food = 2000;
    r.cargo = { kind: "food", amount: 2 };
    if (mode === "shelf") p.plank = 3;
  }
  tick(run.world);
  await page.addInitScript(
    ([key, data, tag]) => {
      if (location.hash === "#" + tag) localStorage.setItem(key, data);
    },
    [activeKey, encodeRun(run), mode],
  );
  await page.goto(
    "http://127.0.0.1:" +
      (process.env.PORT || 5174) +
      "/?playtest&fixture=" +
      mode +
      "#" +
      mode,
  );
  if (mode === "shelf") {
    await page.locator('footer [data-op="inventory"]').click();
    await click("townPage:storage");
    await click("townPage:roster");
  } else await click("town");
  await click("findResident:" + r.id);
  await alert.waitFor();
}
async function checkTarget(action, sprite) {
  const target = page.locator(`.resident-target [data-op="${action}"]`);
  await target.waitFor();
  await target.locator(".quest-cue img").evaluate((img) => img.decode());
  assert.equal(
    await target.locator(".quest-cue img").getAttribute("src"),
    "/art/" + sprite + ".webp",
  );
  assert.equal(await page.locator("dialog .quest-cue").count(), 1);
  assert.ok(
    await target.evaluate((el) => {
      const r = el.getBoundingClientRect(),
        d = el.closest("dialog").getBoundingClientRect();
      return r.top >= d.top && r.bottom <= d.bottom;
    }),
  );
}
try {
  await visit("full");
  assert.match(await alert.innerText(), /Needs storage space/);
  assert.match(await alert.innerText(), /Fern.*food.*2/);
  await shot("full");
  await click("basketRecipe:0");
  await checkTarget("buildWeaver", "weaver");
  await click("buildWeaver");
  await checkTarget("place:weaver", "weaver");
  await click("close");
  await click("town");
  await click("findResident:0");
  for (const tab of ["equipment", "inventory", "skills", "activities"]) {
    await click("residentTab:" + tab);
    await alert.waitFor();
  }
  await alert.locator('[data-op="townPage:storage"]').click();
  await page.locator(".town-storage").waitFor();
  await click("close");
  await page.setViewportSize({ width: 375, height: 740 });
  await click("town");
  await click("findResident:0");
  await shot("phone");
  await click("residentHelp");
  await checkTarget("place:crate", "crate");
  await shot("crate");
  await click("close");
  await click("build");
  assert.equal(await page.locator(".resident-target").count(), 0);
  await click("close");
  await visit("tool");
  await shot("tool");
  await click("residentHelp");
  await checkTarget("craftTool:pickaxe", "avatar-pickaxe");
  await shot("craft");
  await click("close");
  await page.setViewportSize({ width: 1360, height: 800 });
  await visit("shelf");
  await click("residentHelp");
  await checkTarget("furniture:0", "hall-0");
  await shot("shelf");
  assert.deepEqual(errors, []);
  console.log(
    "Resident alerts, storage lookup, crate, spare pickaxe, shelf, guidance reset and phone layout passed.",
  );
} catch (e) {
  console.error((await page.locator("body").innerText()).slice(-1100), errors);
  await page.screenshot({ path: "/tmp/resident-alert-error.png" });
  throw e;
} finally {
  await browser.close();
}
