import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix, preset, encodeRun } from "./playtest.ts";
import { animals } from "./field-data.ts";
import { observeTargets, strikeSprite } from "./scripts/combat-browser.mjs";
import { command } from "./world.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1320, height: 790 } });
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(30000);
const op = (key) => page.locator('[data-op="' + key + '"]:visible').first();
const shot = (name) =>
  page.screenshot({ path: "/tmp/field-" + name + ".jpg", quality: 90 });
const step = async (n) =>
  page.evaluate(
    ([n, key]) => {
      for (let i = 0; i < n; i++) window.stepGame();
      dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage[key]).world;
    },
    [n, activeKey],
  );
await page.addInitScript((prefix) => {
  localStorage["maple.world.7"] = "main";
  localStorage[prefix + "stay"] = "saved";
  const timer = setInterval;
  window.setInterval = (fn, n, ...args) => {
    if (n === 50) {
      window.stepGame = fn;
      return 0;
    }
    return timer(fn, n, ...args);
  };
  window.__PIXI_APP_INIT__ = (app) => (window.stage = app.stage);
}, namedPrefix);
await observeTargets(page);
try {
  await page.goto(url + "=crossing-wild");
  await page.waitForSelector("#playtest-bar");
  await step(1);
  await page.waitForFunction(() => window.enemyCenter?.("trader-npc"));
  assert.equal(await page.locator("header [data-op=inventory]").count(), 0);
  assert.equal(await page.locator("footer [data-op=inventory]").count(), 1);
  assert.equal(await page.locator("#places .contact-label:visible").count(), 0);
  const moves = await page.locator("#moves").boundingBox();
  assert.ok(moves.y > 650 && moves.x < 30);
  await shot("desktop");
  const views = new Set();
  const mount = "wild-" + animals.findIndex((a) => a.id === "horse");
  for (let i = 0; i < 10; i++) {
    await step(6);
    await page.waitForTimeout(90);
    views.add(
      await page.evaluate((key) => {
        const s = stage.getChildByLabel(key, true);
        return s.texture.uid;
      }, mount),
    );
  }
  assert.ok(views.size >= 3);
  await strikeSprite(page, "trader-npc");
  await step(44);
  await page.locator(".counter").waitFor();
  await op("close").click();
  await page.waitForTimeout(250);
  const hero = (await step(1)).players[0];
  await op("roster").click();
  await op("lead:1").click();
  await step(50);
  await page.locator("footer [data-op=inventory]").click();
  await op("bags").click();
  await page.locator(".personal-kit").first().waitFor();
  await shot("kit");
  await op("close").click();
  await page.locator(".founder-return").click();
  const back = (await step(4)).players[0];
  assert.deepEqual([back.zone, back.x, back.y], [hero.zone, hero.x, hero.y]);
  await page.mouse.move(610,430);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0,120);
  await page.waitForFunction(()=>localStorage["maple.zoom"]==="0.5");
  assert.equal(await page.evaluate(() => localStorage["maple.zoom"]), "0.5");
  for (const [width, height] of [
    [1320, 790],
    [390, 810],
    [940, 720],
    [1600, 600],
  ]) {
    await page.setViewportSize({ width, height });
    await step(2);
    await page.waitForTimeout(450);
    const edges = await page.evaluate(() => {
      const root = stage.getChildByLabel("trader-npc", true).parent.parent;
      const box = root.children[0].getBounds();
      return [
        box.minX,
        box.minY,
        box.maxX - innerWidth,
        box.maxY - innerHeight,
      ];
    });
    assert.ok(
      edges[0] <= 0 && edges[1] <= 0 && edges[2] >= 0 && edges[3] >= 0,
      edges.join(),
    );
    const boxes = await page.evaluate(() =>
      ["#moves", "#world-clock", "#playtest-bar", "#toast", "footer", "header .buttons"].map((sel) =>
        document.querySelector(sel).getBoundingClientRect().toJSON(),
      ),
    );
    const overlaps = (a, b) =>
      a.width &&
      b.width &&
      a.left < b.right &&
      a.right > b.left &&
      a.top < b.bottom &&
      a.bottom > b.top;
    const [actions, clock, tools, toast, footer, settings] = boxes;
    assert.ok(actions.left < 30 && actions.bottom > height - 125);
    assert.ok(tools.top < 110 && tools.right > width - 160);
    assert.ok(!overlaps(actions, footer) && !overlaps(actions, toast));
    assert.ok(!overlaps(tools, clock) && !overlaps(tools, settings));
    await shot("zoom-" + width);
  }
  await page.setViewportSize({ width: 1240, height: 730 });
  const run = preset("deer-hunt"),
    w = run.world,
    p = w.players[0];
  const i = w.prey.findIndex((a) => a.zone === p.zone && a.buck);
  const a = w.prey[i];
  a.hp = 1;
  command(w, p, { op: "go", key: "animal" + i });
  Object.assign(p, { x: a.x + 60, y: a.y });
  run.paused = false;
  await page.evaluate(
    ([key, save]) => {
      localStorage["maple.zoom"] = "1";
      addEventListener("pagehide", () => (localStorage[key] = save), {
        once: true,
      });
    },
    [activeKey, encodeRun(run)],
  );
  await page.goto(url);
  await page.locator("#playtest-bar").waitFor();
  await step(10);
  await page.keyboard.press("f");
  await step(2);
  await page.locator('[data-op^="recoverArrows:"]').waitFor();
  await shot("carcass");
  await page.locator('[data-op^="recoverArrows:"]').click();
  const recovered = await step(1);
  assert.equal(recovered.players[0].arrow, 24);
  assert.equal(recovered.throws.length, 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "stay"],
      ],
      namedPrefix,
    ),
    ["main", "saved"],
  );
  console.log(
    "Merchant, switching, character kit, mounted gait, map edges, personal saves and arrow recovery passed",
  );
} catch (e) {
  console.error(e, errors);
  await shot("failure").catch(() => {});
  throw e;
} finally {
  await browser.close();
}
