// PORT=5174 node --import tsx xp-flight-preview.mjs
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { chromePath } from "./scripts/browser.mjs";
import { world, site } from "./world.ts";

const browser = await chromium.launch({
  executablePath: chromePath(),
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 800 },
  });
  page.setDefaultTimeout(20000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // Inject local snapshots through the room client. No real room, player
  // profile or save file is touched.
  const room = "0123456789abcdef";
  await page.addInitScript((room) => {
    localStorage["maple.membership.1." + room] = JSON.stringify({
      room,
      id: 0,
      name: "XP",
      token: "fixture",
      recovery: "fixture",
    });
  }, room);
  let socket;
  let ready;
  const authenticated = new Promise((resolve) => {
    ready = resolve;
  });
  await page.routeWebSocket("**/play?room=" + room, (ws) => {
    socket = ws;
    ws.onMessage((data) => {
      if (JSON.parse(data).token === "fixture") ready();
    });
  });
  await page.goto(
    "http://127.0.0.1:" + (process.env.PORT || 5174) + "/?room=" + room,
  );
  await authenticated;
  const state = world(5278, true);
  const p = state.players[0];
  const snapshot = (initial = false) =>
    socket.send(
      JSON.stringify({ id: initial ? 0 : undefined, impacts: [], state }),
    );
  Object.assign(p, { xp: 10, townXP: 21, customized: true });
  p.skills.logging = 10;
  snapshot(true);
  const bar = page.locator("#town-xp");
  await page.locator('#town-xp[aria-valuenow="21"][aria-valuemax="100"]').waitFor();
  assert.equal(await page.locator(".xp-mote").count(), 0);
  await page.evaluate(() => {
    window.traceXP = [];
    const capture = () => {
      const value = (id) =>
        +document.querySelector(id)?.getAttribute("aria-valuenow");
      window.traceXP.push([
        value("#player-xp"),
        value("#town-xp"),
        value("#gain-logging"),
        [...document.querySelectorAll(".xp-mote")].filter(
          (e) => Number(e.style.opacity) > 0,
        ).length,
        [...document.querySelectorAll(".xp-pulse")].filter(
          (e) => Number(e.style.opacity) > 0,
        ).length,
      ]);
      if (window.traceXP.length < 300) requestAnimationFrame(capture);
    };
    capture();
  });
  Object.assign(p, { xp: 30, townXP: 61 });
  p.skills.logging = 30;
  p.questHistory.tree = 1;
  snapshot();
  await page.locator('#town-xp[aria-valuenow="61"][aria-valuemax="100"]').waitFor();
  const samples = await page.evaluate(() => window.traceXP);
  assert.ok(
    samples.some(
      ([x, t, s, m, pulse]) => x === 10 && t === 21 && s === 10 && m && !pulse,
    ),
    "Hold counters during the approach",
  );
  assert.ok(
    samples.some(
      ([x, t, s, m, pulse]) =>
        x > 10 &&
        x < 30 &&
        t > 21 &&
        t < 61 &&
        s > 10 &&
        s < 30 &&
        m &&
        pulse === 3,
    ),
    "Three counters, pulses and motes progress together",
  );
  for (const n of [51, 78, 142]) {
    p.xp = n;
    p.townXP = n + 10;
    p.skills.logging = n;
    snapshot();
  }
  await page
    .locator('#player-xp[aria-valuenow="17"] b')
    .getByText("Lv 3")
    .waitFor();
  await page.locator('#town-xp[aria-valuenow="52"][aria-valuemax="400"]').waitFor();
  await page
    .locator('#gain-logging[aria-valuenow="42"] b')
    .getByText("Logging · Lv 3")
    .waitFor();
  p.buildings.push(site("tent", 30, 20));
  snapshot();
  await page.locator('#town-xp img[src*="settlement-tent"]').waitFor();
  p.zone = "Outskirts";
  snapshot();
  await bar.waitFor({ state: "hidden" });
  p.zone = p.name;
  p.townXP = 510;
  snapshot();
  await page.locator('#town-xp[aria-valuenow="10"][aria-valuemax="900"]').waitFor();
  snapshot(true);
  await page.locator("#gain-logging").waitFor({ state: "detached" });
  assert.equal(
    await page.locator(".xp-mote, #celebrations[data-celebration]").count(),
    0,
  );
  p.xp++;
  p.skills.logging++;
  p.townXP++;
  snapshot();
  await page.locator("#gain-logging").waitFor();
  assert.equal(await page.locator(".xp-mote, .xp-pulse").count(), 0);
  await page.locator('#town-xp[aria-valuenow="11"][aria-valuemax="900"]').waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  p.skills.logging = 151;
  p.xp = 161;
  p.townXP = 521;
  snapshot();
  await page.locator('#town-xp[aria-valuenow="21"][aria-valuemax="900"]').waitFor();
  assert.equal(
    await page.locator(".xp-mote, .xp-pulse, .reward-particle").count(),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Three synchronized XP bars, rapid level changes, travel, reset, art and reduced motion passed.",
  );
} finally {
  await browser.close();
}
