import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world, resources } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const [kind, reduced] of [
    ["tree", false],
    ["rock", false],
    ["tree", true],
  ]) {
    const w = world(5174, true),
      p = w.players[0];
    p.customized = true;
    withTools(p);
    const index = w.nodes.findIndex(
      (n) => n.zone === p.zone && n.kind === kind,
    );
    Object.assign(w.nodes[index], {
      x: p.x + 54,
      y: p.y,
      hits: resources[kind].hits - 1,
    });
    const page = await browser.newPage({
      viewport: { width: 1100, height: 740 },
      reducedMotion: reduced ? "reduce" : "no-preference",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(
      ({ w, index }) => {
        localStorage["maple.world.7"] = JSON.stringify(w);
        const interval = window.setInterval;
        window.setInterval = (fn, ms, ...args) => {
          if (ms === 50) {
            window.step = fn;
            return 0;
          }
          return interval(fn, ms, ...args);
        };
        window.__PIXI_APP_INIT__ = (app) => {
          window.sample = () => {
            const sprite = app.stage.getChildByLabel("n" + index, true);
            if (!sprite) return;
            const pos = sprite.toGlobal({
              x: 0,
              y: -sprite.texture.height * 0.47,
            });
            const fall =
              app.stage.getChildByLabel("fall" + index, true) ??
              app.stage.getChildByLabel("fall" + index + "-0", true);
            return {
              visible: sprite.visible,
              x: pos.x,
              y: pos.y,
              h: sprite.height,
              fall: !!fall?.visible,
              angle: fall?.rotation,
            };
          };
        };
      },
      { w, index },
    );
    await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174));
    await page.waitForFunction(() => !!window.sample?.());
    const advance = (n) =>
      page.evaluate(async (n) => {
        for (let i = 0; i < n; i++) window.step();
        await new Promise((r) =>
          requestAnimationFrame(() => requestAnimationFrame(r)),
        );
        window.dispatchEvent(new Event("pagehide"));
        const state = JSON.parse(localStorage["maple.world.7"]);
        return {
          ...window.sample(),
          tick: state.t,
          end: state.players[0].anim,
          action: state.players[0].action,
        };
      }, n);
    const idle = await advance(0);
    await page.mouse.click(idle.x, idle.y);
    const first = await advance(1);
    console.log(kind, first);
    assert.equal(first.action, kind === "tree" ? "axe" : "pickaxe");
    const before = await advance(first.end - 6 - first.tick - 1);
    assert.equal(before.h, idle.h);
    assert.equal(before.fall, false);
    const contact = await advance(1);
    console.log(contact, errors);
    assert.equal(contact.fall, !reduced);
    const mid = await advance(kind === "tree" ? 9 : 4);
    if (!reduced) {
      assert.ok(Math.abs(mid.angle) > 0.3);
      await page.screenshot({ path: "/tmp/amber-fall-" + kind + ".png" });
    }
    assert.equal((await advance(16)).fall, false);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(kind, reduced ? "reduced motion" : "full motion", "passed");
  }
} finally {
  await browser.close();
}
