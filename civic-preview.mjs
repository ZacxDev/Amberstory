// PORT=5174 node --import tsx civic-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world, site } from "./world.ts";
import { ensureResidents } from "./residents.ts";
import { withTools } from "./tool-fixture.ts";

const w = world(5174);
const p = w.players[0];
p.tutorial.legacy = true;
Object.assign(p, {
  customized: true,
  workers: 5,
  job: "wood",
  arrival: 600,
  hunger: 55,
  nextSite: 5,
});
withTools(p);
p.buildings.push(
  { ...site("house", 200, 0), level: 3, uid: 1 },
  { ...site("bench", 0, -160), uid: 2 },
  { ...site("farm", -220, 0), uid: 3 },
);
Object.assign(p.storage, {spearShaft:1,plantCord:1,bowStave:1,bowstring:1,
  wood: 60,
  stone: 40,
  fiber: 40,
  food: 12,
  leather: 6,
});
p.bag.push({ id: "beret", amount: 1 });
ensureResidents(p);
p.residents[0].skills.wood = 610;
p.residents[1].hunger = 70;

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(25000);
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
const control = (op) => page.locator('[data-op="' + op + '"]:visible').first();
const click = (op) => control(op).click();
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
const menu = (key) => click("townPage:" + key);
const shot = (name) => page.screenshot({ path: "/tmp/civic-" + name + ".png" });
try {
  await page.addInitScript((w) => {
    if (!localStorage["maple.world.7"])
      localStorage["maple.world.7"] = JSON.stringify(w);
  }, w);
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  await page.locator(".hunger-hud").waitFor();
  await shot("hud");
  await click("town");
  assert.equal(await page.locator(".roll-entry").count(), 5);
  const tabs = page.locator(".town-tabs");
  assert.equal(await tabs.locator("button img").count(), 6);
  assert.equal(
    await tabs.locator("button[aria-current=page]").getAttribute("aria-label"),
    "Residents",
  );
  assert.equal(await page.locator('[data-op^="policy:"]').count(), 0);
  await tabs.getByRole("button", { name: "Residents", exact: true }).focus();
  await page.keyboard.press("Tab");
  await tabs.getByRole("tooltip", { name: "Workforce" }).waitFor();
  await page.keyboard.press("Enter");
  await click("reserve::3");
  const before = await state();
  const suggestion = page
    .locator('.staff-pick[data-role="food"] button')
    .first();
  await suggestion.waitFor();
  await shot("suggestions");
  const id = Number(
    (await suggestion.getAttribute("data-op")).split("-").pop(),
  );
  await suggestion.click();
  const adopted = await state();
  assert.deepEqual(
    adopted.residents.map((r) => r.job),
    before.residents.map((r) => (r.id === id ? "food" : r.job)),
  );
  assert.equal(adopted.residents[0].job, "wood");
  await click("target:guard:1");
  await click("target:archer:1");
  const plan = await state();
  assert.equal(plan.foodReserve, 3);
  assert.equal(plan.residents.filter((r) => r.job === "guard").length, 1);
  assert.equal(plan.residents.filter((r) => r.job === "archer").length, 1);
  assert.ok(!Object.keys(plan.jobTargets ?? {}).length);
  assert.equal(plan.residents[0].job, "wood");
  await click("target:guard:0");
  assert.equal(
    (await state()).residents.filter((r) => r.job === "guard").length,
    0,
  );
  assert.equal(
    (await state()).residents.filter((r) => r.job === "archer").length,
    1,
  );
  await click("target:guard:1");
  await page.locator("dialog").evaluate((d) => (d.scrollTop = 0));
  await shot("workforce");
  await menu("defense");
  await click("arrowTarget::110");
  await click("rally:north");
  assert.ok((await state()).rally.y < 0);
  await shot("defense");
  await menu("armory");
  await click("autoIssue");
  assert.equal((await state()).autoIssue, false);
  await click("kitCraft:woodenSpear");
  await click("kitCraft:bow");
  await click("cancelKit::1");
  await shot("armory");
  await page.locator('[data-op^="lockStock:"]').first().waitFor();
  const stock = (await state()).armory[0];
  assert.equal(stock.id, "woodenSpear");
  await menu("roster");
  await click("findResident:0");
  await click("job:guard");
  if (await page.locator('.priority-choice[open]').count())
    await page.locator('[data-priority-choice="replace"]').click();
  await click("residentTab:equipment");
  await click("issue:" + stock.uid + ":0");
  assert.equal((await state()).residents[0].kit.weapon.uid, stock.uid);
  assert.ok(await control("returnKit:weapon:0").isDisabled());
  await page
    .locator(".resident-kit")
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await shot("kit");
  await click("lockKit:weapon:0");
  await click("returnKit:weapon:0");
  await click("residentTab:activities");
  await click("job:wood");
  if (await page.locator('.priority-choice[open]').count())
    await page.locator('[data-priority-choice="replace"]').click();
  await click("militia::0");
  const fern = (await state()).residents[0];
  assert.equal(fern.militia, true);
  assert.ok(fern.skills.wood >= 610);
  assert.equal(fern.job, "wood");
  await menu("roster");
  await page.locator("dialog").evaluate((d) => (d.scrollTop = 0));
  await shot("roster");
  await click("close");
  await page.locator('footer [data-op="inventory"]').click();
  await click("chest");
  await page.locator('.cell[data-cell="0"]').click();
  const after = await state();
  assert.equal(after.gearChest[0].id, "beret");
  await page.locator('[data-chest="0"]').click();
  await click("reclaim");
  assert.equal((await state()).bag[0].id, "beret");
  await page.reload();
  await page.locator('footer [data-op="town"]').click();
  assert.equal((await state()).arrowTarget, 110);
  assert.equal((await state()).residents[0].militia, true);
  await page.setViewportSize({ width: 390, height: 760 });
  for (const tab of [
    "roster",
    "armory",
    "defense",
    "workforce",
    "buildings",
    "storage",
  ]) {
    await menu(tab);
    await shot(tab + "-mobile");
    assert.ok(
      await page
        .locator("dialog")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      tab + " horizontal overflow",
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Town icon navigation, recommendations, manual staffing, reserves, rally, arrows, orders, kit locks, militia, retained skills, storage, chest withdrawal, reload and phone layout passed.",
  );
} catch (e) {
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
