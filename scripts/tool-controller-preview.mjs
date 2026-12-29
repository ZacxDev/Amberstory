import { chromium } from "playwright";
import { chromePath } from "./browser.mjs";
import { preview } from "vite";
import assert from "node:assert/strict";
import { activeKey, encodeRun, preset } from "../playtest.ts";
import { resinAvailable } from "../pine-resin.ts";
const server = await preview({
  build: { outDir: "dist" },
  preview: { port: 0, host: "127.0.0.1" },
  logLevel: "error",
});
const b = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (let scenario of ["flint-axe", "spear-resin"]) {
    const p = await b.newPage({
      serviceWorkers: "block",
      viewport: { width: 1360, height: 860 },
    });
    p.on("pageerror", (e) => console.error(e.message));
    const run = preset(scenario);
    run.paused = false;
    const w = run.world,
      hero = w.players[0];
    const idx = w.nodes.findIndex(
      (n, i) => n.zone === hero.zone && resinAvailable(w, i),
    );
    if (scenario === "spear-resin") {
      hero.x = w.nodes[idx].x;
      hero.y = w.nodes[idx].y;
    }
    await p.addInitScript(
      ([key, raw]) => {
        localStorage[key] = raw;
        const timer = setInterval;
        window.setInterval = (fn, t, ...args) =>
          t === 50 ? ((window.step = fn), 0) : timer(fn, t, ...args);
        window.pad = {
          connected: true,
          axes: [0.35, 0, 0, 0],
          buttons: Array.from({ length: 18 }, () => ({ pressed: false })),
        };
        Object.defineProperty(navigator, "getGamepads", {
          value: () => [window.pad],
        });
      },
      [activeKey, encodeRun(run)],
    );
    await p.goto(server.resolvedUrls.local[0] + "?playtest", {
      waitUntil: "commit",
    });
    await p.locator("#playtest-bar").waitFor();
    const buttons = (buttons) =>
      p.evaluate(async (buttons) => {
        pad.buttons.forEach((b, i) => (b.pressed = buttons.includes(i)));
        pad.axes = [0, 0, 0, 0];
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
      }, buttons);
    const click = async (op) => {
      await p
        .locator('[data-op="' + op + '"]:visible')
        .first()
        .evaluate((b) => b.click());
      await buttons([]);
    };
    const advance = (n) =>
      p.evaluate(
        ([n, k]) => {
          for (let i = 0; i < n; i++) step();
          dispatchEvent(new Event("pagehide"));
          return JSON.parse(localStorage[k]).world;
        },
        [n, activeKey],
      );
    await p.waitForFunction(() =>
      document.documentElement.classList.contains("pad-mode"),
    );
    await buttons([]);
    await advance(1);
    if (scenario === "flint-axe") {
      await click("inventory");
      await click("openAxe");
      const focus = () => p.evaluate(() => document.activeElement.dataset.op);
      console.log("focus", await focus());
      assert.match(await focus(), /^makeComponent:flake:/);
      await buttons([2]);
      await advance(12);
      await p.waitForTimeout(250);
      const dial = p.locator(".part-buttons .craft-dial");
      console.log(
        "during",
        await focus(),
        await dial.evaluate((el) => el.style.getPropertyValue("--turn")),
      );
      assert.equal(await focus(), "holdComponent:flake");
      assert.equal(
        await dial.evaluate((el) => el.style.getPropertyValue("--turn")),
        "108deg",
      );
      assert.equal(
        await dial.evaluate((el) =>
          getComputedStyle(el, "::after").backgroundImage.includes(
            "conic-gradient",
          ),
        ),
        true,
      );
      await buttons([]);
      await advance(3);
      await buttons([2]);
      const result = await advance(29);
      await buttons([]);
      assert.ok(result.players[0].flake > hero.flake);
      assert.match(await focus(), /^makeComponent:axeHead:/);
    } else {
      const focus = p.locator("#pad-focus");
      console.log("pine", await focus.innerText());
      assert.match(await focus.innerText(), /Chop · Pine/);
      for (
        let n = 0;
        n < 15 &&
        !((await focus.getAttribute("data-target")) ?? "").startsWith("resin-");
        n++
      ) {
        await buttons([5]);
        await buttons([]);
        await advance(1);
      }
      assert.match(await focus.innerText(), /resin/i);
      await buttons([2]);
      await advance(2);
      await buttons([]);
      await p.locator(".pine-cut").waitFor();
      await click("chopPine:" + idx);
      const result = await advance(2);
      assert.equal(result.nodes[idx].hits, 1);
      console.log("Pine panel chop passed");
    }
    await p.close();
  }
} finally {
  await b.close();
  server.close();
}
