// PORT=5174 node --import tsx growth-preview.mjs
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
import { depositFrame } from "./growth.ts";
import { activeKey } from "./playtest.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const page = await browser.newPage({ viewport: { width: 1360, height: 800 } });
const errors = [];
page.setDefaultTimeout(20000);
page.on("pageerror", (e) => errors.push(e.message));

const advance = (steps) =>
  page.evaluate(
    ({ key, steps }) => {
      for (let i = 0; i < steps; i++) window.stepGame();
      window.dispatchEvent(new Event("pagehide"));
      const { world: w } = JSON.parse(localStorage[key]);
      const p = w.players[0];
      return {
        tick: w.t,
        x: p.x,
        reed: p.reed,
        fern: p.fern,
        patches: w.nodes.filter(
          (n) =>
            n.zone === p.zone &&
            n.ready &&
            (n.kind === "reed" || n.kind === "fern"),
        ),
      };
    },
    { key: activeKey, steps },
  );

try {
  // Drive the regular game loop in simulation ticks on the isolated slot.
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
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=reeds",
  );
  for (const [kind, name, duration] of [
    ["reed", "Gather reeds", 7 * 36000],
    ["fern", "Gather fern", 7 * 36000],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    let state = await advance(16);
    for (let i = 0; i < 12 && !state[kind]; i++) state = await advance(16);
    assert.equal(state[kind], 1);
    const patch = state.patches.find((n) => n.kind === kind);
    // Step clear of the leaves, but stay within gathering range.
    const direction = state.x < patch.x ? "a" : "d";
    await page.keyboard.down(direction);
    state = await advance(5);
    await page.keyboard.up(direction);
    state = await advance(1);
    await page.waitForTimeout(400);
    const labels = page.locator("#places .growth, #places [data-growth]");
    const shot = (stage) =>
      page.screenshot({ path: "/tmp/growth-" + kind + "-" + stage + ".png" });
    assert.equal(patch.ready > state.tick + duration - 200, true);
    // Move one plant's absolute deadline in the isolated checkpoint instead of
    // running seven days of unrelated raids and metabolism in the browser.
    const remaining = async (left) => {
      await page.evaluate(
        ([key, patch, left]) => {
          window.dispatchEvent(new Event("pagehide"));
          const data = JSON.parse(localStorage[key]);
          const node = data.world.nodes.find(
            (n) =>
              n.zone === patch.zone &&
              n.kind === patch.kind &&
              n.x === patch.x &&
              n.y === patch.y,
          );
          node.ready = data.world.t + left;
          window.addEventListener(
            "pagehide",
            () => localStorage.setItem(key, JSON.stringify(data)),
            { once: true },
          );
        },
        [activeKey, patch, left],
      );
      await page.reload();
      await page.locator("#playtest-bar").waitFor();
      await page.locator("canvas:visible").first().waitFor();
    };
    for (const [stage, left] of [
      ["cut", duration - 25],
      ["sprout", duration * 0.75],
      ["growing", duration * 0.2],
    ]) {
      if (stage !== "cut") await remaining(left);
      const current = await advance(0);
      const plant = current.patches.find(n => n.kind === kind);
      assert.equal(depositFrame(plant, current.tick).stage, stage);
      assert.equal(await labels.count(), 0);
      await shot(stage);
    }
    await remaining(1);
    state = await advance(1);
    assert.equal(
      state.patches.some((n) => n.kind === kind),
      false,
    );
    assert.equal(await labels.count(), 0);
    await shot("mature");
  }
  assert.deepEqual(errors, []);
  console.log(
    "Real reed and fern harvest, cut stems, shoots, growing foliage, no overhead timers and exact maturity passed.",
  );
} catch (e) {
  console.log((await page.locator("body").innerText()).slice(-900), errors);
  await page.screenshot({ path: "/tmp/growth-error.png" });
  throw e;
} finally {
  await browser.close();
}
