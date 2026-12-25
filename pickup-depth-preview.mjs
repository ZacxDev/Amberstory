// PORT=5174 node --import tsx pickup-depth-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world, command, tick } from "./world.ts";
import { continueHarvest, withTools } from "./tool-fixture.ts";
import { resinPine } from "./pine-resin.ts";
import { preset, namedPrefix } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const w = world(5174, true),
    p = w.players[0];
  Object.assign(p, { customized: true, x: -24, y: 47 });
  withTools(p);
  const index = w.nodes.findIndex(
    (n, i) => n.zone === p.name && n.kind === "tree" && !resinPine(w, i),
  );
  const cap = w.nodes.find((n) => n.zone === p.name && n.kind === "mushroom");
  for (const n of w.nodes)
    if (n.zone === p.name && Math.abs(n.x - 65) < 45 && Math.abs(n.y) < 50)
      n.x += 280;
  Object.assign(cap, { x: 26, y: -14, hits: 0, ready: 0 });
  Object.assign(w.nodes[index], { x: 65, y: 94, height: 146 });
  command(w, p, { op: "go", key: "mushroom", x: cap.x, y: cap.y });
  for (let i = 0; i < 90 && !cap.ready; i++) {
    continueHarvest(w, p);
    tick(w);
  }
  const drop = w.drops.find((d) => d.source === "mushroom");
  assert.ok(drop, "fixture should harvest real mushrooms");
  console.log("Harvested", drop.x, drop.y, drop.amount);
  for (const input of ["mouse", "touch", "prompt"]) {
    const touch = input !== "mouse";
    const page = await browser.newPage({
      viewport: { width: touch ? 390 : 1120, height: 780 },
      hasTouch: touch,
      reducedMotion: "reduce",
    });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript(
      ({ w, index, prefix }) => {
        localStorage["maple.world.7"] = JSON.stringify(w);
        localStorage[prefix + "prior"] = "keep";
        const interval = window.setInterval;
        window.setInterval = (fn, t, ...args) => {
          if (t === 50) {
            window.step = fn;
            return 0;
          }
          return interval(fn, t, ...args);
        };
        window.__PIXI_APP_INIT__ = (app) => {
          window.sample = () => {
            const tree = app.stage.getChildByLabel("n" + index, true);
            const icon = app.stage.getChildByLabel("loot0", true);
            if (!tree?.visible || !icon?.visible) return;
            const { x, y } = icon.toGlobal({
              x: 0,
              y: -icon.texture.height / 2,
            });
            return { x, y, alpha: tree.alpha };
          };
        };
      },
      { w, index, prefix: namedPrefix },
    );
    await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174));
    await page.waitForFunction(() => window.sample?.() && window.step);
    await page.waitForTimeout(500);
    const { x, y, alpha } = await page.evaluate(() => window.sample());
    await page.screenshot({
      path: "/tmp/mushroom-" + (touch ? "touch" : "mouse") + ".png",
    });
    if (input === "prompt") await page.locator("#toast .nearby-pickup").tap();
    else if (touch) await page.touchscreen.tap(x, y);
    else await page.mouse.click(x, y);
    const after = await page.evaluate(() => {
      for (let i = 0; i < 36; i++) window.step();
      dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]);
    });
    const hero = after.players[0];
    console.log({
      input,
      x,
      y,
      alpha,
      food: hero.food,
      treeHits: after.nodes[index].hits,
    });
    assert.equal(hero.food, p.food + drop.amount);
    assert.equal(after.nodes[index].hits, 0);
    assert.ok(!after.drops.some((d) => d.id === drop.id));
    assert.ok(alpha < 0.6);
    await page.waitForFunction(() => !window.sample());
    assert.equal(
      await page.evaluate(
        (prefix) => localStorage[prefix + "prior"],
        namedPrefix,
      ),
      "keep",
    );
    assert.deepEqual(errors, []);
    await page.close();
  }
  for (const stage of [0, 2]) {
    const run = preset("town"),
      town = run.world.players[0];
    Object.assign(town, { zone: "Outskirts", x: -45, y: -70 });
    if (stage) run.world.habitats.posts.Outskirts = { owner: 0, stage };
    const page = await browser.newPage({
      viewport: { width: stage ? 390 : 1100, height: 780 },
      hasTouch: !!stage,
    });
    await page.addInitScript((state) => {
      localStorage["maple.world.7"] = JSON.stringify(state);
    }, run.world);
    await page.goto("http://127.0.0.1:" + (process.env.PORT || 5174));
    const marker = page.getByRole("button", {
      name: stage ? "Waystation · Patrolled" : "Waystation",
      exact: true,
    });
    await marker.waitFor();
    assert.ok((await marker.boundingBox()).width <= 28);
    assert.equal(await marker.innerText(), "");
    await page.screenshot({ path: "/tmp/waystation-stage-" + stage + ".png" });
    if (stage) await marker.tap();
    else await marker.click();
    await page.locator('[data-op="fieldWalk:post"]').waitFor();
    console.log("Waystation", stage, "opened the field guide");
    await page.close();
  }
} finally {
  await browser.close();
}
