// PORT=5174 node --import tsx succession-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { activeKey, namedPrefix } from "./playtest.ts";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1220, height: 798 },
    hasTouch: true,
  });
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e.message);
    errors.push(e.message);
  });
  page.setDefaultTimeout(32000);
  await page.addInitScript((prefix) => {
    localStorage["maple.world.7"] ??= "campaign";
    localStorage[prefix + "keep"] ??= "test";
    const interval = window.setInterval;
    window.setInterval = (fn, t, ...args) => {
      if (t === 50) {
        window.advance = fn;
        return 0;
      }
      return interval(fn, t, ...args);
    };
  }, namedPrefix);
  const state = (n = 1) =>
    page.evaluate(
      ([n, key]) => {
        while (n-- > 0) window.advance();
        dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[key]).world;
      },
      [n, activeKey],
    );
  const op = (k) => page.locator('[data-op="' + k + '"]:visible').first();
  const shot = (k) => page.screenshot({ path: "/tmp/leader-" + k + ".png" });
  const origin = "http://127.0.0.1:" + (process.env.PORT || 5174) + "/";
  for (const name of ["fall-near", "fall-away", "fall-all"]) {
    if (name === "fall-away") {
      await page.setViewportSize({ width: 390, height: 800 });
      await page.emulateMedia({ reducedMotion: "reduce" });
    }
    await page.goto(origin + "?playtest=" + name);
    await page.locator("#playtest-bar").waitFor();
    await state(1);
    // Measure the first eight timer callbacks in the same task as the fall.
    // Screenshot latency on a busy GPU can outlast the entire slow-down.
    const [w, elapsed] = await page.evaluate(key => {
      for(let i=0;i<17;i++)window.advance();
      const snapshot=()=>{
        dispatchEvent(new Event("pagehide"));
        return JSON.parse(localStorage[key]).world;
      };
      const w=snapshot();
      if(!w.players[0].dead)for(let i=0;i<8;i++)window.advance();
      return [w,snapshot().t-w.t];
    },activeKey);
    const p = w.players[0];
    if (name === "fall-all") {
      await op("respawn").waitFor();
      assert.ok(p.dead);
      await shot(name);
      await op("respawn").click();
      const now = await state(1);
      assert.ok(now.players[0].hp >= 70 && !now.players[0].dead);
      await page.locator("#handover[data-kind=recovery]").waitFor();
      continue;
    }
    assert.equal(elapsed,2);
    assert.equal(p.invulnerable, w.t + 60);
    assert.ok(p.founder.fallen);
    const banner = page.locator("#handover[data-kind=fall]");
    await banner.waitFor();
    assert.match(await banner.innerText(), /Founder has fallen/);
    assert.match(await banner.innerText(), /Now controlling/);
    assert.match(await banner.innerText(), /5 gold/);
    await shot(name);
    await banner.waitFor({ state: "hidden" });
    if (name === "fall-near") {
      await op("helpMember:1000000").click();
      const saved = await state();
      assert.equal(saved.players[0].food, 1);
      assert.equal(saved.players[0].founder.hp, 50);
      await page.locator('#fallen-party [data-op="lead:1000000"]').click();
      assert.equal((await state()).players[0].controlledCharacterId, undefined);
      await page.locator("#handover[data-kind=manual]").waitFor();
    } else {
      await op("trackRescue:1000000").tap();
      await state(1);
      await shot("tracked");
      await op("helpMember:1000000").tap();
      await page.locator('dialog[data-panel="map"]').waitFor();
    }
    console.log(name, "passed");
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(
    await page.evaluate(
      (prefix) => [
        localStorage["maple.world.7"],
        localStorage[prefix + "keep"],
      ],
      namedPrefix,
    ),
    ["campaign", "test"],
  );
  console.log("Emergency recovery and save isolation passed");
} finally {
  await browser.close();
}
