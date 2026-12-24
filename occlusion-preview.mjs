// PORT=5174 node --import tsx occlusion-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world } from "./world.ts";
import { withTools } from "./tool-fixture.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  for (const [kind, behind] of [
    ["tree", true],
    ["tree", false],
    ["rock", true],
  ]) {
    const w = world(5174, true),
      p = w.players[0];
    p.customized = true;
    withTools(p);
    const index = w.nodes.findIndex(
      (n) => n.zone === p.name && n.kind === kind,
    );
    Object.assign(w.nodes[index], {
      x: 10,
      y: behind ? (kind === "tree" ? 104 : 88) : 27,
    });
    const page = await browser.newPage({
      viewport: { width: 1360, height: 800 },
      reducedMotion: kind === "rock" ? "reduce" : "no-preference",
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(
      ({ w, index }) => {
        localStorage["maple.world.7"] = JSON.stringify(w);
        const interval = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.advance = fn;
            return 0;
          }
          return interval(fn, ms, ...args);
        };
        window.__PIXI_APP_INIT__ = (app) => {
          window.layers = () => {
            const player = app.stage.getChildByLabel("p0", true);
            const resource = app.stage.getChildByLabel("n" + index, true);
            if (!player || !resource) return;
            const click = resource.toGlobal({
              x: 0,
              y: -resource.texture.height * 0.57,
            });
            return {
              x: click.x,
              y: click.y,
              head: player.toGlobal({ x: 0, y: -player.texture.height }).y,
              player: player.zIndex,
              resource: resource.zIndex,
              alpha: resource.alpha,
              behind:
                player.parent.getChildIndex(player) <
                player.parent.getChildIndex(resource),
            };
          };
        };
      },
      { w, index },
    );
    await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174));
    await page.waitForFunction(() => !!window.layers?.());
    await page.waitForTimeout(350);
    const sample = async (ticks) =>
      page.evaluate(async (ticks) => {
        for (let i = 0; i < ticks; i++) window.advance();
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        return window.layers();
      }, ticks);
    const idle = await sample(0);
    assert.equal(idle.behind, behind);
    if (behind) assert.ok(idle.alpha > 0.3 && idle.alpha < 0.65);
    else assert.equal(idle.alpha, 1);
    const label = await page
      .locator("#places .quest-target:visible")
      .filter({ hasText: kind === "tree" ? "Chop tree" : "Mine stone" })
      .first()
      .boundingBox();
    assert.ok(label && label.y + label.height < idle.head);
    const pose = behind ? "behind" : "front";
    const shot = (phase) =>
      page.screenshot({
        path: "/tmp/occlusion-" + kind + "-" + pose + "-" + phase + ".png",
      });
    await shot("idle");
    await page.mouse.move(idle.x, idle.y);
    await page.mouse.down();
    await page.waitForTimeout(275);
    for (const n of [1, 6, 5, 1, 7]) {
      const frame = await sample(n);
      assert.equal(frame.player, idle.player);
      assert.equal(frame.resource, idle.resource);
      assert.equal(frame.behind, behind);
      assert.equal(frame.alpha, idle.alpha);
      if (n === 6) await shot("swing");
    }
    const saved = await page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]);
    });
    assert.equal(saved.players[0].harvest, index);
    assert.equal(saved.nodes[index].hits, 2);
    assert.equal(saved.players[0].action, kind === "tree" ? "axe" : "pickaxe");
    await page.mouse.up();
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Clicking through each tested swing preserved foot depth and foreground opacity behind and in front of trees and behind rock.",
  );
} finally {
  await browser.close();
}
