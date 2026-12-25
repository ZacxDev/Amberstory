import { beginPart, holdPart } from "./component-preview-helper.mjs";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
import { activeKey, encodeRun, preset } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 840 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.message);
});
page.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.url());
});
page.setDefaultTimeout(12000);
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const state = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0];
  }, activeKey);
const shot = (name) =>
  page.screenshot({ path: "/tmp/recipe-" + name + ".png" });
try {
  await page.goto(url + "=fresh");
  await click("inventory");
  await click("crafting");
  await click("openTool:hammer");
  const hammer=page.locator('.axe-plan[data-tool="hammer"]');
  assert.ok(await hammer.locator('[data-op="craftTool:hammer"]').isDisabled());
  await hammer.locator('[data-part="stone"]').hover();
  await page.locator("#control-tip:popover-open").getByText(/Stone/).waitFor();
  await shot("tooltip");
  const journal = page.locator("#quest-tracker");
  const previous = await journal.innerText();
  await click("guideRecipe:hammer");
  await page.locator(".gathering-guide").waitFor();
  assert.equal(await journal.innerText(), previous);
  assert.equal(await journal.locator(".gathering-guide").count(), 0);
  await page.locator("#craft-tracker .gathering-guide").waitFor();
  await shot("guide");
  for (const [title, id] of [
    ["Pick branch", "wood"],
    ["Pick pebble", "stone"],
    ["Gather grass", "fiber"],
    ["Gather grass", "fiber"],
  ]) {
    const target = page
      .locator("#places .quest-target:visible")
      .filter({ hasText: title })
      .first();
    const before=(await state())[id];
    await target.click();
    for (let i = 0; i < 100 && (await state())[id]===before; i++)
      await page.waitForTimeout(100);
    assert.equal((await state())[id], before+1);
  }
  await click("viewRecipe");
  for(const key of ["hammerHead","plantCord"]){
    await holdPart(page,"makeComponent:"+key+":1",async () => {
      const active = page.locator('[data-op="holdComponent:'+key+'"]').first();
      await active.waitFor();
      await active.waitFor({state:"hidden"});
    });
  }
  await page
    .locator('.guided-recipe [data-op="craftTool:hammer"]:enabled')
    .waitFor();
  const release = await beginPart(page,"craftTool:hammer");

  await page.locator(".gathering-guide").waitFor({ state: "detached" });
  await page.locator(".craft-status").waitFor();
  for (let n = 0; n < 100 && (await state()).craft; n++)
    await page.waitForTimeout(120);
  await release();
  assert.ok((await state()).bag.some((s) => s?.id === "hammer"));

  const run = preset("build"),
    p = run.world.players[0];
  p.bag.push({ id: "hammer", amount: 1, tool: { hp: 3, reinforced: false } });
  p.stone = 0;
  p.fiber = 0;
  await page.evaluate(
    ([key, data]) =>
      window.addEventListener("pagehide", () => (localStorage[key] = data), {
        once: true,
      }),
    [activeKey, encodeRun(run)],
  );
  await page.goto(url);
  await journal.locator(":scope > summary svg:last-child").click();
  assert.equal(await journal.evaluate((el) => el.open), false);
  await click("inventory");
  await click("crafting");
  await page.locator('.cell[data-item="hammer"]').first().click();
  const repair = page.locator('.gear-inspect [data-op="repairTool:hammer"]');
  assert.ok(await repair.isDisabled());
  await shot("missing");
  await click("guideService:repairTool");
  await page.locator(".gathering-guide").waitFor();
  await page.setViewportSize({ width: 390, height: 760 });
  assert.equal(await journal.evaluate((el) => el.open), false);
  await shot("guide-phone");
  await page.locator("#craft-tracker > summary > span").click();
  await page.getByRole("button", { name: "Cancel crafting guide" }).click();
  assert.ok(await page.locator("#craft-tracker").isHidden());
  assert.ok(await journal.isVisible());
  assert.equal(await journal.evaluate((el) => el.open), false);
  await page.setViewportSize({ width: 390, height: 760 });
  await click("inventory");
  await click("crafting");
  await shot("phone");
  assert.ok(
    await page
      .locator("dialog[open]")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Colored materials, ingredient tooltip, guided hand gathering, crafting, repair guidance and phone layout passed",
  );
} catch (e) {
  await shot("failure");
  throw e;
} finally {
  await browser.close();
}
