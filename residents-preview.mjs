import { beginPart } from "./component-preview-helper.mjs";
import { chromePath } from "./scripts/browser.mjs";
import { withTools } from "./tool-fixture.ts";
// Run with node --import tsx residents-preview.mjs against a running game.
import { chromium } from "playwright";
import { world, site } from "./world.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => {
  console.error(String(e));
  errors.push(e);
});
page.setDefaultTimeout(50000);
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]')
    .first()
    .click();
try {
  const w = world(),
    p = w.players[0];
  withTools(p);
  p.customized = true;
  p.workers = 1;
  p.job = "";
  p.arrival = 1;
  p.recruits = ["farm"];
  p.gold = 20;
  p.food = 10;
  p.storage.food = 15;
  Object.assign(p.storage, { wood: 1, axeHead: 1, plantCord: 1 });
  p.questHistory.fern = 0;
  p.buildings.push(site("house", 30, -100), site("tent", -180, -30));
  await page.addInitScript((w) => {
    localStorage["maple.world.7"] = JSON.stringify(w);
  }, w);
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  const fern = page.locator("#places .resident.quest-target:visible");
  const town = page.locator('footer .quest-next[data-op="town"]');
  await fern.waitFor();
  await town.waitFor();
  assert.equal(await fern.innerText(),"");assert.match(await fern.getAttribute("aria-label"),/Fern · Assign job/);
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/tmp/idle-residents.png" });
  await town.click();
  await click("findResident:0");
  await page.locator('.job-guide .job-next [data-op="job:food"]').waitFor();
  assert.equal(await page.locator('[data-op="job:wood"]').count(), 0);
  assert.equal(await page.locator('[data-op="job:guard"]').count(), 0);
  const assign = page.getByRole("button", {
    name: "Assign Forager · Fern",
    exact: true,
  });
  await assign.locator('.quest-cue img[src="/art/mushroom.webp"]').waitFor();
  assert.equal(await page.locator(".job-next").count(), 1);
  assert.equal(await page.locator(".person-sheet .learning-tip").count(), 0);
  const headerStatus = page.locator(".person-head .duty");
  const checkActivities = async () => {
    assert.equal(
      await page
        .locator(
          '.person-sheet [data-op^="job:idle"], .person-sheet .learning-tip',
        )
        .count(),
      0,
    );
    assert.doesNotMatch(
      await page.locator(".person-sheet").innerText(),
      /Meet Reed in the Maplewilds/,
    );
  };
  await checkActivities();
  assert.equal(await headerStatus.innerText(), "Idle");
  await click("residentTab:skills");
  await page.locator(".return-activities").click();
  await assign.waitFor();
  await click("close");
  await fern.click();
  await page.locator(".resident-card").first().waitFor();
  await page.screenshot({ path: "/tmp/idle-panel.png" });
  await page.setViewportSize({ width: 375, height: 740 });
  await page.screenshot({ path: "/tmp/fern-assignment-phone.png" });
  assert.ok(
    await assign.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return (
        box.x >= 0 &&
        box.right <= innerWidth &&
        box.y >= 0 &&
        box.bottom <= innerHeight
      );
    }),
  );
  await assign.click();
  await page.locator('[data-op="job:food"][aria-pressed="true"]').waitFor();
  await page.setViewportSize({ width: 1360, height: 800 });
  await page.locator(".job-guide").waitFor({ state: "hidden" });
  await click("close");
  const initial = await state();
  assert.equal(initial.job, "food");
  assert.equal(await fern.count(), 0);
  assert.equal(await town.count(), 0);
  // Fern may already be within striking distance. Wait for a real step
  // toward either the tree or storage instead of sampling mid-swing.
  await page.waitForFunction(
    (start) => {
      window.dispatchEvent(new Event("pagehide"));
      return (
        JSON.parse(localStorage["maple.world.7"]).players[0].residents[0].walk >
        start
      );
    },
    initial.residents[0].walk,
    { polling: 200 },
  );
  await page.screenshot({ path: "/tmp/walking-residents.png" });
  await page.waitForFunction(() => {
    window.dispatchEvent(new Event("pagehide"));
    return (
      JSON.parse(localStorage["maple.world.7"]).players[0].questHistory
        .forage !== undefined
    );
  });
  assert.ok((await state()).storage.food > 15);
  await click("town");
  await click("findResident:0");
  await checkActivities();
  assert.notEqual(await headerStatus.innerText(), "Idle");
  assert.equal(await page.locator(".person-sheet .duty-foot").count(), 0);
  await page.screenshot({ path: "/tmp/fern-foraging.png" });
  await click("job:wood");
  if (await page.locator('.priority-choice[open]').count())
    await page.locator('[data-priority-choice="replace"]').click();
  await page
    .locator("#resident-0 .town-need")
    .filter({ hasText: "Needs axe" })
    .waitFor();
  await page.screenshot({ path: "/tmp/needs-spare.png" });
  await click("close");
  await page.locator('footer [data-op="inventory"]').click();
  await click("crafting");
  await click("openAxe");
  const finishAssembly = await beginPart(page,"craftTool:axe");
  await page.locator(".craft-status").waitFor();
  await page.locator(".craft-status").waitFor({ state: "hidden" });
  await finishAssembly();
  await click("close");
  await page.locator('footer [data-op="inventory"]').click();
  await click("chest");
  await page.locator('.cell[data-item="axe"]').click();
  await click("close");
  await page.waitForFunction(() => {
    window.dispatchEvent(new Event("pagehide"));
    return (
      JSON.parse(localStorage["maple.world.7"]).players[0].storage.wood >= 6
    );
  });
  const after = await state();
  assert.equal(after.equipped.axe, "axe");
  assert.equal(after.residents[0].kit.tool.id, "axe");
  await page.locator('#places .resident[aria-label^="Pip ·"]').click();
  await page.locator("#resident-1").waitFor();
  assert.equal(await page.locator('[data-op="hire"]').count(), 0);
  await click("close");
  await page
    .locator("#places .door:visible, #places .expedition:visible")
    .filter({ hasText: "Maplewilds" })
    .click();
  await page
    .locator("#places .door:visible, #places .expedition:visible")
    .filter({ hasText: /\bReed\b/ })
    .click();
  await page.locator('dialog [data-op="recruit:reed"]').click({timeout: 90000});
  await click("town");
  await click("findResident:2");
  await page.locator('.job-guide .job-next [data-op="job:guard:2"]').waitFor();
  await click("job:guard:2");
  await page.screenshot({ path: "/tmp/idle-more.png" });
  assert.equal((await state()).residents[2].job, "guard");
  assert.deepEqual(errors, []);
  console.log(
    "Fern's guided food delivery, spare axe storage, harvesting and Reed's guide passed.",
  );
} catch (error) {
  if (page.isClosed()) throw error;
  await page.screenshot({path:"/tmp/resident-failure.png"}).catch(()=>{});
  const {zone,x,y,hp,target}=await state();
  console.error({zone,x,y,hp,target});
  throw error;
} finally {
  await browser.close();
}
