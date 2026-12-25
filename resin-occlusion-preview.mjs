// PORT=5174 node --import tsx resin-occlusion-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world } from "./world.ts";
import { withTools } from "./tool-fixture.ts";
import { resinPine } from "./pine-resin.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  const w = world(5174, true),
    p = w.players[0];
  p.customized = true;
  p.x = -24;
  p.y = 47;
  withTools(p);
  const back = w.nodes.findIndex(
    (n, i) => n.zone === p.name && resinPine(w, i),
  );
  const front = w.nodes.findIndex(
    (n, i) => n.zone === p.name && n.kind === "tree" && !resinPine(w, i),
  );
  Object.assign(w.nodes[back], { x: 65, y: 0, height: 146 });
  Object.assign(w.nodes[front], { x: 65, y: 94, height: 146 });
  // Keep the control case clear of the starter pebble in front of the trunk.
  for (const n of w.nodes)
    if (
      n.zone === p.name &&
      n.kind === "pebble" &&
      Math.abs(n.x - 65) < 30 &&
      Math.abs(n.y) < 40
    )
      n.x += 240;
  const samples = [];
  for (const covered of [true, false]) {
    let baseline;
    w.nodes[front].x = covered ? 65 : 330;
    for (const ready of [9999, 0]) {
      w.resin[back] = { ready, elapsed: 0 };
      const page = await browser.newPage({
        viewport: { width: 1120, height: 780 },
        reducedMotion: "reduce",
      });
      page.on("pageerror", (e) => errors.push(e.message));
      await page.addInitScript(
        ({ w, back }) => {
          localStorage["maple.world.7"] = JSON.stringify(w);
          const interval = window.setInterval;
          window.setInterval = (fn, ms, ...args) => {
            if (ms !== 50) return interval(fn, ms, ...args);
            window.advance = fn;
            return 0;
          };
          window.__PIXI_APP_INIT__ = (app) => {
            window.patch = () => {
              const tree = app.stage.getChildByLabel("n" + back, true);
              if (!tree?.visible) return;
              const { x, y } = tree.toGlobal({
                x: 0,
                y: -tree.texture.height * 0.17,
              });
              return { x, y };
            };
          };
        },
        { w, back },
      );
      await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174));
      await page.waitForFunction(() => window.patch?.() && !!window.advance);
      await page.evaluate(() => window.advance());
      await page.waitForTimeout(350);
      const { x, y } = await page.evaluate(() => window.patch());
      const clip = {
        x: Math.round(x) - 10,
        y: Math.round(y) - 12,
        width: 20,
        height: 24,
      };
      const pixels = await page.screenshot({ clip });
      if (!ready) {
        await page.screenshot({
          path: "/tmp/resin-" + (covered ? "covered" : "exposed") + ".png",
          clip: { x: clip.x - 97, y: clip.y - 145, width: 220, height: 270 },
        });
        await page.mouse.click(x, y);
        const hero = await page.evaluate(() => {
          window.advance();
          window.dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage["maple.world.7"]).players[0];
        });
        samples.push({
          covered,
          changed: !pixels.equals(baseline),
          active: hero.activePine,
          harvest: hero.harvest,
        });
      }
      baseline = pixels;
      await page.close();
    }
  }
  console.log(samples);
  assert.deepEqual(samples, [
    { covered: true, changed: false, active: undefined, harvest: front },
    { covered: false, changed: true, active: back, harvest: -1 },
  ]);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
