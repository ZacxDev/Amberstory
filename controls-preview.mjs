import { observeTargets, strikeSprite } from "./scripts/combat-browser.mjs";
// PORT=5174 node --import tsx controls-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { world, mob } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { activeKey } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174);
const errors = [];
async function visit(kind) {
  const w = world(991, true),
    p = w.players[0];
  w.players = [p];
  p.customized = true;
  withTools(p);
  const tree = w.nodes.findIndex((n) => n.zone === p.zone && n.kind === "tree");
  for (const n of w.nodes)
    if (n.zone === p.zone && n.kind === "tree") n.ready = 900;
  // Keep the test tree just clear of the road, where it can receive a quest marker.
  Object.assign(w.nodes[tree], { x: 275, y: 65, ready: 0 });
  if (kind === "melee") {
    w.mobs = [mob(p.zone, "slime", 190, 65), mob(p.zone, "slime", -460, 65)];
  }
  if (kind === "mob") {
    p.equipped.ranged = "bow";
    p.arrow = 9;
    const enemy = mob(p.zone, "slime", 305, 65);
    enemy.hp = 26;
    w.mobs = [enemy, mob(p.zone, "slime", -460, 65)];
  }
  const page = await browser.newPage({
    viewport: { width: 1240, height: 730 },
    hasTouch: true,
  });
  page.setDefaultTimeout(20000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ({ w, tree }) => {
      localStorage["maple.world.7"] = JSON.stringify(w);
      localStorage["maple.music"] = "off";
      const interval = window.setInterval;
      window.setInterval = (fn, ms, ...args) => {
        if (ms === 50) {
          window.step = fn;
          return 0;
        }
        return interval(fn, ms, ...args);
      };
      window.__PIXI_APP_INIT__ = (app) => {
        window.treeCenter = () => {
          const sprite = app.stage.getChildByLabel("n" + tree, true);
          if (!sprite) return;
          const { x, y } = sprite.toGlobal({
            x: 0,
            y: -sprite.texture.height * 0.5,
          });
          return { x, y };
        };
      };
    },
    { w, tree },
  );
  await observeTargets(page);
  await page.goto(kind === "loot" ? url + "/?playtest=loot" : url);
  await page.locator("aside [data-op=questlog]").waitFor();
  const advance = (ticks) =>
    page.evaluate(
      async ({ ticks, tree, key, loot }) => {
        for (let n = 0; n < ticks; n++) window.step();
        window.dispatchEvent(new Event("pagehide"));
        const save = loot
          ? JSON.parse(localStorage[key]).world
          : JSON.parse(localStorage["maple.world.7"]);
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        return {
          p: save.players[0],
          hits: save.nodes[tree].hits,
          mobs: save.mobs,
        };
      },
      { ticks, tree, key: activeKey, loot: kind === "loot" },
    );
  return { page, advance };
}
try {
  {
    const { page, advance } = await visit("tree");
    const marker = page
      .locator("#places .quest-target:visible")
      .filter({ hasText: "Chop tree" })
      .first();
    await marker.tap();
    const single = await advance(90);
    assert.equal(single.hits, 1);
    assert.equal(single.p.harvest, -1);
    assert.ok(single.p.x > 100);
    await page.waitForFunction(() => !!window.treeCenter?.());
    const pos = await page.evaluate(() => window.treeCenter());
    await page.mouse.move(pos.x, pos.y);
    await page.mouse.down();
    await page.mouse.move(pos.x + 140, pos.y - 25);
    await page.waitForTimeout(275);
    const held = await advance(27);
    assert.equal(held.hits, 4);
    assert.equal(held.p.x, single.p.x);
    await page.mouse.up();
    assert.equal((await advance(40)).hits, 4);
    const again = await page.evaluate(() => window.treeCenter());
    await page.mouse.click(again.x, again.y);
    assert.equal((await advance(40)).hits, 5);
    await page.close();
  }
  {
    const { page, advance } = await visit("tree");
    const marker = page
      .locator("#places .quest-target:visible")
      .filter({ hasText: "Chop tree" })
      .first();
    await marker.hover();
    await page.mouse.down();
    await page.waitForTimeout(275);
    const approach = await advance(4);
    assert.ok(approach.p.x > 0 && approach.p.target);
    await page.mouse.up();
    const stopped = await advance(45);
    assert.equal(stopped.p.x, approach.p.x);
    assert.equal(stopped.hits, 0);
    await marker.hover();
    await page.mouse.down();
    await page.waitForTimeout(275);
    assert.equal((await advance(34)).hits, 2);
    await page.keyboard.press("Escape");
    await page.mouse.up();
    assert.equal((await advance(25)).hits, 2);
    await page.close();
  }
  {
    const { page, advance } = await visit("mob");
    const marker = page.locator('[data-enemy="enemy-0"]:visible');
    assert.equal(await marker.count(), 0);
    await strikeSprite(page);
    assert.equal((await advance(24)).p.arrow, 8);
    await page.waitForTimeout(250);
    await marker.hover();
    await page.mouse.down();
    await page.waitForTimeout(275);
    const fought = await advance(60);
    assert.equal(fought.p.arrow, 6);
    assert.equal(fought.mobs.length, 1);
    assert.equal(fought.mobs[0].hp, 35);
    await page.mouse.up();
    await page.close();
  }
  {
    const { page, advance } = await visit("melee");
    const marker = page.locator('[data-enemy="enemy-0"]:visible');
    assert.equal(await marker.count(), 0);
    await strikeSprite(page);
    const first = await advance(32);
    assert.equal(first.p.toolCondition.spear.hp, 79);
    assert.ok(first.p.x > 0);
    await marker.hover();
    await page.mouse.down();
    await page.waitForTimeout(275);
    const done = await advance(85);
    await page.mouse.up();
    assert.ok(done.p.toolCondition.spear.hp < 79);
    assert.equal(done.mobs.length, 1);
    assert.equal(done.mobs[0].hp, 35);
    assert.equal(done.p.focus, "");
    await page.close();
  }
  {
    const { page, advance } = await visit("loot");
    const chest = page.locator('[data-cache="cache-trail"]:visible');
    const { p } = await advance(0);
    await chest.hover();
    await page.mouse.down();
    await page.waitForTimeout(275);
    const result = await advance(45);
    assert.equal(result.p.interacted, p.interacted + 1);
    // Opening uses wall time for the lid and checks progress on the next paint.
    await page.waitForTimeout(360);
    await advance(1);
    await page.locator("[data-loot]").waitFor();
    await page.mouse.up();
    assert.equal((await advance(45)).p.interacted, p.interacted + 1);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Single-click approach, hold/release, touch, steering prevention, Escape, pinned melee and ranged attacks and one-shot chests passed.",
  );
} finally {
  await browser.close();
}
