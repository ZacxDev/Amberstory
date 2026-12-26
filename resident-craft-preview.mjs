import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { preset, encodeRun, activeKey, namedPrefix } from "./playtest.ts";
import { setPriorities } from "./residents.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  args: ["--enable-unsafe-swiftshader"],
  executablePath: chromePath(),
});
try {
  const run = preset("reeds"),
    actor = run.world.players[0];
  setPriorities(actor, actor.residents[0].id, ["craft", "food"]);
  const page = await browser.newPage({
    viewport: { width: 1280, height: 780 },
  });
  page.setDefaultTimeout(60000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(
    ([key, prefix, run]) => {
      localStorage[key] ??= run;
      localStorage["maple.world.7"] ??= "keep";
      localStorage[prefix + "test"] ??= "keep";
      const timer = window.setInterval;
      window.setInterval = (fn, t, ...args) => {
        if (t === 50) {
          window.step = fn;
          return 0;
        }
        return timer(fn, t, ...args);
      };
    },
    [activeKey, namedPrefix, encodeRun(run)],
  );
  const advance = (n) =>
    page.evaluate(
      ([n, key]) => {
        for (let i = 0; i < n; i++) window.step();
        window.dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[key]).world.players[0];
      },
      [n, activeKey],
    );
  const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest",
  );
  await page.locator("#playtest-bar").waitFor();
  await advance(1);
  await page.locator("footer [data-op=inventory]").click();
  await op("bagView:weaver").click();
  await op("craftBasket").click();
  const job = (s) =>
    s.buildings.find((b) => b.kind === "weaver").industry.queue[0];
  const collecting = await advance(250);
  assert.ok(job(collecting).load?.items.reed);
  await page.screenshot({ path: "/tmp/loom-fetching.png" });
  await page.reload();
  await page.locator("#playtest-bar").waitFor();
  const delivered = await advance(455);
  assert.equal(job(delivered), undefined);
  assert.equal(
    delivered.buildings.find((b) => b.kind === "weaver").finished[0].id,
    "basket",
  );
  assert.equal(delivered.residents[0].job, "food");
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "test"],
      ],
      namedPrefix,
    ),
    ["keep", "keep"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Local harvest, delivery, mid-trip reload and next priority passed",
  );
} finally {
  await browser.close();
}
