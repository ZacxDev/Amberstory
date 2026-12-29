// Exercise a controller-only launch and the touch fallback on a disposable origin.
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { chromePath } from "./browser.mjs";
const server = await preview({
  build: { outDir: process.argv[2] || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
try {
  for (const blocked of [false, true]) {
    const browser = await chromium.launch({
      executablePath: chromePath(),
      args: [
        "--enable-unsafe-swiftshader",
        "--autoplay-policy=" +
          (blocked
            ? "document-user-activation-required"
            : "no-user-gesture-required"),
      ],
    });
    try {
      const p = await browser.newPage({
        serviceWorkers: "block",
        hasTouch: true,
        viewport: { width: 1691, height: 974 },
      });
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.addInitScript((blocked) => {
        const media = matchMedia.bind(window);
        window.matchMedia = (q) =>
          q === "(display-mode: standalone)" ? media("all") : media(q);
        localStorage["amberstory.standalone.fullscreen"] = "on";
        const contexts = (window.contexts = []);
        // Headless Chromium can grant autoplay on loopback. Require a real
        // touch in the fallback case even when the browser allows autoplay.
        let tapped = false;
        window.addEventListener(
          "pointerdown",
          (e) => {
            if (e.isTrusted) tapped = true;
          },
          true,
        );
        window.AudioContext = class extends AudioContext {
          resume() {
            if (blocked && !tapped) return Promise.resolve();
            return super.resume();
          }
          constructor(...args) {
            super(...args);
            if (blocked) void this.suspend();
            contexts.push(this);
          }
        };
        const pad = (window.pad = {
          connected: true,
          axes: [0, 0, 0, 0],
          buttons: Array.from({ length: 18 }, () => ({ pressed: false })),
        });
        Object.defineProperty(navigator, "getGamepads", { value: () => [pad] });
      }, blocked);
      await p.goto(server.resolvedUrls.local[0] + "?playtest=explore", {
        waitUntil: "commit",
      });
      await p.locator("#playtest-bar").waitFor();
      assert.equal(
        await p.locator('meta[name="theme-color"]').getAttribute("content"),
        "#211c18",
      );
      // Playwright page.evaluate supplies a user gesture by default.
      // Controller polling must also work before any trusted pointer event.
      const devtools = await p.context().newCDPSession(p);
      const { result } = await devtools.send("Runtime.evaluate", {
        expression: blocked
          ? "(pad.buttons[4].pressed=true,contexts.length)"
          : "(pad.axes[0]=0.4,contexts.length)",
        userGesture: false,
      });
      assert.equal(result.value, 0);
      await p.waitForFunction(() => contexts.length > 0);
      if (blocked) {
        await p.locator("#enable-audio").waitFor({ timeout: 6000 });
        await p.locator("#enable-audio").tap();
        await p.waitForFunction(() => !!document.fullscreenElement);
      }
      await p.waitForFunction(() => contexts[0].state === "running");
      assert.equal(await p.evaluate(() => contexts.length), 1);
      await p.locator("#enable-audio").waitFor({ state: "hidden" });
      assert.deepEqual(errors, []);
      console.log(
        blocked
          ? "Button startup, browser audio restriction, tap and fullscreen passed"
          : "Stick-only startup passed",
      );
    } finally {
      await browser.close();
    }
  }
} finally {
  await server.close();
}
