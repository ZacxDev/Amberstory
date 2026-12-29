import { beginPart, holdPart } from "./component-preview-helper.mjs";
// PORT=5174 node --import tsx weaving-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, preset, encodeRun } from "./playtest.ts";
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
page.setDefaultTimeout(35000);
const advance = (ticks) =>
  page.evaluate(
    ({ ticks, key }) => {
      for (let i = 0; i < ticks; i++) window.stepGame();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world.players[0];
    },
    { ticks, key: activeKey },
  );
const shot = (name) =>
  page.screenshot({ path: "/tmp/weaving-" + name + ".png" });
const button = (name) => page.getByRole("button", { name, exact: true });
try {
  await page.addInitScript(() => {
    window.handwork = new Set();
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (image, ...args) {
      if (this.canvas.width === 560 && image.src)
        window.handwork.add(image.src.split("/").pop());
      return draw.call(this, image, ...args);
    };
    const interval = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 50) {
        window.stepGame = fn;
        return 0;
      }
      return interval(fn, ms, ...args);
    };
  });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=reeds",
  );
  await button("Gather reeds").waitFor();
  await button("Gather fern").waitFor();
  await shot("clearing");
  const loom = (p) => p.buildings.find((b) => b.kind === "weaver");
  const elapsed = (p) => loom(p).industry.queue[0].elapsed;
  await page.locator("footer [data-op=inventory]").click();
  await page.locator(".bag-tabs [data-op='bagView:weaver']").click();
  const make = page.locator('[data-op="craftBasket"]:visible');
  assert.equal(await make.innerText(), "Queue basket");
  // The hold handler queues on pointerdown and immediately replaces this
  // button with a disabled one. Release at the original coordinates.
  const releaseQueue = await beginPart(page, "craftBasket");
  await releaseQueue();
  assert.equal(loom(await advance(0)).industry.queue.length, 1);
  assert.equal(elapsed(await advance(3)), 0);
  assert.equal(
    await page
      .locator('[data-op^="industryDelegate:"],[data-op=handoffCraft]')
      .count(),
    0,
  );
  assert.equal(await page.locator("[data-op=industryPause]").innerText(), "");
  await shot("queued");
  await button("Close").click();
  await advance(1);
  for (const [kind, label, count] of [
    ["reed", "Gather reeds", 3],
    ["fern", "Gather fern", 2],
  ]) {
    for (let i = 1; i <= count; i++) {
      await button(label).click();
      let p = await advance(16);
      for (let n = 0; n < 12 && p[kind] < i; n++) p = await advance(16);
      assert.equal(p[kind], i, label);
      await page.waitForTimeout(220);
      if (i === 1) await shot(kind);
    }
  }
  await button("Open weaving station").click();
  await advance(115);
  const weave = page.locator('[data-op="craftBasket"]:visible');
  await weave.waitFor();
  assert.ok(await weave.isEnabled());
  await shot("recipe");
  await page.evaluate(() => window.handwork.clear());
  assert.equal(elapsed(await advance(100)), 0, "coming home must not weave");
  const before = await weave.boundingBox();
  const stop = await beginPart(page, "craftBasket");
  await page.locator(".work-meter").waitFor();
  assert.equal(elapsed(await advance(30)), 30);
  assert.deepEqual(await weave.boundingBox(), before);
  await stop();
  assert.equal(elapsed(await advance(12)), 30);
  await page.locator('dialog [data-op="close"]').click();
  await page.locator('.craft-status img[src$="basket.webp"]').waitFor();
  await page.waitForFunction(
    () =>
      window.handwork.has("reed.webp") && window.handwork.has("basket.webp"),
  );
  assert.ok(
    !(await page.evaluate(() => window.handwork.has("avatar-hammer.webp"))),
  );
  assert.equal(await button("Open weaving station").count(), 0);
  await shot("craft");
  const badge = page.locator(".craft-status:visible");
  const checkBadge = async (state) => {
    await page
      .locator(
        '.craft-status[aria-label="Basket · Crafting · ' + state + '"]:visible',
      )
      .waitFor();
    assert.equal(await badge.innerText(), "");
    assert.equal(await badge.locator("svg").count(), 2);
    assert.equal(await badge.locator('img[src$="basket.webp"]').count(), 1);
  };
  await checkBadge("Paused");
  await page.keyboard.down("d");
  await advance(26);
  await page.keyboard.up("d");
  const away = await advance(12);
  assert.equal(elapsed(away), 30);
  assert.ok(
    Math.abs(away.x - away.buildings.find((b) => b.kind === "weaver").x) > 113,
  );
  await checkBadge("Paused");
  const guide = button("Open weaving station");
  await guide.waitFor();
  await shot("paused");
  const [marker, status] = await Promise.all([
    guide.boundingBox(),
    badge.boundingBox(),
  ]);
  assert.ok(
    Math.abs(marker.x + marker.width / 2 - status.x - status.width / 2) < 2,
    "status stays over the weaving station",
  );
  assert.ok(marker.y + marker.height <= status.y, "guide clears the status");
  await page.keyboard.down("a");
  await advance(26);
  await page.keyboard.up("a");
  await advance(12);
  await checkBadge("Paused");
  assert.equal(elapsed(await advance(15)), 30);
  await button("Open weaving station").click();
  await advance(20);
  const made = await holdPart(page, "craftBasket", () => advance(60));
  await button("Close").click();
  await advance(1);
  await checkBadge("Done");
  assert.equal(
    await badge.locator("progress").evaluate((el) => el.position),
    1,
  );
  assert.deepEqual([made.reed, made.fern, made.basket], [0, 0, 0]);
  assert.equal(
    made.buildings.find((b) => b.kind === "weaver").finished[0].id,
    "basket",
  );
  await badge.click();
  await advance(3);
  const output = page.locator('[data-side="other"][data-item="basket"]');
  await output.waitFor();
  await shot("collect");
  await output.dragTo(page.locator('.pack-pane [data-cell="5"]'));
  assert.equal((await advance(1)).bag[5].id, "basket");
  await button("Close").click();
  await advance(1);
  const fern = page.locator(
    '#places .resident.quest-target[aria-label*="Give basket"]:visible',
  );
  await fern.waitFor();
  await shot("ready");
  await fern.click();
  await advance(80);
  const held = page.locator('[data-side="pack"][data-item="basket"]');
  await held.waitFor();
  await shot("transfer");
  await held.dragTo(page.locator('[data-side="other"]').first());
  const gifted = await advance(1);
  assert.equal(gifted.basket, 0);
  assert.ok(gifted.questHistory.basketGift !== undefined);
  assert.equal(
    gifted.residents.find((r) => r.name === "Fern").kit.tool.id,
    "basket",
  );
  await page.setViewportSize({ width: 390, height: 760 });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=reeds",
  );
  await button("Gather reeds").waitFor();
  await shot("phone");
  await button("Gather fern").click();
  assert.equal((await advance(100)).fern, 1);
  await button("Gather reeds").click();
  assert.equal((await advance(150)).reed, 1);
  // The only unpicked grass can be beyond the camera while building the loom.
  const dry = preset("depleted"),
    town = dry.world.players[0];
  town.residents[0].job = town.job = "food";
  town.fiber = 1;
  town.x = 740;
  town.y = -190;
  for (const n of dry.world.nodes)
    if (n.zone === town.name && n.kind === "grass" && n.y !== -360) {
      n.ready = 680;
      n.hits = 1;
    }
  await page.addInitScript(
    ([key, data]) => localStorage.setItem(key, data),
    [activeKey, encodeRun(dry)],
  );
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  const grass = button("Gather grass");
  await grass.waitFor();
  assert.equal(await grass.getAttribute("data-offscreen"), "true");
  await shot("distant-grass");
  await grass.click();
  const found = await advance(330);
  assert.equal(found.fiber, 2);
  assert.ok(found.storage.food > 5);
  assert.deepEqual(errors, []);
  console.log(
    "Gathered three reeds and two ferns, wove and gave Fern a basket, and verified both markers on a phone-sized screen.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-1024), errors);
  await shot("error");
  throw e;
} finally {
  await browser.close();
}
