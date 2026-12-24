// This isolated Chromium context never opens the player's browser profile.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { chromePath } from "./scripts/browser.mjs";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const origin = "http://127.0.0.1:" + (process.env.PORT || 5174);
  const page = await browser.newPage({
    viewport: { width: 1280, height: 860 },
  });
  const errors = [];
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e) => errors.push(e.message));
  const op = (k) => page.locator('[data-op="' + k + '"]').first();
  const read = () =>
    page.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]);
    });
  await page.goto(origin);
  await op("wear").click();
  await op("diplomacy").click();
  await op("gift::2").waitFor();
  const fresh = await read();
  assert.deepEqual(
    fresh.players.map((p) => p.name),
    ["Amberfall", "Willowmere", "Briar Glen"],
  );
  // Load an old two-town campaign with enough supplies to exercise diplomacy.
  fresh.players.pop();
  const p = fresh.players[0];
  p.gold = 83;
  p.food = 20;
  p.relations[1] = 5;
  const context = await browser.newContext({
    storageState: {
      cookies: [],
      origins: [
        {
          origin,
          localStorage: [
            { name: "maple.world.7", value: JSON.stringify(fresh) },
            { name: "maple.playtest.1.named.example", value: "preserve" },
          ],
        },
      ],
    },
  });
  const restored = await context.newPage();
  restored.on("pageerror", (e) => errors.push(e.message));
  const action = (key) => restored.locator('[data-op="' + key + '"]').first();
  await restored.goto(origin);
  await action("diplomacy").waitFor();
  await action("diplomacy").click();
  await action("gift::1").click();
  await action("attack::2").click();
  const saved = () =>
    restored.evaluate(() => {
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]);
    });
  const state = await saved();
  assert.equal(state.players.length, 3);
  assert.deepEqual(state.players[0].relations.slice(1, 3), [25, -30]);
  assert.equal(state.players[0].gold, 73);
  assert.equal(state.players[0].food, 5);
  await restored.reload();
  await action("diplomacy").waitFor();
  const again = await saved();
  assert.equal(again.players.length, 3);
  assert.deepEqual(again.players[0].relations.slice(1, 3), [25, -30]);
  assert.equal(
    await restored.evaluate(
      () => localStorage["maple.playtest.1.named.example"],
    ),
    "preserve",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Fresh and restored solo diplomacy, campaign reload and checkpoint isolation passed.",
  );
} finally {
  await browser.close();
}
