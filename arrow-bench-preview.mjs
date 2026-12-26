import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix, encodeRun, preset } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1340, height: 835 } });
const errors = [];
page.on("pageerror", (err) => errors.push(err.message));
page.on("response", (r) => {
  if (r.status() >= 400 && r.request().method() === "GET") errors.push(r.url());
});
page.setDefaultTimeout(17000);
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=";
await page.addInitScript((prefix) => {
  localStorage["maple.world.7"] ??= "unchanged";
  localStorage[prefix + "sample"] ??= "untouched";
  const timer = window.setInterval;
  window.setInterval = (fn, t, ...args) => {
    if (t === 50) {
      window.stepGame = fn;
      return 0;
    }
    return timer(fn, t, ...args);
  };
}, namedPrefix);
const op = (name) => page.locator('[data-op="' + name + '"]:visible').first();
const go = async (id) => {
  await page.goto(id ? url + id : url.slice(0, -1));
  await page.locator("#playtest-bar").waitFor();
  const resume = page.getByRole("button", { name: "Resume time" });
  if (await resume.isVisible()) await resume.click();
};
const step = (n) =>
  page.evaluate(
    ([n, key]) => {
      for (let i = 0; i < n; i++) window.stepGame();
      dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    },
    [n, activeKey],
  );
const shot = (k) =>
  page.screenshot({ path: "/tmp/arrow-" + k + ".jpg", quality: 88 });
try {
  await go("crossing-wild");
  const before = await step(1);
  await op("home").click();
  const after = await step(10);
  assert.deepEqual(
    [before.zone, before.x, before.y],
    [after.zone, after.x, after.y],
  );
  await page
    .locator("#quest-tracker")
    .getByText("Return home", { exact: true })
    .first()
    .waitFor();
  for (const zone of ["Outskirts", before.name]) {
    await page
      .locator(".trail-sign.guided:visible,.expedition:visible")
      .first()
      .evaluate((el) => el.click());
    assert.equal((await step(150)).zone, zone);
    await page.waitForTimeout(400);
  }
  console.log("Home guidance and both manual exits passed");
  const tracker = page.locator("#craft-tracker .gathering-guide");
  const openArrows = async () => {
    await page.locator('footer [data-op="inventory"]').click();
    await op("crafting").click();
    await page.locator(".arrow-guide").scrollIntoViewIfNeeded();
  };
  await go("rescue");
  await openArrows();
  assert.match(await page.locator(".arrow-guide").innerText(), /Locked.*Moss/s);
  await page.setViewportSize({ width: 390, height: 800 });
  await page.locator(".arrow-guide").scrollIntoViewIfNeeded();
  assert.ok(await page.locator("dialog[open]").evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  await shot("locked");
  await page.setViewportSize({ width: 1340, height: 835 });
  await op("guideRecipe:arrow").click();
  assert.match(await tracker.innerText(), /northwest Maplewilds/);
  await op("viewRecipe").click();
  await page.locator('dialog[data-panel="map"]').waitFor();

  // A learned recipe survives the loss of its bench.
  const run = preset("archery"), owner = run.world.players[0];
  owner.buildings = owner.buildings.filter(b => b.kind !== "bench");
  const loadRun = async (run) => {
    await page.evaluate(([key, save]) => {
      addEventListener("pagehide", () => localStorage[key] = save, { once: true });
    }, [activeKey, encodeRun(run)]);
    await go("");
  };
  await loadRun(run);
  await openArrows();
  assert.match(await op("arrowRecipe").innerText(), /Build bench/);
  await op("arrowRecipe").click();
  await op("place:bench").waitFor();
  await op("close").click();
  await openArrows();
  await op("guideRecipe:arrow").click();
  assert.match(await tracker.innerText(), /Place a Trestle Bench plan/);
  assert.equal(await tracker.locator(".ingredient [data-material=wood]").count(), 1);
  await op("viewRecipe").click();
  await page.locator('.quest-plan [data-op="place:bench"]').waitFor();
  await shot("plan");
  const knapping = preset("archery"), hero = knapping.world.players[0];
  hero.arrowShaft = 1;
  hero.flake = 0;
  hero.flintStone = 1;
  await loadRun(knapping);
  await openArrows();
  await op("guideRecipe:arrow").click();
  assert.match(await tracker.innerText(), /Hold Knap/);
  await op("viewRecipe").click();
  assert.ok(await op("makeComponent:flake:1").isEnabled());
  await go("archery");
  await step(2);
  await page.locator('footer [data-op="inventory"]').click();
  await op("crafting").click();
  assert.equal(await op("craftArrows").count(), 0);
  await page.locator(".arrow-guide").scrollIntoViewIfNeeded();
  await shot("recipe");
  await op("guideRecipe:arrow").click();
  assert.match(await tracker.innerText(), /shafts/);
  await op("viewRecipe").click();
  await step(65);
  await page.locator(".arrow-project").waitFor();
  await shot("parts");
  await page.setViewportSize({ width: 390, height: 800 });
  await shot("mobile");
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await page.setViewportSize({ width: 1340, height: 835 });
  for (const key of ["arrowShaft", "arrowPoint", "fletching", "arrow"]) {
    await op(key === "arrow" ? "craftArrows" : "craftPart:" + key).click();
    await step(2);
    if (key === "arrow") {
      const motion = page.locator('.work-meter[data-motion="fletch"]');
      for (const stage of ["0", "1", "2"]) {
        await page
          .locator(
            '.work-meter[data-motion="fletch"][data-stage="' + stage + '"]',
          )
          .first()
          .waitFor();
        await motion.first().scrollIntoViewIfNeeded();
        await shot("stage" + stage);
        await step(28);
      }
    }
    const player = await step(100);
    console.log(key, player.notice);
    assert.match(await tracker.textContent(), /Collect .*tray/);
    await page
      .locator('[data-side="other"][data-item="' + key + '"]')
      .first()
      .click({ modifiers: ["Shift"] });
    assert.equal((await step(1))[key], key === "arrow" ? 30 : 1);
  }
  assert.ok(await tracker.isHidden());
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "sample"],
      ],
      namedPrefix,
    ),
    ["unchanged", "untouched"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Station components, animation, ten-arrow batch, save isolation and mobile layout passed",
  );
} catch (err) {
  console.log(errors);
  await shot("fail");
  throw err;
} finally {
  await browser.close();
}
