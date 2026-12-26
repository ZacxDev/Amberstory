import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1240, height: 730 },
  });
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.setDefaultTimeout(45000);
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] ??= "retained";
    localStorage[prefix + "test"] ??= "retained";
    const timer = window.setInterval;
    window.setInterval = (fn, n, ...args) => {
      if (n === 50) {
        window.step = fn;
        return 0;
      }
      return timer(fn, n, ...args);
    };
  }, namedPrefix);
  const advance = (n = 1) =>
    page.evaluate(
      ([n, key]) => {
        for (let i = 0; i < n; i++) window.step();
        dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[key]).world;
      },
      [n, activeKey],
    );
  for (const name of ["spear-hunt", "deer-hunt"]) {
    await page.goto(
      "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?playtest=" + name,
    );
    await page.locator("#playtest-bar").waitFor();
    await advance();
    const spear = name === "spear-hunt";
    if (spear) {
      await page.keyboard.press("r");
      assert.equal((await advance()).players[0].weaponMode, "ranged");
    }
    const x = 620 + (spear ? 180 : 190),
      y = 730 * 0.51 - (spear ? 10 : 24);
    await page.mouse.move(x, y);
    assert.equal(await page.locator("#places .door:visible").filter({hasText:/Rabbit|Buck/}).count(),0);
    await page.screenshot({ path: "/tmp/amber-" + name + ".png" });
    await page.mouse.click(x, y);
    const w = await advance(2),
      p = w.players[0];
    if (spear) {
      assert.equal(p.skills.throwing, 1);
      assert.equal(w.throws[0].kind, "spear");
      assert.equal(w.drops.find((d) => d.carcass)?.species, "rabbit");
    } else {
      assert.equal(p.skills.archery, 1);
      assert.equal(w.throws[0].kind,"arrow");
      await page.locator("#places .enemy-health").filter({hasText:"Buck"}).waitFor();
      assert.equal(await page.locator("#places .hunt:visible").filter({hasText:"!"}).count(),0);
      assert.ok(w.prey.some((a) => a.buck && a.hp < 24 && a.fleeUntil > w.t));
    }
  }
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "test"],
      ],
      namedPrefix,
    ),
    ["retained", "retained"],
  );
  assert.deepEqual(errors, []);
  console.log(
    "Weapon toggle, combat-only animal labels, hunting, escape and save isolation passed",
  );
} finally {
  await browser.close();
}
