import { chromePath } from "./scripts/browser.mjs";
// node --import tsx build-preview.mjs
import { chromium } from "playwright";
import { world, site } from "./world.ts";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const w = world(),
    p = w.players[0];
  p.customized = true;
  const page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (op) => page.locator('[data-op="' + op + '"]').first();
  const plans = page.locator('dialog button[data-op^="place:"]');
  const ingredients = page.locator(
    'dialog section:has([data-op="place:rack"]) .ingredient',
  );
  for (const name of ["empty", "partial", "ready", "tent"]) {
    if (name === "partial") {
      p.wood = 1;
      p.projects.push({
        uid: 20,
        kind: "rack",
        x: 0,
        y: -80,
        stage: 0,
        progress: 0,
        paid: { wood: 2 },
      });
    } else p.projects = [];
    if (name === "ready") {
      p.buildings.push(site("crate", -304, 120));
      p.storage.wood = 10;
      p.storage.stone = 2;
    }
    if (name === "tent") p.buildings.push(site("rack", 105, 15));
    if (name === "empty") {
      await page.addInitScript(
        (w) =>
          (localStorage["maple.world.7"] =
            sessionStorage.fixture || JSON.stringify(w)),
        w,
      );
      await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
    } else {
      // Init scripts run again on reload, so seed through a session-local override.
      await page.evaluate(
        (w) => (sessionStorage.fixture = JSON.stringify(w)),
        w,
      );
      await page.reload();
    }
    await button("build").click();
    await plans.first().waitFor();
    const ops = await plans.evaluateAll((bs) => bs.map((b) => b.dataset.op));
    assert.deepEqual(
      ops,
      name === "tent"
        ? ["place:rack", "place:tent", "place:crate"]
        : ["place:rack", "place:crate"],
    );
    assert.deepEqual(
      await ingredients.allTextContents(),
      name === "empty"
        ? ["0/6", "0/2"]
        : name === "partial"
          ? ["1/6", "0/2"]
          : ["6/6✓", "2/2✓"],
    );
    assert.equal(await ingredients.locator('[role="img"]').count(), 2);
    if (name === "partial") {
      const site = page.locator(
        'section:has([data-op="supply::20"]) .ingredient',
      );
      assert.deepEqual(await site.allTextContents(), ["2/6", "0/2"]);
      await button("supply::20").click();
      await page.waitForFunction(() => {
        window.dispatchEvent(new Event("pagehide"));
        return (
          JSON.parse(localStorage["maple.world.7"]).players[0].projects[0].paid
            .wood === 3
        );
      });
      await button("build").click();
      assert.ok(await button("supply::20").isDisabled());
      assert.deepEqual(await site.allTextContents(), ["3/6", "0/2"]);
    }
    await page.screenshot({ path: "/tmp/emp-build-" + name + ".png" });
    await button("close").click();
    if (name === "empty") {
      await button("inventory").click();
      assert.equal(await button("pack").count(),0);
      assert.equal(await button("shop").count(),0);
      await button("close").click();
      await button("raid").click();
      assert.ok(await button("wall").isDisabled());
      assert.ok(await button("wave").isDisabled());
      await button("close").click();
    }
  }
  for (const scenario of ["fresh","town"]) {
    await page.goto("http://127.0.0.1:"+(process.env.PORT||5174)+"/?playtest="+scenario);
    await page.locator("#playtest-bar").waitFor();
    await button("build").click();
    await plans.first().waitFor();
    const panel = page.locator(".build-catalog");
    assert.doesNotMatch(await panel.innerText(), /work points|points per strike|cobblestone|dirt/i);
    const all = await plans.evaluateAll(bs=>bs.map(b=>b.dataset.op));
    if (scenario === "fresh") {
      assert.deepEqual(all,["place:rack"]);
      assert.equal(await panel.locator(".plan-filters").count(),0);
    } else {
      const union=[];
      for (const label of ["Housing & storage","Workshops","Town"]) {
        await button("planFilter:"+label).click();
        const group=await plans.evaluateAll(bs=>bs.map(b=>b.dataset.op));
        assert.ok(group.length && group.length < all.length);
        union.push(...group);
      }
      assert.deepEqual(union.sort(),all.sort());
      await button("planFilter:All").click();
    }
    for(const width of [1360,390,320]) {
      await page.setViewportSize({width,height:760});
      await page.screenshot({path:"/tmp/amber-build-"+scenario+"-"+width+".png"});
      assert.ok(await panel.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
      assert.ok(await panel.locator(".plan-list").evaluate(d=>d.scrollWidth<=d.clientWidth+1));
      assert.ok(await button("paths").isVisible());
      assert.ok(await button("lighting").isVisible());
    }
    await button("close").click();
    await page.setViewportSize({width:1360,height:800});
  }
  assert.deepEqual(errors, []);
  console.log(
    "Locked plans hidden, wall and raid disabled, amounts and town supplies verified, tent unlocked.",
  );
} finally {
  await browser.close();
}
