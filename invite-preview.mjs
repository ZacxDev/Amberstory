// PORT=5174 node --import tsx invite-preview.mjs
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, encodeRun, preset } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const url = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest";
const errors = [];
try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile
        ? { width: 375, height: 740 }
        : { width: 1360, height: 800 },
    });
    page.setDefaultTimeout(18000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400 && r.url().includes("/art/")) errors.push(r.url());
    });
    const run = preset("reed"),
      p = run.world.players[0];
    p.food = 4;
    p.gold = mobile ? 7 : 20;
    p.buildings.pop();
    await page.addInitScript(
      ([k, data]) => localStorage.setItem(k, data),
      [activeKey, encodeRun(run)],
    );
    await page.goto(url);
    await page
      .locator("#places .door, #places .expedition")
      .filter({ hasText: "Reed" })
      .click();
    const invite = page.locator('[data-op="recruit:reed"]');
    const tip = page.locator("#control-tip");
    const checks = page.locator(".invitation-checks .invite-cost");
    const read = (items) =>
      items.evaluateAll((nodes) =>
        nodes.map((el) => [
          el.querySelector("img").getAttribute("src"),
          el.textContent,
        ]),
      );
    const full = [
      ["/art/bedroll.webp", "0/1"],
      ["/art/mushroom.webp", "4/10"],
      ["/art/gold.webp", mobile ? "7/15" : "20/15"],
    ];
    await invite.waitFor();
    assert.ok(await invite.isDisabled());
    assert.deepEqual(await read(checks), full);
    assert.match(
      await invite.evaluate((el) => getComputedStyle(el).cursor),
      /svg.*12 2, not-allowed/,
    );
    await invite.hover();
    await tip.locator(".invite-cost").first().waitFor();
    const check = async () => {
      assert.deepEqual(
        await read(tip.locator(".invite-cost")),
        full.slice(0, mobile ? 3 : 2),
      );
      assert.doesNotMatch(await tip.textContent(), /[A-Za-z]/);
      assert.ok(
        await tip.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return (
            r.x >= 0 &&
            r.right <= innerWidth &&
            r.y >= 0 &&
            r.bottom <= innerHeight
          );
        }),
      );
    };
    await check();
    await page.screenshot({
      path: "/tmp/maple-invite-" + (mobile ? "phone" : "desktop") + ".png",
    });
    await page.mouse.move(1, 1);
    await tip.waitFor({ state: "hidden" });
    await page.locator(".invitation-checks li").last().focus();
    await page.keyboard.press("Tab");
    await tip.locator(".invite-cost").first().waitFor();
    await check();
    await page.keyboard.press("Escape");
    await tip.waitFor({ state: "hidden" });
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Disabled invitation, icon counts, missing-only tooltips, custom cursor, keyboard and phone passed.",
  );
} finally {
  await browser.close();
}
