// Run with PORT set to an isolated production build. Never open the operator's save.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, activeKey, namedPrefix, encodeRun } from "./playtest.ts";
import { fieldReason } from "./fields.ts";
import { pathCenter, pathId } from "./paths.ts";
import { fieldRectangle } from "./field-selection.ts";
import { fenceEdge, fenceReason } from "./fences.ts";
const run = preset("artisans"),
  w = run.world,
  p = w.players[0];
run.paused = true;
p.storage.flake = 4;
p.storage.plantCord = 2;
p.storage.fiber = 4;
function plot() {
  for (let x = -96; x <= 64; x += 32)
    for (let y = -72; y <= 48; y += 24) {
      const first = pathId(x, y),
        ids = fieldRectangle(first, first + 129);
      if (
        ids.every(
          (id) =>
            !fieldReason(w, p, id) &&
            !fenceReason(w, p, "place", fenceEdge(id, "N")),
        )
      )
        return ids;
    }
  throw Error("Missing farm site");
}
const ids = plot();
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1240, height: 760 },
    hasTouch: true,
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ([active, save, backup]) => {
      localStorage[active] = save;
      localStorage[backup] = "kept";
      localStorage["maple.world.7"] = "solo";
      localStorage["maple.diagnostics"] = "off";
      window.__PIXI_APP_INIT__ = (app) =>
        (window.view = (pt) => app.stage.children[0].toGlobal(pt));
    },
    [activeKey, encodeRun(run), namedPrefix + "fields"],
  );
  const state = () =>
    page.evaluate((key) => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    }, activeKey);
  const screen = (id, offset = 0) =>
    page.evaluate((point) => window.view(point), {
      ...pathCenter(id),
      y: pathCenter(id).y + offset,
    });
  const tool = (key) => page.locator('[data-field="' + key + '"]');
  const snapshot = async (name) =>
    page.screenshot({ path: "/tmp/amber-fields-" + name + ".png" });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  await page.locator("#playtest-bar").waitFor();
  await page.locator('footer [data-op="build"]').click();
  await page.locator('[data-op="fields"]').first().click();
  await tool("supplies").click();
  await tool("hoe").click();
  assert.equal((await state()).fields.hoe, 120);
  await tool("mix").click();
  await snapshot("supplies");
  await tool("fields").click();
  async function drag(to, offset = 0) {
    const a = await screen(ids[0], offset),
      b = await screen(to, offset);
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y, { steps: 3 });
    await page.mouse.up();
  }
  await drag(ids[2]);
  await tool("heat").click();
  await page.getByLabel("Summer planting").selectOption("flax");
  await tool("start").click();
  const field = (await state()).fields;
  assert.equal(field.queue.length, 4);
  for (const id of ids)
    assert.deepEqual(field.tiles[id].plan, ["barley", "flax", "fallow"]);
  await snapshot("field");
  await tool("more").click();
  await page.getByPlaceholder("Field name").fill("West garden");
  await tool("name").click();
  assert.equal((await state()).fields.tiles[ids[0]].name, "West garden");
  await tool("cancel").click();
  await tool("heat").click();
  await tool("fence").click();
  await drag(ids[1], -12);
  await tool("confirm").click();
  assert.ok((await state()).fences[fenceEdge(ids[0], "N")]);
  await tool("fence-gate").click();
  await tool("confirm").click();
  assert.ok((await state()).fences[fenceEdge(ids[0], "N")].gate);
  await snapshot("fences");
  await page.setViewportSize({ width: 390, height: 790 });
  await tool("fields").tap();
  await snapshot("phone");
  assert.ok(
    await page
      .locator("#field-tools")
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
  );
  await tool("done").tap();
  assert.equal(await page.locator("#field-tools").count(), 0);
  assert.deepEqual(
    await page.evaluate(
      (k) => [localStorage[k], localStorage["maple.world.7"]],
      namedPrefix + "fields",
    ),
    ["kept", "solo"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Field selection, hand hoe, crop plan, named plot, fences, gate, touch and save isolation passed",
  );
} finally {
  await browser.close();
}
