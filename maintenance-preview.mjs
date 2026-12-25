import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, activeKey, encodeRun, decodeRun } from "./playtest.ts";
import { flintAxe, wearCondition } from "./axe-model.ts";
import { ensureResidents } from "./residents.ts";
import { holdPart } from "./component-preview-helper.mjs";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const run = preset("worn-binding"),
    p = run.world.players[0];
  p.workers = 1;
  ensureResidents(p);
  const r = p.residents[0];
  const tool = flintAxe("plantCord");
  while (tool.hp) wearCondition(tool);
  r.kit.tool = {
    id: "axe",
    amount: 1,
    tool,
    stockUid: "k-" + p.id + "-" + p.armorySerial++,
  };
  r.x = p.x;
  r.y = p.y;
  r.kitLocks.tool = true;
  p.fiber = 2;
  decodeRun(encodeRun(run));
  const page = await browser.newPage({
    viewport: { width: 1260, height: 840 },
  });
  page.setDefaultTimeout(30000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  await page.addInitScript(
    ([key, data]) => {
      localStorage[key] ??= data;
      const timer = window.setInterval;
      window.setInterval = (fn, t, ...args) => {
        if (t === 50) {
          window.advance = fn;
          return 0;
        }
        return timer(fn, t, ...args);
      };
    },
    [activeKey, encodeRun(run)],
  );
  const step = (n) =>
    page.evaluate(
      ([count, key]) => {
        for (let i = 0; i < count; i++) window.advance();
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[key]).world.players[0];
      },
      [n, activeKey],
    );
  const click = (id) =>
    page
      .locator('[data-op="' + id + '"]:visible')
      .last()
      .click();
  const shot = (name) =>
    page.screenshot({ path: "/tmp/maint-" + name + ".png" });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  await page.locator("#playtest-bar").waitFor();
  await step(1);
  await page.locator("#tool-warnings svg").waitFor();
  await shot("hud");
  await click("toolWarning");
  await page.locator("[data-tool-slot=axe][data-wear=broken]").click();
  await shot("craft");
  const made = await holdPart(page, "makeComponent:plantCord:1", () =>
    step(60),
  );
  assert.equal(made.plantCord, 1);
  assert.equal(made.fiber, 0);
  const done = await holdPart(page, "holdService:plantCord", () => step(40));
  assert.equal(done.plantCord, 0);
  assert.equal(done.toolCondition.axe.hp, 60);
  assert.equal(done.toolCondition.axe.parts.handle.hp, 100);
  await click("backRepair");
  await click("close");
  assert.equal(await page.locator("[data-op=toolWarning]").count(), 0);
  console.log(
    "Crafted and installed replacement without consuming the other parts",
  );
  await click("town");
  await click("findResident:" + r.id);
  await click("residentTab:inventory");
  await click("walkToResident");
  await step(145);
  await click("residentTab:equipment");
  await shot("resident");
  await click("residentRepair:axe:" + r.id + ":tool");
  await click("pickPart:cord");
  await page.locator('[data-choice="sinewCord"]').click();
  await shot("aid");
  const fixed = await holdPart(page, "holdService:sinewCord", () => step(40));
  assert.equal(fixed.residents[0].kit.tool.tool.parts.cord.id, "sinewCord");
  assert.equal(fixed.toolCondition.axe.parts.cord.id, "plantCord");
  assert.equal(fixed.sinewCord, 0);
  assert.deepEqual(errors, []);
  console.log("Resident equipment and separate replacement passed");
} finally {
  await browser.close();
}
