// A throwaway browser page exercises the real catalog without injecting fixtures into a save.
import { createServer } from "vite";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import assert from "node:assert/strict";
const server = await createServer({
  server: { host: "127.0.0.1", port: 0, hmr: false },
  logLevel: "error",
});
const browser = await chromium.launch({ executablePath: chromePath() });
try {
  await server.listen();
  const page = await browser.newPage({
    viewport: { width: 1300, height: 800 },
  });
  await page.route("**/scale-test", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><dialog data-panel="catalog" open></dialog>',
    }),
  );
  await page.goto(server.resolvedUrls.local[0] + "scale-test");
  const metrics = await page.evaluate(async () => {
    const { preset } = await import("/playtest.ts");
    const { makeBook, labels, acquisition } = await import("/recipe-book.ts");
    const { indexRecipes } = await import("/recipe-index.ts");
    const { recipeBrowser, catalogShell } = await import("/recipe-browser.ts");
    const player = preset("archery").world.players[0];
    const modal = document.querySelector("dialog");
    modal.innerHTML = catalogShell;
    const { rows, byId } = makeBook();
    const base = byId.get("station-arrow");
    for (let i = 0; i < 5000; i++)
      rows.push({
        ...base,
        name: "Trail arrows " + i,
        id: "example-" + i,
        output: "sample-" + i,
      });
    const start = performance.now();
    const view = recipeBrowser(
      modal,
      () => player,
      () => {},
      () => {},
      () => ({ rows, ...indexRecipes(rows, labels, acquisition) }),
    );
    view.mount();
    const ready = performance.now();
    const count = document.querySelectorAll(".book-cards button").length;
    const field = modal.querySelector("input");
    field.value = "Trail arrows 4999";
    field.dispatchEvent(new Event("input"));
    return {
      size: rows.length,
      count,
      first: modal.querySelector(".book-cards button").dataset.book,
      mountMs: Math.round(ready - start),
      searchMs: Math.round(performance.now() - ready),
    };
  });
  assert.ok(metrics.size >= 5000);
  assert.equal(metrics.count, 18);
  assert.equal(metrics.first, "pick:example-4999");
  await page.locator('[data-book="reset"]').click();
  await page.locator('[data-book="next"]').click();
  assert.match(await page.locator(".book-pages").innerText(), /19–36/);
  console.log(metrics);
} finally {
  await browser.close();
  await server.close();
}
