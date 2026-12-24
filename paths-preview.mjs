// PORT=5174 node --import tsx paths-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix, preset } from "./playtest.ts";
import { pathId, pathCenter } from "./paths.ts";
import { previewPath } from "./path-build.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({
  viewport: { width: 1240, height: 760 },
  hasTouch: true,
});
page.setDefaultTimeout(25000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript((prefix) => {
  localStorage["maple.world.7"] ??= "keep";
  localStorage[prefix + "saved"] ??= "keep";
  window.__PIXI_APP_INIT__ = (app) =>
    (window.view = (point) => app.stage.children[0].toGlobal(point));
  window.pad = {
    connected: true,
    axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
  };
  Object.defineProperty(navigator, "getGamepads", {
    value: () => [window.pad],
  });
}, namedPrefix);
const state = () =>
  page.evaluate((k) => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage[k]).world.players[0];
  }, activeKey);
const at = (id) => page.evaluate((pt) => window.view(pt), pathCenter(id));
const tool = (key) => page.locator('[data-path="' + key + '"]');
const shot = (name) => page.screenshot({ path: "/tmp/paths-" + name + ".png" });
const press = (i) =>
  page.evaluate(async (i) => {
    const frames = () =>
      new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)),
      );
    window.pad.buttons[i].pressed = true;
    await frames();
    window.pad.buttons[i].pressed = false;
    await frames();
  }, i);
const open = async () => {
  await page.locator('footer [data-op="build"]').click();
  await page.locator('[data-op="paths"]').click();
  await tool("dirt").waitFor();
};
const stone = (p) => p.stone + p.storage.stone;
const run = preset("roads"),
  w = run.world,
  p = w.players[0];
function findStrip() {
  for (let y = -72; y <= 144; y += 24)
    for (let x = -128; x <= 32; x += 32) {
      const row = Array.from({ length: 5 }, (_, i) => pathId(x + 32 * i, y));
      const ids = [...row, ...row.map((id) => id + 128)];
      if (
        ids.every((id) => !p.paths[id]) &&
        previewPath(w, p, "cobble", ids).changes.length === 10
      )
        return row;
    }
  throw Error("No empty strip in town preset");
}
try {
  const row = findStrip(),
    first = row[0],
    last = row.at(-1);
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=roads",
  );
  await page.locator("#playtest-bar").waitFor();
  await open();
  const a = await at(first),
    b = await at(last);
  const drag = async () => {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(b.x, b.y);
  };
  await drag();
  await page.mouse.up();

  const dirt = await state();
  assert.ok(row.every((id) => dirt.paths[id] === "dirt"));
  await tool("cobble").click();
  await tool("line").click();
  await drag();
  await page.locator(".path-cost").filter({ hasText: "10 stone" }).waitFor();
  await shot("quote");
  await page.mouse.up();
  const paved = await state();
  assert.ok(row.every((id) => paved.paths[id] === "cobble"));
  assert.equal(stone(paved), stone(dirt) - 10);
  await page
    .locator(".surface-info")
    .filter({ hasText: "Wheels +60%" })
    .waitFor();
  await shot("paved");
  await tool("undo").click();
  const undone = await state();
  assert.equal(stone(undone), stone(dirt));
  assert.ok(row.every((id) => undone.paths[id] === "dirt"));
  await tool("erase").click();
  await page.mouse.click(a.x, a.y);
  assert.equal((await state()).paths[first], undefined);
  await press(3);
  assert.equal((await state()).paths[first], "dirt");
  await press(5);
  await page.locator('[data-path="dirt"][aria-pressed="true"]').waitFor();
  const neighbor = await at(first + 128);
  await page.mouse.move(neighbor.x, neighbor.y);
  await press(0);
  assert.equal((await state()).paths[first + 128], "dirt");
  await press(3);
  assert.equal((await state()).paths[first + 128], undefined);
  await press(1);
  await page.locator("#path-tools").waitFor({ state: "hidden" });
  await page.setViewportSize({ width: 390, height: 800 });
  await open();
  await tool("line").tap();
  const touch = await at(first + 128);
  await page.touchscreen.tap(touch.x, touch.y);
  assert.equal((await state()).paths[first + 128], "dirt");
  await shot("phone");
  await tool("done").tap();
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "saved"],
      ],
      namedPrefix,
    ),
    ["keep", "keep"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Path brush, cobble overlay, cost preview, undo, erasing, gamepad, touch widening passed.",
  );
} catch (e) {
  console.log(errors, (await page.locator("body").innerText()).slice(-300));
  await shot("failure");
  throw e;
} finally {
  await browser.close();
}
