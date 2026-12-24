// PORT=5174 node --import tsx tent-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("response", (r) => {
  if (r.status() >= 400 && r.url().includes("/art/")) errors.push(r.url());
});
page.setDefaultTimeout(12000);
const open = async (scenario) => {
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + scenario,
  );
  await page.locator("#playtest-bar").waitFor();
};
const advance = async (ticks = 1) =>
  page.evaluate(
    ({ ticks, key }) => {
      for (let i = 0; i < ticks; i++) window.stepGame();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    },
    { ticks, key: activeKey },
  );
const named = (name) => page.getByRole("button", { name, exact: true });
const click = (op) =>
  page
    .locator('[data-op="' + op + '"]:visible')
    .first()
    .click();
const shot = (name) => page.screenshot({ path: "/tmp/rooms-" + name + ".png" });
try {
  await page.addInitScript(() => {
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.stepGame = fn;
        return 0;
      }
      return interval(fn, ms, ...args);
    };
  });
  await open("bedroll");
  await named("Enter tent").waitFor();
  const cue = page.locator("footer .furnish-cue");
  const cursor = async (selector) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).cursor);
  assert.ok(await cue.isHidden());
  assert.match(await cursor("main canvas"), /svg.*2 2, default/);
  assert.match(await cursor("footer button"), /svg.*12 2, pointer/);
  await shot("home");
  await named("Enter tent").click();
  const inside = await advance(15);
  assert.equal(inside.zone, inside.name + "/tent");
  const home = inside.roomId;
  await named("Bedroll").waitFor();
  await named("Pouch").waitFor();
  await cue.waitFor();
  assert.equal(
    await cue.evaluate((el) => getComputedStyle(el).animationName),
    "furnish-nudge",
  );
  const bed = page.locator('#places [aria-label="Bedroll"]');
  await bed.hover();
  assert.match(
    await cursor('#places [aria-label="Bedroll"]'),
    /svg.*12 2, pointer/,
  );
  await shot("tent");
  await page.emulateMedia({ reducedMotion: "reduce" });
  assert.equal(
    await cue.evaluate((el) => getComputedStyle(el).animationName),
    "none",
  );
  await page.setViewportSize({ width: 390, height: 760 });
  await page.waitForTimeout(350);
  await shot("tent-phone");
  await named("Pouch").click();
  await advance(30);
  await page.locator(".physical-storage").waitFor();
  await click("close");
  await page.setViewportSize({ width: 1360, height: 800 });
  await page.waitForTimeout(350);
  await click("build");
  await shot("bedroll-menu");
  await page.locator('.quest-plan [data-op="furniture:0"]').click();
  await advance(1);
  await page.mouse.move(601, 493);
  assert.ok(await cue.isHidden());
  assert.match(await cursor("main canvas"), /svg.*16 16, crosshair/);
  await shot("bedroll-preview");
  await page.mouse.click(601, 493);
  const furnished = await advance(1);
  assert.equal(furnished.wood + furnished.fiber, 0);
  assert.ok(furnished.questHistory.bedroll !== undefined);
  await named("Bedroll").nth(1).waitFor();
  assert.ok(await cue.isHidden());
  await shot("furnished");
  await click("build");
  assert.ok(await page.locator('[data-op="furniture:0"]').isDisabled());
  await click("close");
  await page.locator("#places").getByText("Outside ›", { exact: true }).click();
  await advance(30);
  await page
    .locator("#places")
    .getByText("Fern · Settler", { exact: true })
    .click();
  await advance(60);
  const items = page.locator("aside .quest-item");
  assert.deepEqual(
    await items.evaluateAll((icons) => icons.map((i) => i.getAttribute("src"))),
    ["/art/bedroll.webp", "/art/mushroom.webp"],
  );
  assert.deepEqual(await page.locator("aside .checklist b").allTextContents(), [
    "1/1",
    "3/3",
    "0/1",
  ]);
  await click("welcome");
  const settled = await advance();
  assert.equal(settled.residents[0].home, home);
  assert.equal(settled.food, 0);

  await open("storehouse");
  await click("build");
  await page.locator('.quest-plan [data-op="place:storehouse"]').click();
  await advance();
  await page.mouse.move(614, 554);
  await shot("storehouse-plan");
  await page.mouse.click(614, 554);
  const planned = await advance();
  const site = planned.projects[0];
  assert.equal(site.kind, "storehouse");
  for (let stage = 0; stage < 3; stage++) {
    await page.locator(".worksite.deliver:visible").click();
    await advance(40);
    await page.locator(".worksite.hammer:visible").waitFor();
    await page.keyboard.down("Space");
    // Each storehouse stage takes 48 basic strikes. Stop at the actual handoff.
    for (let i = 0; i < 12; i++) {
      const state = await advance(50);
      if (!state.projects.some(j => j.uid === site.uid && j.stage === stage)) break;
    }
    await page.keyboard.up("Space");
    await advance(10);
  }
  const done = await advance();
  const built = done.buildings.find((b) => b.kind === "storehouse");
  assert.equal(built.uid, site.uid);
  assert.equal(built.placed.length, 1);
  assert.ok(done.questHistory.storehouse !== undefined);
  await page.waitForTimeout(500);
  await shot("storehouse-built");
  // The camera follows the player's feet. Click the building's door.
  const scale = Math.min(1360 / 1240, 800 / 730);
  const x = 680 + (built.x - done.x * (1 - 1360 / (1730 * scale))) * scale;
  const y = 408 + (built.y - done.y * (1 - 800 / (990 * scale))) * scale;
  await page.mouse.click(x, y - 42);
  const store = await advance(20);
  assert.equal(store.zone, store.name + "/storehouse");
  assert.equal(store.roomId, built.uid);
  await named("Shelf").waitFor();
  await shot("storehouse");
  await click("build");
  await page.getByText("Storage rack", { exact: true }).waitFor();
  await shot("shelf-menu");
  assert.deepEqual(errors, []);
  console.log(
    "Tent entrance, furnished bedroll, Fern invitation, three construction stages and storehouse interior passed.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-1400), errors);
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
