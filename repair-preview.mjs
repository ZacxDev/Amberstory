import { chromePath } from "./scripts/browser.mjs";
// node --import tsx repair-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { world, site } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const w = world(),
    p = w.players[0];
  p.customized = true;
  p.buildings.push(site("bench", 60, 75), site("rack", 250, -50));
  withTools(p);
  p.toolCondition.axe.hp = 0;
  Object.assign(p.storage, { stone: 4, plank: 2, fiber: 2 });
  await page.addInitScript(
    (w) => (localStorage["maple.world.7"] = JSON.stringify(w)),
    w,
  );
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  const button = (op) => page.locator('[data-op="' + op + '"]').first();
  await button("toolWarning").click();
  await page.locator('[data-tool-slot="axe"]').click();
  await button("repairTool:axe").click();
  const slot = page.locator('[data-tool-slot="axe"]');
  await button("closeGear").click();
  await button("workshop").click();
  await page
    .locator('[data-service-worn="axe"]')
    .click({ modifiers: ["Shift"] });
  await button("upgradeTool:axe").click();
  await button("equipWork").click();
  await button("bags").click();
  await slot.getByText("200/200 · Reinforced").waitFor();
  await slot.dragTo(page.locator('[data-cell="0"]'));
  await page.locator('[data-cell="0"][data-item="axe"]').waitFor();
  await page.locator('[data-cell="0"]').dragTo(slot);
  await slot.getByText("200/200 · Reinforced").waitFor();
  await button("close").click();
  assert.equal(await button("toolWarning").count(), 0);
  assert.deepEqual(errors, []);
  const phone = await browser.newPage({
    viewport: { width: 390, height: 780 },
    hasTouch: true,
  });
  phone.on("pageerror", e => errors.push(e.message));
  p.binding = 1;
  await phone.addInitScript(
    w => (localStorage["maple.world.7"] = JSON.stringify(w)),
    w,
  );
  await phone.goto(page.url());
  const tap = op => phone.locator(`[data-op="${op}"]:visible`).first().tap();
  await tap("toolWarning");
  await phone.locator('[data-tool-slot="axe"]').tap();
  const detail = phone.locator(".gear-inspect:visible");
  await detail.getByText(/Keep the handle/).waitFor();
  await detail.getByText(/Durability 125/).waitFor();
  await phone.screenshot({ path: "/tmp/axe-binding-phone.png" });
  assert.ok(await detail.evaluate(d => d.scrollWidth <= d.clientWidth + 1));
  await tap("bindAxe:axe");
  await detail.getByText(/125\/125/).waitFor();
  await detail.getByText(/Stone head · Wooden handle · Woven binding/).waitFor();
  const after = await phone.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
  assert.equal(after.toolCondition.axe.woven, true);
  assert.equal(after.binding, 0);
  assert.equal(after.storage.stone, 3);
  assert.deepEqual(errors, []);
  console.log("Woven axe binding, durability and mobile repair passed.");
  console.log(
    "Repair shortcut, workbench reinforcement, unequip and re-equip passed.",
  );
} finally {
  await browser.close();
}
