import { chromePath } from "./scripts/browser.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
page.setDefaultTimeout(18000);
const errors = [];
page.on("pageerror", (e) => {
  console.error(e.message);
  errors.push(e.message);
});
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]')
    .first()
    .click();
const state = () =>
  page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    return JSON.parse(localStorage["maple.world.7"]).players[0];
  });
try {
  await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
  await click("wear");
  await page.evaluate(() => {
    window.dispatchEvent(new Event("pagehide"));
    const w = JSON.parse(localStorage["maple.world.7"]),
      p = w.players[0];
    Object.assign(p, {
      roomId: 1,
      nextSite: 2,
      buildings: [
        { uid: 1, kind: "house", placed: [], level: 1, x: 0, y: -80 },
      ],
      zone: p.name + "/house",
      x: 0,
      y: 202,
    });
    Object.assign(p.storage, { wood: 10, leather: 2, plank: 4, stone: 6 });
    window.addEventListener(
      "pagehide",
      () => (localStorage["maple.world.7"] = JSON.stringify(w)),
      { once: true },
    );
  });
  await page.reload();
  await page.getByText("Furnish", { exact: true }).waitFor();
  await click("build");
  await click("furniture:0");
  await page.mouse.move(272, 486);
  await page.mouse.click(272, 486);
  await page.getByRole("button", { name: "Bed", exact: true }).waitFor();
  let p = await state();
  const f = p.buildings[0].placed[0];
  assert.equal(f.x % 24 === 0 && f.y % 24 === 0, true);
  assert.equal(p.storage.plank, 2);
  await click("build");
  await click("furniture:1");
  await page.mouse.click(272, 486);
  assert.equal((await state()).buildings[0].placed.length, 1);
  await page.mouse.click(680, 450);
  await page.getByRole("button", { name: "Hearth", exact: true }).waitFor();
  await click("build");
  await click("furniture:0:0");
  await page.keyboard.press("g");
  await page.keyboard.press("r");
  await page.mouse.click(329, 522);
  const moved = (await state()).buildings[0].placed[0];
  assert.equal(moved.flip, true);
  assert.notEqual(moved.x % 24, 0);
  await page.reload();
  await page.getByRole("button", { name: "Bed", exact: true }).waitFor();
  assert.deepEqual((await state()).buildings[0].placed[0], moved);
  await page.screenshot({ path: "/tmp/furnished.png" });
  await page.getByRole("button", { name: "Hearth", exact: true }).click();
  await page
    .getByText(/Cooked stew/)
    .first()
    .waitFor();
  await page.getByText("Outside ›", { exact: true }).click();
  await page.getByText("Build", { exact: true }).first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Empty shell, grid, collision, free placement, turning, reload, cooking and exit passed",
  );
} catch (e) {
  await page.screenshot({ path: "/tmp/furn-error.png" });
  console.log(await page.locator("body").innerText());
  throw e;
} finally {
  await browser.close();
}
