// Run with PORT=5174 node --import tsx exchange-preview.mjs
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, activeKey, encodeRun } from "./playtest.ts";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const run = preset("weaving"),
    p = run.world.players[0],
    fern = p.residents[0];
  p.x = 500;
  p.wood = 17;
  fern.x = 0;
  fern.y = 65;
  fern.job = "idle";
  p.job = "idle";
  fern.personal = [{ id: "food", amount: 5 }, null, null, null, null, null];
  const page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ([k, data]) => localStorage.setItem(k, data),
    [activeKey, encodeRun(run)],
  );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  const click = (op) =>
    page
      .locator('[data-op="' + op + '"]:visible')
      .first()
      .click();
  await click("town");
  await click("findResident:" + fern.id);
  await click("residentTab:inventory");
  const panel = page.locator(".exchange");
  await panel.getByText(/Inspect only/).waitFor();
  assert.equal(await panel.locator("[data-item]").count(), 0);
  assert.equal(
    await panel.locator('[data-side="other"][data-occupied]').count(),
    1,
  );
  await click("walkToResident");
  const pack = panel.locator("[data-side=pack][data-item=wood]");
  const held = panel.locator("[data-side=other][data-item=wood]");
  await pack.click({ modifiers: ["Shift"] });
  assert.equal(await held.getAttribute("data-amount"), "17");
  await held.click({ modifiers: ["Shift"] });
  assert.equal(await pack.getAttribute("data-amount"), "17");
  await pack.dragTo(panel.locator('[data-side=other][data-exchange-slot="4"]'));
  assert.equal(await held.getAttribute("data-exchange-slot"), "4");
  await held.dragTo(panel.locator('[data-side=pack][data-exchange-slot="5"]'));
  assert.equal(await pack.getAttribute("data-exchange-slot"), "5");
  assert.deepEqual(errors, []);
  console.log(
    "Remote inspection, walking over, two-way Shift-click and exact-slot dragging passed.",
  );
} finally {
  await browser.close();
}
