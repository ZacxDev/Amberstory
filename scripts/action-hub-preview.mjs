// Use a disposable origin and a simulated standard controller.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./browser.mjs";
import { preview } from "vite";
import { activeKey, encodeRun, preset } from "../playtest.ts";
const server = await preview({
  build: { outDir: process.argv[2] || "dist" },
  preview: { host: "127.0.0.1", port: 0 },
  logLevel: "error",
});
const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 1200, height: 760 },
  });
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await p.addInitScript(() => {
    localStorage["maple.diagnostics"] = "off";
    window.pad = {
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 18 }, () => ({ pressed: false })),
    };
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [window.pad],
    });
  });
  const buttons = (...pressed) =>
    p.evaluate(async (pressed) => {
      pad.buttons.forEach((b, i) => (b.pressed = pressed.includes(i)));
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    }, pressed);
  const tap = async (i) => {
    await buttons(i);
    await buttons();
  };
  const panel = (name) =>
    p.locator('dialog[open][data-panel="' + name + '"]').waitFor();
  const open = async (slot) => {
    await p.goto(server.resolvedUrls.local[0] + "?playtest=" + slot);
    await p.locator("#playtest-bar").waitFor();
  };
  await open("explore");
  await buttons(9);
  await panel("hub");
  await buttons();
  const hub = p.locator(".hub-grid");
  assert.equal(await hub.locator("button").count(), 15);
  assert.ok(await hub.locator('[data-hub="build"]:focus').count());
  await p.screenshot({ path: "/tmp/amber-action-menu.png" });
  for (const [key, name] of [
    ["build", "build"],
    ["diplomacy", "diplomacy"],
    ["defense", "raid"],
  ]) {
    await hub.locator('[data-hub="' + key + '"]').focus();
    await tap(0);
    await panel(name);
    await tap(1);
    await panel("hub");
    assert.ok(await hub.locator('[data-hub="' + key + '"]:focus').count());
  }
  await tap(1);
  await p.locator("dialog[open]").waitFor({ state: "hidden" });
  await buttons(6);
  await p.locator(".effort-state").filter({ hasText: "Guard" }).waitFor();
  await buttons();
  await p
    .locator(".effort-state")
    .filter({ hasText: "Guard" })
    .waitFor({ state: "hidden" });
  await p.setViewportSize({ width: 390, height: 740 });
  await p.locator('header [data-op="hub"]').click();
  await panel("hub");
  assert.ok(await hub.evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
  await p.screenshot({ path: "/tmp/amber-action-phone.png" });
  await p.keyboard.press("Escape");
  await p.setViewportSize({ width: 1200, height: 760 });
  const lesson = preset("repair-lesson");
  lesson.world.players[0].bag[2] = {
    id: "axe",
    amount: 1,
    tool: { hp: 20, reinforced: false },
  };
  await p.addInitScript(
    ([key, raw]) => {
      localStorage[key] = raw;
    },
    [activeKey, encodeRun(lesson)],
  );
  await p.goto(server.resolvedUrls.local[0] + "?playtest");
  await p.locator("#playtest-bar").waitFor();
  await tap(0);
  await p.locator(".service-drop").waitFor();
  const fits = p.locator('.pack-pane .cell[data-item][data-fit="true"]');
  await fits.first().waitFor();
  await p.waitForFunction(
    () =>
      document.querySelector('.pack-pane .cell[data-item][data-fit="true"]') ===
      document.activeElement,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Action hub, return focus, guard, phone layout and compatible workstation item passed.",
  );
} finally {
  await browser.close();
  await server.close();
}
