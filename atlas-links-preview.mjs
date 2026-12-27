import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
import { activeKey, encodeRun, namedPrefix, preset } from "./playtest.ts";
import { preview } from "vite";
import { historyKey } from "./playtest-history.ts";
const server = await preview({
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const origin = server.resolvedUrls.local[0];
const b = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const context = await b.newContext({
    viewport: { width: 1400, height: 900 },
  });
  const errors = [];
  context.on("page", (p) =>
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    }),
  );
  await context.route("**/atlas", (route) =>
    route.fulfill({
      path: "atlas-output/index.html",
      contentType: "text/html",
    }),
  );
  const a = await context.newPage();
  a.setDefaultTimeout(12000);
  await a.goto(origin + "atlas#/simulations/sim:timeline");
  await a.locator("#instant").waitFor();
  await a.screenshot({ path: "../atlas-automatic.png" });
  await a.getByText("Prepared vs unprepared", { exact: true }).click();
  await a.waitForSelector(".series-key strong:nth-child(2)");
  console.log(a.url(), await a.locator(".series-key").innerText());
  assert.match(
    await a.locator(".series-key").innerText(),
    new RegExp(
      String(
        await a.evaluate(() => snapshot.health.preparedTown.daily.at(-1).food),
      ),
    ),
  );
  await a.locator("#metric").selectOption("raids");
  assert.match(await a.locator(".series-key").innerText(), /Prepared · 3/);
  await a.screenshot({ path: "../atlas-week.png" });
  const file = a.waitForEvent("download");
  await a.locator("#save-series").click();
  const csv = await (
    await import("node:fs/promises")
  ).readFile(await (await file).path(), "utf8");
  assert.match(csv, /^Run,Tick,Stored food/);
  assert.equal(csv.split("\r\n").length, 1683);
  await a.locator("#instant").focus();
  await a.keyboard.press("Home");
  assert.match(await a.locator(".series-key").innerText(), /Prepared · 0/);
  await a.setViewportSize({ width: 390, height: 812 });
  await a.screenshot({ path: "../atlas-mobile.png" });
  assert.ok(
    await a.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await a.getByText("My F8 playtest", { exact: true }).click();
  const game = await context.newPage();
  game.setDefaultTimeout(45000);
  const run = preset("recruitment");
  run.paused = false;
  run.world.players[0].discoveries.push("Outskirts.meetfarm");
  await game.addInitScript(
    ([key, data, named]) => {
      if (window.top !== window) return;
      localStorage[key] = data;
      localStorage["maple.world.7"] = "keep";
      localStorage[named + "keep"] = "kept";
      localStorage["maple.diagnostics"] = "off";
      const timer = window.setInterval;
      window.setInterval = (f, ms, ...args) => {
        if (ms === 50) {
          window.step = f;
          return 0;
        }
        return timer(f, ms, ...args);
      };
    },
    [activeKey, encodeRun(run), namedPrefix],
  );
  await game.goto(origin + "?playtest");
  await game
    .locator("#recruitment-tracker .invite-cost")
    .first()
    .waitFor({ state: "attached" });
  await game.screenshot({ path: "../atlas-in-game.jpg" });
  console.log(
    await game
      .locator("aside [data-atlas]")
      .evaluateAll((es) =>
        es.map((el) => [el.tagName, el.dataset.atlas, el.textContent]),
      ),
  );
  await a.locator("#instant").waitFor();
  const before = await a.locator("#timeline output").innerText();
  await game.evaluate(() => {
    for (let i = 0; i < 320; i++) window.step();
    dispatchEvent(new Event("pagehide"));
  });
  await a.waitForFunction(
    (v) => document.querySelector("#timeline output")?.textContent !== v,
    before,
  );
  const overlay = game.locator("#atlas-dialog");
  const reference = game.frameLocator("#atlas-dialog iframe");
  const openRecord = async (sel, record) => {
    const target = game.locator(sel).first();
    await target.scrollIntoViewIfNeeded();
    const before = await game
      .locator("dialog[open]")
      .evaluateAll((xs) => xs.map((x) => [x.dataset.panel, x.scrollTop]));
    await target.click();
    await reference
      .locator('.network [data-id="' + record + '"]')
      .first()
      .waitFor({ state: "attached" });
    assert.equal(
      await overlay.locator("a").getAttribute("href"),
      origin + "atlas#/map/" + record,
    );
    if (record === "contact:fern") {
      const step = (n) =>
        game.evaluate(
          ([count, key]) => {
            for (let i = 0; i < count; i++) window.step();
            dispatchEvent(new Event("pagehide"));
            return JSON.parse(localStorage[key]).world.t;
          },
          [n, activeKey],
        );
      const paused = await step(0);
      assert.equal(await step(10), paused);
      await reference.locator('[data-action="view:Catalog"]').first().click();
      await overlay.locator('[aria-label="Atlas back"]').click();
      await reference.locator(".network").waitFor();
      await overlay.locator('[aria-label="Atlas forward"]').click();
      await reference.locator("#query").waitFor();
      await game.keyboard.press("Escape");
      await overlay.waitFor({ state: "hidden" });
      assert.ok((await step(2)) > paused);
    } else {
      await reference.locator("h1").click();
      await game.keyboard.press("Escape");
      await overlay.waitFor({ state: "hidden" });
    }
    assert.equal(context.pages().length, 2);
    assert.deepEqual(
      await game
        .locator("dialog[open]")
        .evaluateAll((xs) => xs.map((x) => [x.dataset.panel, x.scrollTop])),
      before,
    );
  };
  await openRecord(
    '#recruitment-tracker [data-atlas="contact:farm"]',
    "contact:farm",
  );
  await openRecord(
    '#recruitment-tracker img[data-atlas="material:food"]',
    "material:food",
  );
  assert.equal(await game.locator("dialog[open]").count(), 0);
  await openRecord(
    '#recruitment-tracker [data-atlas="plan:farm"]',
    "plan:farm",
  );
  await openRecord(
    '#quest-tracker [data-atlas="contact:fern"]',
    "contact:fern",
  );
  await game.locator("#quest-tracker>summary span").click();
  await game.locator("dialog[data-panel=questlog]").waitFor();
  await openRecord(
    'dialog[open] [data-atlas="material:food"]',
    "material:food",
  );
  assert.equal(await game.locator("dialog[open]").count(), 1);
  await game.keyboard.press("Escape");
  await game.locator('footer [data-op="map"]').click();
  await game.locator('dialog[open] [data-op^="natural:"]').first().click();
  await game.locator(".ec-book").waitFor();
  await game.locator('button[data-op="fieldPage:4"]').click();
  await game.keyboard.press("Escape");
  await game.locator("footer [data-op=inventory]").click();
  await game.locator("dialog[open] [data-op=bags]").first().click();
  const slot = game.locator(".slot[data-item] .atlas-corner").first();
  await slot.waitFor({ state: "attached" });
  await slot.locator("..").hover();
  await openRecord(
    ".slot[data-item] .atlas-corner",
    await slot.getAttribute("data-atlas"),
  );
  await game.keyboard.press("Escape");
  await game.keyboard.press("b");
  await reference.locator("#views button").first().waitFor();
  await overlay.locator('[aria-label="Close Atlas"]').click();
  await game.keyboard.press("o");
  await game.locator('dialog[open] a[href*="sim:timeline"]').waitFor();
  assert.equal(
    await game.locator("dialog[open] button[data-op=natural]").count(),
    0,
  );
  assert.equal(await game.locator("#places [data-atlas]").count(), 0);
  assert.deepEqual(
    await game.evaluate(
      (k) => [localStorage["maple.world.7"], localStorage[k + "keep"]],
      namedPrefix,
    ),
    ["keep", "kept"],
  );
  const history = await game.evaluate(
    (k) => JSON.parse(localStorage[k]),
    historyKey,
  );
  assert.ok(history.frames.length >= 2);
  assert.deepEqual(errors, []);
  console.log(
    "Playtest history, town comparison, live updates, deep links and checkpoint isolation passed.",
  );
} finally {
  await b.close();
  await server.close();
}
