import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { command, mob, tick, world } from "./world.ts";
import { withTools } from "./tool-fixture.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
try {
  for (const kind of ["tree", "rock", "slime"]) {
    const w = world();
    const p = w.players[0];
    p.customized = true;
    withTools(p);
    const harvest = kind !== "slime";
    if (harvest) {
      const n = w.nodes.find((a) => a.zone === p.zone && a.kind === kind);
      Object.assign(n, { x: kind === "tree" ? 64 : -64, y: 65 });
      command(w, p, { op: "go", key: kind, x: n.x, y: n.y });
      tick(w);
      // Hold a real strike at contact with an early pickup on the ground.
      n.loose = { id: w.nextDrop++, amount: 2 };
      w.drops.push({
        ...n.loose,
        zone: p.zone,
        kind: kind === "tree" ? "wood" : "stone",
        source: kind,
        x: n.x * 1.6,
        y: 79,
        loose: true,
      });
    } else {
      w.mobs = [mob(p.zone, kind, 130, 65)];
      tick(w);
    }
    for (let i = 0; i < 7; i++) tick(w);
    const page = await browser.newPage({
      viewport: { width: 1360, height: 800 },
    });
    page.on("pageerror", (e) => errors.push(e.message));
    await page.addInitScript((w) => {
      localStorage["maple.world.7"] = JSON.stringify(w);
      const interval = window.setInterval;
      window.setInterval = (run, ms, ...args) => {
        if (ms === 50) {
          window.advance = run;
          return 0;
        }
        return interval(run, ms, ...args);
      };
    }, w);
    await page.goto("http://127.0.0.1:" + (process.env.PORT || 5173));
    if (harvest) await page.locator(".chip").first().waitFor();
    else {
      await page.locator("main canvas").first().waitFor();
      assert.equal(w.mobs[0].threat?.move,"Slam");
      assert.equal(await page.locator(".enemy-health:visible").count(),0);
    }
    await page.screenshot({ path: "/tmp/maple-" + kind + ".png" });
    if (harvest) await page.keyboard.press("f");
    else await page.keyboard.down("a");
    const saved = await page.evaluate(() => {
      for (let i = 0; i < 17; i++) window.advance();
      window.dispatchEvent(new Event("pagehide"));
      return JSON.parse(localStorage["maple.world.7"]);
    });
    const after = saved.players[0];
    if (harvest) {
      assert.equal(after[kind === "tree" ? "wood" : "stone"], 2);
      assert.equal(after.harvest, -1); // A single click finishes its one swing.
      assert.equal(after.action, kind === "tree" ? "axe" : "pickaxe");
    } else {
      assert.ok(after.x < 0);
      assert.equal(after.hp, 100);
      assert.equal(saved.mobs[0].threat, undefined);
    }
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    "Equipped swings, early pickups during work and dodging a marked slam passed.",
  );
} finally {
  await browser.close();
}
